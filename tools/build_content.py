#!/usr/bin/env python3
"""Turn tools/scrape/*.json (captured from the old Blogger sites) into Jekyll
posts and pages, so the new site holds the content itself instead of linking out.

  python3 tools/build_content.py
"""
# YouTube videos that are private/removed (checked 2026-12-12): embeds dropped, images kept
# yP3T4Spdhdk (《微瀾照寂》) is not dead: its author does not want the video on the site, stills only
DEAD_YT = {"yP3T4Spdhdk","SvhVoqkU_vE","b74vZE5x81U","5EMXmBr5N0w","C30iFX_Jqow","ZqD79NfNdIY","S_6cJLpUbVs","PdpykIdXZBk","cg_daxoXMaQ","DuP1rPmA0DI","WLMBnoACpj8","XVVnQRk2tEE","TUxx0X25sF0","vXT9VBkBh80","mO5uBwL2k2Y","JxqzTORWTk0","6RtTq7U8ETs","t_trOZDjy6s","tyG6YMLEWus"}
# Playable on YouTube but embedding disabled by owner
NOEMBED_YT = {"Jsh_7dAcZdg"}
import json, re, html, os, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = os.path.join(ROOT, 'tools', 'scrape')

# Events Cheng organized with guest speakers (Karlheinz Essl, Cort Lippe, viola workshop) are excluded from the poster wall in main()
TALK_RE = re.compile(r'工作坊|演講|講座|workshop|Workshop|研習|分享會')

ILAB_PAGES = {}  # filled below: blogger /p/x.html -> /ilab/x.html


def map_link(h):
    h = h.strip()
    m = re.match(r'https?://cwcheng2009\.blogspot\.(?:com|tw)(/[^?#]*)?', h)
    if m:
        p = m.group(1) or '/'
        if p.startswith('/search') or p == '/':
            return '/archive/' if p.startswith('/search') else '/'
        return p
    m = re.match(r'https?://ilab-ntut\.blogspot\.(?:com|tw)(/[^?#]*)?', h)
    if m:
        p = m.group(1) or '/'
        if p in ('/', ''):
            return '/ilab/'
        if p.startswith('/p/'):
            return '/ilab/' + p[3:]
        return '/ilab/'
    return h


def is_internal(h):
    return h.startswith('/')


def render(md):
    """Render the compact text captured from Blogger into HTML."""
    out, para, inlist = [], [], False

    def inline(t):
        t = html.escape(t, quote=False)
        def link(m):
            txt, href = m.group(1), map_link(html.unescape(m.group(2)))
            ext = '' if is_internal(href) else ' target="_blank" rel="noopener"'
            return f'<a href="{html.escape(href)}"{ext}>{txt}</a>'
        t = re.sub(r'\[([^\]\n]+)\]\(\s*([^)\s]+)\s*\)', link, t)
        t = re.sub(r'\*\*([^*\n]+)\*\*', r'<strong>\1</strong>', t)
        return t

    def flush():
        nonlocal para
        if para:
            txt = '<br>\n'.join(inline(x) for x in para if x.strip())
            if txt.strip():
                out.append(f'<p>{txt}</p>')
        para = []

    for raw in md.split('\n'):
        line = raw.strip()
        if any(d in line for d in DEAD_YT):
            rest = re.sub(r'\[[^\]]*\]\([^)]*\)|https?://\S+|[()（）\s]', '', line)
            if not rest:
                continue
        m = re.fullmatch(r'\[IMG (\S+)\]', line)
        if m:
            flush()
            out.append(f'<figure><img src="{html.escape(m.group(1))}" alt="" loading="lazy"></figure>')
            continue
        m = re.fullmatch(r'\[YT ([\w-]{11})\]', line)
        if m:
            flush()
            if m.group(1) in DEAD_YT:
                continue
            if m.group(1) in NOEMBED_YT:
                out.append(f'<p><a href="https://www.youtube.com/watch?v={m.group(1)}" target="_blank" rel="noopener">在 YouTube 觀看影片</a></p>')
                continue
            out.append(f'<div class="yt-embed" data-yt="{m.group(1)}"><iframe src="https://www.youtube.com/embed/{m.group(1)}?rel=0" '
                       'loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" '
                       'allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"></iframe></div>')
            continue
        m = re.fullmatch(r'\[IFRAME (\S+)\]', line)
        if m:
            flush()
            src = m.group(1)
            if src.startswith('//'):
                src = 'https:' + src
            out.append(f'<div class="yt-embed"><iframe src="{html.escape(src)}" loading="lazy" allowfullscreen></iframe></div>')
            continue
        if line.startswith('## '):
            flush()
            t = line[3:].strip()
            if t:
                out.append(f'<h2>{inline(t)}</h2>' if len(t) < 60 else f'<p class="lead-p">{inline(t)}</p>')
            continue
        if line == '##':
            flush(); continue
        if line.startswith('- '):
            flush()
            if not inlist:
                out.append('<ul>'); inlist = True
            out.append(f'<li>{inline(line[2:])}</li>')
            continue
        if inlist and line:
            out.append('</ul>'); inlist = False
        if not line:
            if inlist:
                out.append('</ul>'); inlist = False
            flush(); continue
        para.append(line)
    flush()
    if inlist:
        out.append('</ul>')
    return '\n'.join(out)


def plain(md, n=90):
    t = re.sub(r'\[(IMG|YT|IFRAME) [^\]]*\]', ' ', md)
    t = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', t)
    t = re.sub(r'[#*\-]+', ' ', t)
    t = re.sub(r'\s+', ' ', t).strip()
    return t[:n] + ('…' if len(t) > n else '')


def first_img(md):
    m = re.search(r'\[IMG (\S+)\]', md)
    if m:
        return m.group(1)
    ids = [i for i in re.findall(r'\[YT ([\w-]{11})\]', md) if i not in DEAD_YT]
    return f'https://i.ytimg.com/vi/{ids[0]}/hqdefault.jpg' if ids else ''


def y(s):
    return json.dumps(s, ensure_ascii=False)


def raw(body):
    return '{% raw %}\n' + body.replace('{% endraw %}', '') + '\n{% endraw %}'


def main():
    posts = json.load(open(os.path.join(S, 'posts.json')))
    pd = os.path.join(ROOT, '_posts')
    shutil.rmtree(pd, ignore_errors=True)
    os.makedirs(pd)
    for p in posts:
        m = re.match(r'/(\d{4})/(\d{2})/(.+)\.html$', p['u'])
        if not m:
            continue
        slug = m.group(3)
        date = p['d'][:10]
        img = first_img(p['md'])
        talk = not any(k in p['t'] for k in ('Karlheinz', 'Cort Lippe', '中提琴作品創作')) and bool(TALK_RE.search(p['t'])) and bool(re.search(r'\[IMG ', p['md']))
        fm = ['---', 'title: ' + y(p['t']), 'date: ' + p['d'][:19].replace('T', ' ') + ' +0800',
              'permalink: ' + p['u'], 'categories: ' + y(p['c']), 'image: ' + y(img),
              'excerpt: ' + y(plain(p['md']))]
        if talk:
            fm.append('poster: true')
        fm.append('---')
        with open(os.path.join(pd, f'{date}-{slug}.html'), 'w') as f:
            f.write('\n'.join(fm) + '\n' + raw(render(p['md'])) + '\n')

    # personal pages: keep the Blogger /p/ addresses
    cw = json.load(open(os.path.join(S, 'cw_pages.json')))
    os.makedirs(os.path.join(ROOT, 'p'), exist_ok=True)
    for u, pg in cw.items():
        name = u.split('/')[-1]
        with open(os.path.join(ROOT, 'p', name), 'w') as f:
            f.write('\n'.join(['---', 'layout: page', 'title: ' + y(pg['title']), 'permalink: ' + u,
                               'section: about', '---']) + '\n' + raw(render(pg['md'])) + '\n')

    # ILAB pages under /ilab/
    il = json.load(open(os.path.join(S, 'ilab_pages.json')))
    os.makedirs(os.path.join(ROOT, 'ilab'), exist_ok=True)
    for u, pg in il.items():
        name = u.split('/')[-1]
        with open(os.path.join(ROOT, 'ilab', name), 'w') as f:
            f.write('\n'.join(['---', 'layout: page', 'title: ' + y(pg['title']), 'permalink: /ilab/' + name,
                               'section: ilab', '---']) + '\n' + raw(render(pg['md'])) + '\n')
    # music works timeline for the 音樂創作 tab
    tl, cur = [], None
    for line in cw['/p/blog-page_7.html']['md'].split('\n'):
        l = line.strip()
        if re.fullmatch(r'\d{4}', l):
            cur = {'year': l, 'works': []}; tl.append(cur); continue
        if cur and l and not l.startswith('- '):
            cur['works'].append(l.rstrip(' *'))
    tl = [t for t in tl if t['works']]
    if tl and tl[0]['year'] != '2026':  # newer than the old blog page
        tl.insert(0, {'year': '2026', 'works': ['《雪境流年》給長笛與電聲（中華民國電腦音樂學會委託創作）', '《微瀾照寂》電聲與互動影像']})
    json.dump(tl, open(os.path.join(ROOT, '_data', 'music_timeline.json'), 'w'),
              ensure_ascii=False, indent=1)
    import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import perf_records
    p_tl = os.path.join(ROOT, '_data', 'music_timeline.json')
    json.dump(perf_records.attach(json.load(open(p_tl)), perf_records.records(cw['/p/blog-page_7138.html']['md'])),
              open(p_tl, 'w'), ensure_ascii=False, indent=1)
    print(len(posts), 'posts,', len(cw), 'pages,', len(il), 'ilab pages')


if __name__ == '__main__':
    main()

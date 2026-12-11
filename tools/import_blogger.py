#!/usr/bin/env python3
"""Convert a Blogger backup (.xml) or a feed JSON dump into Jekyll _posts.
Usage: python3 -I tools/import_blogger.py <backup.xml|posts.json> <site_dir>
Keeps the original Blogger URL path (e.g. /2026/10/ai.html) as permalink."""
import sys, os, re, json, html, hashlib
import xml.etree.ElementTree as ET

A = '{http://www.w3.org/2005/Atom}'
B = '{http://schemas.google.com/blogger/2018}'

def from_xml(path):
    root = ET.parse(path).getroot()
    out = []
    for e in root.iter(A + 'entry'):
        btype = e.findtext(B + 'type')
        kinds = [c.get('term', '') for c in e.findall(A + 'category')]
        is_page = (btype == 'PAGE') or any(k.endswith('kind#page') for k in kinds)
        is_post = (btype == 'POST') or any(k.endswith('kind#post') for k in kinds)
        if not (is_post or is_page):
            continue
        status = e.findtext(B + 'status')
        if status and status != 'LIVE':
            continue
        if e.find('{http://purl.org/atom/app#}control') is not None:  # old-format drafts
            continue
        link = next((l.get('href') for l in e.findall(A + 'link') if l.get('rel') == 'alternate'), None)
        fname = e.findtext(B + 'filename')
        path_ = fname or (re.sub(r'^https?://[^/]+', '', link) if link else None)
        labels = [c.get('term') for c in e.findall(A + 'category')
                  if c.get('scheme') in (None, 'http://www.blogger.com/atom/ns#') and not c.get('term', '').startswith('http')]
        out.append(dict(page=is_page, t=e.findtext(A + 'title') or '', p=e.findtext(A + 'published'),
                        h=e.findtext(A + 'content') or '', c=labels, path=path_,
                        l=('https://cwcheng2009.blogspot.com' + path_) if path_ else link))
    return out

def from_json(path):
    posts = json.load(open(path, encoding='utf-8'))
    for p in posts:
        p['path'] = re.sub(r'^https?://[^/]+', '', p.get('l') or '') or None
    return posts

def first_img(h):
    m = re.search(r'<img[^>]+src="([^"]+)"', h)
    if m: return html.unescape(m.group(1))
    m = re.search(r'youtube\.com/embed/([\w-]{6,})', h)
    if m: return f'https://i.ytimg.com/vi/{m.group(1)}/hqdefault.jpg'
    return ''

def yq(s):
    return json.dumps(s, ensure_ascii=False)

def main(src, site):
    posts = from_xml(src) if src.endswith('.xml') or open(src, 'rb').read(5).startswith(b'<') else from_json(src)
    d = os.path.join(site, '_posts'); os.makedirs(d, exist_ok=True)
    pd = os.path.join(site, 'p'); os.makedirs(pd, exist_ok=True)
    n = 0
    for p in posts:
        if p.get('page'):
            path_ = p.get('path') or ''
            slug = os.path.splitext(os.path.basename(path_))[0] or hashlib.md5(p['t'].encode()).hexdigest()[:8]
            body = (p['h'] or '').replace('http://', 'https://')
            body = re.sub(r'\{[%{]', lambda m: m.group(0)[0] + '{% raw %}{% endraw %}' + m.group(0)[1], body)
            fm = ['---', 'layout: post', 'title: ' + yq(p['t']), 'permalink: ' + yq(path_ or f'/p/{slug}.html'), 'original_url: ' + yq(p.get('l')), '---']
            open(os.path.join(pd, slug + '.html'), 'w', encoding='utf-8').write('\n'.join(fm) + '\n' + body + '\n')
            continue
        date = p['p'][:10]
        path_ = p.get('path') or ''
        slug = os.path.splitext(os.path.basename(path_))[0] if path_ else ''
        if not re.fullmatch(r'[\w-]+', slug or ''):
            slug = hashlib.md5((p['t'] + p['p']).encode()).hexdigest()[:8]
        body = p['h'].replace('http://', 'https://') if p['h'] else ''
        body = re.sub(r'\{[%{]', lambda m: m.group(0)[0] + '{% raw %}{% endraw %}' + m.group(0)[1], body)  # escape Liquid
        cats = [c for c in p.get('c', []) if c and not re.fullmatch(r'\d{4}', c)]
        fm = ['---', 'title: ' + yq(p['t'] or '（無標題）'), 'date: ' + p['p'].replace('T', ' ')[:19] + ' +0800',
              'categories: ' + yq(cats), 'image: ' + yq(first_img(body))]
        if path_:
            fm += ['permalink: ' + yq(path_), 'original_url: ' + yq(p.get('l'))]
        fm.append('---')
        fn = os.path.join(d, f'{date}-{slug}.html')
        k = 2
        while os.path.exists(fn):
            fn = os.path.join(d, f'{date}-{slug}-{k}.html'); k += 1
        open(fn, 'w', encoding='utf-8').write('\n'.join(fm) + '\n' + body + '\n')
        n += 1
    print(f'wrote {n} posts to {d}')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])

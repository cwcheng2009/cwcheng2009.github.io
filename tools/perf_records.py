"""Attach performance records (from /p/blog-page_7138.html) to the music timeline works."""
import json, re, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DATE = re.compile(r'^\s*(\d{4}/\d{1,2}(?:/\d{1,2})?(?:/)?(?:\s*~\s*\d{4}/\d{1,2}/\d{1,2})?)\s*(.*)$')
CJK = r'㐀-鿿'


def records(md):
    out, date = [], None
    for line in md.split('\n'):
        l = line.strip()
        if not l or l.startswith('音樂作品發表'):
            continue
        m = DATE.match(l)
        if m:
            date = m.group(1).rstrip('/').replace(' ', '')
            l = m.group(2).strip()
            if not l:
                continue
        if date and '/' in l:
            out.append({'date': date.replace('/', '.'), 'text': l})
    return out


def key(title):
    m = re.search(r'《([^》]+)》', title)
    if m:
        return m.group(1).strip()
    m = re.match(rf'\s*([{CJK}][{CJK}\s‧・]*?)\s*[（(]', title)
    if m:
        return m.group(1).strip()
    m = re.match(rf'\s*([{CJK}]+)', title)
    return m.group(1) if m else None


def en_key(title):
    m = re.search(r'[（(]\s*([A-Za-z][A-Za-z\' ,.-]{5,}?)\s*[)）]', title)
    return m.group(1).strip().lower() if m else None


def match(k, en, text):
    if k and (f'《{k}》' in text or f'「{k}」' in text or (len(k) >= 3 and re.search(rf'(?<![{CJK}]){re.escape(k)}', text))):
        return True
    return bool(en) and en in text.lower()


def attach(timeline, recs):
    for t in timeline:
        items = []
        for w in t['works']:
            k, en = key(w), en_key(w)
            hits = []
            for r in recs:
                if match(k, en, r['text']):
                    parts = [p.strip() for p in r['text'].split(' / ')] if ' / ' in r['text'] else [p.strip() for p in r['text'].split('/')]
                    hits.append({'date': r['date'], 'event': parts[0], 'venue': parts[-2] if len(parts) >= 3 else ''})
            items.append({'title': w, 'perf': hits})
        t['items'] = items
    return timeline


if __name__ == '__main__':
    cw = json.load(open(os.path.join(ROOT, 'tools', 'scrape', 'cw_pages.json')))
    recs = records(cw['/p/blog-page_7138.html']['md'])
    p = os.path.join(ROOT, '_data', 'music_timeline.json')
    tl = attach(json.load(open(p)), recs)
    json.dump(tl, open(p, 'w'), ensure_ascii=False, indent=1)
    n = sum(1 for t in tl for i in t['items'] if i['perf'])
    print(len(recs), 'records;', n, 'works with records;', sum(len(i['perf']) for t in tl for i in t['items']), 'links')

#!/usr/bin/env python3
"""Render tools/scrape/music_works.json (from cw-cheng.blogspot.com/p/music.html) into p/music.html."""
import json, re, html, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
W = json.load(open(ROOT / "tools/scrape/music_works.json"))

# Chinese titles not written in the source page, taken from the 展演紀錄 / 創作年表 pages
ZH = {
    "The Whisper of Dust and Sand": "塵沙的呢喃", "Lotus in the Rain": "雨荷",
    "Collage of Time and Space": "時間與空間的拼貼畫", "Dream Walker": "夢行者",
    "Autumn Thoughts": "秋思",
    "Sailing towards the Sea": "航向海洋", "A Legend in the Mountains": "山中傳說",
    "Southern Mountain Lakes": "南山池", "At the End of Spring": "春盡時分",
    "I Hear the Wind Talking with the Trees": "我聽見風在跟樹說話",
    "Morning at the Window": "窗上的早晨", "Village Sound": "鄉音", "Soliloquy": "獨白",
    "Time Slays": "時間殺戮", "Notes on Rain": "雨之散記",
    "Soundscape in Meditation": "冥想中的音景", "Sound from one Hand": "隻手之聲 II", "Toward the Dawn": "朝向黎明",
}
esc = html.escape

def split_title(t, notes=""):
    t = t.replace("Meditaion", "Meditation")
    zh = None
    m = re.search(r"《([^》]+)》", t)
    if m:
        zh = m.group(1); t = (t[:m.start()] + t[m.end():]).strip()
    m = re.match(r"^(.*?)\s*[\(（](.*)[\)）]\s*$", t)
    en, inst = (m.group(1), m.group(2)) if m else (t, "")
    en = re.sub(r"\s*-\s*(Real-time.*|electroacoustic music|Quartet.*)$", "", en, flags=re.I).strip(" -")
    if en in ZH:
        zh = ZH[en]
    elif not zh:
        m = re.search(r"《([^》]+)》", notes)
        zh = m.group(1) if m else None
    inst = re.sub(r"\)\s*\(", "；", inst)
    return zh, en, inst

def meta_zh(s):
    s = s.strip()
    s = re.sub(r"^Finished Date:\s*", "完成　", s)
    s = re.sub(r"^Date:\s*finished (on|in)\s*", "完成　", s)
    s = re.sub(r"^Date:\s*", "完成　", s)
    s = re.sub(r"^Duration:\s*", "長度　", s)
    s = re.sub(r"ca\.?\s*", "約 ", s)
    s = re.sub(r"(\d+)\s*min\.?", r"\1 分", s).replace(" sec", " 秒").replace("sec.", "秒")
    return s

def media(m):
    if "yt" in m:
        return (f'<div class="yt-embed"><iframe src="https://www.youtube.com/embed/{m["yt"]}?rel=0" loading="lazy" '
                'title="YouTube" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div>')
    if "sc" in m:
        return ('<div class="sc-embed"><iframe loading="lazy" title="SoundCloud" allow="autoplay" '
                f'src="https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/{m["sc"]}'
                '&color=%2300e5ff&auto_play=false&hide_related=true&show_comments=false&show_user=false&show_reposts=false&visual=false"></iframe></div>')
    return ""

years = []
cards = []
for i, w in enumerate(W):
    w["en"] = [e for e in w["en"] if e.strip().rstrip(":：") not in ("Program Note", "Excerpt download", "Program Notes")]
    w["zh"] = [e for e in w["zh"] if e.strip().rstrip(":：") not in ("樂曲解說", "曲目解說")]
    zh, en, inst = split_title(w["title"], " ".join(w["zh"]))
    anchor = ""
    if w["year"] not in years:
        years.append(w["year"]); anchor = f' id="y{w["year"]}"'
    kinds = "".join(sorted({"yt" if "yt" in m else "sc" for m in w["media"] if "yt" in m or "sc" in m}))
    badge = {"yt": "影片", "sc": "錄音", "scyt": "錄音・影片"}.get(kinds, "樂曲解說")
    out = [f'<article class="mw"{anchor}>',
           f'<div class="mw-head"><span class="mono mw-year">{w["year"]}</span><span class="mono mw-badge">{badge}</span></div>',
           f'<h2>{"《"+esc(zh)+"》" if zh else ""}<span class="mw-en">{esc(en)}</span></h2>']
    if inst: out.append(f'<p class="mw-inst">{esc(inst)}</p>')
    if w["meta"]: out.append('<p class="mono mw-meta">' + "　・　".join(esc(meta_zh(x)) for x in w["meta"]) + "</p>")
    out += [media(m) for m in w["media"]]
    if w["zh"]:
        out += [f"<p>{esc(p)}</p>" for p in w["zh"]]
        if w.get("zh_translated"):
            out.append('<p class="mono mw-tr">中文解說譯自英文版</p>')
        if w["en"]:
            out.append('<details class="mw-enote"><summary class="mono">English program note</summary>' +
                       "".join(f"<p>{esc(p)}</p>" for p in w["en"]) + "</details>")
    elif w["en"]:
        out.append('<div class="mw-only-en" lang="en">' + "".join(f"<p>{esc(p)}</p>" for p in w["en"]) + "</div>")
    out.append("</article>")
    cards.append("\n".join(out))

n_rec = sum(1 for w in W if w["media"])
page = f"""---
layout: page
title: "作品錄音錄影"
permalink: /music/
section: music
---
{{% raw %}}
<p class="mw-lead">鄭建文 {W[-1]['year']}–{W[0]['year']} 的音樂與聲音藝術作品，共 {len(W)} 首，其中 {n_rec} 首附錄音或演出影片。包含電子音樂、互動電腦音樂、器樂與影音作品；每首附樂曲解說。</p>
<nav class="mw-years mono">{''.join(f'<a href="#y{y}">{y}</a>' for y in years)}</nav>
{chr(10).join(cards)}
{{% endraw %}}
"""
(ROOT / "p/music.html").write_text(page)
print(len(W), "works,", n_rec, "with media")

import re,json,html
h=open('music.html').read()
t=re.sub(r'<br\s*/?>','\n',h);t=re.sub(r'</(p|div|h\d|li)>','\n',t)
t=re.sub(r'<iframe[^>]*src="([^"]+)"[^>]*>.*?</iframe>',lambda m:'\n[IFRAME '+html.unescape(m.group(1))+']\n',t,flags=re.S)
t=re.sub(r'<img[^>]*src="([^"]+)"[^>]*>',lambda m:'\n[IMG '+m.group(1)+']\n',t)
t=html.unescape(re.sub(r'<[^>]+>','',t)).replace('\xa0',' ')
L=[l.strip() for l in t.split('\n') if l.strip()]
cjk=lambda s:len(re.findall(r'[一-鿿]',s))
works=[];year=None;cur=None
def is_title(i):
    l=L[i]
    if re.match(r'^(\d{4})$',l) or l.startswith(('[','(','Program','Finished','Duration','Instrument','Premiere','Performed','Commission','Date')): return False
    if cjk(l)>len(l)*0.3 or len(l)>140: return False
    if l[0].islower() or re.search(r"[,!;'’.:]$",l.rstrip()): return False
    j=i+1
    while j<len(L) and L[j].startswith('('): j+=1
    return j<len(L) and L[j].startswith(('[IFRAME','Finished Date','Duration','Date'))
for i,l in enumerate(L):
    m=re.match(r'^((19|20)\d{2})$',l)
    if m: year=m.group(1); continue
    if is_title(i):
        cur={'year':year,'title':l,'media':[],'meta':[],'en':[],'zh':[]}; works.append(cur); continue
    if cur is None: continue
    if l.startswith('(') and not cur['media'] and not cur['meta'] and not cur['en'] and not cur['zh']:
        cur['title']+=' '+l; continue
    if l.startswith('[IFRAME'):
        u=l[8:-1]; u='https:'+u if u.startswith('//') else u
        yt=re.search(r'youtube\.com/embed/([\w-]{11})',u); sc=re.search(r'tracks/(\d+)',u)
        cur['media'].append({'yt':yt.group(1)} if yt else {'sc':sc.group(1)} if sc else {'src':u}); continue
    if l.startswith('[IMG'): continue
    if re.match(r'^(Finished Date|Duration|Instrumentation|Premiere|Performed|Commission|Date)',l): cur['meta'].append(l); continue
    if re.match(r'^Program Notes\s*[:：]?\s*$',l): continue
    l=re.sub(r'^Program Notes\s*[:：]\s*','',l)
    (cur['zh'] if cjk(l)>len(l)*0.2 else cur['en']).append(l)
json.dump(works,open('works.json','w'),ensure_ascii=False,indent=1)
print(len(works))
for w in works: print(w['year'],'|',w['title'][:70],'|',len(w['media']),'|',len(' '.join(w['zh'])),len(' '.join(w['en'])))

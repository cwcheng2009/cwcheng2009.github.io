import { engine } from './audio.js?v=20261224b';

// 3D hero only where the stage exists
const stage = document.getElementById('stage');
const pname = document.querySelector('.pname');
if (pname) import('./name.js?v=20261224b').then(m => m.mountName(pname)).catch(e => console.error('name', e));
if (stage) import('./hero.js?v=20261224b').then(m => m.mountHero(stage)).catch(e => { console.error('hero', e); const b = document.getElementById('boot'); if (b) b.classList.add('done'); });

// sound toggles (hero button + dock) stay in sync
const heroBtn = document.getElementById('soundToggle'), dockBtn = document.getElementById('dockSound');
const syncSound = () => {
  if (heroBtn) { heroBtn.textContent = engine.playing ? '■ 關閉聲音' : '▶ 啟動聲音'; heroBtn.classList.toggle('on', engine.playing); }
  if (dockBtn) dockBtn.classList.toggle('on', engine.playing);
};
engine.on(e => e.type === 'state' && syncSound());
[heroBtn, dockBtn].forEach(b => b && b.addEventListener('click', () => engine.toggle()));

// posts: year filter, title search, load more
const cards = [...document.querySelectorAll('.card')], more = document.getElementById('more'), q = document.getElementById('q'), filters = document.getElementById('filters');
if (cards.length && more && q && filters) {
  let year = 'all', limit = 24;
  const apply = () => {
    const s = q.value.trim().toLowerCase(); let shown = 0, match = 0;
    cards.forEach(c => {
      const ok = (year === 'all' || c.dataset.year === year) && (!s || c.dataset.title.toLowerCase().includes(s));
      if (ok) { match++; c.hidden = shown >= limit; if (!c.hidden) shown++; } else c.hidden = true;
    });
    more.hidden = match <= limit;
  };
  filters.addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return;
    filters.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); year = b.dataset.year; limit = 24; apply(); });
  q.addEventListener('input', () => { limit = 24; apply(); });
  more.addEventListener('click', () => { limit += 24; apply(); });
  apply();
}

// reveal on scroll
const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.08 });
document.querySelectorAll('.card, .work, .service, .module').forEach(el => io.observe(el));

// research modules: hover fans the rack open; click pulls the block out onto a stage (dimmed page, big block left, details right)
const mods = [...document.querySelectorAll('.module')];
const fan = i => mods.forEach((x, j) => {
  const d = j - i; x.style.setProperty('--shift', i < 0 || d === 0 ? '0px' : `${Math.sign(d) * (46 - Math.min(2, Math.abs(d) - 1) * 12)}px`);
});
mods.forEach((m, i) => { m.addEventListener('pointerenter', () => fan(i)); m.addEventListener('focus', () => fan(i)); });
document.querySelector('.rack')?.addEventListener('pointerleave', () => fan(-1));

const labStage = document.createElement('div');
labStage.className = 'lab-stage'; labStage.hidden = true; labStage.setAttribute('role', 'dialog'); labStage.setAttribute('aria-modal', 'true');
labStage.innerHTML = '<button class="stage-x" type="button" aria-label="關閉">×</button><div class="stage-art"></div><div class="stage-info"></div>';
document.body.append(labStage);
let current = null, home = null;
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
function openStage(m) {
  const i = mods.indexOf(m), d = document.getElementById(m.getAttribute('aria-controls'));
  mods.forEach(x => x.setAttribute('aria-selected', 'false')); m.setAttribute('aria-selected', 'true');
  const from = m.getBoundingClientRect();
  const art = labStage.querySelector('.stage-art'), info = labStage.querySelector('.stage-info');
  const big = m.cloneNode(true); big.removeAttribute('id'); big.className = 'module in stage-block'; big.tabIndex = -1; big.setAttribute('aria-hidden', 'true');
  art.replaceChildren(big);
  home = document.createComment('drawer'); d.before(home); info.replaceChildren(d); d.hidden = false;
  labStage.style.setProperty('--c', getComputedStyle(m).getPropertyValue('--c'));
  labStage.hidden = false; document.documentElement.classList.add('stage-open'); current = m;
  if (!reduce) {
    const to = big.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2), sc = from.width / to.width;
    big.animate([{ transform: `translate(${dx}px,${dy}px) scale(${sc}) rotateY(34deg)` }, { transform: 'translate(0,-30px) scale(1.04) rotateY(-14deg)', offset: .65 }, { transform: 'none' }],
      { duration: 750, easing: 'cubic-bezier(.2,.8,.2,1)' });
    info.animate([{ opacity: 0, transform: 'translateX(40px)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 280, easing: 'ease-out', fill: 'backwards' });
  }
  labStage.querySelector('.stage-x').focus({ preventScroll: true });
  engine.ui('open', i);
}
function closeStage() {
  if (!current) return;
  const d = labStage.querySelector('.drawer'); if (d && home) { d.hidden = true; home.replaceWith(d); }
  labStage.hidden = true; document.documentElement.classList.remove('stage-open');
  dispatchEvent(new CustomEvent('sonic:tint', { detail: null }));
  current.setAttribute('aria-selected', 'false'); engine.ui('close', mods.indexOf(current)); current.focus({ preventScroll: true }); current = null;
}
mods.forEach(m => m.addEventListener('click', () => openStage(m)));
labStage.querySelector('.stage-x').addEventListener('click', closeStage);
labStage.addEventListener('click', e => { if (e.target === labStage) closeStage(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && current) closeStage(); });
// hover sound (only when the visitor has turned sound on)
let lastHover = 0;
mods.forEach((m, i) => m.addEventListener('pointerenter', () => {
  const now = performance.now(); if (now - lastHover < 70 || m.getAttribute('aria-selected') === 'true') return;
  lastHover = now; engine.ui('hover', i);
}));
// works and prototypes: a lighter touch than the rack, so a long grid does not get noisy
document.querySelectorAll('.work').forEach((w, i) => {
  w.addEventListener('pointerenter', () => { const now = performance.now(); if (now - lastHover < 70) return; lastHover = now; engine.ui('tick', i); });
  w.addEventListener('click', () => engine.ui('play', i));
});

// works: video modal
const modal = document.getElementById('modal');
if (modal) {
  const body = modal.querySelector('.modal-body'), close = () => { modal.hidden = true; body.innerHTML = ''; };
  modal.querySelector('.modal-x').addEventListener('click', close);
  modal.addEventListener('click', e => { if (e.target === modal) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) close(); });
  document.querySelectorAll('.work').forEach(w => w.addEventListener('click', () => {
    const ids = (w.dataset.yt || '').split(',').filter(Boolean), title = w.dataset.title || '';
    const h = document.createElement('h3'); h.textContent = title;
    body.innerHTML = ''; body.append(h);
    if (w.dataset.desc) { const p = document.createElement('p'); p.className = 'modal-desc'; p.textContent = w.dataset.desc; body.append(p); }
    (w.dataset.img || '').split('|').filter(u => /^(https:\/\/|\/|assets\/)/.test(u)).forEach(u => { const im = document.createElement('img'); im.src = u; im.alt = title; im.className = 'modal-img'; im.loading = 'lazy'; body.append(im); });
    ids.forEach(id => {
      if (!/^[\w-]{6,20}$/.test(id)) return;
      const f = document.createElement('iframe');
      // YouTube refuses to play (error 153, "video player configuration error") when the embed gets no Referer: send the origin explicitly
      const org = /^https?:$/.test(location.protocol) && location.origin !== 'null' ? `&origin=${encodeURIComponent(location.origin)}` : '';
      f.src = `https://www.youtube.com/embed/${id}?rel=0&playsinline=1${org}`; f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.loading = 'lazy';
      const a = document.createElement('a'); a.href = `https://www.youtube.com/watch?v=${id}`; a.className = 'mono yt-link'; a.textContent = '在 YouTube 開啟 ↗'; a.target = '_blank'; a.rel = 'noopener';
      body.append(f, a);
    });
    if (w.dataset.link) { const a = document.createElement('a'); a.href = w.dataset.link; a.className = 'btn'; a.textContent = w.dataset.linklabel || '線上體驗作品 ↗'; a.target = '_blank'; a.rel = 'noopener'; body.append(a); }
    if (engine.playing) engine.stop();
    modal.hidden = false; modal.querySelector('.modal-x').focus();
  }));
}

// tint the 3D sculpture with the open module's colour
document.querySelectorAll('.module').forEach(m => m.addEventListener('click', () => {
  const open = m.getAttribute('aria-selected') === 'true';
  dispatchEvent(new CustomEvent('sonic:tint', { detail: open ? getComputedStyle(m).getPropertyValue('--c').trim() : null }));
}));

// holographic tilt on cards
if (matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) {
  document.querySelectorAll('.work, .service, .card').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--rx', (-y * 8).toFixed(2) + 'deg'); el.style.setProperty('--ry', (x * 10).toFixed(2) + 'deg');
      el.style.setProperty('--gx', ((x + 0.5) * 100).toFixed(1) + '%'); el.style.setProperty('--gy', ((y + 0.5) * 100).toFixed(1) + '%');
      el.classList.add('tilt');
    });
    el.addEventListener('pointerleave', () => { el.classList.remove('tilt'); el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); });
  });
}

// works tabs: 互動設計 / 音樂創作
document.querySelectorAll('.work-tabs .wt').forEach(b => b.addEventListener('click', () => {
  const tab = b.dataset.tab;
  document.querySelectorAll('.work-tabs .wt').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
  document.querySelectorAll('.work-pane').forEach(p => { p.hidden = p.dataset.pane !== tab; });
  document.querySelectorAll(`.work-pane[data-pane="${tab}"] .work`).forEach(w => w.classList.add('in', 'visible', 'shown'));
}));
if (location.hash === '#music') { document.querySelector('.work-tabs .wt[data-tab="music"]')?.click(); setTimeout(() => document.querySelector('.work-tabs')?.scrollIntoView(), 400); }

// marquee: the keyword passing the centre lights up
{
  const mks = [...document.querySelectorAll('.marquee .mk')];
  if (mks.length) {
    let vis = true;
    new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(document.querySelector('.marquee'));
    const tick = () => {
      if (vis) {
        const cx = innerWidth / 2, span = innerWidth * 0.12;
        for (const el of mks) {
          const r = el.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - cx);
          const g = Math.max(0, 1 - d / Math.max(span, r.width * 0.55));
          el.style.setProperty('--g', (g * g * (3 - 2 * g)).toFixed(3));
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

// research modules: tilt toward the pointer and move the highlight, so each block reads as a solid object
if (matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches) {
  document.querySelectorAll('.module').forEach(m => {
    m.addEventListener('pointermove', e => {
      const r = m.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      m.style.setProperty('--tx', ((x - .5) * 22).toFixed(1) + 'deg');
      m.style.setProperty('--ty', ((.5 - y) * 16).toFixed(1) + 'deg');
      m.style.setProperty('--mx', (x * 100).toFixed(0) + '%'); m.style.setProperty('--my', (y * 100).toFixed(0) + '%');
    });
    m.addEventListener('pointerleave', () => ['--tx', '--ty', '--mx', '--my'].forEach(p => m.style.removeProperty(p)));
  });
}

// glass shelf: a mirrored copy of the rack under it that follows every move of the real blocks
const realRack = document.querySelector('.lab .rack');
if (realRack && matchMedia('(min-width:761px)').matches) {
  const wrap = document.createElement('div'); wrap.className = 'rack-reflect'; wrap.setAttribute('aria-hidden', 'true'); wrap.inert = true;
  const copy = realRack.cloneNode(true); copy.removeAttribute('role'); copy.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
  wrap.append(copy); realRack.after(wrap);
  // a visible glass plate the blocks stand on
  const shelf = document.createElement('div'); shelf.className = 'shelf'; realRack.before(shelf); shelf.append(realRack, wrap);
  const plate = document.createElement('div'); plate.className = 'glass-plate'; plate.setAttribute('aria-hidden', 'true'); shelf.append(plate);
  const place = () => {
    plate.style.top = (realRack.offsetHeight - 58 - 110) + 'px';
    // keep the reflection inside the plate: cut it at the plate's front edge (the wrapper is flipped, so cut from its local top)
    requestAnimationFrame(() => {
      const keep = plate.getBoundingClientRect().bottom - wrap.getBoundingClientRect().top;
      wrap.style.clipPath = `inset(${Math.max(0, wrap.offsetHeight - keep)}px 0 0 0)`;
    });
  };
  place(); addEventListener('resize', place); addEventListener('load', place);
  const src = [...realRack.querySelectorAll('.module')], dst = [...copy.querySelectorAll('.module')];
  let until = 0, raf = 0;
  const sync = () => {
    src.forEach((m, i) => { const cs = getComputedStyle(m), d = dst[i];
      d.style.transform = cs.transform; d.style.filter = cs.filter; d.style.opacity = cs.opacity; d.style.boxShadow = cs.boxShadow; d.style.background = cs.background; d.style.paddingRight = cs.paddingRight; });
    raf = performance.now() < until ? requestAnimationFrame(sync) : 0;
  };
  const kick = () => { until = performance.now() + 900; if (!raf) raf = requestAnimationFrame(sync); };
  ['pointerover', 'pointerout', 'pointermove', 'click', 'focusin'].forEach(t => realRack.addEventListener(t, kick));
  addEventListener('keyup', kick); kick();
  new IntersectionObserver(es => es.forEach(e => e.isIntersecting && kick())).observe(realRack);
}

// talks and posters: open the poster right away in a lightbox (with a link to the full post when there is one)
const pmodal = document.getElementById('modal');
if (pmodal) document.querySelectorAll('.talk-open').forEach(el => el.addEventListener('click', e => {
  const src = el.dataset.img; if (!src || !/^(https:\/\/|\/)/.test(src)) return;
  e.preventDefault();
  const body = pmodal.querySelector('.modal-body'); body.innerHTML = '';
  const h = document.createElement('h3'); h.textContent = el.dataset.title || ''; body.append(h);
  if (el.dataset.meta) { const m = document.createElement('p'); m.className = 'modal-desc mono'; m.textContent = el.dataset.meta; body.append(m); }
  const im = document.createElement('img'); im.src = src; im.alt = (el.dataset.title || '') + ' 海報'; im.className = 'modal-img poster-full'; body.append(im);
  if (el.dataset.link) { const a = document.createElement('a'); a.href = el.dataset.link; a.className = 'btn'; a.textContent = el.dataset.linklabel || '閱讀完整活動說明 →'; if (/^https:/.test(el.dataset.link) && !el.dataset.same) { a.target = '_blank'; a.rel = 'noopener'; } body.append(a); }
  pmodal.hidden = false; pmodal.querySelector('.modal-x').focus();
}));

// nav: 更多 menu (click/tap toggles, Esc or outside click closes)
const navMore = document.querySelector('.nav-more');
if (navMore) {
  const btn = navMore.querySelector('.more-btn');
  const set = o => { navMore.classList.toggle('open', o); btn.setAttribute('aria-expanded', o); };
  btn.addEventListener('click', e => { e.stopPropagation(); set(!navMore.classList.contains('open')); });
  document.addEventListener('click', e => { if (!navMore.contains(e.target)) set(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  navMore.querySelectorAll('.more-menu a').forEach(a => a.addEventListener('click', () => set(false)));
}

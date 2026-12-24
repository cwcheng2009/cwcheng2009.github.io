// Hero name drawn as glowing particles. The real text stays in the DOM (for search engines, screen readers,
// and as the fallback); particles sample each glyph where the browser laid it out, scatter from the pointer,
// and jolt on every note the sound engine plays.
import { engine } from './audio.js?v=20261224b';

export async function mountName(h1) {
  if (!h1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const span = h1.querySelector('.pname-text'); if (!span) return;
  const cs = getComputedStyle(span);
  try { await document.fonts.load(`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, span.textContent); } catch (_) {}
  const cv = document.createElement('canvas'); cv.className = 'pname-cv'; cv.setAttribute('aria-hidden', 'true'); h1.appendChild(cv);
  const ctx = cv.getContext('2d'); const PAD = 60;
  let W = 0, H = 0, P = [], visible = true, raf = 0, kick = 0;
  const m = { x: -1e4, y: -1e4 };

  function build() {
    const box = h1.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    W = Math.ceil(box.width + PAD * 2); H = Math.ceil(box.height + PAD * 2);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // render the glyphs offscreen at their laid-out positions
    const off = document.createElement('canvas'); off.width = W; off.height = H; const g = off.getContext('2d');
    const s = getComputedStyle(span); g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; g.fillStyle = '#fff'; g.textBaseline = 'middle';
    const node = span.firstChild, r = document.createRange();
    for (let i = 0; i < node.length; i++) {
      r.setStart(node, i); r.setEnd(node, i + 1); const rc = r.getBoundingClientRect(); if (!rc.width) continue;
      g.fillText(node.data[i], rc.left - box.left + PAD, rc.top - box.top + rc.height / 2 + PAD);
    }
    const d = g.getImageData(0, 0, W, H).data, step = 3, old = P; P = [];
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) if (d[(y * W + x) * 4 + 3] > 120) {
      const o = old[P.length];
      P.push({ tx: x + Math.random() * step, ty: y + Math.random() * step, x: o ? o.x : Math.random() * W, y: o ? o.y : H / 2 + (Math.random() - .5) * H * 2, vx: 0, vy: 0, h: Math.random(), s: 1.6 + Math.random() * 1.4 });
    }
    h1.classList.add('pname-on');
  }

  function frame(t) {
    raf = 0; if (!visible) return;
    ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
    const R = 90, R2 = R * R; kick *= 0.9;
    for (const p of P) {
      const dx = p.x - m.x, dy = p.y - m.y, d2 = dx * dx + dy * dy;
      if (d2 < R2) { const k = (R2 - d2) / R2 * 5, d = Math.sqrt(d2) + 0.01; p.vx += dx / d * k; p.vy += dy / d * k; }
      if (kick > 0.02) { p.vx += (Math.random() - .5) * kick * 6; p.vy += (Math.random() - .5) * kick * 6; }
      p.vx += (p.tx - p.x) * 0.04; p.vy += (p.ty - p.y) * 0.04; p.vx *= 0.85; p.vy *= 0.85; p.x += p.vx; p.y += p.vy;
      const tw = 0.6 + 0.4 * Math.sin(t * 0.0025 + p.h * 25), hue = (p.ty - PAD) / (H - PAD * 2), sp = Math.min(1, Math.hypot(p.vx, p.vy) / 6);
      const rr = 90 + 165 * Math.max(hue, sp) | 0, gg = 235 - 120 * Math.max(hue, sp) | 0;
      ctx.fillStyle = `rgba(${rr},${gg},255,${0.95 * tw})`; ctx.fillRect(p.x, p.y, p.s, p.s);
    }
    raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };

  build(); start();
  // rebuild only when the width changes: the phone address bar sliding in and out changes the height alone
  let rt, bw = innerWidth; addEventListener('resize', () => { if (innerWidth === bw) return; bw = innerWidth; clearTimeout(rt); rt = setTimeout(build, 150); });
  // listen on window: the hero copy sits above the 3D canvas and lets clicks through elsewhere
  const at = e => { const b = cv.getBoundingClientRect(); m.x = e.clientX - b.left; m.y = e.clientY - b.top; };
  addEventListener('pointermove', at, { passive: true });
  addEventListener('pointerdown', at, { passive: true }); // a finger tap scatters the name too
  const away = e => { if (!e || e.pointerType !== 'mouse') m.x = m.y = -1e4; };
  addEventListener('pointerup', away); addEventListener('pointercancel', away);
  document.addEventListener('pointerleave', () => { m.x = m.y = -1e4; });
  new IntersectionObserver(es => { visible = es[0].isIntersecting; start(); }).observe(h1);
  engine.on(e => { if (e.type === 'note') kick = Math.min(1.5, kick + 0.6); });
}

// Fixed full-page particle sound field (three.js). ~32k particles morph between formations as you scroll:
// sphere + wave field -> Blender liquid sculpture -> Blender knot -> Blender ink-drop crown -> Blender flying crane.
// Audio-reactive; click the field to send a shockwave and play a note.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/+esm';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js/+esm';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/RenderPass.js/+esm';
import { UnrealBloomPass } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js/+esm';
import { engine } from './audio.js?v=20261224b';

const NS = 12000, NF = 20000, N = NS + NF; // sculpt group, field group
const PENTA = [0, 3, 5, 7, 10];
const SHOTS = { top: 2.6, works: -3.4, lab: 3.6, commission: -3.2, talks: 3.6, posts: -3.4 }; // horizontal offset per section
const FORM = { top: 0, works: 1, lab: 2, commission: 3, talks: 4, posts: 4 }; // which formation each section shows

async function loadSculptures(url) {
  try {
    let buf;
    if (window.SONIC_FORM) { const b = atob(window.SONIC_FORM), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); buf = u.buffer; }
    else buf = await (await fetch(url)).arrayBuffer();
    const f = new Float32Array(buf); if (f.length < NS * 6) throw new Error('short');
    return [0, 1, 2, 3].map(k => f.length >= NS * 3 * (k + 1) ? f.subarray(NS * 3 * k, NS * 3 * (k + 1)) : null);
  } catch (e) { console.warn('formations fallback', e); return null; }
}

function buildFormations(sculpt) {
  const F = [0, 1, 2, 3, 4].map(() => new Float32Array(N * 3));
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const side = Math.ceil(Math.sqrt(NF));
  for (let i = 0; i < N; i++) {
    const o = i * 3, u = rnd(), v = rnd(), th = u * Math.PI * 2, ph = Math.acos(2 * v - 1);
    const sx = Math.sin(ph) * Math.cos(th), sy = Math.cos(ph), sz = Math.sin(ph) * Math.sin(th);
    if (i < NS) {
      // F0: sound sphere floating above the field
      const r = 1.3 + 0.08 * Math.sin(ph * 9) * Math.sin(th * 7);
      F[0].set([sx * r, sy * r + 1.0, sz * r], o);
      // F1/F2: Blender sculptures (fallback: shells)
      if (sculpt) { F[1].set([sculpt[0][o], sculpt[0][o + 1] + 0.3, sculpt[0][o + 2]], o); F[2].set([sculpt[1][o] * 1.1, sculpt[1][o + 1] * 1.1 + 0.3, sculpt[1][o + 2] * 1.1], o); }
      else { F[1].set([sx * 1.7, sy * 1.7, sz * 1.7], o); F[2].set([sx * 2.2, sy * 0.6, sz * 2.2], o); }
      // F3: Blender ink-drop crown splash (水墨) / F4: Blender flying crane (雪泥鶴跡), turned so the wings span the screen
      if (sculpt && sculpt[2]) { const c = sculpt[2]; F[3].set([c[o] * 0.8, c[o + 1] * 0.9 + 0.2, c[o + 2] * 0.8], o); }
      else { const t = i / NS, a = t * Math.PI * 10 + (i % 2) * Math.PI; F[3].set([(t - 0.5) * 11, Math.sin(a) * 1.1 + 0.6, Math.cos(a) * 1.1], o); }
      if (sculpt && sculpt[3]) {
        const c = sculpt[3], ca = Math.cos(-0.8), sa = Math.sin(-0.8), x = c[o] * 1.25, z = c[o + 2] * 1.25;
        F[4].set([x * ca + z * sa, c[o + 1] * 1.25 + 0.7 + x * 0.12, -x * sa + z * ca], o);
      } else { const gr = Math.pow(rnd(), 2) * 2.2, ga = rnd() * Math.PI * 2; F[4].set([Math.cos(ga) * gr, 0, Math.sin(ga) * gr], o); }
    } else {
      const j = i - NS, gx = (j % side) / side - 0.5, gz = Math.floor(j / side) / side - 0.5;
      const x = gx * 18, z = gz * 18, rr = Math.hypot(x, z);
      // F0: wave field
      F[0].set([x, -1.3 + 0.45 * Math.sin(rr * 2.2) * Math.exp(-rr * 0.13) + 0.2 * Math.sin(x * 1.3 + z * 0.4) * Math.exp(-Math.abs(z) * 0.12), z], o);
      // F1: orbit disc around the sculpture
      const da = rnd() * Math.PI * 2, dr = 2.6 + Math.pow(rnd(), 1.5) * 3.2;
      F[1].set([Math.cos(da) * dr, (rnd() - .5) * 0.12 + Math.sin(da * 3) * 0.15, Math.sin(da) * dr], o);
      // F2: tilted calmer field
      F[2].set([x * 0.9, -1.6 + 0.2 * Math.sin(rr * 1.4), z * 0.9], o);
      // F3: ink ripples spreading on still water
      const ra = rnd() * Math.PI * 2, rr2 = 3.6 + Math.pow(rnd(), 0.7) * 6.5;
      F[3].set([Math.cos(ra) * rr2, -1.05 + 0.12 * Math.sin(rr2 * 3.2) * Math.exp(-(rr2 - 3.6) * 0.18), Math.sin(ra) * rr2], o);
      // F4: drifting snow in a deep volume, with a faint snowfield below (雪泥)
      if (j % 3) F[4].set([(rnd() - .5) * 22, -1.5 + Math.pow(rnd(), 1.4) * 7.5, (rnd() - .5) * 16 - 2], o);
      else F[4].set([x * 1.1, -1.9 + 0.08 * Math.sin(x * 0.9) * Math.cos(z * 0.7), z * 1.1], o);
    }
  }
  return F;
}

const VERT = `
attribute vec3 f0; attribute vec3 f1; attribute vec3 f2; attribute vec3 f3; attribute vec3 f4;
attribute float aRand; attribute float aGroup;
uniform float uMorph, uTime, uBass, uHigh, uSize, uPR, uTintAmt; uniform vec3 uMouse, uTint; uniform vec4 uShock;
varying vec3 vCol; varying float vA;
vec3 pick(float i){ if(i<0.5) return f0; if(i<1.5) return f1; if(i<2.5) return f2; if(i<3.5) return f3; return f4; }
void main(){
  float m = clamp(uMorph, 0.0, 4.0), i0 = floor(m), fr = m - i0;
  float e = smoothstep(0.0, 1.0, clamp((fr - aRand*0.25) / 0.75, 0.0, 1.0));
  vec3 p = mix(pick(i0), pick(min(i0+1.0, 4.0)), e);
  float swirl = sin(e*3.14159) * (0.6 + aRand);           // particles arc out while travelling
  p.xz += vec2(cos(aRand*40.0), sin(aRand*40.0)) * swirl * 0.8;
  if (aGroup > 0.5) {
    float r = length(p.xz);
    p.y += sin(r*2.2 - uTime*1.6) * 0.1 * (1.0 + uBass*3.0) * exp(-r*0.12);
    float dm = distance(p.xz, uMouse.xz); p.y += 0.55 * exp(-dm*dm*0.9);
  } else {
    p = p * (1.0 + uBass * 0.2 * (0.4 + aRand)) + 0.03 * uHigh * vec3(sin(uTime*7.0+aRand*50.0), cos(uTime*6.0+aRand*31.0), sin(uTime*5.0+aRand*17.0));
  }
  float st = uTime - uShock.w, ring = st * 4.5;
  float dr = distance(p.xz, uShock.xz) - ring; float k = exp(-dr*dr*3.0) * exp(-max(st,0.0) * 1.1) * step(0.0, st);
  p.y += k * 0.9;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float h = clamp((p.y + 1.8) / 4.0, 0.0, 1.0);
  vec3 c = mix(vec3(0.05, 0.45, 1.0), vec3(1.0, 0.22, 0.78), h);
  c = mix(c, vec3(0.75, 1.0, 1.0), k * 0.8 + uHigh * 0.2 * aRand);
  vCol = mix(c, uTint, uTintAmt * 0.75);
  vA = 0.55 + 0.45 * aRand + k;
  gl_PointSize = uSize * (0.55 + aRand * 0.9) * (1.0 + k * 1.5 + uBass * 0.4) * uPR / -mv.z;
}`;
const FRAG = `
varying vec3 vCol; varying float vA;
void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;
  float a = 1.0 - smoothstep(0.0, 0.5, r); gl_FragColor = vec4(vCol * (0.6 + a), a * vA); }`;

export function mountHero(canvas) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // phones/tablets: a lower pixel ratio keeps GPU memory low; bloom stays on (it is what makes the field glow)
  const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: touch ? 'default' : 'high-performance' });
  const PR = Math.min(devicePixelRatio, touch ? 1.5 : 1.75); renderer.setPixelRatio(PR);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  const group = new THREE.Group(); scene.add(group);

  const uniforms = {
    uMorph: { value: 0 }, uTime: { value: 0 }, uBass: { value: 0 }, uHigh: { value: 0 }, uSize: { value: 26 }, uPR: { value: PR },
    uMouse: { value: new THREE.Vector3(99, 0, 99) }, uShock: { value: new THREE.Vector4(0, 0, 0, -99) },
    uTint: { value: new THREE.Color(0x00f0ff) }, uTintAmt: { value: 0 }
  };
  const geo = new THREE.BufferGeometry();
  const rand = new Float32Array(N), grp = new Float32Array(N);
  for (let i = 0; i < N; i++) { rand[i] = Math.random(); grp[i] = i < NS ? 0 : 1; }
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
  geo.setAttribute('aGroup', new THREE.BufferAttribute(grp, 1));
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false;
  let alive = true;
  const boot = document.getElementById('boot'), bootBar = boot && boot.querySelector('i');
  if (bootBar) bootBar.style.width = '30%';
  loadSculptures(canvas.dataset.form).then(sculpt => {
    if (!alive) return;
    const F = buildFormations(sculpt);
    F.forEach((f, i) => geo.setAttribute('f' + i, new THREE.BufferAttribute(f, 3)));
    geo.setAttribute('position', new THREE.BufferAttribute(F[0], 3));
    group.add(points);
    if (bootBar) bootBar.style.width = '100%';
    canvas.classList.add('ready'); document.body.classList.add('stage-ready');
    if (boot) setTimeout(() => boot.classList.add('done'), 350);
  });

  // distant dust
  const D = 2500, dp = new Float32Array(D * 3);
  for (let i = 0; i < D; i++) { const r = 15 + Math.random() * 40, a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1); dp.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a)], i * 3); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x6fa8ff, size: 0.06, transparent: true, opacity: 0.5, depthWrite: false }));
  scene.add(dust);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.85, 0.6, 0.1);
  composer.addPass(bloom);
  let narrow = false, lastW = 0, lastH = 0;
  function resize() {
    // clientWidth, not innerWidth: on phones innerWidth grows if anything on the page is wider than the screen
    const w = document.documentElement.clientWidth || innerWidth, h = innerHeight;
    // mobile address bar showing/hiding only changes the height a little: don't reallocate buffers for that (it made the canvas flash)
    if (w === lastW && Math.abs(h - lastH) < 160) return;
    lastW = w; lastH = h;
    renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix(); narrow = w < 760; uniforms.uSize.value = narrow ? 20 : 26;
  }
  addEventListener('resize', resize); resize();

  // scroll -> morph index + horizontal offset
  const ids = Object.keys(SHOTS).filter(id => document.getElementById(id));
  let morphT = 0, offT = SHOTS.top, morph = 0, off = SHOTS.top;
  function onScroll() {
    const mid = innerHeight * 0.55; let idx = 0, f = 0;
    for (let i = 0; i < ids.length; i++) {
      const r = document.getElementById(ids[i]).getBoundingClientRect();
      if (r.top <= mid) { idx = i; f = Math.min(1, Math.max(0, (mid - r.top) / Math.max(1, r.height))); }
    }
    const nxt = Math.min(idx + 1, ids.length - 1), w = f > 0.55 ? (f - 0.55) / 0.45 : 0; // hold each formation, then travel
    morphT = FORM[ids[idx]] + (FORM[ids[nxt]] - FORM[ids[idx]]) * w;
    offT = narrow ? 0 : SHOTS[ids[idx]] + (SHOTS[ids[nxt]] - SHOTS[ids[idx]]) * w;
    document.documentElement.style.setProperty('--banner-fade', Math.max(0, 1 - scrollY / (innerHeight * 0.9)).toFixed(3));
  }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const tintTarget = new THREE.Color(0x00f0ff); let tintGoal = 0;
  const onTint = e => { if (e.detail) { tintTarget.set(e.detail); tintGoal = 1; } else tintGoal = 0; };
  addEventListener('sonic:tint', onTint);

  let burst = 0;
  const offNote = engine.on(e => {
    if (e.type !== 'note') return; if (e.source === 'gen') burst = Math.max(burst, 0.5); else burst = 1;
    const hud = document.getElementById('hudFreq'); if (hud) hud.textContent = e.f.toFixed(1).padStart(5, '0');
  });

  // interaction: ripple under the pointer, click = shockwave + note (hero only)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.3), hit = new THREE.Vector3();
  const mouse = new THREE.Vector2();
  // on phones the text column fills the hero, so a tap anywhere in it counts (except links and buttons)
  const inStage = ev => ev.target.closest && !ev.target.closest(touch ? 'a,button,input,.dock,.nav' : 'a,button,input,.hero-copy,.idcard,.dock,.nav') && ev.target.closest('.hero');
  function toLocal(ev) {
    ndc.set(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null; return group.worldToLocal(hit.clone());
  }
  let lastNote = 0, px = 0, py = 0;
  function onMove(ev) {
    const mv = Math.abs(ev.clientX - px) + Math.abs(ev.clientY - py); px = ev.clientX; py = ev.clientY; // Safari gives no movementX for touch
    mouse.x = ev.clientX / innerWidth * 2 - 1; mouse.y = ev.clientY / innerHeight * 2 - 1;
    const p = inStage(ev) ? toLocal(ev) : null; uniforms.uMouse.value.copy(p || new THREE.Vector3(99, 0, 99));
    document.body.classList.toggle('on-key', !!p);
    if (p && engine.ready && performance.now() - lastNote > 140 && mv > 18) {
      lastNote = performance.now(); engine.note(57 + PENTA[Math.abs(Math.round(p.x + 9)) % 5] + 12 * Math.floor((p.z + 9) / 7), { vel: 0.07, dur: 1.1 });
    }
  }
  function onDown(ev) {
    px = ev.clientX; py = ev.clientY;
    if (!inStage(ev)) return; const p = toLocal(ev); if (!p) return;
    uniforms.uShock.value.set(p.x, p.y, p.z, uniforms.uTime.value);
    engine.note(57 + PENTA[Math.abs(Math.round(p.x + 9)) % 5] + 12 * Math.max(0, Math.min(2, Math.floor((p.z + 9) / 6))), { vel: 0.16, dur: 1.8 });
  }
  const onUp = ev => { if (ev.pointerType !== 'mouse') { uniforms.uMouse.value.set(99, 0, 99); document.body.classList.remove('on-key'); } };
  addEventListener('pointermove', onMove); addEventListener('pointerdown', onDown);
  addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);

  const clock = new THREE.Clock(); let raf = 0, visible = true;
  const vis = () => { visible = !document.hidden; }; document.addEventListener('visibilitychange', vis);
  function band(a, b) { let s = 0; for (let i = a; i < b; i++) s += engine.freq[i]; return s / (b - a) / 255; }
  function frame() {
    raf = requestAnimationFrame(frame); if (!visible || lost) return;
    const t = clock.getElapsedTime(), sp = reduce ? 0.25 : 1;
    engine.sample(); burst *= 0.95;
    const live = engine.ready && (engine.playing || burst > 0.05);
    const bass = live ? band(1, 8) : 0.25 + 0.15 * Math.sin(t * 1.3), high = live ? band(40, 120) : 0.1;
    uniforms.uTime.value = t; uniforms.uBass.value += (bass - uniforms.uBass.value) * 0.3; uniforms.uHigh.value += (high - uniforms.uHigh.value) * 0.3;
    morph += (morphT - morph) * 0.045; off += (offT - off) * 0.05; uniforms.uMorph.value = morph;
    uniforms.uTint.value.lerp(tintTarget, 0.08); uniforms.uTintAmt.value += (tintGoal - uniforms.uTintAmt.value) * 0.06;
    const az = t * 0.06 * sp + mouse.x * 0.3 + morph * 0.9, dist = narrow ? 16 : 12.5;
    camera.position.set(Math.sin(az) * dist, 2.4 - mouse.y * 0.8 + Math.sin(morph * 1.3) * 1.2, Math.cos(az) * dist);
    camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    group.position.copy(right.multiplyScalar(off)); if (narrow) group.position.y = -1.2;
    group.rotation.y = t * 0.04 * sp;
    dust.rotation.y = t * 0.008;
    bloom.strength = 0.7 + uniforms.uBass.value * 0.7 + burst * 0.3;
    composer.render();
  }
  // iOS drops the WebGL context when the tab goes to the background or memory runs low: pause, then pick up again when it comes back
  let lost = false;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; lastW = 0; resize(); if (!raf) frame(); });
  frame();
  return () => {
    alive = false; cancelAnimationFrame(raf); offNote();
    removeEventListener('resize', resize); removeEventListener('scroll', onScroll); removeEventListener('sonic:tint', onTint);
    removeEventListener('pointermove', onMove); removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); document.removeEventListener('visibilitychange', vis);
    renderer.dispose(); geo.dispose(); mat.dispose();
  };
}

// Private tool list. Only ciphertext is stored on the site: PBKDF2-SHA256 → AES-256-GCM, decrypted in the visitor's browser.
// Code format: VAULT1.<iterations>.<salt>.<iv>.<ciphertext>, parts in base64url. The password is never stored or sent.
const ITER = 800000;
const b64 = u => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function keyOf(pw, salt, iterations) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function seal(list, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  let plain = new TextEncoder().encode(JSON.stringify(list));
  const padded = new Uint8Array(Math.ceil(plain.length / 2048) * 2048).fill(32); padded.set(plain); // hides how long the list is
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(pw, salt, ITER), padded);
  return ['VAULT1', ITER, b64(salt), b64(iv), b64(new Uint8Array(ct))].join('.');
}
export async function open(code, pw) {
  const [v, n, s, i, c] = code.trim().split('.');
  if (v !== 'VAULT1' || !(+n >= 100000 && +n <= 5000000)) throw new Error('format');
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(i) }, await keyOf(pw, un64(s), +n), un64(c))));
}

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const safe = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
const field = (label, props) => { const i = el('input', props); return [el('label', { className: 'v-field' }, label, i), i]; };
const weak = p => p.length < 12 ? '密碼至少要 12 個字。' : /^\d+$/.test(p) || new Set(p).size < 6 ? '這組密碼太容易猜，請混用幾個不相關的詞。' : '';

export function mount(root, { code = '', seed = null } = {}) {
  let list = null, dirty = false;
  const show = (...n) => root.replaceChildren(...n);
  const user = () => el('input', { type: 'text', name: 'username', autocomplete: 'username', value: '私人頁', hidden: true });

  function lock() {
    list = null; dirty = false;
    if (!code) return seed ? setPassword(seed, true) : show(el('h1', {}, '私人頁'), el('p', { className: 'tools-lead' }, '還沒有設定密碼。'));
    const [lab, pw] = field('密碼', { type: 'password', id: 'v-pass', autocomplete: 'current-password', required: true });
    const msg = el('p', { className: 'v-msg', role: 'status' }), go = el('button', { className: 'btn', type: 'submit' }, '打開');
    const form = el('form', { className: 'v-form' }, user(), lab, go, msg);
    form.addEventListener('submit', async e => {
      e.preventDefault(); go.disabled = true; msg.textContent = '正在打開…';
      try { list = await open(code, pw.value); view(); }
      catch { msg.textContent = '打不開，請檢查密碼。'; go.disabled = false; pw.select(); }
    });
    show(el('h1', {}, '私人頁'), form); pw.focus({ preventScroll: true });
  }

  function setPassword(items, first) {
    const [l1, p1] = field('新密碼', { type: 'password', id: 'v-new-pass', autocomplete: 'new-password', required: true });
    const [l2, p2] = field('再輸入一次', { type: 'password', id: 'v-again-pass', autocomplete: 'new-password', required: true });
    const msg = el('p', { className: 'v-msg', role: 'status' }), go = el('button', { className: 'btn', type: 'submit' }, first ? '設定密碼' : '產生新的加密內容');
    const form = el('form', { className: 'v-form' }, user(), l1, l2, el('p', { className: 'tool-note' }, '至少 12 個字，最好是幾個不相關的詞連在一起。密碼只留在這個頁面，不會傳給任何人；忘記了就無法找回，只能重新設定。'), go, msg);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const bad = weak(p1.value) || (p1.value !== p2.value ? '兩次輸入的密碼不一樣。' : '');
      if (bad) { msg.textContent = bad; return; }
      go.disabled = true; msg.textContent = '正在加密…';
      code = await seal(items, p1.value); list = items; dirty = false; result();
    });
    show(el('h1', {}, first ? '設定私人頁的密碼' : '儲存變更'), el('p', { className: 'tools-lead' }, first ? '第一次使用，請先設定密碼。之後輸入它才看得到清單。' : '輸入密碼來加密新的清單。可以沿用原本的，也可以換一組。'), form);
  }

  function result() {
    const box = el('textarea', { id: 'v-out', className: 'v-code', readOnly: true, value: code, rows: 5, ariaLabel: '加密內容' });
    const copy = el('button', { className: 'btn', type: 'button' }, '複製加密內容');
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(code); copy.textContent = '已複製'; }
      catch { box.focus(); box.select(); copy.textContent = '已選取，請按複製'; }
    });
    const next = el('button', { className: 'btn ghost', type: 'button' }, '用密碼打開看看'); next.addEventListener('click', lock);
    show(el('h1', {}, '加密完成'), el('p', { className: 'tools-lead' }, '把下面這串加密內容複製，貼到與 Claude 的對話裡，就能更新到網站。裡面看不到密碼，也看不到網址。'), box, el('div', { className: 'tool-act' }, copy, next));
  }

  function view() {
    const q = el('input', { type: 'search', id: 'v-find', placeholder: '找工具', ariaLabel: '找工具' }), body = el('div');
    const save = el('button', { className: 'btn sm', type: 'button', hidden: !dirty }, '儲存變更'); save.addEventListener('click', () => setPassword(list, false));
    const out = el('button', { className: 'btn ghost sm', type: 'button' }, '鎖上'); out.addEventListener('click', lock);
    const touch = () => { dirty = true; save.hidden = false; draw(); };
    const draw = () => {
      const s = q.value.trim().toLowerCase(), groups = new Map();
      list.forEach(t => { if (!s || [t.name, t.group, t.note, t.url].join(' ').toLowerCase().includes(s)) groups.set(t.group || '其他', [...(groups.get(t.group || '其他') || []), t]); });
      body.replaceChildren(...[...groups].map(([g, items]) => el('section', {}, el('h2', {}, g), el('ul', { className: 'v-list' }, ...items.map(t => {
        const href = safe(t.url), del = el('button', { type: 'button', className: 'v-del', ariaLabel: '移除 ' + t.name }, '移除');
        del.addEventListener('click', () => { if (del.dataset.sure) { list = list.filter(x => x !== t); touch(); } else { del.dataset.sure = 1; del.textContent = '確定移除'; } });
        const tag = el('button', { type: 'button', className: t.public ? 'v-tag pub' : 'v-tag', title: '按一下切換公開或私人的標示', ariaLabel: `${t.name}：${t.public ? '公開' : '私人'}，按一下切換標示` }, t.public ? '公開' : '私人');
        tag.addEventListener('click', () => { t.public = !t.public; touch(); });
        const name = href ? el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, t.name) : el('b', {}, t.name);
        return el('li', {}, el('div', {}, el('span', { className: 'v-name' }, tag, name), el('span', { className: 'v-url' }, t.url), t.note ? el('span', { className: 'tool-note' }, t.note) : ''), del);
      })))));
      if (!groups.size) body.append(el('p', {}, '找不到符合的工具。'));
    };
    const [n, name] = field('名稱', { type: 'text', id: 'v-name', required: true }), [u, url] = field('網址', { type: 'url', id: 'v-url', required: true, placeholder: 'https://' }), [g, group] = field('分類', { type: 'text', id: 'v-group', placeholder: '音樂工具' });
    const add = el('form', { className: 'v-form v-add' }, n, u, g, el('button', { className: 'btn sm', type: 'submit' }, '加入'));
    add.addEventListener('submit', e => { e.preventDefault(); if (!safe(url.value)) return; list = [...list, { name: name.value.trim(), url: safe(url.value), group: group.value.trim() || '其他' }]; add.reset(); touch(); });
    q.addEventListener('input', draw); draw();
    const n1 = list.filter(t => t.public).length;
    const send = el('button', { className: 'btn sm', type: 'button' }, '複製加密內容'); send.addEventListener('click', result);
    show(el('h1', {}, '我的工具'), el('p', { className: 'tools-lead' }, `公開 ${n1} 個，私人 ${list.length - n1} 個。標示只是給你自己看的，改標示不會改變工具本身。`), ...(seed ? [send] : []), el('div', { className: 'v-bar' }, q, save, out), body, el('details', {}, el('summary', {}, '加入一個工具'), add));
  }
  lock();
}
const auto = document.getElementById('vault');
if (auto && auto.dataset.code !== undefined) mount(auto, { code: auto.dataset.code });

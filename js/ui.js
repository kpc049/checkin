// Tiny DOM helpers.
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}
/** Replace an element's content, skipping null/false children. */
export function mount(el, ...children) {
  el.replaceChildren();
  append(el, children);
}
function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

const SVGNS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs, ...children) {
  const el = document.createElementNS(SVGNS, tag);
  let style = '';
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if ((k === 'fill' || k === 'stroke') && String(v).includes('var(')) style += `${k}:${v};`; // CSS vars need style, not attributes
    else if (k === 'style') style += v;
    else el.setAttribute(k, v);
  }
  if (style) el.setAttribute('style', style);
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Bottom sheet. Returns a close function. */
export function sheet(title, content, { onClose } = {}) {
  const close = () => { wrap.remove(); onClose && onClose(); };
  const wrap = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === wrap) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'sheet-head' }, h('h2', {}, title), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: close }, '✕')),
      h('div', { class: 'sheet-body' }, content)));
  document.body.appendChild(wrap);
  return close;
}

export function info(title, text) {
  const paras = (Array.isArray(text) ? text : [text]).map((t) => h('p', {}, t));
  sheet(title, h('div', { class: 'info-text' }, paras));
}

export function confirmBox(title, message, okLabel = 'OK', danger = false) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; close(); resolve(v); } };
    const close = sheet(title, h('div', {},
      h('p', {}, message),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn', onclick: () => finish(false) }, 'Cancel'),
        h('button', { class: danger ? 'btn danger' : 'btn primary', onclick: () => finish(true) }, okLabel))),
    { onClose: () => { if (!done) { done = true; resolve(false); } } });
  });
}

let toastTimer;
export function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = h('div', { id: 'toast', role: 'status' }); document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

export const fmtNum = (v, dec = 0) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(dec) : '–');
export function fmtSigned(v, dec = 0) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '–';
  const abs = Math.abs(v).toFixed(dec);
  if (Number(abs) === 0) return '±' + abs;
  return (v > 0 ? '+' : '−') + abs;
}
export function fmtDate(d, opts = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) {
  return new Date(d).toLocaleDateString(undefined, opts);
}
export function fmtDateTime(d) {
  return new Date(d).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
export function fmtDay(key) {
  // key: YYYY-MM-DD or YYYY-MM
  if (!key) return '';
  const [y, m, d] = key.split('-').map(Number);
  if (!d) return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
export function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d || 1).getTime();
}

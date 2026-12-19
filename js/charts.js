// Inline SVG charts. No libraries.
import { s, h } from './ui.js';
import { rollingAverage } from './scoring.js';
import { parseDay } from './ui.js';

const DAY = 86400000;
const LABEL_LANES = 3;

export function niceTicks(min, max, target = 4) {
  if (max <= min) max = min + 1;
  const raw = (max - min) / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((st) => st >= raw) || 10 * mag;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

function xTicks(t0, t1) {
  const span = t1 - t0;
  const ticks = [];
  if (span > 75 * DAY) {
    const d = new Date(t0); d.setDate(1); d.setHours(0, 0, 0, 0);
    const months = span / (30 * DAY);
    const every = months > 30 ? 6 : months > 14 ? 3 : months > 7 ? 2 : 1;
    while (d.getTime() <= t1) {
      if (d.getTime() >= t0 && d.getMonth() % every === 0) {
        const mon = d.toLocaleDateString(undefined, { month: 'short' });
        const label = d.getMonth() === 0 ? `${mon} ’${String(d.getFullYear()).slice(2)}` : mon;
        ticks.push({ t: d.getTime(), label });
      }
      d.setMonth(d.getMonth() + 1);
    }
  } else {
    const step = span > 35 * DAY ? 14 * DAY : 7 * DAY;
    for (let t = t0 + 2 * DAY; t <= t1; t += step) ticks.push({ t, label: new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) });
  }
  return ticks;
}

/**
 * opts: {
 *   series: [{ key, label, color, points: [{t, v, sid}], base: {n, mean, sd} }],
 *   stack: { keys: [{key,label,color}], bars: [{t, sid, values:{}}], totalBase:{n,mean,sd} } | null,
 *   domain: [t0, t1], yMin, yMax, refLines: [{y, label}], events: [], overlay: {sleep:[], pain:[]} | null,
 *   onPoint: (sid) => void, height
 * }
 */
export function renderChart(opts) {
  const W = 360, H = opts.height || 200;
  const hasOverlay = !!opts.overlay;
  const M = { l: 30, r: hasOverlay ? 26 : 10, t: 6 + LABEL_LANES * 9, b: 20 };
  const pw = W - M.l - M.r, ph = H - M.t - M.b;
  const [t0, t1] = opts.domain;
  const X = (t) => M.l + ((t - t0) / (t1 - t0 || 1)) * pw;

  // y range
  let vals = [];
  if (opts.stack) vals = opts.stack.bars.map((b) => Object.values(b.values).reduce((a, c) => a + (c || 0), 0));
  else opts.series.forEach((se) => se.points.forEach((p) => vals.push(p.v)));
  opts.series.forEach((se) => { if (se.base?.mean != null) vals.push(se.base.mean + (se.base.sd || 0), se.base.mean - (se.base.sd || 0)); });
  let yMin = opts.yMin ?? Math.min(0, ...vals);
  let yMax = opts.yMax ?? Math.max(1, ...vals);
  if (opts.yMax == null) yMax = yMax * 1.08;
  if (opts.yMin == null && yMin < 0) yMin = yMin * 1.08;
  const Y = (v) => M.t + ph - ((v - yMin) / (yMax - yMin || 1)) * ph;
  const Y2 = (v) => M.t + ph - (v / 10) * ph;
  const clampT = (t) => Math.min(t1, Math.max(t0, t));

  const g = [];
  // event spans
  const evts = (opts.events || []).filter((e) => e.start);
  for (const e of evts) {
    if (!e.end) continue;
    const a = parseDay(e.start), b = parseDay(e.end) + DAY;
    if (b < t0 || a > t1) continue;
    g.push(s('rect', { class: 'evt-span', x: X(clampT(a)), y: M.t, width: Math.max(1.5, X(clampT(b)) - X(clampT(a))), height: ph, opacity: e.approx ? 0.08 : 0.13 }));
  }
  // baseline bands
  for (const se of opts.series) {
    const b = se.base;
    if (b && b.n >= 3 && b.sd != null) {
      const top = Y(Math.min(yMax, b.mean + b.sd)), bot = Y(Math.max(yMin, b.mean - b.sd));
      g.push(s('rect', { x: M.l, y: top, width: pw, height: Math.max(0, bot - top), fill: se.color, opacity: opts.series.length > 1 ? 0.08 : 0.13 }));
    }
  }
  // grid + y axis
  for (const v of niceTicks(yMin, yMax)) {
    g.push(s('line', { x1: M.l, x2: M.l + pw, y1: Y(v), y2: Y(v), stroke: 'var(--line)', 'stroke-width': 0.6 }));
    g.push(s('text', { x: M.l - 4, y: Y(v) + 3, 'text-anchor': 'end', 'font-size': 9 }, Number.isInteger(v) ? v : v.toFixed(1)));
  }
  for (const r of opts.refLines || []) {
    if (r.y < yMin || r.y > yMax) continue;
    g.push(s('line', { x1: M.l, x2: M.l + pw, y1: Y(r.y), y2: Y(r.y), stroke: 'var(--muted)', 'stroke-width': 0.6, 'stroke-dasharray': '1 3' }));
    if (r.label) g.push(s('text', { x: M.l + pw - 2, y: Y(r.y) - 2, 'text-anchor': 'end', 'font-size': 8 }, r.label));
  }
  // x axis
  g.push(s('line', { x1: M.l, x2: M.l + pw, y1: M.t + ph, y2: M.t + ph, stroke: 'var(--line)' }));
  for (const tk of xTicks(t0, t1)) {
    g.push(s('line', { x1: X(tk.t), x2: X(tk.t), y1: M.t + ph, y2: M.t + ph + 3, stroke: 'var(--line)' }));
    g.push(s('text', { x: X(tk.t), y: H - 6, 'text-anchor': 'middle', 'font-size': 9 }, tk.label));
  }
  // event lines + labels (labels packed into lanes so they don't overlap; dropped if no lane has room)
  const laneEnds = new Array(LABEL_LANES).fill(-Infinity);
  const visible = evts
    .map((e) => ({ e, a: parseDay(e.start) }))
    .filter(({ e, a }) => (a >= t0 && a <= t1) || (e.end && parseDay(e.end) + DAY >= t0 && a <= t1))
    .sort((p, q) => p.a - q.a);
  for (const { e, a } of visible) {
    const inRange = a >= t0 && a <= t1;
    const x = X(clampT(a));
    if (inRange) g.push(s('line', { class: 'evt-line', x1: x, x2: x, y1: M.t - 2, y2: M.t + ph, 'stroke-dasharray': e.approx ? '2 3' : null }));
    let label = (e.approx ? '~' : '') + (e.label || '');
    if (label.length > 22) label = label.slice(0, 21) + '…';
    const w = label.length * 4.4 + 4;
    const anchor = x + w > M.l + pw + 6 ? 'end' : 'start';
    const left = anchor === 'end' ? x - w : x;
    const lane = laneEnds.findIndex((end) => left > end + 3);
    if (lane < 0) continue;
    laneEnds[lane] = left + w;
    g.push(s('text', { class: 'evt-label', x: anchor === 'end' ? x - 2 : x + 2, y: 8 + lane * 9, 'text-anchor': anchor, 'font-size': 8.5 }, label));
  }
  // overlay: sleep & pain on secondary axis (0-10)
  if (hasOverlay) {
    for (const v of [0, 5, 10]) g.push(s('text', { x: M.l + pw + 4, y: Y2(v) + 3, 'font-size': 8.5 }, v));
    const line = (pts, color, dash) => {
      const p = pts.filter((q) => q.t >= t0 && q.t <= t1).sort((a, b) => a.t - b.t);
      if (p.length > 1) g.push(s('polyline', { points: p.map((q) => `${X(q.t)},${Y2(q.v)}`).join(' '), fill: 'none', stroke: color, 'stroke-width': 1.3, 'stroke-dasharray': dash, opacity: 0.85 }));
      p.forEach((q) => g.push(s('circle', { cx: X(q.t), cy: Y2(q.v), r: 1.8, fill: color, opacity: 0.85 })));
    };
    line(opts.overlay.sleep || [], 'var(--sleep)', '4 2');
    line(opts.overlay.pain || [], 'var(--pain)', '1 2');
  }

  const hits = [];
  if (opts.stack) {
    const bars = opts.stack.bars.filter((b) => b.t >= t0 && b.t <= t1);
    const bw = Math.max(4, Math.min(14, (pw / Math.max(1, bars.length)) * 0.6));
    for (const b of bars) {
      let acc = 0;
      for (const k of opts.stack.keys) {
        const v = b.values[k.key] || 0;
        if (v <= 0) continue;
        g.push(s('rect', { x: X(b.t) - bw / 2, y: Y(acc + v), width: bw, height: Math.max(0.5, Y(acc) - Y(acc + v)), fill: k.color }));
        acc += v;
      }
      hits.push({ x: X(b.t), y: Y(acc), sid: b.sid, tall: true });
    }
    const totals = bars.map((b) => ({ t: b.t, v: Object.values(b.values).reduce((a, c) => a + (c || 0), 0) }));
    const ra = rollingAverage(totals);
    if (ra.length > 1) g.push(s('polyline', { points: ra.map((p) => `${X(p.t)},${Y(p.v)}`).join(' '), fill: 'none', stroke: 'var(--text)', 'stroke-width': 1.6, opacity: 0.55 }));
    const tb = opts.stack.totalBase;
    if (tb && tb.n) {
      if (tb.n >= 3 && tb.sd != null) {
        const top = Y(Math.min(yMax, tb.mean + tb.sd)), bot = Y(Math.max(yMin, tb.mean - tb.sd));
        g.splice(0, 0, s('rect', { x: M.l, y: top, width: pw, height: Math.max(0, bot - top), fill: 'var(--accent)', opacity: 0.12 }));
      }
      g.push(s('line', { x1: M.l, x2: M.l + pw, y1: Y(tb.mean), y2: Y(tb.mean), stroke: 'var(--text)', 'stroke-width': 1, 'stroke-dasharray': '5 4', opacity: 0.7 }));
    }
  } else {
    for (const se of opts.series) {
      const pts = se.points.filter((p) => p.t >= t0 && p.t <= t1).sort((a, b) => a.t - b.t);
      const ra = rollingAverage(pts);
      if (ra.length > 1) g.push(s('polyline', { points: ra.map((p) => `${X(p.t)},${Y(p.v)}`).join(' '), fill: 'none', stroke: se.color, 'stroke-width': 2, opacity: 0.55, 'stroke-linejoin': 'round' }));
      if (se.base && se.base.n) g.push(s('line', { x1: M.l, x2: M.l + pw, y1: Y(se.base.mean), y2: Y(se.base.mean), stroke: se.color, 'stroke-width': 1.1, 'stroke-dasharray': '5 4' }));
      for (const p of pts) {
        g.push(s('circle', { cx: X(p.t), cy: Y(p.v), r: 3.6, fill: se.color, stroke: 'var(--surface)', 'stroke-width': 1 }));
        hits.push({ x: X(p.t), y: Y(p.v), sid: p.sid });
      }
    }
  }
  // tap targets
  if (opts.onPoint) {
    for (const ht of hits) {
      g.push(s('circle', { cx: ht.x, cy: ht.tall ? Math.min(ht.y, M.t + ph - 12) : ht.y, r: 12, fill: 'transparent', style: 'cursor:pointer', onclick: () => opts.onPoint(ht.sid) }));
    }
  }
  return s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': opts.title || 'chart' }, g);
}

export function legend(items) {
  return h('div', { class: 'chart-legend' }, items.map((it) =>
    h('span', {}, h('i', { style: { background: it.color, height: it.box ? '10px' : '3px', width: it.box ? '10px' : '14px', verticalAlign: it.box ? '-1px' : '3px' } }), it.label)));
}

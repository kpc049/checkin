// Trends screen: chart definitions, series building and the "how to read this" text.
import { h, mount, info } from './ui.js';
import { renderChart, legend } from './charts.js';
import { derive, stats } from './scoring.js';
import { COPY_ERROR_ORDER, FREE_ERROR_ORDER, ERROR_TYPES } from './content.js';
import * as store from './store.js';

const DAY = 86400000;
const INPUT_LABEL = { phone: 'Phone keyboard', hardware: 'Hardware keyboard' };
const MODE_LABEL = { tap: 'said aloud + tapped', type: 'typed' };

const READ_COMMON = 'Dots are sessions. The solid faded line is a 4-week rolling average. The dashed line is your baseline average; the shaded band (once there are 3+ baseline sessions) is baseline ± 1 standard deviation, a rough “usual range”. Vertical lines are dated events; grey shading is a date range. “~” means approximate. Tap a dot to open that session.';

export const GROUPS = [
  { id: 'mood', label: 'Mood' },
  { id: 'pleasure', label: 'Pleasure' },
  { id: 'hormone', label: 'Hormone/energy' },
  { id: 'typing', label: 'Typing' },
  { id: 'words', label: 'Word-finding' },
  { id: 'self', label: 'Self-ratings' },
  { id: 'context', label: 'Sleep & pain' },
];

const line = (id, title, metric, extra = {}) => ({ id, title, kind: 'line', series: [{ metric, label: title, color: 'var(--accent)' }], ...extra });

/** Chart specs for a group, given which metric ids exist in the data. */
export function chartSpecs(group, present) {
  const has = (m) => present.has(m);
  const inputs = ['phone', 'hardware'].filter((i) => [...present].some((m) => m.endsWith('.' + i)));
  const ins = inputs.length ? inputs : ['phone'];
  const modes = (prefixes) => {
    const ms = ['tap', 'type'].filter((md) => prefixes.some((p) => has(`${p}.${md}`)));
    return ms.length ? ms : [store.state.settings.fluencyMode || 'tap'];
  };
  switch (group) {
    case 'mood': return [
      line('phq', 'PHQ-9 total (0–27)', 'phq_total', { yMin: 0, yMax: 27, refLines: [{ y: 5, label: 'mild 5' }, { y: 10, label: 'moderate 10' }, { y: 15, label: 'mod. severe 15' }, { y: 20, label: 'severe 20' }],
        info: ['PHQ-9 asks about the last 2 weeks, so it is filled in every other week. Higher = more depressive symptoms.', 'Dotted lines are the standard bands: 0–4 minimal, 5–9 mild, 10–14 moderate, 15–19 moderately severe, 20–27 severe.'] }),
      line('core', 'Core mood: PHQ items 1+2 (0–6)', 'phq_core', { yMin: 0, yMax: 6, refLines: [{ y: 3, label: 'flag at 3' }],
        info: ['Items 1 (little interest or pleasure) and 2 (feeling down) are the core of depression. A score of 3 or more is flagged.', 'If this stays low while the PHQ-9 total moves, the change is probably coming from the physical items, not mood itself.'] }),
      line('phys', 'Physical-overlap subtotal (0–12)', 'phq_physical', { yMin: 0, yMax: 12,
        info: ['PHQ items 3, 4, 5 and 7: sleep, energy, appetite and concentration. Hormones, under-eating, pain and medication can drive these directly, without low mood.', 'Compare with Core mood: if this one moves and Core mood doesn’t, think physiology first.'] }),
      line('gad', 'GAD-7 total (0–21)', 'gad_total', { yMin: 0, yMax: 21, refLines: [{ y: 5, label: 'mild 5' }, { y: 10, label: 'moderate 10' }, { y: 15, label: 'severe 15' }],
        info: ['GAD-7 measures anxiety over the last 2 weeks. Higher = more anxiety.', 'Standard bands: 0–4 minimal, 5–9 mild, 10–14 moderate, 15–21 severe.'] }),
      line('irr', 'Irritability: GAD item 6 (0–3)', 'gad_irritability', { yMin: 0, yMax: 3,
        info: ['“Becoming easily annoyed or irritable.” Tracked on its own because hormone shifts, hunger and some medications can change irritability separately from anxiety.'] }),
    ];
    case 'pleasure': {
      const pl = ['Low Want but decent Enjoy = mainly trouble getting started; scheduling activities (behavioral activation) targets this.', 'Both low = broader loss of pleasure.', 'Food Want high while everything else is low = the classic low-energy pattern.', 'Everything flat, food included = points more toward depression.', 'This pleasure check is custom and not validated. Use it to compare yourself with yourself.'];
      return [
        line('want', 'Want total (0–15)', 'want_total', { yMin: 0, yMax: 15, info: ['How much you looked forward to or felt pulled toward 5 areas, added up. Higher = more anticipation.', ...pl] }),
        line('enjoy', 'Enjoy mean (0–3)', 'enjoy_mean', { yMin: 0, yMax: 3, info: ['Average enjoyment for the areas that happened (“Didn’t happen” is left out). Higher = more enjoyment.', ...pl] }),
        line('init', 'Initiations (times started something because I wanted to)', 'initiations', { yMin: 0, info: ['A count of self-started activities in the week. It tracks motivation and getting started more than enjoyment.', ...pl] }),
        line('foodgap', 'Food gap (food Want − other Want)', 'food_gap', { yMin: -3, yMax: 3, refLines: [{ y: 0, label: '0' }], info: ['Above 0: food pulls at you more than other things do. Well above 0 while other Want is low fits the low-energy pattern.', 'Around 0 with everything low points more toward a general loss of pleasure.', ...pl.slice(4)] }),
      ];
    }
    case 'hormone': {
      const note = 'Custom checklist, not validated. 0 = none, 1 = mild, 2 = moderate, 3 = severe for each sign.';
      return [
        line('estr', 'Low-estrogen signs subtotal (0–21)', 'estrogen', { yMin: 0, yMax: 21, info: ['Items 1–7: hot flashes, night sweats, night waking, vaginal dryness, aches, racing heart, mood swings. Higher = more signs.', note, 'If estradiol is working, you would expect this to drift down over weeks.'] }),
        line('hf', 'Hot flashes + night sweats (0–6)', 'hotflash', { yMin: 0, yMax: 6, info: ['Items 1 and 2 only. Hot flashes or night sweats can point toward menopause rather than hypothalamic amenorrhea, so any score of 1+ is worth mentioning to your doctor.', note] }),
        line('energy', 'Low-energy signs subtotal (0–9)', 'energy', { yMin: 0, yMax: 9, info: ['Items 8–10: feeling cold, lightheaded on standing, thinking about food more than you’d like. These are classic signs of running on too little energy.', 'If eating more is helping, this should come down.', note] }),
        line('lib', 'Libido: desire (0–10)', 'libido', { yMin: 0, yMax: 10, info: ['Self-rated sexual desire in the past week. Higher = more desire. Estrogen, energy intake, mood and some medications all affect it.'] }),
      ];
    }
    case 'typing': {
      const out = [];
      out.push({ id: 'wpm', title: 'Copy-typing speed (WPM)', kind: 'line', yMin: 0,
        series: ins.map((i) => ({ metric: `copy_wpm.${i}`, label: INPUT_LABEL[i], color: `var(--s-${i})` })),
        info: ['Words per minute on the 100-word passage, from your first keystroke to Done. Higher = faster.', 'Phone and hardware keyboards are separate lines and are never averaged together.'] });
      for (const i of ins) out.push({ id: `copyerr-${i}`, title: `Copy errors per 100 words (${INPUT_LABEL[i]})`, kind: 'stack', input: i, keys: COPY_ERROR_ORDER.map((k) => ({ key: `copy_err_${k}.${i}`, label: ERROR_TYPES[k].short, color: ERROR_TYPES[k].color })), total: `copy_err.${i}`,
        info: ['Each bar is one session, split by error type, using your final (possibly corrected) classifications. Lower = fewer errors.', 'Missing small words and ending errors tend to reflect language/attention; wrong-key slips are more about motor control and the keyboard; misspellings sit in between.', 'The line is a 4-week rolling average of the total; dashed = baseline total.'] });
      out.push({ id: 'bs', title: 'Backspaces', kind: 'line', yMin: 0,
        series: ins.flatMap((i) => [{ metric: `copy_bs.${i}`, label: `Copy · ${i === 'phone' ? 'phone' : 'keyboard'}`, color: `var(--s-${i})` }, { metric: `free_bs.${i}`, label: `Free · ${i === 'phone' ? 'phone' : 'keyboard'}`, color: i === 'phone' ? 'var(--c5)' : 'var(--c3)' }]),
        info: ['How often you pressed delete, even though the instructions say not to fix mistakes. Since you usually notice errors right away, this counts errors you caught, which the error charts miss.', 'Copy-typing and free writing are separate lines because the tasks differ.'] });
      for (const i of ins) out.push({ id: `freeerr-${i}`, title: `Free-writing errors per 100 words (${INPUT_LABEL[i]})`, kind: 'stack', input: i, keys: FREE_ERROR_ORDER.map((k) => ({ key: `free_err_${k}.${i}`, label: ERROR_TYPES[k].short, color: ERROR_TYPES[k].color })), total: `free_err.${i}`,
        info: ['Errors you tagged in your 3-minute free writing, plus the missing-word counters, per 100 words written. Lower = fewer errors.', 'Tagging is by hand, so small changes can come from how carefully you reviewed.'] });
      out.push({ id: 'words', title: 'Words written in 3 minutes', kind: 'line', yMin: 0,
        series: ins.map((i) => ({ metric: `free_words.${i}`, label: INPUT_LABEL[i], color: `var(--s-${i})` })),
        info: ['How much you wrote in the free-writing task. It reflects both typing speed and how easily words and ideas come.'] });
      return out;
    }
    case 'words': {
      const out = [];
      for (const md of modes(['flu_F', 'flu_A', 'flu_S'])) out.push({ id: `letter-${md}`, title: `Letter fluency (${MODE_LABEL[md]})`, kind: 'line', yMin: 0,
        series: ['F', 'A', 'S'].map((L) => ({ metric: `flu_${L}.${md}`, label: L, color: `var(--s-${L})` })),
        info: ['Words starting with the week’s letter in 60 seconds. Letters rotate F → A → S, and each letter is its own line because some letters are easier than others.', 'Higher = more words. Spoken-and-tapped and typed results are kept in separate charts.'] });
      for (const md of modes(['flu_animals'])) out.push({ id: `animals-${md}`, title: `Animals in 60 seconds (${MODE_LABEL[md]})`, kind: 'line', yMin: 0,
        series: [{ metric: `flu_animals.${md}`, label: 'Animals', color: 'var(--accent)' }],
        info: ['Category fluency: as many animals as you can in 60 seconds. Higher = more words.', 'Letter fluency leans more on attention and search strategy; category fluency leans more on word meaning and memory. Comparing them can help tell those apart.'] });
      return out;
    }
    case 'self': return [
      line('focus', 'Focus (self-rated, 0–10)', 'self_focus', { yMin: 0, yMax: 10, info: ['Your own rating of focus over the past week. Higher = better. Compare it with the typing and word-finding tasks: self-ratings often follow mood more than test results do.'] }),
      line('memory', 'Memory (self-rated, 0–10)', 'self_memory', { yMin: 0, yMax: 10, info: ['Your own rating of memory over the past week. Higher = better.'] }),
      line('wf', 'Word-finding (self-rated, 0–10)', 'self_words', { yMin: 0, yMax: 10, info: ['Your own rating of word-finding over the past week. Higher = better. Compare with the letter and animal fluency charts.'] }),
    ];
    case 'context': return [
      line('sleep', 'Sleep quality last night (0–10)', 'sleep', { yMin: 0, yMax: 10, info: ['Higher = better sleep. A bad night before a check-in can lower typing, fluency and mood scores that day.'] }),
      line('pain', 'Head/face pain at check-in (0–10)', 'pain', { yMin: 0, yMax: 10, info: ['Higher = more pain. Pain during the tasks can lower scores, so check here before reading too much into a dip.'] }),
    ];
  }
  return [];
}

/** All derived metrics, one per session, cached for a render. */
export function buildData(sessions) {
  const rows = sessions.map((s) => ({ s, t: new Date(s.date).getTime(), m: derive(s) }));
  const present = new Set();
  rows.forEach((r) => Object.entries(r.m).forEach(([k, v]) => { if (typeof v === 'number' && Number.isFinite(v)) present.add(k); }));
  return { rows, present };
}

export function chartCard(spec, data, { domain, overlay, baseline, events, onPoint, showInfo = true }) {
  const pts = (metric) => data.rows.filter((r) => typeof r.m[metric] === 'number' && Number.isFinite(r.m[metric])).map((r) => ({ t: r.t, v: r.m[metric], sid: r.s.id }));
  const base = (metric) => stats(data.rows.filter((r) => baseline.has(r.s.id)).map((r) => r.m[metric]));
  const head = h('div', { class: 'chart-head' }, h('h3', {}, spec.title),
    showInfo ? h('button', { class: 'info-btn no-print', 'aria-label': `How to read: ${spec.title}`, onclick: () => info(spec.title, [...spec.info, READ_COMMON]) }, 'ⓘ') : null);
  const card = h('div', { class: 'chart-card' }, head);
  const ov = overlay ? { sleep: pts('sleep'), pain: pts('pain') } : null;
  let chart, legendItems = [];
  if (spec.kind === 'stack') {
    const bars = data.rows.filter((r) => typeof r.m[spec.total] === 'number').map((r) => ({ t: r.t, sid: r.s.id, values: Object.fromEntries(spec.keys.map((k) => [k.key, r.m[k.key] || 0])) }));
    if (!bars.some((b) => b.t >= domain[0] && b.t <= domain[1])) { card.appendChild(h('div', { class: 'chart-empty' }, 'No data in this time range yet.')); return card; }
    chart = renderChart({ title: spec.title, series: [], stack: { keys: spec.keys, bars, totalBase: base(spec.total) }, domain, yMin: 0, events, overlay: ov, onPoint });
    legendItems = spec.keys.map((k) => ({ label: k.label, color: k.color, box: true }));
  } else {
    const series = spec.series.map((se) => ({ ...se, points: pts(se.metric), base: base(se.metric) })).filter((se) => se.points.length);
    if (!series.some((se) => se.points.some((p) => p.t >= domain[0] && p.t <= domain[1]))) { card.appendChild(h('div', { class: 'chart-empty' }, 'No data in this time range yet.')); return card; }
    chart = renderChart({ title: spec.title, series, domain, yMin: spec.yMin, yMax: spec.yMax, refLines: spec.refLines, events, overlay: ov, onPoint });
    if (series.length > 1) legendItems = series.map((se) => ({ label: se.label, color: se.color }));
  }
  card.appendChild(chart);
  if (overlay) legendItems.push({ label: 'Sleep (right axis)', color: 'var(--sleep)' }, { label: 'Pain (right axis)', color: 'var(--pain)' });
  if (legendItems.length) card.appendChild(legend(legendItems));
  return card;
}

export function domainFor(range, rows) {
  const now = Date.now() + 3 * DAY;
  if (range === '12w') return [now - 87 * DAY, now];
  if (range === '6m') return [now - 186 * DAY, now];
  const first = rows.length ? Math.min(...rows.map((r) => r.t)) : now - 84 * DAY;
  return [Math.min(first - 5 * DAY, now - 30 * DAY), now];
}

const view = { group: 'mood', range: 'all', overlay: false };

export function renderTrends(root, navigate) {
  const data = buildData(store.state.sessions.filter((s) => s.status === 'complete' || Object.keys(derive(s)).length));
  const baseline = store.baselineSet();
  const draw = () => {
    const domain = domainFor(view.range, data.rows);
    const chip = (on, label, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), onclick: fn }, label);
    mount(root, 
      h('h1', {}, 'Trends'),
      store.hasDemo() ? h('div', { class: 'banner-demo' }, h('span', {}, 'Showing demo data'), h('a', { href: '#/more' }, 'Remove')) : null,
      h('div', { class: 'chips', role: 'tablist' }, GROUPS.map((g) => chip(view.group === g.id, g.label, () => { view.group = g.id; draw(); }))),
      h('div', { class: 'row between wrap' },
        h('div', { class: 'chips' }, [['12w', '12 weeks'], ['6m', '6 months'], ['all', 'All']].map(([id, l]) => chip(view.range === id, l, () => { view.range = id; draw(); }))),
        h('label', { class: 'toggle small' }, h('span', {}, 'Sleep & pain overlay'),
          h('input', { type: 'checkbox', checked: view.overlay, onchange: (e) => { view.overlay = e.target.checked; draw(); } }))),
      data.rows.length ? null : h('div', { class: 'card' }, h('p', {}, 'No sessions yet. Charts appear after your first check-in. To preview them, load demo data in More.')),
      chartSpecs(view.group, data.present).map((spec) => chartCard(spec, data, {
        domain, overlay: view.overlay && view.group !== 'context', baseline, events: store.state.events, onPoint: (sid) => navigate(`#/session/${sid}`),
      })));
  };
  draw();
}

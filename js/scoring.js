// Scoring, bands, derived scores and time logic. Pure functions, no DOM.
import { copyStats, freeStats, uniqueLines } from './typing.js';
import { COPY_ERROR_ORDER, FREE_ERROR_ORDER, LETTERS } from './content.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const sum = (arr) => arr.reduce((a, b) => a + b, 0);
const allNums = (arr) => Array.isArray(arr) && arr.length > 0 && arr.every(isNum);
export const mean = (arr) => (arr.length ? sum(arr) / arr.length : null);

// ---------- PHQ-9 ----------
export function phqTotal(items) {
  return allNums(items) && items.length === 9 ? sum(items) : null;
}
export function phqBand(total) {
  if (!isNum(total)) return null;
  if (total <= 4) return 'minimal';
  if (total <= 9) return 'mild';
  if (total <= 14) return 'moderate';
  if (total <= 19) return 'moderately severe';
  return 'severe';
}
/** Items 1+2 (0-6). */
export function phqCore(items) {
  return items && isNum(items[0]) && isNum(items[1]) ? items[0] + items[1] : null;
}
export const coreMoodFlag = (core) => isNum(core) && core >= 3;
/** Items 3+4+5+7: sleep, energy, appetite, concentration. */
export function phqPhysical(items) {
  const idx = [2, 3, 4, 6];
  return items && idx.every((i) => isNum(items[i])) ? sum(idx.map((i) => items[i])) : null;
}
export const phqSafetyFlag = (items) => !!items && isNum(items[8]) && items[8] > 0;

// ---------- GAD-7 ----------
export function gadTotal(items) {
  return allNums(items) && items.length === 7 ? sum(items) : null;
}
export function gadBand(total) {
  if (!isNum(total)) return null;
  if (total <= 4) return 'minimal';
  if (total <= 9) return 'mild';
  if (total <= 14) return 'moderate';
  return 'severe';
}
export const gadIrritability = (items) => (items && isNum(items[5]) ? items[5] : null);

// ---------- Pleasure ----------
// enjoy values: number 0-3, 'na' (didn't happen), or null (unanswered)
export function wantTotal(want) {
  return allNums(want) && want.length === 5 ? sum(want) : null;
}
export function enjoyMean(enjoy) {
  const vals = (enjoy || []).filter(isNum);
  return vals.length ? mean(vals) : null;
}
/** Food Want minus mean of the four non-food Want ratings. */
export function foodGap(want) {
  if (!(allNums(want) && want.length === 5)) return null;
  return want[1] - mean([want[0], want[2], want[3], want[4]]);
}

// ---------- Hormone / energy ----------
const subtotal = (items, idx) => (items && idx.every((i) => isNum(items[i])) ? sum(idx.map((i) => items[i])) : null);
export const estrogenSubtotal = (items) => subtotal(items, [0, 1, 2, 3, 4, 5, 6]);
export const hotFlashSubtotal = (items) => subtotal(items, [0, 1]);
export const energySubtotal = (items) => subtotal(items, [7, 8, 9]);
export const hotFlashFlag = (items) => {
  const v = hotFlashSubtotal(items);
  if (v !== null) return v >= 1;
  return !!items && ((isNum(items[0]) && items[0] > 0) || (isNum(items[1]) && items[1] > 0));
};

// ---------- Dates ----------
function localMidnight(d) {
  const x = new Date(d);
  return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
}
/** Whole calendar days from a to b (local time). */
export function calendarDaysBetween(a, b) {
  return Math.round((localMidnight(b) - localMidnight(a)) / 86400000);
}
export function localDateKey(d) {
  const x = new Date(d);
  const p = (n) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}

// ---------- Every-2-weeks logic ----------
/** PHQ-9/GAD-7 are due if never completed, or 13+ calendar days since the last completion. */
export function isMoodDue(lastCompletion, now = new Date()) {
  if (!lastCompletion) return true;
  return calendarDaysBetween(lastCompletion, now) >= 13;
}
/** Date of the most recent session with a complete PHQ-9 or GAD-7 (excluding one session id). */
export function lastMoodCompletion(sessions, excludeId = null) {
  let best = null;
  for (const s of sessions) {
    if (s.id === excludeId || s.moodIncluded === false) continue;
    if (phqTotal(s.phq) === null && gadTotal(s.gad) === null) continue;
    if (!best || new Date(s.date) > new Date(best)) best = s.date;
  }
  return best;
}

// ---------- Letter rotation ----------
export function nextLetter(prev) {
  const i = LETTERS.indexOf(prev);
  return i < 0 ? LETTERS[0] : LETTERS[(i + 1) % LETTERS.length];
}
/** Letter for a session: the one after the most recent earlier session that recorded a letter. */
export function letterForSession(sessions, date = new Date(), excludeId = null) {
  let prev = null;
  for (const s of sessions) {
    if (s.id === excludeId || !s.fluency?.letter) continue;
    if (new Date(s.date) >= new Date(date)) continue;
    if (!prev || new Date(s.date) > new Date(prev.date)) prev = s;
  }
  return nextLetter(prev ? prev.fluency.letter : null);
}

// ---------- Baseline ----------
/** Ids of baseline sessions: a custom date range, or by default the first 4 sessions. */
export function baselineIds(sessions, baseline) {
  const sorted = [...sessions].filter((s) => s.status === 'complete').sort((a, b) => new Date(a.date) - new Date(b.date));
  if (baseline && baseline.mode === 'range' && baseline.start && baseline.end) {
    return new Set(
      sorted.filter((s) => {
        const k = localDateKey(s.date);
        return k >= baseline.start && k <= baseline.end;
      }).map((s) => s.id)
    );
  }
  const n = baseline?.count || 4;
  return new Set(sorted.slice(0, n).map((s) => s.id));
}
/** Mean and sample SD. Band is shown once n >= 3. */
export function stats(values) {
  const v = values.filter(isNum);
  if (!v.length) return { n: 0, mean: null, sd: null };
  const m = mean(v);
  const sd = v.length > 1 ? Math.sqrt(sum(v.map((x) => (x - m) ** 2)) / (v.length - 1)) : null;
  return { n: v.length, mean: m, sd };
}

// ---------- Rolling average ----------
/** For each point, the mean of all points in the trailing window (default 28 days, inclusive). */
export function rollingAverage(points, days = 28) {
  const sorted = [...points].filter((p) => isNum(p.v)).sort((a, b) => a.t - b.t);
  const win = days * 86400000;
  return sorted.map((p) => {
    const inWin = sorted.filter((q) => q.t <= p.t && q.t > p.t - win);
    return { t: p.t, v: mean(inWin.map((q) => q.v)) };
  });
}

// ---------- Derived metrics for one session ----------
export const INPUT_TYPES = ['phone', 'hardware'];
export const FLUENCY_MODES = ['tap', 'type'];

export function fluencyCount(task, mode) {
  if (!task) return null;
  if (mode === 'type') return task.words ? uniqueLines(task.words.join('\n')).length : isNum(task.count) ? task.count : null;
  return isNum(task.count) ? task.count : null;
}

/** Flat map of metric id -> number (or null). */
export function derive(s) {
  const m = {};
  const c = s.context || {};
  m.sleep = isNum(c.sleep) ? c.sleep : null;
  m.pain = isNum(c.pain) ? c.pain : null;

  // PHQ/GAD answers are ignored when the section was switched off for this session.
  const phq = s.moodIncluded === false ? null : s.phq;
  const gad = s.moodIncluded === false ? null : s.gad;
  m.phq_total = phqTotal(phq);
  m.phq_core = phqCore(phq);
  m.phq_physical = phqPhysical(phq);
  m.phq_item9 = phq && isNum(phq[8]) ? phq[8] : null;
  m.gad_total = gadTotal(gad);
  m.gad_irritability = gadIrritability(gad);

  const p = s.pleasure || {};
  m.want_total = wantTotal(p.want);
  m.enjoy_mean = enjoyMean(p.enjoy);
  m.initiations = isNum(p.initiations) ? p.initiations : null;
  m.food_gap = foodGap(p.want);

  const h = s.hormone || {};
  m.estrogen = estrogenSubtotal(h.items);
  m.hotflash = hotFlashSubtotal(h.items);
  m.energy = energySubtotal(h.items);
  m.libido = isNum(h.libido) ? h.libido : null;

  for (const r of s.typing?.rounds || []) {
    const it = r.input;
    if (r.copy && r.copy.ops) {
      const cs = copyStats(r.copy.ops, r.copy.targetCount, r.copy.ms);
      m[`copy_wpm.${it}`] = cs.wpm;
      m[`copy_err.${it}`] = cs.per100;
      for (const k of COPY_ERROR_ORDER) m[`copy_err_${k}.${it}`] = cs.byTypePer100[k] || 0;
      m[`copy_bs.${it}`] = isNum(r.copy.backspaces) ? r.copy.backspaces : null;
    }
    if (r.free && typeof r.free.text === 'string') {
      const fs = freeStats(r.free);
      m[`free_words.${it}`] = fs.words;
      m[`free_err.${it}`] = fs.per100;
      for (const k of FREE_ERROR_ORDER) m[`free_err_${k}.${it}`] = fs.byTypePer100[k] || 0;
      m[`free_bs.${it}`] = isNum(r.free.backspaces) ? r.free.backspaces : null;
    }
  }

  const f = s.fluency || {};
  if (f.letter && f.letterTask) {
    const v = fluencyCount(f.letterTask, f.letterTask.mode);
    if (v !== null) m[`flu_${f.letter}.${f.letterTask.mode}`] = v;
  }
  if (f.animalTask) {
    const v = fluencyCount(f.animalTask, f.animalTask.mode);
    if (v !== null) m[`flu_animals.${f.animalTask.mode}`] = v;
  }

  const sr = s.self || {};
  m.self_focus = isNum(sr.focus) ? sr.focus : null;
  m.self_memory = isNum(sr.memory) ? sr.memory : null;
  m.self_words = isNum(sr.words) ? sr.words : null;
  return m;
}

/** Metrics listed on the summary screen (label, which direction is "better"). */
export const SUMMARY_METRICS = [
  { id: 'sleep', label: 'Sleep quality', dec: 0, better: 'up' },
  { id: 'pain', label: 'Head/face pain', dec: 0, better: 'down' },
  { id: 'phq_total', label: 'PHQ-9 total', dec: 0, better: 'down' },
  { id: 'phq_core', label: 'Core mood (PHQ 1+2)', dec: 0, better: 'down' },
  { id: 'phq_physical', label: 'Physical-overlap subtotal', dec: 0, better: 'down' },
  { id: 'gad_total', label: 'GAD-7 total', dec: 0, better: 'down' },
  { id: 'gad_irritability', label: 'Irritability (GAD 6)', dec: 0, better: 'down' },
  { id: 'want_total', label: 'Want total', dec: 0, better: 'up' },
  { id: 'enjoy_mean', label: 'Enjoy mean', dec: 2, better: 'up' },
  { id: 'initiations', label: 'Initiations', dec: 0, better: 'up' },
  { id: 'food_gap', label: 'Food gap', dec: 2, better: null },
  { id: 'estrogen', label: 'Estrogen subtotal', dec: 0, better: 'down' },
  { id: 'hotflash', label: 'Hot-flash subtotal', dec: 0, better: 'down' },
  { id: 'energy', label: 'Energy subtotal', dec: 0, better: 'down' },
  { id: 'libido', label: 'Libido (desire)', dec: 0, better: 'up' },
  { id: 'copy_wpm.phone', label: 'Copy WPM (phone)', dec: 1, better: 'up' },
  { id: 'copy_err.phone', label: 'Copy errors /100 (phone)', dec: 1, better: 'down' },
  { id: 'copy_bs.phone', label: 'Copy backspaces (phone)', dec: 0, better: null },
  { id: 'free_words.phone', label: 'Free-write words (phone)', dec: 0, better: 'up' },
  { id: 'free_err.phone', label: 'Free-write errors /100 (phone)', dec: 1, better: 'down' },
  { id: 'copy_wpm.hardware', label: 'Copy WPM (keyboard)', dec: 1, better: 'up' },
  { id: 'copy_err.hardware', label: 'Copy errors /100 (keyboard)', dec: 1, better: 'down' },
  { id: 'free_err.hardware', label: 'Free-write errors /100 (keyboard)', dec: 1, better: 'down' },
  { id: 'letter', label: 'Letter fluency', dec: 0, better: 'up' },
  { id: 'animals', label: 'Animals', dec: 0, better: 'up' },
  { id: 'self_focus', label: 'Focus (self)', dec: 0, better: 'up' },
  { id: 'self_memory', label: 'Memory (self)', dec: 0, better: 'up' },
  { id: 'self_words', label: 'Word-finding (self)', dec: 0, better: 'up' },
];

/** For summary rows whose metric id depends on the session (letter / mode). */
export function resolveMetricId(id, session) {
  const f = session.fluency || {};
  if (id === 'letter') return f.letter && f.letterTask ? `flu_${f.letter}.${f.letterTask.mode}` : null;
  if (id === 'animals') return f.animalTask ? `flu_animals.${f.animalTask.mode}` : null;
  return id;
}

/**
 * Summary comparison for one session: value now, value at the latest earlier session that has the metric,
 * baseline mean, and changes.
 */
export function compareSession(session, sessions, baselineSet) {
  const sorted = [...sessions].sort((a, b) => new Date(a.date) - new Date(b.date));
  const cache = new Map(sorted.map((s) => [s.id, derive(s)]));
  const now = cache.get(session.id) || derive(session);
  const rows = [];
  for (const def of SUMMARY_METRICS) {
    const id = resolveMetricId(def.id, session);
    if (!id) continue;
    const v = now[id];
    if (!isNum(v)) continue;
    let prev = null;
    for (const s of sorted) {
      if (s.id === session.id || new Date(s.date) >= new Date(session.date)) continue;
      const pv = cache.get(s.id)[id];
      if (isNum(pv)) prev = pv;
    }
    const base = stats(sorted.filter((s) => baselineSet.has(s.id)).map((s) => cache.get(s.id)[id]));
    const label = def.id === 'letter' ? `Letter fluency (${session.fluency.letter})` : def.label;
    rows.push({
      id, label, dec: def.dec, better: def.better, value: v, prev,
      dPrev: isNum(prev) ? v - prev : null,
      base: base.mean, baseN: base.n, baseSd: base.sd,
      dBase: isNum(base.mean) ? v - base.mean : null,
    });
  }
  return rows;
}

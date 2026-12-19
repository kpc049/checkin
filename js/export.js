// CSV / JSON / ICS export and import. The builders are pure; shareOrDownload touches the browser.
import { derive, phqBand, gadBand, localDateKey } from './scoring.js';
import { copyStats, freeStats } from './typing.js';
import { COPY_ERROR_ORDER, FREE_ERROR_ORDER } from './content.js';

export const APP_ID = 'weekly-checkin';
export const BACKUP_VERSION = 1;

export function csvEscape(v) {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const toCsv = (header, rows) => [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\r\n') + '\r\n';

export function sessionColumns() {
  const cols = ['session_id', 'date', 'time', 'status', 'demo', 'skipped_sections', 'sleep', 'pain', 'note', 'phq_gad_included'];
  for (let i = 1; i <= 9; i++) cols.push(`phq${i}`);
  cols.push('phq_total', 'phq_band', 'phq_core_mood', 'phq_core_flag', 'phq_physical_overlap');
  for (let i = 1; i <= 7; i++) cols.push(`gad${i}`);
  cols.push('gad_total', 'gad_band', 'gad_irritability');
  for (let i = 1; i <= 5; i++) cols.push(`want${i}`);
  for (let i = 1; i <= 5; i++) cols.push(`enjoy${i}`);
  cols.push('initiations', 'want_total', 'enjoy_mean', 'food_gap');
  for (let i = 1; i <= 10; i++) cols.push(`sign${i}`);
  cols.push('estrogen_subtotal', 'hotflash_subtotal', 'energy_subtotal', 'libido', 'libido_note');
  for (const it of ['phone', 'hardware']) {
    cols.push(`copy_wpm_${it}`, `copy_seconds_${it}`, `copy_errors_${it}`, `copy_errors_per100_${it}`);
    for (const k of COPY_ERROR_ORDER) cols.push(`copy_${k}_${it}`);
    cols.push(`copy_backspaces_${it}`, `copy_text_${it}`);
    cols.push(`free_words_${it}`, `free_errors_${it}`, `free_errors_per100_${it}`);
    for (const k of FREE_ERROR_ORDER) cols.push(`free_${k}_${it}`);
    cols.push(`free_backspaces_${it}`, `free_text_${it}`);
  }
  cols.push('fluency_letter', 'fluency_letter_mode', 'fluency_letter_count', 'fluency_letter_words', 'fluency_animals_mode', 'fluency_animals_count', 'fluency_animals_words');
  cols.push('self_focus', 'self_memory', 'self_wordfinding');
  return cols;
}

export function sessionRow(s) {
  const m = derive(s);
  const d = new Date(s.date);
  const r = {
    session_id: s.id, date: localDateKey(d), time: d.toTimeString().slice(0, 5), status: s.status, demo: s.demo ? 1 : 0,
    skipped_sections: Object.keys(s.skipped || {}).filter((k) => s.skipped[k]).join(' '),
    sleep: m.sleep, pain: m.pain, note: s.context?.note || '', phq_gad_included: s.moodIncluded === false ? 0 : 1,
  };
  const mood = s.moodIncluded !== false;
  for (let i = 0; i < 9; i++) r[`phq${i + 1}`] = mood ? s.phq?.[i] : null;
  Object.assign(r, { phq_total: m.phq_total, phq_band: phqBand(m.phq_total), phq_core_mood: m.phq_core, phq_core_flag: m.phq_core === null ? null : m.phq_core >= 3 ? 1 : 0, phq_physical_overlap: m.phq_physical });
  for (let i = 0; i < 7; i++) r[`gad${i + 1}`] = mood ? s.gad?.[i] : null;
  Object.assign(r, { gad_total: m.gad_total, gad_band: gadBand(m.gad_total), gad_irritability: m.gad_irritability });
  for (let i = 0; i < 5; i++) r[`want${i + 1}`] = s.pleasure?.want?.[i];
  for (let i = 0; i < 5; i++) { const e = s.pleasure?.enjoy?.[i]; r[`enjoy${i + 1}`] = e === 'na' ? 'didnt_happen' : e; }
  Object.assign(r, { initiations: m.initiations, want_total: m.want_total, enjoy_mean: m.enjoy_mean, food_gap: m.food_gap });
  for (let i = 0; i < 10; i++) r[`sign${i + 1}`] = s.hormone?.items?.[i];
  Object.assign(r, { estrogen_subtotal: m.estrogen, hotflash_subtotal: m.hotflash, energy_subtotal: m.energy, libido: m.libido, libido_note: s.hormone?.libidoNote || '' });
  for (const round of s.typing?.rounds || []) {
    const it = round.input;
    if (round.copy?.ops) {
      const st = copyStats(round.copy.ops, round.copy.targetCount, round.copy.ms);
      Object.assign(r, { [`copy_wpm_${it}`]: st.wpm, [`copy_seconds_${it}`]: round.copy.ms / 1000, [`copy_errors_${it}`]: st.errors, [`copy_errors_per100_${it}`]: st.per100, [`copy_backspaces_${it}`]: round.copy.backspaces, [`copy_text_${it}`]: round.copy.text });
      for (const k of COPY_ERROR_ORDER) r[`copy_${k}_${it}`] = st.byType[k] || 0;
    }
    if (round.free) {
      const st = freeStats(round.free);
      Object.assign(r, { [`free_words_${it}`]: st.words, [`free_errors_${it}`]: st.errors, [`free_errors_per100_${it}`]: st.per100, [`free_backspaces_${it}`]: round.free.backspaces, [`free_text_${it}`]: round.free.text });
      for (const k of FREE_ERROR_ORDER) r[`free_${k}_${it}`] = st.byType[k] || 0;
    }
  }
  const f = s.fluency || {};
  if (f.letterTask) Object.assign(r, { fluency_letter: f.letter, fluency_letter_mode: f.letterTask.mode, fluency_letter_count: f.letterTask.count, fluency_letter_words: (f.letterTask.words || []).join(' ') });
  if (f.animalTask) Object.assign(r, { fluency_animals_mode: f.animalTask.mode, fluency_animals_count: f.animalTask.count, fluency_animals_words: (f.animalTask.words || []).join(' ') });
  Object.assign(r, { self_focus: m.self_focus, self_memory: m.self_memory, self_wordfinding: m.self_words });
  return r;
}

export function sessionsCsv(sessions) {
  const cols = sessionColumns();
  const sorted = [...sessions].sort((a, b) => new Date(a.date) - new Date(b.date));
  return toCsv(cols, sorted.map((s) => { const r = sessionRow(s); return cols.map((c) => r[c]); }));
}

export function eventsCsv(events, categoryLabel = (c) => c) {
  const cols = ['event_id', 'category', 'label', 'start_date', 'end_date', 'approximate', 'note', 'demo'];
  return toCsv(cols, events.map((e) => [e.id, categoryLabel(e.category), e.label, e.start || '', e.end || '', e.approx ? 1 : 0, e.note || '', e.demo ? 1 : 0]));
}

export function backupJson(state) {
  return JSON.stringify({ app: APP_ID, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), sessions: state.sessions, events: state.events, settings: state.settings }, null, 1);
}

/** Parse and check a backup file. Throws a readable error if it isn't one. */
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('That file isn’t valid JSON.'); }
  if (!data || data.app !== APP_ID) throw new Error('That file isn’t a Weekly Check-in backup.');
  if (!Array.isArray(data.sessions) || !Array.isArray(data.events)) throw new Error('The backup is missing sessions or events.');
  for (const s of data.sessions) if (!s.id || !s.date) throw new Error('A session in the backup is missing its id or date.');
  return data;
}

// ---------- ICS ----------
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const p2 = (n) => String(n).padStart(2, '0');
const icsLocal = (d) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}00`;
const icsUtc = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** Next occurrence (on or after `from`) of a weekday ('MO'..) at HH:MM local time. */
export function nextOccurrence(day, time, from = new Date()) {
  const [hh, mm] = time.split(':').map(Number);
  const target = DAYS.indexOf(day);
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate(), hh, mm, 0, 0);
  let add = (target - d.getDay() + 7) % 7;
  if (add === 0 && d < from) add = 7;
  d.setDate(d.getDate() + add);
  return d;
}

export function buildIcs(day, time, { now = new Date(), url = '' } = {}) {
  const start = nextOccurrence(day, time, now);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Weekly Check-in//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:weekly-checkin-${icsUtc(now)}@local`,
    `DTSTAMP:${icsUtc(now)}`,
    `DTSTART:${icsLocal(start)}`,
    'DURATION:PT30M',
    `RRULE:FREQ=WEEKLY;BYDAY=${day}`,
    'SUMMARY:Weekly check-in',
    `DESCRIPTION:Open the Check-in app and start this week's check-in.${url ? '\\n' + url : ''}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Weekly check-in', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.join('\r\n') + '\r\n';
}

// ---------- share / download ----------
export async function shareOrDownload(filename, mime, content) {
  const blob = new Blob([content], { type: mime });
  try {
    const file = new File([blob], filename, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelled';
    // fall through to download
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

export const stamp = (d = new Date()) => localDateKey(d);

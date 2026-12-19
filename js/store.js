// In-memory copy of everything in IndexedDB, plus save helpers.
import * as db from './db.js';
import { baselineIds, isMoodDue, lastMoodCompletion, letterForSession } from './scoring.js';

export const state = { sessions: [], events: [], settings: {} };

const DEFAULT_SETTINGS = {
  baseline: { mode: 'default', count: 4, start: '', end: '' },
  fluencyMode: 'tap',
  lastBackupAt: null,
  seeded: false,
  reminder: { day: 'SU', time: '10:00' },
};

export const SEED_EVENTS = [
  { category: 'other', label: 'Last menstrual period', start: '2023-07-15', end: null, approx: true, note: 'July 2023 (approximate).' },
  { category: 'illness', label: 'Head/face pain began', start: '2023-08-15', end: null, approx: true, note: 'August 2023 (approximate).' },
  { category: 'med', label: 'Topiramate', start: '2025-06-01', end: '2025-08-31', approx: true, note: 'Mid-2025. Placeholder dates: edit to the real start and end.' },
  { category: 'med', label: 'Topiramate', start: '2026-04-01', end: '2026-04-30', approx: true, note: 'April 2026. Placeholder dates: edit to the real start and end.' },
  { category: 'eating', label: 'Started raising energy intake', start: '2026-05-15', end: null, approx: true, note: 'May 2026.' },
  { category: 'med', label: 'Bupropion started', start: null, end: null, approx: true, note: 'Add the start date.' },
];

export async function load() {
  const [sessions, events, settings] = await Promise.all([db.getAll('sessions'), db.getAll('events'), db.kvGet('settings', {})]);
  state.sessions = sessions;
  state.events = events;
  state.settings = { ...DEFAULT_SETTINGS, ...settings, baseline: { ...DEFAULT_SETTINGS.baseline, ...(settings.baseline || {}) } };
  if (!state.settings.seeded) {
    const seeded = SEED_EVENTS.map((e) => ({ ...e, id: db.uid() }));
    await db.putMany('events', seeded);
    state.events.push(...seeded);
    await saveSettings({ seeded: true });
  }
  sortAll();
}

function sortAll() {
  state.sessions.sort((a, b) => new Date(a.date) - new Date(b.date));
  state.events.sort((a, b) => String(a.start || '9999').localeCompare(String(b.start || '9999')));
}

export async function saveSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  await db.kvSet('settings', state.settings);
}

export async function saveSession(s) {
  s.updatedAt = new Date().toISOString();
  // Update memory first (synchronously) so screens rendered right after a save see the change.
  const i = state.sessions.findIndex((x) => x.id === s.id);
  const copy = JSON.parse(JSON.stringify(s));
  if (i >= 0) state.sessions[i] = copy; else state.sessions.push(copy);
  sortAll();
  await db.put('sessions', s);
}
export async function deleteSession(id) {
  await db.del('sessions', id);
  state.sessions = state.sessions.filter((s) => s.id !== id);
}
export const getSession = (id) => {
  const s = state.sessions.find((x) => x.id === id);
  return s ? JSON.parse(JSON.stringify(s)) : null;
};

export async function saveEvent(e) {
  if (!e.id) e.id = db.uid();
  await db.put('events', e);
  const i = state.events.findIndex((x) => x.id === e.id);
  if (i >= 0) state.events[i] = { ...e }; else state.events.push({ ...e });
  sortAll();
}
export async function deleteEvent(id) {
  await db.del('events', id);
  state.events = state.events.filter((e) => e.id !== id);
}

export const inProgress = () => [...state.sessions].reverse().find((s) => s.status === 'in_progress') || null;
export const completed = () => state.sessions.filter((s) => s.status === 'complete');
export const baselineSet = () => baselineIds(state.sessions, state.settings.baseline);
export const hasDemo = () => state.sessions.some((s) => s.demo) || state.events.some((e) => e.demo);

export async function newSession() {
  const now = new Date();
  const last = lastMoodCompletion(state.sessions);
  const s = {
    id: db.uid(),
    date: now.toISOString(),
    createdAt: now.toISOString(),
    status: 'in_progress',
    pos: null,
    skipped: {},
    moodIncluded: isMoodDue(last, now),
    context: {},
    phq: new Array(9).fill(null),
    gad: new Array(7).fill(null),
    pleasure: { want: new Array(5).fill(null), enjoy: new Array(5).fill(null), initiations: null },
    hormone: { items: new Array(10).fill(null), libido: null, libidoNote: '' },
    typing: { rounds: [{ input: 'phone' }] },
    fluency: { letter: letterForSession(state.sessions, now), letterAuto: true },
    self: {},
  };
  await saveSession(s);
  return s;
}

export async function replaceAll({ sessions, events, settings }) {
  await Promise.all([db.clear('sessions'), db.clear('events')]);
  await db.putMany('sessions', sessions || []);
  await db.putMany('events', events || []);
  state.sessions = JSON.parse(JSON.stringify(sessions || []));
  state.events = JSON.parse(JSON.stringify(events || []));
  if (settings) await saveSettings({ ...settings, seeded: true });
  sortAll();
}

export async function addMany(sessions, events) {
  await db.putMany('sessions', sessions);
  await db.putMany('events', events);
  state.sessions.push(...JSON.parse(JSON.stringify(sessions)));
  state.events.push(...JSON.parse(JSON.stringify(events)));
  sortAll();
}

export async function removeDemo() {
  const ds = state.sessions.filter((s) => s.demo), de = state.events.filter((e) => e.demo);
  for (const s of ds) await db.del('sessions', s.id);
  for (const e of de) await db.del('events', e.id);
  state.sessions = state.sessions.filter((s) => !s.demo);
  state.events = state.events.filter((e) => !e.demo);
}

export async function eraseEverything() {
  await Promise.all([db.clear('sessions'), db.clear('events'), db.clear('kv')]);
  state.sessions = []; state.events = [];
  state.settings = { ...DEFAULT_SETTINGS };
}

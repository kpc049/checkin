// Home, history, session detail, events, settings ("More") and the doctor summary.
import { h, mount, sheet, toast, confirmBox, fmtDate, fmtDateTime, fmtDay, fmtNum, info } from './ui.js';
import * as store from './store.js';
import * as S from './scoring.js';
import { EVENT_CATEGORIES } from './content.js';
import { summaryView, copyResultView, freeResultView } from './wizard.js';
import { sessionsCsv, eventsCsv, backupJson, parseBackup, buildIcs, shareOrDownload, stamp } from './export.js';
import { makeDemo } from './demo.js';
import { buildData, chartSpecs, chartCard } from './trends.js';
import { isPersisted, requestPersist } from './db.js';

const catLabel = (id) => EVENT_CATEGORIES.find((c) => c.id === id)?.label || id;
const daysAgo = (iso) => (iso ? S.calendarDaysBetween(iso, new Date()) : null);

function eventWhen(e) {
  if (!e.start) return 'Date needed';
  const t = (e.approx ? '~' : '') + fmtDay(e.start);
  return e.end ? `${t} – ${(e.approx ? '~' : '') + fmtDay(e.end)}` : t;
}

// ---------------- Home ----------------
export function renderHome(root, navigate) {
  const st = store.state;
  const ip = store.inProgress();
  const done = store.completed();
  const last = done[done.length - 1];
  const lastMood = S.lastMoodCompletion(st.sessions, ip?.id);
  const moodDue = S.isMoodDue(lastMood, new Date());
  const backupDays = daysAgo(st.settings.lastBackupAt);
  const needsNudge = st.sessions.some((s) => !s.demo) && (backupDays === null || backupDays >= 30);

  const start = async () => { const s = await store.newSession(); navigate(`#/checkin/${s.id}`); };
  mount(root, 
    h('h1', {}, 'Weekly check-in'),
    store.hasDemo() ? h('div', { class: 'banner-demo' }, h('span', {}, 'Demo data is loaded.'), h('a', { href: '#/more' }, 'Remove')) : null,
    ip
      ? h('div', { class: 'stack' },
          h('button', { class: 'btn primary block big', onclick: () => navigate(`#/checkin/${ip.id}`) }, 'Resume check-in'),
          h('p', { class: 'small muted', style: { textAlign: 'center' } }, `Started ${fmtDateTime(ip.date)}`),
          h('button', { class: 'btn link block', onclick: async () => {
            if (await confirmBox('Discard this check-in?', 'Everything entered in this unfinished check-in will be deleted.', 'Discard', true)) { await store.deleteSession(ip.id); renderHome(root, navigate); }
          } }, 'Discard unfinished check-in'))
      : h('button', { class: 'btn primary block big', onclick: start }, 'Start weekly check-in'),
    h('div', { class: 'card' },
      h('div', { class: 'kv' },
        h('span', {}, 'Last check-in'), h('span', { class: 'muted' }, last ? `${fmtDate(last.date, { month: 'short', day: 'numeric' })} (${daysAgo(last.date)} d ago)` : 'none yet'),
        h('span', {}, 'PHQ-9 / GAD-7'), h('span', { class: 'muted' }, moodDue ? 'due this week' : `next due in ${13 - daysAgo(lastMood)} d`),
        h('span', {}, 'Next letter'), h('span', { class: 'muted' }, S.letterForSession(st.sessions, new Date(), ip?.id)))),
    h('div', { class: needsNudge ? 'card warn' : 'card' },
      h('div', { class: 'row between' }, h('b', {}, 'Last backup'), h('span', {}, backupDays === null ? 'never' : backupDays === 0 ? 'today' : `${backupDays} day${backupDays === 1 ? '' : 's'} ago`)),
      needsNudge ? h('p', { class: 'small' }, 'It’s been a while. A backup takes a few seconds.') : null,
      h('p', { class: 'small muted' }, 'Your data lives only on this phone. It could be lost if the app is removed or the browser’s website data is cleared. Save a backup file somewhere safe now and then.'),
      h('button', { class: 'btn block', onclick: () => doBackup(() => renderHome(root, navigate)) }, 'Back up now')),
    h('div', { class: 'row gap' },
      h('a', { class: 'btn', href: '#/trends' }, 'Trends'),
      h('a', { class: 'btn', href: '#/events' }, 'Add event')),
  );
}

async function doBackup(after) {
  const res = await shareOrDownload(`checkin-backup-${stamp()}.json`, 'application/json', backupJson(store.state));
  if (res !== 'cancelled') { await store.saveSettings({ lastBackupAt: new Date().toISOString() }); toast('Backup saved.'); after && after(); }
}

// ---------------- History ----------------
export function renderHistory(root, navigate) {
  const list = [...store.state.sessions].reverse();
  const bset = store.baselineSet();
  mount(root, 
    h('h1', {}, 'History'),
    list.length ? null : h('p', { class: 'muted' }, 'No sessions yet.'),
    h('ul', { class: 'list card' }, list.map((s) => {
      const m = S.derive(s);
      const bits = [];
      if (m.phq_total !== null) bits.push(`PHQ ${m.phq_total}`);
      if (m.gad_total !== null) bits.push(`GAD ${m.gad_total}`);
      if (m.want_total !== null) bits.push(`Want ${m.want_total}`);
      if (m['copy_wpm.phone'] != null) bits.push(`${fmtNum(m['copy_wpm.phone'], 0)} wpm`);
      return h('li', {}, h('button', { class: 'list-btn', onclick: () => navigate(s.status === 'in_progress' ? `#/checkin/${s.id}` : `#/session/${s.id}`) },
        h('span', {}, h('div', {}, fmtDateTime(s.date), s.demo ? h('span', { class: 'muted small' }, ' · demo') : null),
          h('div', { class: 'small muted' }, s.status === 'in_progress' ? 'Unfinished — tap to resume' : bits.join(' · ') || 'no scores', bset.has(s.id) ? ' · baseline' : '')),
        h('span', { class: 'chev' }, '›')));
    })));
}

// ---------------- Session detail ----------------
export function renderSession(root, id, navigate) {
  const s = store.getSession(id);
  if (!s) { mount(root, h('p', {}, 'Session not found.'), h('a', { href: '#/history' }, 'Back to history')); return; }
  const dt = h('input', { type: 'datetime-local', value: toLocalInput(s.date) });
  dt.addEventListener('change', async () => {
    if (!dt.value) return;
    s.date = new Date(dt.value).toISOString();
    await store.saveSession(s); toast('Date updated.'); renderSession(root, id, navigate);
  });
  const typingBlocks = (s.typing?.rounds || []).flatMap((r, i) => [
    r.copy ? h('details', { class: 'card' }, h('summary', {}, `Copy-typing (${r.input === 'hardware' ? 'hardware keyboard' : 'phone'})`), copyResultView(r, async () => { await store.saveSession(s); renderSession(root, id, navigate); })) : null,
    r.free ? h('details', { class: 'card' }, h('summary', {}, `Free writing (${r.input === 'hardware' ? 'hardware keyboard' : 'phone'})`), freeResultView(r, async () => { await store.saveSession(s); renderSession(root, id, navigate); })) : null,
  ]);
  mount(root, 
    h('div', { class: 'row between' }, h('a', { class: 'btn link', href: '#/history' }, '‹ History'), s.demo ? h('span', { class: 'muted small' }, 'demo session') : null),
    summaryView(s, navigate),
    s.context?.note ? h('div', { class: 'card' }, h('b', {}, 'Note: '), s.context.note) : null,
    s.hormone?.libidoNote ? h('div', { class: 'card' }, h('b', {}, 'Libido, what feels different: '), s.hormone.libidoNote) : null,
    typingBlocks,
    h('label', { class: 'field' }, h('span', {}, 'Date and time of this session'), dt),
    h('div', { class: 'stack' },
      h('button', { class: 'btn block', onclick: () => navigate(`#/checkin/${s.id}`) }, 'Edit answers'),
      h('button', { class: 'btn danger block', onclick: async () => {
        if (await confirmBox('Delete this session?', `The session from ${fmtDateTime(s.date)} will be permanently deleted. This can’t be undone (unless you have a backup).`, 'Delete', true)) {
          await store.deleteSession(s.id); toast('Session deleted.'); navigate('#/history');
        }
      } }, 'Delete session')));
}
function toLocalInput(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ---------------- Events ----------------
export function renderEvents(root, navigate) {
  const list = [...store.state.events].sort((a, b) => String(b.start || '9999').localeCompare(String(a.start || '9999')));
  mount(root, 
    h('h1', {}, 'Events'),
    h('p', { class: 'small muted' }, 'Things that might change your scores. They show on every chart: single dates as lines, date ranges as shaded spans.'),
    h('button', { class: 'btn primary block', onclick: () => editEvent(null, () => renderEvents(root, navigate)) }, '+ Add event'),
    h('ul', { class: 'list card' }, list.map((e) => h('li', {}, h('button', { class: 'list-btn', onclick: () => editEvent(e, () => renderEvents(root, navigate)) },
      h('span', {}, h('div', {}, e.label || catLabel(e.category), e.demo ? h('span', { class: 'muted small' }, ' · demo') : null),
        h('div', { class: 'small muted' }, eventWhen(e), ' · ', catLabel(e.category))),
      h('span', { class: 'chev' }, '›'))))));
}

function editEvent(existing, after) {
  const e = existing ? { ...existing } : { category: 'med', label: '', start: '', end: null, approx: false, note: '' };
  let isRange = !!e.end;
  const cat = h('select', {}, EVENT_CATEGORIES.map((c) => h('option', { value: c.id, selected: c.id === e.category }, c.label)));
  const label = h('input', { type: 'text', value: e.label || '', placeholder: 'e.g. Estradiol 1 mg', maxlength: 60 });
  const start = h('input', { type: 'date', value: e.start || '' });
  const end = h('input', { type: 'date', value: e.end || '' });
  const endWrap = h('label', { class: 'field' + (isRange ? '' : ' hidden') }, h('span', {}, 'End date'), end);
  const startLbl = h('span', {}, isRange ? 'Start date' : 'Date');
  const modeChips = h('div', { class: 'chips' });
  const drawChips = () => modeChips.replaceChildren(
    h('button', { class: 'chip' + (!isRange ? ' on' : ''), onclick: () => { isRange = false; endWrap.classList.add('hidden'); startLbl.textContent = 'Date'; drawChips(); } }, 'Single date'),
    h('button', { class: 'chip' + (isRange ? ' on' : ''), onclick: () => { isRange = true; endWrap.classList.remove('hidden'); startLbl.textContent = 'Start date'; drawChips(); } }, 'Date range'));
  drawChips();
  const approx = h('input', { type: 'checkbox', checked: !!e.approx });
  const note = h('textarea', { rows: 3 }); note.value = e.note || '';
  const save = async () => {
    if (!label.value.trim()) { toast('Add a short label.'); return; }
    if (isRange && start.value && end.value && end.value < start.value) { toast('End date is before start date.'); return; }
    Object.assign(e, { category: cat.value, label: label.value.trim(), start: start.value || null, end: isRange ? end.value || null : null, approx: approx.checked, note: note.value });
    await store.saveEvent(e); close(); toast('Event saved.'); after();
  };
  const close = sheet(existing ? 'Edit event' : 'Add event', h('div', {},
    h('label', { class: 'field' }, h('span', {}, 'Category'), cat),
    h('label', { class: 'field' }, h('span', {}, 'Label (shown on charts)'), label),
    modeChips,
    h('label', { class: 'field' }, startLbl, start),
    endWrap,
    h('label', { class: 'toggle' }, h('span', {}, 'Approximate date'), approx),
    h('label', { class: 'field' }, h('span', {}, 'Note'), note),
    h('div', { class: 'stack' },
      h('button', { class: 'btn primary block', onclick: save }, 'Save'),
      existing ? h('button', { class: 'btn danger block', onclick: async () => {
        if (await confirmBox('Delete event?', `“${e.label}” will be permanently deleted.`, 'Delete', true)) { await store.deleteEvent(e.id); toast('Event deleted.'); after(); }
      } }, 'Delete event') : null)));
}

// ---------------- More / settings / data ----------------
export async function renderMore(root, navigate) {
  const st = store.state.settings;
  const persisted = await isPersisted();
  const rerender = () => renderMore(root, navigate);
  const bset = store.baselineSet();
  const bSessions = store.state.sessions.filter((s) => bset.has(s.id));

  // baseline controls
  const bStart = h('input', { type: 'date', value: st.baseline.start || '' });
  const bEnd = h('input', { type: 'date', value: st.baseline.end || '' });
  const custom = st.baseline.mode === 'range';
  const baselineCard = h('div', { class: 'card' },
    h('div', { class: 'row between' }, h('h2', {}, 'Baseline'), h('button', { class: 'info-btn', 'aria-label': 'About baseline', onclick: () => info('Baseline', ['Your baseline is your “before” reference. Charts show its average as a dashed line and, with 3 or more sessions, a shaded ±1 SD band. The summary compares each session with it.', 'By default it’s your first 4 check-ins. If you start something new (like estradiol), you can set the baseline to the weeks just before.']) }, 'ⓘ')),
    h('div', { class: 'chips' },
      h('button', { class: 'chip' + (!custom ? ' on' : ''), onclick: async () => { await store.saveSettings({ baseline: { ...st.baseline, mode: 'default' } }); rerender(); } }, 'First 4 sessions'),
      h('button', { class: 'chip' + (custom ? ' on' : ''), onclick: async () => { await store.saveSettings({ baseline: { ...st.baseline, mode: 'range' } }); rerender(); } }, 'Date range')),
    custom ? h('div', {},
      h('label', { class: 'field' }, h('span', {}, 'From'), bStart),
      h('label', { class: 'field' }, h('span', {}, 'To'), bEnd),
      h('button', { class: 'btn block', onclick: async () => {
        if (!bStart.value || !bEnd.value || bEnd.value < bStart.value) { toast('Pick a valid date range.'); return; }
        await store.saveSettings({ baseline: { ...st.baseline, mode: 'range', start: bStart.value, end: bEnd.value } }); toast('Baseline saved.'); rerender();
      } }, 'Save range')) : null,
    h('p', { class: 'small muted' }, bSessions.length ? `Currently ${bSessions.length} session${bSessions.length === 1 ? '' : 's'}: ${bSessions.map((s) => fmtDate(s.date, { month: 'short', day: 'numeric' })).join(', ')}.` : 'No sessions in the baseline yet.'));

  // fluency mode
  const fluCard = h('div', { class: 'card' }, h('h2', {}, 'Word-finding input'),
    h('div', { class: 'chips' },
      h('button', { class: 'chip' + (st.fluencyMode === 'tap' ? ' on' : ''), onclick: async () => { await store.saveSettings({ fluencyMode: 'tap' }); rerender(); } }, 'Say aloud + tap +1'),
      h('button', { class: 'chip' + (st.fluencyMode === 'type' ? ' on' : ''), onclick: async () => { await store.saveSettings({ fluencyMode: 'type' }); rerender(); } }, 'Type words')),
    h('p', { class: 'small muted' }, 'The mode is saved with each result, and the two modes are charted separately.'));

  // reminder
  const DAYS = [['MO', 'Monday'], ['TU', 'Tuesday'], ['WE', 'Wednesday'], ['TH', 'Thursday'], ['FR', 'Friday'], ['SA', 'Saturday'], ['SU', 'Sunday']];
  const rDay = h('select', {}, DAYS.map(([v, l]) => h('option', { value: v, selected: st.reminder.day === v }, l)));
  const rTime = h('input', { type: 'time', value: st.reminder.time });
  const remCard = h('div', { class: 'card' }, h('h2', {}, 'Calendar reminder'),
    h('p', { class: 'small muted' }, 'Creates a calendar file with a weekly repeating event. Open it and tap “Add to Calendar”.'),
    h('div', { class: 'row gap' }, rDay, rTime),
    h('button', { class: 'btn block', style: { marginTop: '10px' }, onclick: async () => {
      await store.saveSettings({ reminder: { day: rDay.value, time: rTime.value || '10:00' } });
      await shareOrDownload('weekly-checkin.ics', 'text/calendar', buildIcs(rDay.value, rTime.value || '10:00', { url: location.href.split('#')[0] }));
    } }, 'Get calendar file (.ics)'));

  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', class: 'hidden' });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0]; if (!f) return;
    try {
      const data = parseBackup(await f.text());
      const ok = await confirmBox('Restore backup?', `This replaces everything in the app with the backup from ${fmtDateTime(data.exportedAt)} (${data.sessions.length} sessions, ${data.events.length} events). Current data will be lost.`, 'Restore', true);
      if (ok) { await store.replaceAll(data); toast('Backup restored.'); rerender(); }
    } catch (err) { toast(err.message); }
    fileInput.value = '';
  });

  const dataCard = h('div', { class: 'card' }, h('h2', {}, 'Your data'),
    h('p', { class: 'small' }, 'Everything is stored only on this phone, in this app. Nothing is sent anywhere. If the app is deleted or the browser’s website data is cleared, it’s gone, so keep backup files somewhere safe (Files, iCloud Drive, email to yourself).'),
    h('p', { class: 'small muted' }, persisted ? 'Storage: protected from automatic clean-up.' : 'Storage: not yet marked as protected. Installing the app to the home screen helps.',
      persisted ? null : h('button', { class: 'btn link small', onclick: async () => { await requestPersist(); rerender(); } }, 'Ask again')),
    h('div', { class: 'stack' },
      h('button', { class: 'btn primary block', onclick: () => doBackup(rerender) }, 'Full backup (JSON)'),
      h('button', { class: 'btn block', onclick: () => fileInput.click() }, 'Restore from backup…'), fileInput,
      h('button', { class: 'btn block', onclick: () => shareOrDownload(`checkin-sessions-${stamp()}.csv`, 'text/csv', sessionsCsv(store.state.sessions)) }, 'Export sessions (CSV)'),
      h('button', { class: 'btn block', onclick: () => shareOrDownload(`checkin-events-${stamp()}.csv`, 'text/csv', eventsCsv(store.state.events, catLabel)) }, 'Export events (CSV)'),
      h('a', { class: 'btn block', href: '#/doctor' }, 'Doctor summary (print / PDF)')),
    h('p', { class: 'small muted' }, `Last backup: ${st.lastBackupAt ? fmtDateTime(st.lastBackupAt) : 'never'}.`));

  const demoOn = store.hasDemo();
  const demoCard = h('div', { class: 'card demo' }, h('h2', {}, 'Demo data'),
    h('p', { class: 'small muted' }, 'Adds 20 weeks of made-up sessions and 4 made-up events (all labelled “demo”) so you can preview the charts. Removing it deletes only demo items.'),
    demoOn
      ? h('button', { class: 'btn danger block', onclick: async () => { await store.removeDemo(); toast('Demo data removed.'); rerender(); } }, 'Remove demo data')
      : h('button', { class: 'btn block', onclick: async () => { const d = makeDemo(); await store.addMany(d.sessions, d.events); toast('Demo data loaded.'); navigate('#/trends'); } }, 'Load demo data'));

  const eraseCard = h('div', { class: 'card' }, h('h2', {}, 'Erase everything'),
    h('button', { class: 'btn danger block', onclick: async () => {
      if (await confirmBox('Erase all data?', 'All sessions, events and settings in this app will be permanently deleted. Make a backup first if you might want them. This can’t be undone.', 'Erase everything', true)) {
        await store.eraseEverything(); await store.load(); toast('All data erased.'); navigate('#/');
      }
    } }, 'Erase all data'));

  mount(root, h('h1', {}, 'More'), dataCard, baselineCard, fluCard, remCard, demoCard, eraseCard,
    h('p', { class: 'small muted' }, 'Private: no accounts, no analytics, no network requests. PHQ-9 and GAD-7 are public-domain questionnaires. The pleasure check, hormone checklist and typing measures are custom and not validated.'));
}

// ---------------- Doctor summary ----------------
export function renderDoctor(root, navigate) {
  const now = Date.now();
  const from = now - 84 * 86400000;
  const sessions = store.state.sessions.filter((s) => new Date(s.date).getTime() >= from);
  const data = buildData(sessions);
  const baseline = store.baselineSet();
  const domain = [from - 2 * 86400000, now + 2 * 86400000];
  const pick = (group, ids) => chartSpecs(group, data.present).filter((sp) => ids.some((id) => sp.id === id || sp.id.startsWith(id + '-')));
  const specs = [
    ...pick('mood', ['phq', 'core', 'phys', 'gad']),
    ...pick('pleasure', ['want', 'enjoy']),
    ...pick('hormone', ['estr', 'hf', 'energy', 'lib']),
    ...pick('typing', ['wpm', 'copyerr']),
    ...pick('words', ['letter', 'animals']),
    ...pick('context', ['sleep', 'pain']),
  ];
  const cols = [
    ['Date', null], ['PHQ-9', 'phq_total'], ['Core', 'phq_core'], ['GAD-7', 'gad_total'], ['Want', 'want_total'], ['Enjoy', 'enjoy_mean', 1],
    ['Estr.', 'estrogen'], ['HF', 'hotflash'], ['Energy', 'energy'], ['Libido', 'libido'], ['WPM', 'copy_wpm.phone', 0], ['Err/100', 'copy_err.phone', 1],
    ['Letter', 'letter'], ['Animals', 'animals'], ['Sleep', 'sleep'], ['Pain', 'pain'],
  ];
  const cell = (r, c) => {
    if (!c[1]) return fmtDate(r.s.date, { month: 'short', day: 'numeric' });
    const id = S.resolveMetricId(c[1], r.s);
    const v = id ? r.m[id] : null;
    if (c[1] === 'letter' && v != null) return `${r.s.fluency.letter} ${v}`;
    return fmtNum(v, c[2] || 0);
  };
  mount(root, h('div', { class: 'doc' },
    h('div', { class: 'row between no-print' }, h('a', { class: 'btn link', href: '#/more' }, '‹ Back'), h('button', { class: 'btn primary', onclick: () => window.print() }, 'Print / Save as PDF')),
    h('h1', {}, 'Weekly self-assessment summary'),
    h('p', { class: 'small' }, `Last 12 weeks: ${fmtDate(from)} – ${fmtDate(now)} · ${sessions.length} session${sessions.length === 1 ? '' : 's'}. Self-reported. PHQ-9 and GAD-7 bands are the standard ones; the pleasure, hormone/energy and typing measures are custom and unvalidated, meant for within-person comparison. Dashed line = baseline mean; shading = ±1 SD.`),
    store.hasDemo() ? h('p', { class: 'small', style: { fontWeight: 600 } }, 'Includes DEMO data (not real).') : null,
    h('div', { class: 'doc-charts' }, specs.map((sp) => chartCard(sp, data, { domain, overlay: false, baseline, events: store.state.events, onPoint: null, showInfo: false }))),
    h('h2', {}, 'Scores'),
    h('div', { class: 'scroll-x' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, cols.map((c) => h('th', {}, c[0])))),
      h('tbody', {}, data.rows.map((r) => h('tr', {}, cols.map((c) => h('td', {}, cell(r, c)))))))),
    h('p', { class: 'small muted' }, 'Core = PHQ-9 items 1+2 (flag at 3+). Estr. = low-estrogen signs (0–21). HF = hot flashes + night sweats (0–6). Energy = low-energy signs (0–9). WPM and Err/100 = phone copy-typing. Letter = letter fluency (letter, count in 60 s). Animals = count in 60 s.'),
    h('h2', {}, 'Event log'),
    h('table', { class: 'tbl text' },
      h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'Event'), h('th', {}, 'Category'), h('th', {}, 'Note'))),
      h('tbody', {}, [...store.state.events].map((e) => h('tr', {},
        h('td', {}, eventWhen(e)), h('td', {}, e.label), h('td', {}, catLabel(e.category)), h('td', {}, e.note || '')))))));
}

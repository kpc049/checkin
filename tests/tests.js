// Tiny in-browser test runner + unit tests. Open tests/index.html (served over http) to run.
import * as S from '../js/scoring.js';
import * as T from '../js/typing.js';
import * as X from '../js/export.js';
import { COPY_PASSAGE } from '../js/content.js';
import { makeDemo } from '../js/demo.js';

const results = [];
let group = '';
const describe = (name, fn) => { group = name; fn(); };
function test(name, fn) {
  try { fn(); results.push({ group, name, ok: true }); }
  catch (e) { results.push({ group, name, ok: false, err: e.message }); }
}
const str = (v) => JSON.stringify(v);
function eq(a, b, msg = '') { if (str(a) !== str(b)) throw new Error(`${msg} expected ${str(b)}, got ${str(a)}`); }
function near(a, b, tol = 1e-6, msg = '') { if (typeof a !== 'number' || Math.abs(a - b) > tol) throw new Error(`${msg} expected ≈${b}, got ${a}`); }
const ok = (v, msg = 'expected truthy') => { if (!v) throw new Error(msg); };

const d = (s) => new Date(s);

// ---------------- PHQ-9 ----------------
describe('PHQ-9', () => {
  test('total sums 9 items', () => eq(S.phqTotal([1, 2, 3, 0, 1, 2, 3, 0, 1]), 13));
  test('total is null if any item missing', () => eq(S.phqTotal([1, 2, 3, 0, 1, 2, 3, 0, null]), null));
  test('max total 27', () => eq(S.phqTotal(new Array(9).fill(3)), 27));
  test('bands at every boundary', () => {
    const cases = [[0, 'minimal'], [4, 'minimal'], [5, 'mild'], [9, 'mild'], [10, 'moderate'], [14, 'moderate'], [15, 'moderately severe'], [19, 'moderately severe'], [20, 'severe'], [27, 'severe']];
    for (const [t, b] of cases) eq(S.phqBand(t), b, `total ${t}:`);
    eq(S.phqBand(null), null);
  });
  test('core mood = items 1+2', () => eq(S.phqCore([2, 1, 0, 0, 0, 0, 0, 0, 0]), 3));
  test('core mood flag at 3 or more', () => { eq(S.coreMoodFlag(2), false); eq(S.coreMoodFlag(3), true); eq(S.coreMoodFlag(6), true); eq(S.coreMoodFlag(null), false); });
  test('physical overlap = items 3+4+5+7', () => eq(S.phqPhysical([3, 3, 1, 2, 3, 3, 1, 3, 3]), 1 + 2 + 3 + 1));
  test('physical overlap null if one of its items missing', () => eq(S.phqPhysical([0, 0, 1, null, 1, 0, 1, 0, 0]), null));
  test('safety flag when item 9 > 0', () => { eq(S.phqSafetyFlag([0, 0, 0, 0, 0, 0, 0, 0, 1]), true); eq(S.phqSafetyFlag([3, 3, 3, 3, 3, 3, 3, 3, 0]), false); eq(S.phqSafetyFlag(null), false); });
});

describe('GAD-7', () => {
  test('total', () => eq(S.gadTotal([1, 1, 1, 1, 1, 1, 1]), 7));
  test('total null if incomplete', () => eq(S.gadTotal([1, 1, 1, 1, 1, null, 1]), null));
  test('bands at every boundary', () => {
    for (const [t, b] of [[0, 'minimal'], [4, 'minimal'], [5, 'mild'], [9, 'mild'], [10, 'moderate'], [14, 'moderate'], [15, 'severe'], [21, 'severe']]) eq(S.gadBand(t), b, `total ${t}:`);
  });
  test('irritability is item 6', () => eq(S.gadIrritability([0, 0, 0, 0, 0, 3, 0]), 3));
});

describe('Pleasure check', () => {
  test('want total', () => eq(S.wantTotal([1, 3, 0, 2, 1]), 7));
  test('want total null if incomplete', () => eq(S.wantTotal([1, 3, null, 2, 1]), null));
  test('enjoy mean skips "didn\'t happen" and unanswered', () => near(S.enjoyMean([2, 'na', 3, null, 1]), 2));
  test('enjoy mean null when nothing happened', () => eq(S.enjoyMean(['na', 'na', 'na', 'na', 'na']), null));
  test('food gap = food want − mean of other want', () => near(S.foodGap([1, 3, 0, 1, 2]), 3 - 1));
  test('food gap negative when food pulls less', () => near(S.foodGap([3, 0, 3, 3, 3]), -3));
});

describe('Hormone / energy', () => {
  const items = [1, 2, 0, 3, 1, 0, 2, 1, 1, 3];
  test('estrogen subtotal = items 1-7', () => eq(S.estrogenSubtotal(items), 9));
  test('hot-flash subtotal = items 1+2', () => eq(S.hotFlashSubtotal(items), 3));
  test('energy subtotal = items 8-10', () => eq(S.energySubtotal(items), 5));
  test('hot-flash note shows at 1 or more', () => { eq(S.hotFlashFlag([0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), true); eq(S.hotFlashFlag([0, 0, 3, 3, 3, 3, 3, 3, 3, 3]), false); });
  test('hot-flash note shows before the rest is answered', () => eq(S.hotFlashFlag([1, null, null, null, null, null, null, null, null, null]), true));
});

describe('Every-2-weeks logic', () => {
  test('due when never done', () => eq(S.isMoodDue(null, d('2026-12-18T10:00')), true));
  test('not due at 12 days', () => eq(S.isMoodDue('2026-12-06T10:00', d('2026-12-18T10:00')), false));
  test('due at 13 days', () => eq(S.isMoodDue('2026-12-05T10:00', d('2026-12-18T10:00')), true));
  test('counts calendar days, not hours (13 days but earlier in the day)', () => eq(S.isMoodDue('2026-12-05T21:00', d('2026-12-18T07:00')), true));
  test('due at 14+ days', () => eq(S.isMoodDue('2026-12-01T10:00', d('2026-12-18T10:00')), true));
  test('last completion ignores sessions without full PHQ/GAD and skipped ones', () => {
    const full = new Array(9).fill(0), gad = new Array(7).fill(0);
    const sessions = [
      { id: 'a', date: '2026-11-01T10:00:00Z', phq: full, gad },
      { id: 'b', date: '2026-11-20T10:00:00Z', phq: new Array(9).fill(null), gad: new Array(7).fill(null) },
      { id: 'c', date: '2026-11-25T10:00:00Z', moodIncluded: false, phq: full, gad },
      { id: 'd', date: '2026-11-10T10:00:00Z', phq: full, gad: new Array(7).fill(null) },
    ];
    eq(S.lastMoodCompletion(sessions), '2026-11-10T10:00:00Z');
    eq(S.lastMoodCompletion(sessions, 'd'), '2026-11-01T10:00:00Z');
  });
});

describe('Letter rotation', () => {
  test('F → A → S → F', () => { eq(S.nextLetter('F'), 'A'); eq(S.nextLetter('A'), 'S'); eq(S.nextLetter('S'), 'F'); });
  test('starts at F', () => { eq(S.nextLetter(null), 'F'); eq(S.nextLetter(undefined), 'F'); });
  test('uses the latest earlier session with a letter', () => {
    const ss = [
      { id: '1', date: '2026-11-01T10:00:00Z', fluency: { letter: 'F' } },
      { id: '2', date: '2026-11-08T10:00:00Z', fluency: { letter: 'A' } },
      { id: '3', date: '2026-11-15T10:00:00Z', fluency: {} },
    ];
    eq(S.letterForSession(ss, d('2026-11-22T10:00:00Z')), 'S');
    eq(S.letterForSession(ss, d('2026-11-05T10:00:00Z')), 'A');
    eq(S.letterForSession([], d('2026-11-05T10:00:00Z')), 'F');
  });
  test('an override carries the rotation on from the overridden letter', () => {
    const ss = [{ id: '1', date: '2026-11-01T10:00:00Z', fluency: { letter: 'S', letterAuto: false } }];
    eq(S.letterForSession(ss, d('2026-11-08T10:00:00Z')), 'F');
  });
});

describe('Baseline, stats, rolling average', () => {
  const mk = (id, date, status = 'complete') => ({ id, date, status });
  const ss = [mk('e', '2026-02-05T10:00:00Z'), mk('a', '2026-01-01T10:00:00Z'), mk('b', '2026-01-08T10:00:00Z'), mk('x', '2026-01-10T10:00:00Z', 'in_progress'), mk('c', '2026-01-15T10:00:00Z'), mk('d', '2026-01-22T10:00:00Z')];
  test('default baseline = first 4 completed sessions', () => eq([...S.baselineIds(ss, { mode: 'default', count: 4 })].sort(), ['a', 'b', 'c', 'd']));
  test('custom date range is inclusive', () => eq([...S.baselineIds(ss, { mode: 'range', start: '2026-01-08', end: '2026-01-15' })].sort(), ['b', 'c']));
  test('mean and sample SD', () => { const r = S.stats([2, 4, 4, 4, 5, 5, 7, 9]); near(r.mean, 5); near(r.sd, 2.138089935, 1e-6); eq(r.n, 8); });
  test('stats ignore nulls', () => { const r = S.stats([null, 3, undefined, 5]); eq(r.n, 2); near(r.mean, 4); });
  test('SD null with one value', () => eq(S.stats([3]).sd, null));
  test('4-week rolling average uses trailing 28 days', () => {
    const D = 86400000;
    const pts = [{ t: 0, v: 2 }, { t: 7 * D, v: 4 }, { t: 14 * D, v: 6 }, { t: 21 * D, v: 8 }, { t: 28 * D, v: 10 }];
    const ra = S.rollingAverage(pts);
    near(ra[0].v, 2); near(ra[1].v, 3); near(ra[3].v, 5);
    near(ra[4].v, (4 + 6 + 8 + 10) / 4); // day 0 is exactly 28 days back: excluded
  });
});

// ---------------- Typing classifier ----------------
describe('Typing: tokenizing and neighbours', () => {
  test('lowercases and drops punctuation', () => eq(T.tokenize('On Tuesday, the  neighbors! It’s'), ['on', 'tuesday', 'the', 'neighbors', 'its']));
  test('passage is exactly 100 words', () => eq(T.tokenize(COPY_PASSAGE).length, 100));
  test('QWERTY neighbours', () => {
    eq(T.isQwertyNeighbor('e', 'r'), true); eq(T.isQwertyNeighbor('e', 'w'), true); eq(T.isQwertyNeighbor('e', 'd'), true);
    eq(T.isQwertyNeighbor('a', 'z'), true); eq(T.isQwertyNeighbor('n', 'm'), true); eq(T.isQwertyNeighbor('g', 't'), true);
    eq(T.isQwertyNeighbor('e', 'f'), false); eq(T.isQwertyNeighbor('q', 'z'), false); eq(T.isQwertyNeighbor('a', 'l'), false); eq(T.isQwertyNeighbor('e', 'e'), false);
  });
  test('edit distance counts a transposition as 1', () => { eq(T.editDistance('library', 'libarry'), 1); eq(T.editDistance('kitten', 'sitting'), 3); });
});

describe('Typing: substitution classes', () => {
  const C = (t, w) => T.classifySubstitution(t, w);
  test('ending: dropped -s', () => eq(C('neighbors', 'neighbor'), 'ending'));
  test('ending: added -s', () => eq(C('lot', 'lots'), 'ending'));
  test('ending: -ed vs -ing', () => eq(C('suggested', 'suggesting'), 'ending'));
  test('ending: dropped -ed', () => eq(C('drained', 'drain'), 'ending'));
  test('ending: -ied → -y', () => eq(C('worried', 'worry'), 'ending'));
  test('ending: -ing with silent e', () => eq(C('hiring', 'hire'), 'ending'));
  test('ending: dropped -ly', () => eq(C('eventually', 'eventual'), 'ending'));
  test('ending: dropped -ing', () => eq(C('parking', 'park'), 'ending'));
  test('slip: neighbouring key', () => eq(C('the', 'thr'), 'slip'));
  test('slip: neighbouring key t→g', () => eq(C('water', 'wager'), 'slip'));
  test('slip: adjacent transposition', () => eq(C('library', 'libarry'), 'slip'));
  test('slip: transposition in shovels', () => eq(C('shovels', 'shovles'), 'slip'));
  test('slip: extra key next to its neighbour', () => eq(C('the', 'thre'), 'slip'));
  test('misspelling: non-neighbour vowel swap', () => eq(C('contractor', 'contracter'), 'misspelling'));
  test('misspelling: dropped letter', () => eq(C('school', 'scool'), 'misspelling'));
  test('misspelling: doubled letter', () => eq(C('cheerful', 'cheerfull'), 'misspelling'));
  test('misspelling: two edits in a long word', () => eq(C('surprisingly', 'suprisinly'), 'misspelling'));
  test('misspelling: ≤30% of a long word', () => eq(C('donations', 'donasionz'), 'misspelling'));
  test('wrong word: unrelated', () => eq(C('children', 'kids'), 'wrong_word'));
  test('wrong word: different short function word', () => eq(C('the', 'a'), 'wrong_word'));
  test('wrong word: a → I (single letter, not a neighbour)', () => eq(C('a', 'i'), 'wrong_word'));
});

describe('Typing: alignment and omissions', () => {
  test('missing content word', () => {
    const ops = T.alignWords(['the', 'old', 'library'], ['the', 'library']);
    eq(ops.map((o) => o.op), ['match', 'del', 'match']);
    eq(T.classifyOp(ops[1]), 'missing_content');
  });
  test('missing function word', () => {
    const ops = T.alignWords(['near', 'the', 'old'], ['near', 'old']);
    eq(ops.map((o) => o.op), ['match', 'del', 'match']);
    eq(T.classifyOp(ops[1]), 'missing_function');
  });
  test('extra word', () => {
    const ops = T.alignWords(['the', 'old'], ['the', 'the', 'old']);
    eq(ops.filter((o) => o.op === 'ins').length, 1);
    eq(T.classifyOp(ops.find((o) => o.op === 'ins')), 'extra');
  });
  test('typo stays paired with its word instead of becoming missing+extra', () => {
    const ops = T.alignWords(['the', 'flooded', 'parking', 'lot'], ['the', 'floded', 'parking', 'lot']);
    eq(ops.map((o) => o.op), ['match', 'sub', 'match', 'match']);
  });
  test('perfect copy has no errors and 50 WPM at 2 minutes', () => {
    const r = T.scoreCopyTyping(COPY_PASSAGE, COPY_PASSAGE);
    const st = T.copyStats(r.ops, r.targetCount, 120000);
    eq(st.errors, 0); near(st.wpm, 50); near(st.per100, 0);
  });
  test('mixed errors are counted and classified', () => {
    let typed = COPY_PASSAGE
      .replace('On Tuesday morning, the neighbors', 'On Tuesday morning, neighbor') // missing "the" + ending
      .replace('old library', 'old libarry') // slip
      .replace('contractor', 'contracter') // misspelling
      .replace('the children wait', 'the kids wait') // wrong word
      .replace('rain or shine.', 'rain or or shine.'); // extra
    const r = T.scoreCopyTyping(COPY_PASSAGE, typed);
    const st = T.copyStats(r.ops, r.targetCount, 60000);
    eq(st.byType, { missing_function: 1, ending: 1, slip: 1, misspelling: 1, wrong_word: 1, extra: 1 });
    eq(st.errors, 6); near(st.per100, 6); near(st.wpm, 100);
  });
  test('reclassifying to "not an error" removes it from counts; auto is kept', () => {
    const r = T.scoreCopyTyping('the old library', 'the old libary');
    const op = r.ops.find((o) => o.op === 'sub');
    eq(op.auto, 'misspelling');
    op.final = 'none';
    eq(T.copyStats(r.ops, r.targetCount, 60000).errors, 0);
    eq(op.auto, 'misspelling');
  });
  test('reclassifying changes the type counts', () => {
    const r = T.scoreCopyTyping('the old library', 'the old libary');
    r.ops.find((o) => o.op === 'sub').final = 'slip';
    eq(T.copyStats(r.ops, r.targetCount, 60000).byType, { slip: 1 });
  });
  test('stopping early counts the rest as missing', () => {
    const r = T.scoreCopyTyping('one two three four', 'one two');
    eq(T.copyStats(r.ops, r.targetCount, 60000).errors, 2);
  });
});

describe('Free writing and fluency helpers', () => {
  test('word count ignores stray punctuation', () => eq(T.freeWords('I went  to the shop - and then home .').length, 8));
  test('errors per 100 from tags + missing counters', () => {
    const st = T.freeStats({ text: 'a b c d e f g h i j', tags: { 0: 'ending', 3: 'slip', 4: 'slip' }, missingSmall: 1, missingOther: 1 });
    eq(st.words, 10); eq(st.errors, 5); near(st.per100, 50);
    eq(st.byType, { ending: 1, slip: 2, missing_function: 1, missing_content: 1 });
  });
  test('exact duplicates removed from typed fluency', () => eq(T.uniqueLines('Fox\nfox\n  frog \n\nfish\nfoxes'), ['fox', 'frog', 'fish', 'foxes']));
  test('typed fluency count uses unique words', () => eq(S.fluencyCount({ mode: 'type', words: ['fox', 'fox', 'fig'] }, 'type'), 2));
});

// ---------------- Derive / compare ----------------
function fullSession(id, date, over = {}) {
  return {
    id, date, status: 'complete', moodIncluded: true, skipped: {},
    context: { sleep: 6, pain: 3 },
    phq: [1, 2, 1, 2, 1, 0, 1, 0, 0], gad: [1, 1, 1, 1, 0, 2, 0],
    pleasure: { want: [1, 3, 1, 1, 1], enjoy: [2, 2, 'na', 1, 1], initiations: 2 },
    hormone: { items: [0, 1, 2, 0, 1, 0, 1, 2, 1, 2], libido: 3 },
    typing: { rounds: [{ input: 'phone', copy: { ...T.scoreCopyTyping(COPY_PASSAGE, COPY_PASSAGE), ms: 240000, backspaces: 4 }, free: { text: 'one two three four', tags: { 1: 'slip' }, missingSmall: 0, missingOther: 0, backspaces: 2 } }] },
    fluency: { letter: 'F', letterTask: { mode: 'tap', count: 12 }, animalTask: { mode: 'tap', count: 18 } },
    self: { focus: 5, memory: 6, words: 4 },
    ...over,
  };
}
describe('Derived metrics', () => {
  const m = S.derive(fullSession('s1', '2026-12-01T10:00:00Z'));
  test('mood metrics', () => { eq(m.phq_total, 8); eq(m.phq_core, 3); eq(m.phq_physical, 1 + 2 + 1 + 1); eq(m.gad_total, 6); eq(m.gad_irritability, 2); });
  test('pleasure metrics', () => { eq(m.want_total, 7); near(m.enjoy_mean, 1.5); near(m.food_gap, 2); eq(m.initiations, 2); });
  test('hormone metrics', () => { eq(m.estrogen, 5); eq(m.hotflash, 1); eq(m.energy, 5); eq(m.libido, 3); });
  test('typing metrics keyed by input type', () => { near(m['copy_wpm.phone'], 25); eq(m['copy_err.phone'], 0); eq(m['copy_bs.phone'], 4); eq(m['free_words.phone'], 4); near(m['free_err.phone'], 25); eq(m['copy_wpm.hardware'], undefined); });
  test('fluency keyed by letter and mode', () => { eq(m['flu_F.tap'], 12); eq(m['flu_animals.tap'], 18); eq(m['flu_F.type'], undefined); });
  test('PHQ/GAD ignored when switched off for the session', () => { const m2 = S.derive(fullSession('s2', '2026-12-01T10:00:00Z', { moodIncluded: false })); eq(m2.phq_total, null); eq(m2.gad_total, null); });
  test('compare vs previous and baseline', () => {
    const a = fullSession('a', '2026-11-01T10:00:00Z', { context: { sleep: 4, pain: 3 } });
    const b = fullSession('b', '2026-11-08T10:00:00Z', { context: { sleep: 6, pain: 3 } });
    const c = fullSession('c', '2026-11-15T10:00:00Z', { context: { sleep: 9, pain: 3 } });
    const rows = S.compareSession(c, [a, b, c], new Set(['a', 'b']));
    const sleep = rows.find((r) => r.id === 'sleep');
    eq(sleep.value, 9); eq(sleep.prev, 6); eq(sleep.dPrev, 3); near(sleep.base, 5); near(sleep.dBase, 4);
    const letter = rows.find((r) => r.id === 'flu_F.tap');
    ok(letter && letter.label.includes('(F)'), 'letter row labelled with letter');
  });
  test('"vs last" skips sessions where the measure is missing', () => {
    const a = fullSession('a', '2026-11-01T10:00:00Z');
    const b = fullSession('b', '2026-11-08T10:00:00Z', { moodIncluded: false });
    const c = fullSession('c', '2026-11-15T10:00:00Z', { phq: [3, 3, 1, 2, 1, 0, 1, 0, 0] });
    const phq = S.compareSession(c, [a, b, c], new Set()).find((r) => r.id === 'phq_total');
    eq(phq.value, 11); eq(phq.prev, 8); eq(phq.dPrev, 3);
  });
});

// ---------------- Export ----------------
describe('Export', () => {
  test('CSV escaping', () => { eq(X.csvEscape('a,b'), '"a,b"'); eq(X.csvEscape('say "hi"'), '"say ""hi"""'); eq(X.csvEscape(null), ''); eq(X.csvEscape(2.5), '2.500'); eq(X.csvEscape(3), '3'); });
  test('session CSV: one row per session, header matches row width', () => {
    const csv = X.sessionsCsv([fullSession('a', '2026-11-01T10:00:00Z'), fullSession('b', '2026-11-08T10:00:00Z')]);
    const lines = csv.trim().split('\r\n');
    eq(lines.length, 3);
    ok(lines[0].startsWith('session_id,date,time'), 'header');
    ok(lines[0].includes('copy_wpm_phone') && lines[0].includes('free_errors_per100_hardware') && lines[0].includes('fluency_letter_mode'), 'typing/fluency columns');
  });
  test('"didn\'t happen" exported as didnt_happen', () => ok(X.sessionsCsv([fullSession('a', '2026-11-01T10:00:00Z')]).includes('didnt_happen')));
  test('events CSV', () => {
    const csv = X.eventsCsv([{ id: '1', category: 'med', label: 'Topiramate', start: '2025-06-01', end: '2025-08-31', approx: true, note: 'x, y' }]);
    ok(csv.includes('1,med,Topiramate,2025-06-01,2025-08-31,1,"x, y",0'));
  });
  test('backup round-trips', () => {
    const state = { sessions: [fullSession('a', '2026-11-01T10:00:00Z')], events: [], settings: { fluencyMode: 'tap' } };
    const back = X.parseBackup(X.backupJson(state));
    eq(back.sessions[0].id, 'a'); eq(back.app, 'weekly-checkin');
  });
  test('backup rejects other files', () => {
    let msg = '';
    try { X.parseBackup('{"hello":1}'); } catch (e) { msg = e.message; }
    ok(msg.includes('isn’t a Weekly Check-in backup'), msg);
    try { X.parseBackup('nope'); } catch (e) { msg = e.message; }
    ok(msg.includes('JSON'), msg);
  });
  test('next occurrence of a weekday', () => {
    const from = new Date(2026, 11, 18, 12, 0); // Fri 18 Dec 2026, noon
    eq(X.nextOccurrence('SU', '10:00', from).getDate(), 20);
    eq(X.nextOccurrence('FR', '13:00', from).getDate(), 18); // later today
    eq(X.nextOccurrence('FR', '09:00', from).getDate(), 25); // already passed today
  });
  test('ICS has a weekly rule and CRLF lines', () => {
    const ics = X.buildIcs('SU', '10:00', { now: new Date(2026, 11, 18, 12, 0) });
    ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=SU'));
    ok(ics.includes('DTSTART:20261220T100000'));
    ok(ics.includes('\r\n') && ics.startsWith('BEGIN:VCALENDAR') && ics.trim().endsWith('END:VCALENDAR'));
  });
});

describe('Demo data', () => {
  const demo = makeDemo(new Date(2026, 11, 18), 20);
  test('20 sessions, all flagged demo', () => { eq(demo.sessions.length, 20); ok(demo.sessions.every((s) => s.demo)); ok(demo.events.every((e) => e.demo)); });
  test('demo sessions produce scores', () => { const m = S.derive(demo.sessions[0]); ok(m.phq_total !== null && m['copy_wpm.phone'] > 0 && m.want_total !== null); });
  test('PHQ only every other week in demo', () => eq(demo.sessions.filter((s) => S.derive(s).phq_total !== null).length, 10));
});

// ---------------- report ----------------
const out = document.getElementById('out');
let last = null;
for (const r of results) {
  if (r.group !== last) { const h2 = document.createElement('h2'); h2.textContent = r.group; out.appendChild(h2); last = r.group; }
  const div = document.createElement('div');
  div.className = r.ok ? 'pass' : 'fail';
  div.textContent = `${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : ' — ' + r.err}`;
  out.appendChild(div);
}
const failed = results.filter((r) => !r.ok).length;
const summary = document.getElementById('summary');
summary.textContent = `${results.length - failed} passed, ${failed} failed (${results.length} tests)`;
summary.className = failed ? 'fail' : 'pass';
window.__testResults = { total: results.length, failed, failures: results.filter((r) => !r.ok) };

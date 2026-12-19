// Demo data: 20 weeks of made-up sessions, flagged demo:true so they can be wiped in one tap.
import { COPY_PASSAGE } from './content.js';
import { scoreCopyTyping } from './typing.js';
import { localDateKey } from './scoring.js';

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FREE_SENTENCES = [
  'yesterday i woke up late and had coffee', 'then i went for a short walk around the block', 'it was cold but the sun was out',
  'i answered some emails and made lunch', 'in the afternoon i read for a while', 'i called my sister and we talked about the holidays',
  'dinner was pasta with vegetables', 'i watched a show and went to bed early', 'i tried to tidy the kitchen', 'my head hurt a little in the evening',
];

export function makeDemo(now = new Date(), weeks = 20) {
  const r = rng(42);
  const noise = (a) => (r() - 0.5) * 2 * a;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const int3 = (m) => clamp(Math.round(m + noise(0.7)), 0, 3);
  const int10 = (m) => clamp(Math.round(m + noise(1.2)), 0, 10);
  const words = COPY_PASSAGE.split(/\s+/);
  const sessions = [];
  const day = 86400000;
  const startT = now.getTime() - ((weeks - 1) * 7 + 2) * day;
  const letters = ['F', 'A', 'S'];

  for (let w = 0; w < weeks; w++) {
    const d = new Date(startT + w * 7 * day);
    d.setHours(10, 15, 0, 0);
    const e = w >= 8 ? Math.min(1, (w - 8) / 6) : 0; // "estradiol" effect
    const food = w >= 5 ? Math.min(1, (w - 5) / 8) : 0; // "eating more" effect
    const mood = w % 2 === 0;
    const phq = [int3(2 - e), int3(1.8 - e), int3(2.2 - e - food * 0.5), int3(2.4 - food), int3(1.6 - food * 0.6), int3(1.2 - e * 0.5), int3(2 - e), int3(0.8), 0];
    const gad = [int3(1.6 - e * 0.6), int3(1.2), int3(1.3), int3(1.8 - e * 0.5), int3(0.7), int3(2 - e), int3(0.9)];
    const want = [int3(1 + e * 1.2), int3(2.6 - food), int3(0.9 + e), int3(1.2 + e * 0.8), int3(0.8 + e * 0.8)];
    const enjoy = [int3(1.6 + e), int3(2.2), w % 5 === 0 ? 'na' : int3(1.4 + e), int3(1.8 + e * 0.5), int3(1.2 + e)];
    const hormone = [int3(1.6 - 1.6 * e), int3(1.3 - 1.3 * e), int3(2.2 - e), int3(2 - 1.2 * e), int3(1.5 - 0.5 * e), int3(1 - 0.6 * e), int3(1.8 - e), int3(2.2 - 1.6 * food), int3(1.6 - food), int3(2.4 - 1.5 * food)];

    // corrupt the passage to make a believable typed copy
    const errRate = 0.09 - 0.05 * e;
    const typed = [];
    for (const word of words) {
      const x = r();
      if (x < errRate * 0.3) continue; // dropped word
      if (x < errRate * 0.5) { typed.push(word.replace(/(ed|s|ing|ly)([,.]?)$/, '$2') || word); continue; } // ending
      if (x < errRate * 0.8 && word.length > 3) { const i = 1 + Math.floor(r() * (word.length - 2)); typed.push(word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2)); continue; } // transposition
      if (x < errRate) { typed.push(word.replace(/e/, 'r')); continue; } // e->r slip
      typed.push(word);
    }
    const wpm = clamp(26 + 7 * e + noise(2.5), 12, 60);
    const scored = scoreCopyTyping(COPY_PASSAGE, typed.join(' '));
    const rounds = [{ input: 'phone', copy: { text: typed.join(' '), ms: Math.round((100 / wpm) * 60000), backspaces: Math.round(clamp(9 - 4 * e + noise(3), 0, 30)), targetCount: scored.targetCount, ops: scored.ops } }];
    const n = 4 + Math.round(e * 3 + noise(1));
    const text = Array.from({ length: n }, () => FREE_SENTENCES[Math.floor(r() * FREE_SENTENCES.length)]).join('. ') + '.';
    const tags = {};
    const fw = text.split(/\s+/);
    const nTags = Math.round(clamp(4 - 2.5 * e + noise(1.5), 0, 8));
    const kinds = ['ending', 'misspelling', 'wrong_word', 'slip'];
    for (let t = 0; t < nTags; t++) tags[Math.floor(r() * fw.length)] = kinds[Math.floor(r() * kinds.length)];
    rounds[0].free = { text, backspaces: Math.round(clamp(12 - 5 * e + noise(4), 0, 40)), ms: 180000, tags, missingSmall: Math.round(clamp(2 - 1.5 * e + noise(1), 0, 5)), missingOther: Math.round(clamp(1 - e + noise(0.8), 0, 3)) };
    if (w % 4 === 1) {
      const hwpm = clamp(55 + 5 * e + noise(4), 30, 90);
      const sc2 = scoreCopyTyping(COPY_PASSAGE, words.filter(() => r() > 0.02).join(' '));
      rounds.push({ input: 'hardware', copy: { text: '(demo)', ms: Math.round((100 / hwpm) * 60000), backspaces: Math.round(clamp(5 + noise(2), 0, 20)), targetCount: sc2.targetCount, ops: sc2.ops } });
    }
    const L = letters[w % 3];
    const letterBase = { F: 11, A: 9, S: 12 }[L];
    sessions.push({
      id: `demo-${w}`, demo: true, date: d.toISOString(), createdAt: d.toISOString(), completedAt: d.toISOString(), status: 'complete', pos: 'summary', skipped: {},
      moodIncluded: mood,
      context: { sleep: int10(4 + 3 * e), pain: int10(5 - 1.5 * e), note: w === 9 ? 'Demo note: had a cold midweek.' : '' },
      phq: mood ? phq : new Array(9).fill(null), gad: mood ? gad : new Array(7).fill(null),
      pleasure: { want, enjoy, initiations: Math.max(0, Math.round(2 + 3 * e + noise(1.5))) },
      hormone: { items: hormone, libido: int10(2 + 3 * e), libidoNote: '' },
      typing: { rounds },
      fluency: { letter: L, letterAuto: true, letterTask: { mode: 'tap', count: Math.max(0, Math.round(letterBase + 3 * e + noise(2))) }, animalTask: { mode: 'tap', count: Math.max(0, Math.round(16 + 4 * e + noise(2.5))) } },
      self: { focus: int10(4 + 3 * e), memory: int10(4.5 + 2 * e), words: int10(4 + 2.5 * e) },
    });
  }
  const at = (w) => localDateKey(new Date(startT + w * 7 * day - 2 * day));
  const events = [
    { id: 'demo-ev-1', demo: true, category: 'hormone', label: 'Demo: estradiol started', start: at(8), end: null, approx: false, note: 'Demo event.' },
    { id: 'demo-ev-2', demo: true, category: 'eating', label: 'Demo: eating more', start: at(5), end: null, approx: true, note: 'Demo event.' },
    { id: 'demo-ev-3', demo: true, category: 'illness', label: 'Demo: cold', start: at(9), end: at(9.6), approx: false, note: 'Demo event.' },
    { id: 'demo-ev-4', demo: true, category: 'therapy', label: 'Demo: therapy', start: at(12), end: null, approx: false, note: 'Demo event.' },
  ];
  return { sessions, events };
}

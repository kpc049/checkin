// The weekly check-in wizard: one question per screen, auto-advance, pause/resume, skip sections.
import { h, mount, sheet, toast, fmtNum, fmtSigned, fmtDateTime, confirmBox } from './ui.js';
import * as C from './content.js';
import * as S from './scoring.js';
import { scoreCopyTyping, copyStats, freeWords, freeStats, uniqueLines } from './typing.js';
import * as store from './store.js';

const SECTIONS = [
  { id: 'context', title: 'Context' },
  { id: 'mood', title: 'PHQ-9 & GAD-7' },
  { id: 'pleasure', title: 'Pleasure check' },
  { id: 'hormone', title: 'Hormone & energy signs' },
  { id: 'typing', title: 'Typing (A, B)' },
  { id: 'fluency', title: 'Word-finding (C)' },
  { id: 'self', title: 'Self-ratings (D)' },
  { id: 'summary', title: 'Summary' },
];
const sectionTitle = (id) => SECTIONS.find((x) => x.id === id)?.title || '';
const TEXT_ATTRS = { autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', autocomplete: 'off' };
const PASSAGE_WORDS = C.COPY_PASSAGE.split(/\s+/);

let cleanup = null; // stops timers when leaving a screen
function runCleanup() { if (cleanup) { const c = cleanup; cleanup = null; c(); } }

// ---------- sound (Web Audio; unlocked on a tap) ----------
let audioCtx = null;
function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* no audio */ }
}
function chime() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [0, 0.32].forEach((dt, i) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.value = i ? 660 : 880;
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + dt + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.28);
    o.connect(g).connect(audioCtx.destination);
    o.start(t0 + dt); o.stop(t0 + dt + 0.3);
  });
}
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.max(0, Math.floor(sec % 60))).padStart(2, '0')}`;

// ---------- screen list ----------
function buildScreens(s) {
  const out = [];
  const add = (section, key) => out.push({ section, key });
  add('context', 'ctx.sleep'); add('context', 'ctx.pain'); add('context', 'ctx.note');
  add('mood', 'mood.gate');
  if (s.moodIncluded) {
    for (let i = 0; i < 9; i++) {
      add('mood', `phq.${i}`);
      if (i === 8 && S.phqSafetyFlag(s.phq)) add('mood', 'phq.safety');
    }
    for (let i = 0; i < 7; i++) add('mood', `gad.${i}`);
  }
  for (let i = 0; i < 5; i++) { add('pleasure', `pl.want.${i}`); add('pleasure', `pl.enjoy.${i}`); }
  add('pleasure', 'pl.init');
  for (let i = 0; i < 10; i++) add('hormone', `h.${i}`);
  add('hormone', 'h.libido'); add('hormone', 'h.libnote');
  if (S.hotFlashFlag(s.hormone.items)) add('hormone', 'h.hfnote');
  const rounds = s.typing.rounds;
  const addRound = (r) => { add('typing', `ty.copy.${r}`); add('typing', `ty.copyrev.${r}`); add('typing', `ty.free.${r}`); add('typing', `ty.freerev.${r}`); };
  addRound(0);
  add('typing', 'ty.more');
  if (rounds.length > 1) addRound(1);
  add('fluency', 'flu.letter'); add('fluency', 'flu.animal');
  add('self', 'self.focus'); add('self', 'self.memory'); add('self', 'self.words');
  add('summary', 'summary');
  return out;
}

// ---------- main entry ----------
export function renderWizard(root, id, navigate) {
  const s = store.getSession(id);
  if (!s) { navigate('#/'); return; }
  let screens = buildScreens(s);
  let idx = Math.max(0, screens.findIndex((x) => x.key === s.pos));

  const save = () => store.saveSession(s);
  const markAnswered = (section) => { if (s.skipped[section]) delete s.skipped[section]; };

  function go(i) {
    runCleanup();
    screens = buildScreens(s);
    idx = Math.min(Math.max(0, i), screens.length - 1);
    s.pos = screens[idx].key;
    save();
    draw();
    window.scrollTo(0, 0);
  }
  const next = () => { screens = buildScreens(s); const i = screens.findIndex((x) => x.key === s.pos); go(i + 1); };
  const back = () => {
    if (idx === 0) { runCleanup(); navigate('#/'); return; }
    screens = buildScreens(s); const i = screens.findIndex((x) => x.key === s.pos); go(i - 1);
  };
  const skipSection = () => {
    const sec = screens[idx].section;
    s.skipped[sec] = true;
    const j = screens.findIndex((x, k) => k > idx && x.section !== sec);
    go(j < 0 ? screens.length - 1 : j);
  };
  const jumpTo = (sec) => go(screens.findIndex((x) => x.section === sec));
  let advanceTimer = null;
  const autoNext = () => { clearTimeout(advanceTimer); advanceTimer = setTimeout(next, 230); };

  function openSections() {
    const close = sheet('Sections', h('ul', { class: 'list' }, SECTIONS.map((sec) => {
      const status = s.skipped[sec.id] ? 'skipped' : '';
      return h('li', {}, h('button', { class: 'list-btn', onclick: () => { close(); jumpTo(sec.id); } },
        h('span', {}, sec.title), h('span', { class: 'muted small' }, status, ' ›')));
    })));
  }

  function draw() {
    const sc = screens[idx];
    const secIndex = SECTIONS.findIndex((x) => x.id === sc.section);
    mount(root, 
      h('div', { class: 'wiz-head' },
        h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: back }, '‹ Back'),
        h('div', { class: 'title' }, `${secIndex + 1}/${SECTIONS.length} · ${sectionTitle(sc.section)}`),
        h('button', { class: 'icon-btn', 'aria-label': 'Sections', onclick: openSections }, '☰'),
        sc.key !== 'summary' ? h('button', { class: 'btn link', onclick: () => { runCleanup(); save(); toast('Paused. Resume from Home.'); navigate('#/'); } }, 'Pause') : null),
      h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': screens.length, 'aria-valuenow': idx + 1 },
        h('div', { style: { width: `${((idx + 1) / screens.length) * 100}%` } })),
      h('div', { class: 'progress-text' }, `${idx + 1} of ${screens.length}`),
      h('div', { id: 'screen' }));
    const body = root.querySelector('#screen');
    renderScreen(sc, body);
    if (sc.key !== 'summary') {
      body.appendChild(h('div', { class: 'wiz-foot' },
        h('button', { class: 'btn link', onclick: skipSection }, 'Skip section'),
        body.dataset.next === 'yes' ? h('button', { class: 'btn primary', onclick: next }, 'Next ›') : null));
    }
  }

  // ----- generic question builders -----
  function optionsQ(body, { stem, text, sub, counter, options, value, onPick }) {
    if (stem) body.appendChild(h('div', { class: 'q-stem' }, stem));
    if (counter) body.appendChild(h('div', { class: 'muted small' }, counter));
    if (text) body.appendChild(h('div', { class: 'q-text' }, text));
    if (sub) body.appendChild(h('div', { class: 'q-sub' }, sub));
    const wrap = h('div', { class: 'options' }, options.map((o) =>
      h('button', {
        class: 'opt' + (value === o.value ? ' sel' : '') + (o.alt ? ' alt' : ''),
        onclick: (e) => {
          wrap.querySelectorAll('.opt').forEach((b) => b.classList.remove('sel'));
          e.currentTarget.classList.add('sel');
          onPick(o.value);
        },
      }, typeof o.value === 'number' ? h('span', { class: 'num' }, o.value) : null, h('span', {}, o.label))));
    body.appendChild(wrap);
    if (value !== null && value !== undefined) body.dataset.next = 'yes';
  }
  function scale10Q(body, { stem, text, sub, value, low, high, onPick }) {
    if (stem) body.appendChild(h('div', { class: 'q-stem' }, stem));
    body.appendChild(h('div', { class: 'q-text' }, text));
    if (sub) body.appendChild(h('div', { class: 'q-sub' }, sub));
    const grid = h('div', { class: 'scale10' }, Array.from({ length: 11 }, (_, n) =>
      h('button', {
        class: value === n ? 'sel' : '', 'aria-label': String(n),
        onclick: (e) => { grid.querySelectorAll('button').forEach((b) => b.classList.remove('sel')); e.currentTarget.classList.add('sel'); onPick(n); },
      }, n)));
    body.appendChild(grid);
    body.appendChild(h('div', { class: 'scale-ends' }, h('span', {}, `0 = ${low}`), h('span', {}, `10 = ${high}`)));
    if (typeof value === 'number') body.dataset.next = 'yes';
  }
  const pick = (section, setter) => (v) => { setter(v); markAnswered(section); save(); autoNext(); };

  // ----- each screen -----
  function renderScreen(sc, body) {
    const k = sc.key;
    const [a, b, c] = k.split('.');
    if (k === 'ctx.sleep') return scale10Q(body, { text: 'Sleep quality last night', value: s.context.sleep, low: 'very poor', high: 'excellent', onPick: pick('context', (v) => (s.context.sleep = v)) });
    if (k === 'ctx.pain') return scale10Q(body, { text: 'Head/face pain right now', value: s.context.pain, low: 'none', high: 'worst imaginable', onPick: pick('context', (v) => (s.context.pain = v)) });
    if (k === 'ctx.note') {
      body.appendChild(h('div', { class: 'q-text' }, 'Anything unusual this week?'));
      body.appendChild(h('div', { class: 'q-sub' }, 'Optional note'));
      const ta = h('textarea', { rows: 4, placeholder: 'e.g. a cold, a trip, a hard week at work…', oninput: (e) => { s.context.note = e.target.value; save(); } });
      ta.value = s.context.note || '';
      body.appendChild(ta);
      body.dataset.next = 'yes';
      return;
    }
    if (k === 'mood.gate') return moodGate(body);
    if (a === 'phq' && b === 'safety') return safetyScreen(body);
    if (a === 'phq') {
      const i = +b;
      return optionsQ(body, { stem: C.PHQ9.stem, counter: `PHQ-9 · ${i + 1} of 9`, text: C.PHQ9.items[i], options: C.FREQ_OPTIONS, value: s.phq[i], onPick: pick('mood', (v) => (s.phq[i] = v)) });
    }
    if (a === 'gad') {
      const i = +b;
      return optionsQ(body, { stem: C.GAD7.stem, counter: `GAD-7 · ${i + 1} of 7`, text: C.GAD7.items[i], options: C.FREQ_OPTIONS, value: s.gad[i], onPick: pick('mood', (v) => (s.gad[i] = v)) });
    }
    if (a === 'pl' && b === 'want') {
      const i = +c;
      return optionsQ(body, { stem: C.PLEASURE.instruction, counter: `Area ${i + 1} of 5 · Want`, text: C.PLEASURE.areas[i], sub: C.PLEASURE.wantPrompt, options: C.PLEASURE.scale, value: s.pleasure.want[i], onPick: pick('pleasure', (v) => (s.pleasure.want[i] = v)) });
    }
    if (a === 'pl' && b === 'enjoy') {
      const i = +c;
      return optionsQ(body, {
        stem: C.PLEASURE.instruction, counter: `Area ${i + 1} of 5 · Enjoy`, text: C.PLEASURE.areas[i], sub: C.PLEASURE.enjoyPrompt,
        options: [...C.PLEASURE.scale, { value: 'na', label: 'Didn’t happen', alt: true }], value: s.pleasure.enjoy[i],
        onPick: pick('pleasure', (v) => (s.pleasure.enjoy[i] = v)),
      });
    }
    if (k === 'pl.init') {
      body.appendChild(h('div', { class: 'q-stem' }, C.PLEASURE.instruction));
      body.appendChild(h('div', { class: 'q-text' }, C.PLEASURE.initiationsPrompt));
      if (typeof s.pleasure.initiations !== 'number') s.pleasure.initiations = 0;
      const out = h('output', {}, s.pleasure.initiations);
      const set = (d) => { s.pleasure.initiations = Math.max(0, s.pleasure.initiations + d); out.textContent = s.pleasure.initiations; markAnswered('pleasure'); save(); };
      body.appendChild(h('div', { class: 'stepper' },
        h('button', { 'aria-label': 'One fewer', onclick: () => set(-1) }, '−'), out, h('button', { 'aria-label': 'One more', onclick: () => set(1) }, '+')));
      body.dataset.next = 'yes';
      return;
    }
    if (a === 'h' && /^\d+$/.test(b)) {
      const i = +b;
      return optionsQ(body, { stem: `${C.HORMONE.instruction} · ${C.HORMONE.groupOf(i)}`, counter: `${i + 1} of 10`, text: C.HORMONE.items[i], options: C.HORMONE.scale, value: s.hormone.items[i], onPick: pick('hormone', (v) => (s.hormone.items[i] = v)) });
    }
    if (k === 'h.libido') return scale10Q(body, { stem: 'Past week', text: 'Libido: desire', value: s.hormone.libido, low: 'none', high: 'strong', onPick: pick('hormone', (v) => (s.hormone.libido = v)) });
    if (k === 'h.libnote') {
      body.appendChild(h('div', { class: 'q-text' }, 'Libido: what feels different?'));
      body.appendChild(h('div', { class: 'q-sub' }, 'Optional, a few words'));
      const inp = h('input', { type: 'text', maxlength: 200, oninput: (e) => { s.hormone.libidoNote = e.target.value; save(); } });
      inp.value = s.hormone.libidoNote || '';
      body.appendChild(inp);
      body.dataset.next = 'yes';
      return;
    }
    if (k === 'h.hfnote') {
      body.appendChild(h('div', { class: 'card warn' }, h('p', {}, C.HORMONE.hotFlashNote)));
      body.dataset.next = 'yes';
      return;
    }
    if (a === 'ty' && b === 'copy') return copyTask(body, +c);
    if (a === 'ty' && b === 'copyrev') return copyReview(body, +c);
    if (a === 'ty' && b === 'free') return freeTask(body, +c);
    if (a === 'ty' && b === 'freerev') return freeReview(body, +c);
    if (k === 'ty.more') return moreRound(body);
    if (k === 'flu.letter') return fluencyTask(body, 'letter');
    if (k === 'flu.animal') return fluencyTask(body, 'animal');
    if (k === 'self.focus') return scale10Q(body, { stem: 'Past week', text: 'Focus', value: s.self.focus, low: 'very poor', high: 'excellent', onPick: pick('self', (v) => (s.self.focus = v)) });
    if (k === 'self.memory') return scale10Q(body, { stem: 'Past week', text: 'Memory', value: s.self.memory, low: 'very poor', high: 'excellent', onPick: pick('self', (v) => (s.self.memory = v)) });
    if (k === 'self.words') return scale10Q(body, { stem: 'Past week', text: 'Word-finding', value: s.self.words, low: 'very poor', high: 'excellent', onPick: pick('self', (v) => (s.self.words = v)) });
    if (k === 'summary') {
      if (s.status !== 'complete') { s.status = 'complete'; s.completedAt = new Date().toISOString(); save(); }
      body.appendChild(summaryView(s, navigate));
      body.appendChild(h('div', { class: 'stack', style: { marginTop: '18px' } },
        h('button', { class: 'btn primary block big', onclick: () => navigate('#/') }, 'Done'),
        h('button', { class: 'btn block', onclick: () => navigate('#/trends') }, 'See trends')));
    }
  }

  function moodGate(body) {
    const last = S.lastMoodCompletion(store.state.sessions, s.id);
    const due = S.isMoodDue(last, s.date);
    const days = last ? S.calendarDaysBetween(last, s.date) : null;
    const status = !last ? 'You haven’t answered these yet.' : `Last answered ${days} day${days === 1 ? '' : 's'} ago.`;
    body.appendChild(h('div', { class: 'q-text' }, due ? 'PHQ-9 and GAD-7 are due this week' : 'PHQ-9 and GAD-7 aren’t due this week'));
    body.appendChild(h('div', { class: 'q-sub' }, `${status} They cover the last 2 weeks, so they’re asked every other week (13+ days apart).`));
    optionsQ(body, {
      text: '', options: [{ value: true, label: due ? 'Answer them now' : 'Answer them anyway' }, { value: false, label: due ? 'Skip this time' : 'Skip (not due)' }],
      value: s.moodIncluded,
      onPick: (v) => { s.moodIncluded = v; save(); autoNext(); },
    });
  }

  function safetyScreen(body) {
    body.appendChild(safetyCard());
    body.dataset.next = 'yes';
  }

  // ----- Typing A: copy -----
  function inputChip(r, locked) {
    const round = s.typing.rounds[r];
    const label = round.input === 'hardware' ? 'Hardware keyboard' : 'Phone keyboard';
    return h('div', { class: 'row between small' },
      h('span', { class: 'muted' }, `Round ${r + 1} · ${label}`),
      locked ? null : h('button', {
        class: 'btn link small', onclick: () => {
          const other = round.input === 'hardware' ? 'phone' : 'hardware';
          round.input = other;
          const o = s.typing.rounds[1 - r];
          if (o) o.input = other === 'phone' ? 'hardware' : 'phone';
          save(); draw();
        },
      }, 'Change'));
  }

  function copyTask(body, r) {
    const round = s.typing.rounds[r];
    body.appendChild(h('h2', {}, 'A. Copy-typing'));
    if (round.copy && !body.dataset.redo) {
      const st = copyStats(round.copy.ops, round.copy.targetCount, round.copy.ms);
      body.appendChild(inputChip(r, true));
      body.appendChild(h('div', { class: 'card' }, h('p', {}, `Done: ${fmtNum(st.wpm, 1)} WPM, ${fmtNum(st.per100, 1)} errors per 100 words, ${round.copy.backspaces} backspaces.`)));
      body.appendChild(h('div', { class: 'row gap' },
        h('button', { class: 'btn', onclick: async () => { if (await confirmBox('Redo copy-typing?', 'This replaces the saved result for this round.', 'Redo')) { delete round.copy; save(); draw(); } } }, 'Redo'),
        h('button', { class: 'btn primary', onclick: next }, 'See results')));
      return;
    }
    body.appendChild(h('div', { class: 'instr' }, inputChip(r, false)));
    body.appendChild(h('p', { class: 'small instr' }, 'Type the passage below. The timer starts on your first keystroke. ', h('b', {}, 'Don’t go back to fix mistakes.'), ' Tap Done when you reach the end.'));
    body.appendChild(h('div', { class: 'passage' }, C.COPY_PASSAGE));
    const timer = h('span', { class: 'timer' }, '0:00');
    const ta = h('textarea', { class: 'typebox', rows: 5, ...TEXT_ATTRS, inputmode: 'text', 'aria-label': 'Type the passage here' });
    const done = h('button', { class: 'btn primary', disabled: true }, 'Done');
    let start = null, startedAt = null, bs = 0, tick = null;
    ta.addEventListener('input', (e) => {
      if (start === null) {
        start = performance.now(); startedAt = new Date().toISOString(); done.disabled = false;
        tick = setInterval(() => (timer.textContent = mmss((performance.now() - start) / 1000)), 250);
        root.classList.add('compact');
      }
      if (e.inputType && e.inputType.startsWith('delete') && e.inputType.includes('Backward')) bs++;
    });
    cleanup = () => { clearInterval(tick); root.classList.remove('compact'); };
    done.addEventListener('click', () => {
      if (start === null) return;
      const ms = performance.now() - start;
      clearInterval(tick);
      const scored = scoreCopyTyping(C.COPY_PASSAGE, ta.value);
      round.copy = { text: ta.value, ms: Math.round(ms), backspaces: bs, startedAt, targetCount: scored.targetCount, ops: scored.ops };
      markAnswered('typing');
      save();
      next();
    });
    body.appendChild(ta);
    body.appendChild(h('div', { class: 'row between', style: { marginTop: '10px' } }, h('span', {}, 'Time ', timer), done));
    body.appendChild(h('p', { class: 'small muted instr' }, 'Once you start, the screen simplifies so the passage and your typing both fit above the keyboard.'));
  }

  function copyReview(body, r) {
    const round = s.typing.rounds[r];
    body.appendChild(h('h2', {}, 'A. Copy-typing: results'));
    if (!round.copy) { body.appendChild(h('p', { class: 'muted' }, 'Not done in this session.')); body.dataset.next = 'yes'; return; }
    body.appendChild(copyResultView(round, () => { save(); draw(); }));
    body.dataset.next = 'yes';
  }

  // ----- Typing B: free writing -----
  function freeTask(body, r) {
    const round = s.typing.rounds[r];
    body.appendChild(h('h2', {}, 'B. Free writing'));
    body.appendChild(inputChip(r, true));
    if (round.free && !body.dataset.redo) {
      const st = freeStats(round.free);
      body.appendChild(h('div', { class: 'card' }, h('p', {}, `Done: ${st.words} words.`)));
      body.appendChild(h('div', { class: 'row gap' },
        h('button', { class: 'btn', onclick: async () => { if (await confirmBox('Redo free writing?', 'This replaces the saved text and tags for this round.', 'Redo')) { delete round.free; save(); draw(); } } }, 'Redo'),
        h('button', { class: 'btn primary', onclick: next }, 'Review')));
      return;
    }
    body.lastChild.classList.add('instr');
    body.appendChild(h('p', {}, C.FREE_PROMPT));
    body.appendChild(h('p', { class: 'small muted instr' }, 'The 3-minute countdown starts on your first keystroke. The box locks at zero.'));
    const cd = h('div', { class: 'countdown', 'aria-live': 'polite' }, mmss(C.FREE_SECONDS));
    const ta = h('textarea', { class: 'typebox', rows: 7, ...TEXT_ATTRS, 'aria-label': 'Free writing' });
    const after = h('div', { class: 'hidden' }, h('p', {}, 'Time’s up.'), h('button', { class: 'btn primary block', onclick: next }, 'Review what I wrote'));
    let start = null, bs = 0, tick = null;
    const finish = () => {
      clearInterval(tick);
      ta.readOnly = true; ta.blur();
      root.classList.remove('compact');
      cd.textContent = '0:00'; cd.classList.add('done');
      round.free = { text: ta.value, backspaces: bs, ms: C.FREE_SECONDS * 1000, tags: {}, missingSmall: 0, missingOther: 0 };
      markAnswered('typing');
      save();
      chime();
      after.classList.remove('hidden');
    };
    ta.addEventListener('input', (e) => {
      if (ta.readOnly) return;
      if (start === null) {
        unlockAudio();
        start = performance.now();
        root.classList.add('compact');
        tick = setInterval(() => {
          const left = C.FREE_SECONDS - (performance.now() - start) / 1000;
          if (left <= 0) finish(); else cd.textContent = mmss(Math.ceil(left));
        }, 200);
      }
      if (e.inputType && e.inputType.startsWith('delete') && e.inputType.includes('Backward')) bs++;
    });
    ta.addEventListener('keydown', unlockAudio, { once: true });
    ta.addEventListener('touchend', unlockAudio, { once: true });
    ta.addEventListener('click', unlockAudio, { once: true });
    cleanup = () => { clearInterval(tick); root.classList.remove('compact'); };
    body.append(cd, ta, after);
  }

  function freeReview(body, r) {
    const round = s.typing.rounds[r];
    body.appendChild(h('h2', {}, 'B. Free writing: review'));
    if (!round.free) { body.appendChild(h('p', { class: 'muted' }, 'Not done in this session.')); body.dataset.next = 'yes'; return; }
    body.appendChild(freeResultView(round, () => { save(); draw(); }));
    body.dataset.next = 'yes';
  }

  function moreRound(body) {
    const rounds = s.typing.rounds;
    const otherLabel = rounds[0].input === 'hardware' ? 'phone keyboard' : 'hardware keyboard';
    if (rounds.length > 1) {
      optionsQ(body, {
        text: `Second round (${otherLabel}) is added.`, options: [{ value: 'keep', label: 'Keep it' }, { value: 'remove', label: 'Remove second round' }], value: 'keep',
        onPick: async (v) => {
          if (v === 'remove') {
            if (rounds[1].copy || rounds[1].free) { if (!(await confirmBox('Remove second round?', 'Its results will be deleted.', 'Remove', true))) return draw(); }
            rounds.splice(1, 1); save();
          }
          autoNext();
        },
      });
      return;
    }
    optionsQ(body, {
      text: `Optional: do tasks A and B again on a ${otherLabel}?`,
      sub: 'Results are stored separately by keyboard type and never mixed in one chart line.',
      options: [{ value: 'no', label: 'No, continue' }, { value: 'yes', label: `Yes, add a ${otherLabel} round` }], value: null,
      onPick: (v) => {
        if (v === 'yes') rounds.push({ input: rounds[0].input === 'hardware' ? 'phone' : 'hardware' });
        save(); autoNext();
      },
    });
  }

  // ----- C: fluency -----
  function fluencyTask(body, kind) {
    const f = s.fluency;
    const taskKey = kind === 'letter' ? 'letterTask' : 'animalTask';
    const mode = f[taskKey]?.mode || store.state.settings.fluencyMode || 'tap';
    body.appendChild(h('h2', {}, kind === 'letter' ? 'C. Letter fluency' : 'C. Category fluency: animals'));
    if (kind === 'letter') {
      body.appendChild(h('div', { class: 'row between' },
        h('span', {}, 'Letter: ', h('b', { style: { fontSize: '1.6rem' } }, f.letter), f.letterAuto ? h('span', { class: 'muted small' }, ' (automatic)') : null),
        f[taskKey] ? null : h('div', { class: 'chips' }, C.LETTERS.map((L) => h('button', {
          class: 'chip' + (L === f.letter ? ' on' : ''), 'aria-label': `Use letter ${L}`,
          onclick: () => { f.letter = L; f.letterAuto = false; save(); draw(); },
        }, L)))));
    }
    const instr = kind === 'letter' ? C.letterInstruction(f.letter) : C.ANIMAL_INSTRUCTION;
    body.appendChild(h('p', {}, instr));

    if (f[taskKey] && !body.dataset.redo) {
      const t = f[taskKey];
      body.appendChild(h('div', { class: 'card' }, h('p', {}, `Done: ${S.fluencyCount(t, t.mode)} words (${t.mode === 'type' ? 'typed' : 'tapped'}).`),
        t.mode === 'type' && t.words?.length ? h('p', { class: 'small muted' }, t.words.join(', ')) : null));
      body.appendChild(h('div', { class: 'row gap' },
        h('button', { class: 'btn', onclick: async () => { if (await confirmBox('Redo this task?', 'This replaces the saved count.', 'Redo')) { delete f[taskKey]; save(); draw(); } } }, 'Redo'),
        h('button', { class: 'btn primary', onclick: next }, 'Next ›')));
      return;
    }
    body.appendChild(h('p', { class: 'small muted' }, mode === 'type'
      ? 'Type one word per line. Exact repeats are removed automatically.'
      : 'Say each word out loud and tap +1. Undo fixes a mis-tap.',
    ' A sound plays at the end (turn off silent mode to hear it). Input mode can be changed in More › Settings.'));
    const cd = h('div', { class: 'countdown' }, mmss(C.FLUENCY_SECONDS));
    const area = h('div', {});
    const startBtn = h('button', { class: 'btn primary block big' }, `Start (${C.FLUENCY_SECONDS} s)`);
    body.append(cd, startBtn, area);
    let tick = null;
    cleanup = () => clearInterval(tick);
    startBtn.addEventListener('click', () => {
      unlockAudio();
      startBtn.remove();
      body.querySelector('.chips')?.remove(); // letter can't change once the clock runs
      let count = 0;
      let ta = null;
      const countOut = h('div', { class: 'countdown', style: { fontSize: '2rem' } }, '0 words');
      if (mode === 'tap') {
        const plus = h('button', { class: 'plus1', 'aria-label': 'Add one word' }, '+1');
        const undo = h('button', { class: 'btn block', style: { marginTop: '10px' } }, 'Undo');
        plus.addEventListener('click', () => { count++; countOut.textContent = `${count} word${count === 1 ? '' : 's'}`; });
        undo.addEventListener('click', () => { count = Math.max(0, count - 1); countOut.textContent = `${count} word${count === 1 ? '' : 's'}`; });
        area.append(countOut, plus, undo);
      } else {
        ta = h('textarea', { rows: 8, ...TEXT_ATTRS, 'aria-label': 'One word per line' });
        ta.addEventListener('input', () => { const n = uniqueLines(ta.value).length; countOut.textContent = `${n} word${n === 1 ? '' : 's'}`; });
        area.append(countOut, ta);
        ta.focus();
      }
      const start = performance.now();
      tick = setInterval(() => {
        const left = C.FLUENCY_SECONDS - (performance.now() - start) / 1000;
        if (left > 0) { cd.textContent = mmss(Math.ceil(left)); return; }
        clearInterval(tick);
        cd.textContent = '0:00'; cd.classList.add('done');
        chime();
        root.classList.add('flash'); setTimeout(() => root.classList.remove('flash'), 1900);
        const result = { mode, completedAt: new Date().toISOString() };
        if (mode === 'type') { ta.readOnly = true; ta.blur(); result.words = uniqueLines(ta.value); result.count = result.words.length; }
        else { result.count = count; area.querySelectorAll('button').forEach((b) => (b.disabled = true)); }
        f[taskKey] = result;
        markAnswered('fluency');
        save();
        area.appendChild(h('button', { class: 'btn primary block', style: { marginTop: '14px' }, onclick: next }, `Time’s up: ${result.count} words. Next ›`));
      }, 200);
    });
  }

  draw();
}

// ---------- shared result views (used in the wizard and the session page) ----------
export function safetyCard() {
  return h('div', { class: 'safety', role: 'note' },
    h('p', {}, C.SAFETY_TEXT),
    h('div', { class: 'row gap' },
      h('a', { class: 'btn', href: 'tel:988' }, 'Call 988'),
      h('a', { class: 'btn', href: 'sms:988' }, 'Text 988')));
}

function typeSheet(title, types, current, autoType, onPick) {
  const close = sheet(title, h('div', { class: 'options' }, types.map((t) =>
    h('button', { class: 'opt' + (current === t ? ' sel' : ''), onclick: () => { close(); onPick(t); } },
      h('i', { style: { display: 'inline-block', width: '14px', height: '14px', borderRadius: '3px', background: C.ERROR_TYPES[t].color, border: t === 'none' ? '1px solid var(--line)' : '0' } }),
      h('span', {}, C.ERROR_TYPES[t].label, autoType === t ? h('span', { class: 'muted small' }, ' (automatic)') : null)))));
}

export function copyResultView(round, onChange) {
  const cp = round.copy;
  const st = copyStats(cp.ops, cp.targetCount, cp.ms);
  const wrap = h('div', {});
  wrap.appendChild(h('div', { class: 'statgrid' },
    h('div', { class: 'stat' }, h('b', {}, fmtNum(st.wpm, 1)), h('span', {}, 'WPM')),
    h('div', { class: 'stat' }, h('b', {}, fmtNum(st.per100, 1)), h('span', {}, 'errors / 100')),
    h('div', { class: 'stat' }, h('b', {}, cp.backspaces ?? '–'), h('span', {}, 'backspaces'))));
  wrap.appendChild(h('p', { class: 'small muted' }, `${round.input === 'hardware' ? 'Hardware keyboard' : 'Phone keyboard'} · ${Math.round(cp.ms / 1000)} s. Tap any marked word to change its error type.`));
  wrap.appendChild(h('div', { class: 'legend' }, C.COPY_ERROR_ORDER.map((t) =>
    h('span', {}, h('i', { style: { background: C.ERROR_TYPES[t].color } }), `${C.ERROR_TYPES[t].short} ${st.byType[t] || 0}`))));
  const diff = h('div', { class: 'diff card' });
  cp.ops.forEach((op) => {
    if (op.op === 'match') { diff.append(h('span', { class: 'w' }, PASSAGE_WORDS[op.ti] ?? op.target), ' '); return; }
    const cleared = op.final === 'none';
    const color = cleared ? 'var(--line)' : C.ERROR_TYPES[op.final].color;
    const onclick = () => typeSheet('Error type', [...C.COPY_ERROR_ORDER, 'none'], op.final, op.auto, (t) => { op.final = t; onChange(); });
    let el;
    if (op.op === 'del') el = h('span', { class: 'w err del', style: { borderColor: color }, onclick, title: 'missing' }, PASSAGE_WORDS[op.ti] ?? op.target);
    else if (op.op === 'ins') el = h('span', { class: 'w err', style: { borderColor: color }, onclick }, '+', op.typed);
    else el = h('span', { class: 'w err', style: { borderColor: color }, onclick }, op.typed, h('span', { class: 'tgt' }, `(${PASSAGE_WORDS[op.ti] ?? op.target})`));
    if (cleared) el.classList.add('ok-cleared');
    diff.append(el, ' ');
  });
  wrap.appendChild(diff);
  wrap.appendChild(h('p', { class: 'small muted' }, 'Dashed box = a word you left out. “+word” = an extra word. A word in brackets is what the passage said.'));
  return wrap;
}

export function freeResultView(round, onChange) {
  const fr = round.free;
  fr.tags = fr.tags || {};
  const st = freeStats(fr);
  const words = freeWords(fr.text);
  const wrap = h('div', {});
  wrap.appendChild(h('div', { class: 'statgrid' },
    h('div', { class: 'stat' }, h('b', {}, st.words), h('span', {}, 'words')),
    h('div', { class: 'stat' }, h('b', {}, fmtNum(st.per100, 1)), h('span', {}, 'errors / 100')),
    h('div', { class: 'stat' }, h('b', {}, fr.backspaces ?? '–'), h('span', {}, 'backspaces'))));
  wrap.appendChild(h('p', { class: 'small muted' }, 'Tap a word to tag an error. Tap again to change or clear it.'));
  wrap.appendChild(h('div', { class: 'legend' }, C.FREE_ERROR_ORDER.map((t) =>
    h('span', {}, h('i', { style: { background: C.ERROR_TYPES[t].color } }), `${C.ERROR_TYPES[t].short} ${st.byType[t] || 0}`))));
  const box = h('div', { class: 'diff card freewords' });
  if (!words.length) box.appendChild(h('span', { class: 'muted' }, '(nothing written)'));
  words.forEach((w, i) => {
    const t = fr.tags[i];
    box.append(h('span', {
      class: 'w' + (t ? ' err' : ''), style: t ? { borderColor: C.ERROR_TYPES[t].color } : null,
      onclick: () => typeSheet(`“${w}”`, [...C.FREE_TAG_TYPES, 'none'], t || 'none', null, (nt) => { if (nt === 'none') delete fr.tags[i]; else fr.tags[i] = nt; onChange(); }),
    }, w), ' ');
  });
  wrap.appendChild(box);
  const counter = (label, key) => {
    const out = h('output', { style: { fontSize: '1.4rem', minWidth: '40px', textAlign: 'center' } }, fr[key] || 0);
    const set = (d) => { fr[key] = Math.max(0, (fr[key] || 0) + d); onChange(); };
    return h('div', { class: 'row between', style: { margin: '8px 0' } }, h('span', {}, label),
      h('div', { class: 'row gap' }, h('button', { class: 'btn', 'aria-label': `${label} minus one`, onclick: () => set(-1) }, '−'), out, h('button', { class: 'btn', 'aria-label': `${label} plus one`, onclick: () => set(1) }, '+')));
  };
  wrap.appendChild(h('div', { class: 'card' },
    h('p', { class: 'small muted' }, 'Left-out words don’t show up above. Count any you notice:'),
    counter('Missing small word', 'missingSmall'), counter('Missing other word', 'missingOther')));
  return wrap;
}

/** Summary card for a session: scores vs previous session and vs baseline. */
export function summaryView(s, navigate) {
  const m = S.derive(s);
  const wrap = h('div', {});
  wrap.appendChild(h('h2', {}, 'Summary'));
  wrap.appendChild(h('p', { class: 'muted small' }, fmtDateTime(s.date)));
  if (s.moodIncluded !== false && S.phqSafetyFlag(s.phq)) wrap.appendChild(safetyCard());
  if (S.hotFlashFlag(s.hormone?.items)) wrap.appendChild(h('div', { class: 'card warn' }, h('p', {}, C.HORMONE.hotFlashNote)));
  const bands = [];
  if (m.phq_total !== null) bands.push(`PHQ-9 ${m.phq_total} (${S.phqBand(m.phq_total)})`);
  if (m.gad_total !== null) bands.push(`GAD-7 ${m.gad_total} (${S.gadBand(m.gad_total)})`);
  if (m.phq_core !== null) bands.push(`Core mood ${m.phq_core}/6${S.coreMoodFlag(m.phq_core) ? ' — 3 or more' : ''}`);
  if (bands.length) wrap.appendChild(h('div', { class: 'card' }, bands.map((b) => h('div', {}, b))));

  const bset = store.baselineSet();
  const rows = S.compareSession(s, store.state.sessions, bset);
  const isBase = bset.has(s.id);
  const cls = (d, better) => {
    if (!better || d === null || Math.abs(d) < 1e-9) return '';
    return (d > 0) === (better === 'up') ? 'up-good' : 'down-bad';
  };
  if (rows.length) {
    wrap.appendChild(h('div', { class: 'scroll-x' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Measure'), h('th', {}, 'Now'), h('th', {}, 'vs last'), h('th', {}, 'vs baseline'))),
      h('tbody', {}, rows.map((r) => h('tr', {},
        h('td', {}, r.label),
        h('td', {}, fmtNum(r.value, r.dec)),
        h('td', { class: cls(r.dPrev, r.better) }, fmtSigned(r.dPrev, r.dec)),
        h('td', { class: cls(r.dBase, r.better) }, r.baseN ? fmtSigned(r.dBase, r.dec) : '–')))))));
    wrap.appendChild(h('p', { class: 'small muted' },
      `“vs last” compares with the most recent earlier session that has that measure. Baseline = ${bset.size} session${bset.size === 1 ? '' : 's'}${isBase ? ' (this session is one of them)' : ''}. Green/red only shows direction, not significance.`));
  } else wrap.appendChild(h('p', { class: 'muted' }, 'No scores recorded in this session.'));
  const skipped = Object.keys(s.skipped || {}).filter((k) => s.skipped[k]);
  if (skipped.length) wrap.appendChild(h('p', { class: 'small muted' }, 'Skipped: ' + skipped.map(sectionTitle).join(', ')));
  return wrap;
}

// Copy-typing scorer and error classifier. Pure functions, no DOM.

// Articles, pronouns, auxiliaries, prepositions, conjunctions and other closed-class words.
export const FUNCTION_WORDS = new Set(`
a an the
i me my mine myself you your yours yourself he him his himself she her hers herself it its itself
we us our ours ourselves they them their theirs themselves this that these those who whom whose which what
someone something anyone anything everyone everything one
am is are was were be been being have has had having do does did done
will would shall should can could may might must ought
to of in on at by for with from into onto upon about above below over under after before since until till
through during without within along across around near beside besides between among against toward towards
up down out off away back past per via than
and but or nor so yet if then because although though while when where whenever wherever whether as
not no all any each every both either neither some such there here
`.split(/\s+/).filter(Boolean));

export const ENDINGS = ['ment', 'tion', 'ing', 'est', 'es', 'ed', 'ly', 'er', 's', 'd'];

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const ROW_OFFSET = [0, 0.25, 0.75];
const KEYPOS = {};
ROWS.forEach((row, r) => [...row].forEach((ch, i) => (KEYPOS[ch] = { r, x: i + ROW_OFFSET[r] })));

/** True when two keys touch each other on a QWERTY keyboard. */
export function isQwertyNeighbor(a, b) {
  const p = KEYPOS[a], q = KEYPOS[b];
  if (!p || !q || a === b) return false;
  const dy = Math.abs(p.r - q.r), dx = Math.abs(p.x - q.x);
  if (dy === 0) return dx === 1;
  if (dy === 1) return dx <= 0.75;
  return false;
}

/** Lowercase, drop punctuation, split into word tokens. */
export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[‘’']/g, '')
    .replace(/[-–—/]/g, ' ')
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean);
}

/** Optimal-string-alignment distance (Levenshtein plus adjacent transpositions). */
export function editDistance(a, b) {
  const n = a.length, m = b.length;
  const d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[n][m];
}

/** Substitution cost for the word aligner: 0 for identical, 0.4..1.9 by dissimilarity.
 *  Always below delete+insert (2), so a typed word at the same spot pairs with its target. */
export function substitutionCost(a, b) {
  if (a === b) return 0;
  const norm = editDistance(a, b) / Math.max(a.length, b.length);
  return 0.4 + 1.5 * Math.min(1, norm);
}

/** Word-level alignment. Returns ops: match | sub | del (target word missing) | ins (extra typed word). */
export function alignWords(target, typed) {
  const n = target.length, m = typed.length;
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  for (let i = 1; i <= n; i++) D[i][0] = i;
  for (let j = 1; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      D[i][j] = Math.min(
        D[i - 1][j - 1] + substitutionCost(target[i - 1], typed[j - 1]),
        D[i - 1][j] + 1,
        D[i][j - 1] + 1
      );
    }
  }
  const ops = [];
  let i = n, j = m;
  const eq = (x, y) => Math.abs(x - y) < 1e-9;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && eq(D[i][j], D[i - 1][j - 1] + substitutionCost(target[i - 1], typed[j - 1]))) {
      const same = target[i - 1] === typed[j - 1];
      ops.push({ op: same ? 'match' : 'sub', ti: i - 1, wi: j - 1, target: target[i - 1], typed: typed[j - 1] });
      i--; j--;
    } else if (i > 0 && eq(D[i][j], D[i - 1][j] + 1)) {
      ops.push({ op: 'del', ti: i - 1, wi: null, target: target[i - 1], typed: null });
      i--;
    } else {
      ops.push({ op: 'ins', ti: null, wi: j - 1, target: null, typed: typed[j - 1] });
      j--;
    }
  }
  return ops.reverse();
}

/** Possible stems of a word: the word itself plus versions with one known ending removed. */
export function stemsOf(word) {
  const out = new Set([word]);
  for (const e of ENDINGS) {
    if (word.endsWith(e) && word.length - e.length >= 3) {
      const base = word.slice(0, -e.length);
      out.add(base);
      out.add(base + 'e'); // hiring -> hire
      if (base.endsWith('i')) out.add(base.slice(0, -1) + 'y'); // worried -> worry
      const l = base.length;
      if (l >= 4 && base[l - 1] === base[l - 2]) out.add(base.slice(0, -1)); // stopped -> stop
    }
  }
  return out;
}

/** Same stem, differing only in an ending (or an ending dropped/added). */
export function isEndingError(target, typed) {
  if (target === typed) return false;
  const a = stemsOf(target), b = stemsOf(typed);
  for (const s of a) if (s.length >= 3 && b.has(s)) return true;
  return false;
}

/** One neighbouring-key substitution, one adjacent transposition, or one extra key that neighbours the key beside it. */
export function isKeySlip(target, typed) {
  if (target === typed) return false;
  if (target.length === typed.length) {
    const diffs = [];
    for (let k = 0; k < target.length; k++) if (target[k] !== typed[k]) diffs.push(k);
    if (diffs.length === 1) return isQwertyNeighbor(target[diffs[0]], typed[diffs[0]]);
    if (diffs.length === 2 && diffs[1] === diffs[0] + 1) {
      const [p, q] = diffs;
      return target[p] === typed[q] && target[q] === typed[p];
    }
    return false;
  }
  if (typed.length === target.length + 1) {
    for (let k = 0; k < typed.length; k++) {
      if (typed.slice(0, k) + typed.slice(k + 1) !== target) continue;
      const c = typed[k], prev = typed[k - 1], next = typed[k + 1];
      if ((prev && isQwertyNeighbor(prev, c)) || (next && isQwertyNeighbor(next, c))) return true;
    }
  }
  return false;
}

/** Classify a substituted word. */
export function classifySubstitution(target, typed) {
  if (isEndingError(target, typed)) return 'ending';
  if (isKeySlip(target, typed)) return 'slip';
  const d = editDistance(target, typed);
  if (d < target.length && (d <= 2 || d <= 0.3 * target.length)) return 'misspelling';
  return 'wrong_word';
}

/** Classify any alignment op (null for matches). */
export function classifyOp(op) {
  if (op.op === 'match') return null;
  if (op.op === 'del') return FUNCTION_WORDS.has(op.target) ? 'missing_function' : 'missing_content';
  if (op.op === 'ins') return 'extra';
  return classifySubstitution(op.target, op.typed);
}

/** Align and classify. Each non-match op carries auto (automatic) and final (user-editable) classes. */
export function scoreCopyTyping(targetText, typedText) {
  const target = tokenize(targetText);
  const typed = tokenize(typedText);
  const ops = alignWords(target, typed).map((op) => {
    const cls = classifyOp(op);
    return cls ? { ...op, auto: cls, final: cls } : op;
  });
  return { targetCount: target.length, typedCount: typed.length, ops };
}

/** Counts from final classifications ('none' means the user marked it as not an error). */
export function copyStats(ops, targetCount, ms) {
  const byType = {};
  let errors = 0;
  for (const op of ops || []) {
    if (op.op === 'match' || !op.final || op.final === 'none') continue;
    byType[op.final] = (byType[op.final] || 0) + 1;
    errors++;
  }
  const per100 = targetCount ? (errors / targetCount) * 100 : null;
  const byTypePer100 = {};
  for (const k of Object.keys(byType)) byTypePer100[k] = targetCount ? (byType[k] / targetCount) * 100 : null;
  const minutes = ms > 0 ? ms / 60000 : null;
  const wpm = minutes ? targetCount / minutes : null;
  return { errors, per100, byType, byTypePer100, wpm };
}

/** Free-writing: split the raw text into display words (keeps punctuation for display). */
export function freeWords(text) {
  return String(text || '').split(/\s+/).filter((w) => /[a-z0-9]/i.test(w));
}

/** Free-writing stats from word tags and omission counters. */
export function freeStats(free) {
  const words = freeWords(free?.text).length;
  const byType = {};
  for (const t of Object.values(free?.tags || {})) if (t) byType[t] = (byType[t] || 0) + 1;
  if (free?.missingSmall) byType.missing_function = free.missingSmall;
  if (free?.missingOther) byType.missing_content = free.missingOther;
  const errors = Object.values(byType).reduce((a, b) => a + b, 0);
  const per100 = words ? (errors / words) * 100 : null;
  const byTypePer100 = {};
  for (const k of Object.keys(byType)) byTypePer100[k] = words ? (byType[k] / words) * 100 : null;
  return { words, errors, per100, byType, byTypePer100 };
}

/** Exact-duplicate removal for typed fluency lists (case/space-insensitive). */
export function uniqueLines(text) {
  const seen = new Set();
  const out = [];
  for (const line of String(text || '').split(/\n/)) {
    const w = line.trim().toLowerCase();
    if (w && !seen.has(w)) { seen.add(w); out.push(w); }
  }
  return out;
}

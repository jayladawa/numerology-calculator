/**
 * engine/normalize.js
 *
 * Input normalisation shared by all four systems.
 *
 * PURE: no I/O, no randomness, no clock, no network. Same input -> same output.
 * The rules implemented here are documented in knowledge_base/normalization.json;
 * this file must not diverge from that document.
 */

/** Characters that NFD decomposition does not split into base + mark. */
const SPECIAL_FOLDS = {
  'Æ': 'AE', 'æ': 'AE',
  'Œ': 'OE', 'œ': 'OE',
  'Ø': 'O', 'ø': 'O',
  'Đ': 'D', 'đ': 'D', 'Ð': 'D', 'ð': 'D',
  'Þ': 'TH', 'þ': 'TH',
  'ß': 'SS',
  'Ł': 'L', 'ł': 'L',
  'İ': 'I', 'ı': 'I',
  'Ħ': 'H', 'ħ': 'H',
  'Ŋ': 'N', 'ŋ': 'N'
};

const COMBINING_MARKS = /[̀-ͯ]/g;

/**
 * Fold diacritics and known ligatures to base Latin letters.
 * Returns the folded string plus the list of characters that were changed,
 * so the caller can disclose that transliteration occurred.
 */
export function transliterate(raw) {
  const changed = [];
  let out = '';
  for (const ch of String(raw)) {
    if (Object.prototype.hasOwnProperty.call(SPECIAL_FOLDS, ch)) {
      out += SPECIAL_FOLDS[ch];
      changed.push({ from: ch, to: SPECIAL_FOLDS[ch] });
      continue;
    }
    const folded = ch.normalize('NFD').replace(COMBINING_MARKS, '');
    if (folded !== ch && /^[A-Za-z]$/.test(folded)) {
      out += folded;
      changed.push({ from: ch, to: folded });
    } else {
      out += ch;
    }
  }
  return { text: out, changed };
}

/** Split a display string into whitespace-separated words, keeping the originals. */
function words(str) {
  return String(str).split(/\s+/).filter(Boolean);
}

/** Strip punctuation for the purpose of matching a suffix word. */
function bareWord(w) {
  return w.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * Remove trailing legal suffixes / commercial descriptors.
 *
 * Patterns may be multi-word ("PVT LTD", "SDN BHD"). The longest match at the
 * end wins, and stripping repeats until nothing more matches, so
 * "Acme Trading Pvt Ltd" loses both "Pvt Ltd" and "Trading".
 *
 * Returns { core, removed } where `removed` lists the original word groups in
 * the order they appeared in the input.
 */
export function stripLegalSuffixes(name, patterns) {
  const normalisedPatterns = (patterns || []).map((p) => ({
    raw: p,
    parts: bareWord(p) === '' ? [] : p.split(/\s+/).map(bareWord).filter(Boolean)
  })).filter((p) => p.parts.length > 0);

  let ws = words(name);
  const removed = [];

  let matched = true;
  while (matched && ws.length > 1) {
    matched = false;
    let best = null;
    for (const p of normalisedPatterns) {
      const n = p.parts.length;
      if (n >= ws.length) continue; // never strip the whole name
      const tail = ws.slice(ws.length - n).map(bareWord);
      if (tail.length === n && tail.every((t, i) => t === p.parts[i])) {
        if (!best || n > best.parts.length) best = p;
      }
    }
    if (best) {
      const n = best.parts.length;
      removed.unshift(ws.slice(ws.length - n).join(' '));
      ws = ws.slice(0, ws.length - n);
      matched = true;
    }
  }

  return { core: ws.join(' '), removed };
}

/**
 * Full normalisation pipeline.
 *
 * @param {string} raw                    the name as typed
 * @param {object} opts
 * @param {boolean} opts.includeLegalSuffix  keep the legal suffix in the analysis
 * @param {string[]} opts.legalSuffixes      suffix patterns from the knowledge base
 * @param {object} opts.letterTable          a system letter table, used only to decide
 *                                           mappability. When omitted, A-Z is assumed.
 * @returns {object} a fully disclosed normalisation record
 */
export function normalizeName(raw, opts = {}) {
  const includeLegalSuffix = Boolean(opts.includeLegalSuffix);
  const legalSuffixes = opts.legalSuffixes || [];

  const original = String(raw == null ? '' : raw);
  const flags = [];

  const { text: folded, changed } = transliterate(original);
  if (changed.length) {
    flags.push({
      code: 'TRANSLITERATED',
      message: 'Diacritics were folded to base Latin letters before mapping: ' +
        changed.map((c) => c.from + ' → ' + c.to).join(', ') + '.'
    });
  }

  let analysed = folded;
  let removed = [];
  let descriptorsRemoved = [];

  if (!includeLegalSuffix) {
    const stripped = stripLegalSuffixes(folded, legalSuffixes);
    if (stripped.removed.length) {
      analysed = stripped.core;
      removed = stripped.removed;
      flags.push({
        code: 'SUFFIX_STRIPPED',
        message: 'Removed the statutory company-form suffix from the end: ' +
          removed.join(', ') + '. Turn on "include legal suffix" to analyse the full name.'
      });
    }
  } else {
    flags.push({
      code: 'SUFFIX_INCLUDED',
      message: 'The full name including any legal suffix was analysed.'
    });
  }

  // Trade descriptors are part of the brand name and are kept unless the user
  // explicitly asks for them to go.
  if (opts.stripDescriptors) {
    const stripped = stripLegalSuffixes(analysed, opts.descriptorWords || []);
    if (stripped.removed.length) {
      analysed = stripped.core;
      descriptorsRemoved = stripped.removed;
      flags.push({
        code: 'DESCRIPTORS_STRIPPED',
        message: 'You asked for trade descriptors to be removed, so these went too: ' +
          descriptorsRemoved.join(', ') + '. These are part of the brand name and are kept by default.'
      });
    }
  }

  const tokens = [];
  const letters = [];
  const skipped = [];
  const digitsFound = [];
  let punctuationRemoved = 0;

  for (const ch of analysed) {
    const upper = ch.toUpperCase();
    if (/^[A-Z]$/.test(upper)) {
      tokens.push({ char: ch, upper, type: 'letter', counted: true });
      letters.push(upper);
    } else if (/^[0-9]$/.test(upper)) {
      tokens.push({ char: ch, upper, type: 'digit', counted: true });
      letters.push(upper);
      digitsFound.push(upper);
    } else if (/^[\s]$/.test(ch)) {
      tokens.push({ char: ch, upper, type: 'space', counted: false });
      punctuationRemoved += 0;
    } else if (/^[-'’.,&/()_+!?:;"]$/.test(ch)) {
      tokens.push({ char: ch, upper, type: 'punctuation', counted: false });
      punctuationRemoved += 1;
    } else {
      tokens.push({ char: ch, upper, type: 'unmappable', counted: false });
      skipped.push(ch);
    }
  }

  if (punctuationRemoved > 0) {
    flags.push({
      code: 'PUNCTUATION_REMOVED',
      message: punctuationRemoved + ' punctuation character(s) were removed before summation, as every system requires.'
    });
  }
  if (digitsFound.length) {
    flags.push({
      code: 'DIGITS_PRESENT',
      message: 'The name contains the digit(s) ' + digitsFound.join(', ') +
        '. This tool gives a digit its face value. That is a convention of this tool, not a rule stated by Cheiro or Jordan.'
    });
  }
  if (skipped.length) {
    flags.push({
      code: 'UNMAPPABLE_SKIPPED',
      message: 'Skipped ' + skipped.length + ' character(s) with no value in any letter table: ' +
        skipped.map((c) => '"' + c + '"').join(', ') + '. No value was guessed for them.'
    });
  }
  if (letters.length === 0) {
    flags.push({
      code: 'NOTHING_TO_COUNT',
      message: 'After normalisation there is nothing left to count. No numbers can be produced.'
    });
  }

  return {
    original,
    transliterated: folded,
    analysedDisplay: analysed,
    includeLegalSuffix,
    suffixesRemoved: removed,
    descriptorsRemoved,
    tokens,
    letters,
    skipped,
    digits: digitsFound,
    flags
  };
}

/**
 * Repeated digit summation.
 *
 * @param {number} n
 * @param {number[]} preserve  totals at which the reduction stops (Pythagorean masters).
 *                             Pass [] for Chaldean and Vedic, which never preserve.
 * @returns {{value:number, steps:Array, stoppedAtMaster:boolean}}
 */
export function reduceDigits(n, preserve = []) {
  const steps = [];
  let current = Math.abs(Math.trunc(n));
  let stoppedAtMaster = false;

  if (preserve.includes(current)) {
    return { value: current, steps, stoppedAtMaster: true };
  }

  let guard = 0;
  while (current > 9 && guard < 32) {
    const digits = String(current).split('').map(Number);
    const next = digits.reduce((a, b) => a + b, 0);
    steps.push({ from: current, expression: digits.join(' + '), to: next });
    current = next;
    if (preserve.includes(current)) {
      stoppedAtMaster = true;
      break;
    }
    guard += 1;
  }

  return { value: current, steps, stoppedAtMaster };
}

/** Format a reduced value the way the tradition writes it: 11 becomes "11/2". */
export function formatMaster(value) {
  if (value === 11) return '11/2';
  if (value === 22) return '22/4';
  if (value === 33) return '33/6';
  return String(value);
}

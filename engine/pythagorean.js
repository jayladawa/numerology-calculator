/**
 * engine/pythagorean.js
 *
 * Pythagorean (Western) numerology: Expression, Soul Urge, Personality, Life Path.
 *
 * PURE. Tables and rules come from knowledge_base/pythagorean_letters.json.
 *
 * Rules enforced:
 *  - A=1 .. I=9 sequential letter values.
 *  - Master numbers 11, 22, 33 are PRESERVED and reported as 11/2, 22/4, 33/6.
 *  - The Y rule is selectable and the rule actually applied is always reported.
 */

import { reduceDigits, formatMaster } from './normalize.js';

export const MASTERS = [11, 22, 33];

/**
 * Decide, for each letter position, whether it counts as a vowel.
 *
 * yRule:
 *   'always_consonant' - Y never counts as a vowel
 *   'always_vowel'     - Y always counts as a vowel
 *   'contextual'       - Y counts as a vowel when neither neighbour is A/E/I/O/U
 *
 * Returns an array parallel to `letters` of { char, isVowel, why }.
 */
export function classifyVowels(letters, vowelsSpec, yRule) {
  const alwaysVowel = new Set(vowelsSpec.always_vowel || ['A', 'E', 'I', 'O', 'U']);
  const rule = yRule || (vowelsSpec.y_rules && vowelsSpec.y_rules.default) || 'contextual';

  return letters.map((ch, i) => {
    if (alwaysVowel.has(ch)) return { char: ch, isVowel: true, why: 'always a vowel' };
    if (ch !== 'Y') return { char: ch, isVowel: false, why: 'consonant' };

    if (rule === 'always_vowel') return { char: ch, isVowel: true, why: 'Y rule: always a vowel' };
    if (rule === 'always_consonant') return { char: ch, isVowel: false, why: 'Y rule: always a consonant' };

    const prev = i > 0 ? letters[i - 1] : null;
    const next = i + 1 < letters.length ? letters[i + 1] : null;
    const neighbourVowel = (prev && alwaysVowel.has(prev)) || (next && alwaysVowel.has(next));
    return {
      char: ch,
      isVowel: !neighbourVowel,
      why: neighbourVowel
        ? 'Y rule (contextual): a vowel stands beside it, so Y is a consonant here'
        : 'Y rule (contextual): no vowel stands beside it, so Y supplies the vowel sound here'
    };
  });
}

function sumSelected(letters, letterTable, keep) {
  const breakdown = [];
  let total = 0;
  letters.forEach((ch, i) => {
    if (!keep(ch, i)) return;
    if (Object.prototype.hasOwnProperty.call(letterTable, ch)) {
      const value = letterTable[ch];
      breakdown.push({ char: ch, value, basis: 'pythagorean-table' });
      total += value;
    } else if (/^[0-9]$/.test(ch)) {
      const value = Number(ch);
      breakdown.push({ char: ch, value, basis: 'digit-face-value' });
      total += value;
    } else {
      breakdown.push({ char: ch, value: null, basis: 'skipped-no-entry' });
    }
  });
  return { breakdown, total };
}

function makeNumber(label, breakdown, total) {
  const reduction = reduceDigits(total, MASTERS);
  return {
    label,
    breakdown,
    expression: breakdown.filter((b) => b.value !== null).map((b) => b.char + b.value).join(' + '),
    total,
    reductionSteps: reduction.steps,
    reduced: reduction.value,
    display: formatMaster(reduction.value),
    isMaster: MASTERS.includes(reduction.value)
  };
}

/**
 * @param {string[]} letters
 * @param {object} letterTable   `letters` from pythagorean_letters.json
 * @param {object} vowelsSpec    `vowels` from pythagorean_letters.json
 * @param {string} yRule
 */
export function pythagoreanName(letters, letterTable, vowelsSpec, yRule) {
  const vowelMap = classifyVowels(letters, vowelsSpec, yRule);
  const isVowelAt = (i) => vowelMap[i].isVowel;

  const all = sumSelected(letters, letterTable, () => true);
  const vowels = sumSelected(letters, letterTable, (_ch, i) => isVowelAt(i));
  const consonants = sumSelected(letters, letterTable, (_ch, i) => !isVowelAt(i));

  const ruleKey = yRule || (vowelsSpec.y_rules && vowelsSpec.y_rules.default) || 'contextual';
  const ruleRecord = vowelsSpec.y_rules ? vowelsSpec.y_rules[ruleKey] : null;

  return {
    system: 'pythagorean',
    vowelMap,
    yRule: {
      key: ruleKey,
      label: ruleRecord ? ruleRecord.label : ruleKey,
      definition: ruleRecord ? ruleRecord.definition || ruleRecord.label : null,
      source: ruleRecord ? ruleRecord.source : null,
      tag: ruleRecord ? ruleRecord.epistemic_tag || 'TRADITION' : 'TRADITION'
    },
    expressionNumber: makeNumber('Expression / Destiny (all letters)', all.breakdown, all.total),
    soulUrge: makeNumber('Soul Urge (vowels only)', vowels.breakdown, vowels.total),
    personality: makeNumber('Personality (consonants only)', consonants.breakdown, consonants.total),
    notes: [
      { tag: 'TRADITION', text: 'Master numbers 11, 22 and 33 are preserved and written as 11/2, 22/4 and 33/6.' },
      { tag: 'TRADITION', text: 'W is treated as a consonant in every mode. The diphthong-vowel variant is not implemented and is not claimed.' }
    ]
  };
}

/**
 * Life Path from a date of birth.
 *
 * Primary method (period sum, Decoz/Goodwin): reduce month, day and year
 * separately preserving masters, then sum and reduce again preserving masters.
 * The all-digits total is computed alongside it, because the two methods can
 * disagree and the spec requires contested rules to be shown as contested.
 *
 * @param {{year:number, month:number, day:number}} dob
 */
export function lifePath(dob) {
  const { year, month, day } = dob;

  const m = reduceDigits(month, MASTERS);
  const d = reduceDigits(day, MASTERS);
  const y = reduceDigits(year, MASTERS);

  const periodTotal = m.value + d.value + y.value;
  const periodReduced = reduceDigits(periodTotal, MASTERS);

  const allDigits = String(year).split('')
    .concat(String(month).padStart(2, '0').split(''))
    .concat(String(day).padStart(2, '0').split(''))
    .map(Number);
  const allTotal = allDigits.reduce((a, b) => a + b, 0);
  const allReduced = reduceDigits(allTotal, MASTERS);

  return {
    method: 'period_sum',
    parts: {
      month: { input: month, steps: m.steps, value: m.value },
      day: { input: day, steps: d.steps, value: d.value },
      year: { input: year, steps: y.steps, value: y.value }
    },
    periodExpression: m.value + ' + ' + d.value + ' + ' + y.value + ' = ' + periodTotal,
    total: periodTotal,
    reductionSteps: periodReduced.steps,
    reduced: periodReduced.value,
    display: formatMaster(periodReduced.value),
    isMaster: MASTERS.includes(periodReduced.value),
    alternate: {
      method: 'all_digits',
      expression: allDigits.join(' + ') + ' = ' + allTotal,
      total: allTotal,
      reductionSteps: allReduced.steps,
      reduced: allReduced.value,
      display: formatMaster(allReduced.value)
    },
    agreement: periodReduced.value === allReduced.value,
    contestedNote: periodReduced.value === allReduced.value
      ? 'Both published methods give the same Life Path here.'
      : 'The two published methods disagree: the period-sum method gives ' +
        formatMaster(periodReduced.value) + ', the all-digits method gives ' +
        formatMaster(allReduced.value) + '. Both are shown; neither is hidden.'
  };
}

/** Descriptive single-digit / master meaning. Deliberately unrated. */
export function pythagoreanMeaning(value, numberMeanings) {
  const table = (numberMeanings && numberMeanings.pythagorean_single) || {};
  const record = table[String(value)];
  if (!record) {
    return { found: false, text: 'no sourced interpretation available', classification: 'unrated', source: null };
  }
  return { found: true, text: record.summary, classification: record.classification, source: record.source };
}

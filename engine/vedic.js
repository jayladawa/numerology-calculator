/**
 * engine/vedic.js
 *
 * Vedic / Ank Jyotish numbers.
 *
 * PURE.
 *
 * Namank  - name number, taken from the Chaldean letter table (see the note below).
 * Mulank  - psychic number, the day of birth reduced to one digit.
 * Bhagyank- destiny number, every digit of the date of birth reduced to one digit.
 *
 * Master numbers are NEVER preserved here. 33 reduces to 6.
 */

import { reduceDigits } from './normalize.js';
import { chaldeanName } from './chaldean.js';

export const LETTER_TABLE_NOTE = {
  tag: 'TRADITION',
  text: 'Namank is computed from the Chaldean letter table. Most modern Indian numerologists adopt the Chaldean table for name work; a minority use variants. The table in use is shown in full so the choice is visible, and it is configurable.'
};

/**
 * Namank: the name number.
 * @param {string[]} letters
 * @param {object} letterTable  Chaldean table by default; any table may be supplied.
 * @param {string} tableName    label for what is being used, shown in the UI
 */
export function namank(letters, letterTable, tableName = 'Chaldean') {
  const base = chaldeanName(letters, letterTable);
  return {
    system: 'vedic',
    tableName,
    breakdown: base.breakdown,
    expression: base.expression,
    total: base.compound,
    reductionSteps: base.reductionSteps,
    reduced: base.reduced,
    unmapped: base.unmapped,
    notes: [LETTER_TABLE_NOTE]
  };
}

/** Mulank: day of birth reduced to a single digit. Requires DOB. */
export function mulank(day) {
  const r = reduceDigits(day, []);
  return {
    label: 'Mulank (psychic number)',
    input: day,
    expression: 'day of birth = ' + day,
    reductionSteps: r.steps,
    reduced: r.value,
    source_rule: 'dwivedi_practicals_of_numerology'
  };
}

/** Bhagyank: every digit of the full date of birth reduced to a single digit. */
export function bhagyank(dob) {
  const { year, month, day } = dob;
  const digits = String(day).padStart(2, '0').split('')
    .concat(String(month).padStart(2, '0').split(''))
    .concat(String(year).split(''))
    .map(Number);
  const total = digits.reduce((a, b) => a + b, 0);
  const r = reduceDigits(total, []);
  return {
    label: 'Bhagyank (destiny number)',
    expression: digits.join(' + ') + ' = ' + total,
    total,
    reductionSteps: r.steps,
    reduced: r.value,
    source_rule: 'dwivedi_practicals_of_numerology'
  };
}

/** Planetary ruler of a digit, from the Vedic attribution. */
export function ruler(digit, rulershipFile) {
  const rec = rulershipFile && rulershipFile.vedic ? rulershipFile.vedic[String(digit)] : null;
  if (!rec) return { found: false, planet: null, source: null };
  const western = rulershipFile.western_cheiro ? rulershipFile.western_cheiro[String(digit)] : null;
  const divergence = (rulershipFile.divergences || []).find((d) => d.number === Number(digit)) || null;
  return {
    found: true,
    planet: rec.planet,
    sanskrit: rec.sanskrit,
    source: rec.source,
    westernPlanet: western ? western.planet : null,
    westernSource: western ? western.source : null,
    contested: Boolean(divergence),
    contestedNote: divergence ? divergence.note : null
  };
}

/**
 * Commercial suitability of the name number, as practitioner sources publish it.
 *
 * This is the WEAKER of the two Vedic readings and is labelled as such: both
 * sources say the decisive test is friendship with the owner's own numbers.
 * Where the sources disagree, or where only one of them speaks, that is carried
 * through rather than smoothed over.
 */
export function businessSuitability(digit, businessFile) {
  const rec = businessFile && businessFile.numbers ? businessFile.numbers[String(digit)] : null;
  if (!rec) {
    return {
      found: false,
      classification: 'unrated',
      text: 'no sourced interpretation available',
      source: null
    };
  }
  return {
    found: rec.classification !== 'unrated',
    classification: rec.classification,
    text: rec.summary,
    planet: rec.planet,
    positions: rec.positions || [],
    contested: Boolean(rec.contested),
    contestedNote: rec.contestedNote || null,
    singleSourceNote: rec.singleSourceNote || null,
    unratedReason: rec.unratedReason || null,
    strengthWarning: businessFile._meta.strength_warning,
    source: rec.source
  };
}

/** Descriptive meaning of a Vedic digit. Deliberately unrated. */
export function vedicMeaning(digit, numberMeanings) {
  const table = (numberMeanings && numberMeanings.vedic_single) || {};
  const record = table[String(digit)];
  if (!record) {
    return { found: false, text: 'no sourced interpretation available', classification: 'unrated', source: null };
  }
  return {
    found: true,
    text: record.summary,
    planet: record.planet,
    classification: record.classification,
    source: record.source
  };
}

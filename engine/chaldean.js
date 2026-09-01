/**
 * engine/chaldean.js
 *
 * Chaldean name numerology (Cheiro lineage).
 *
 * PURE. The letter table is passed in from knowledge_base/chaldean_letters.json;
 * nothing is hard-coded here.
 *
 * Rules enforced:
 *  - 9 is never assigned to a letter (a total may still reduce to 9).
 *  - The raw sum is the COMPOUND number and is reported verbatim.
 *  - Reduction is plain repeated digit summation. Master numbers are NOT preserved.
 */

import { reduceDigits } from './normalize.js';

/**
 * @param {string[]} letters  upper-case A-Z and digit characters from normalizeName
 * @param {object} letterTable  the `letters` map from chaldean_letters.json
 * @returns {object}
 */
export function chaldeanName(letters, letterTable) {
  const breakdown = [];
  const unmapped = [];
  let compound = 0;

  for (const ch of letters) {
    if (Object.prototype.hasOwnProperty.call(letterTable, ch)) {
      const value = letterTable[ch];
      breakdown.push({ char: ch, value, basis: 'chaldean-table' });
      compound += value;
    } else if (/^[0-9]$/.test(ch)) {
      const value = Number(ch);
      breakdown.push({ char: ch, value, basis: 'digit-face-value' });
      compound += value;
    } else {
      unmapped.push(ch);
      breakdown.push({ char: ch, value: null, basis: 'skipped-no-entry' });
    }
  }

  // Chaldean never preserves master numbers.
  const reduction = reduceDigits(compound, []);

  return {
    system: 'chaldean',
    breakdown,
    unmapped,
    expression: breakdown
      .filter((b) => b.value !== null)
      .map((b) => b.char + b.value)
      .join(' + '),
    compound,
    reductionSteps: reduction.steps,
    reduced: reduction.value,
    masterPreserved: false,
    notes: [
      {
        tag: 'TRADITION',
        text: 'Chaldean assigns no letter the value 9. A total may still reduce to 9.'
      },
      {
        tag: 'TRADITION',
        text: 'Chaldean does not preserve the master numbers 11, 22 and 33. They reduce to 2, 4 and 6.'
      }
    ]
  };
}

/**
 * Look up the compound meaning. Never invents. Follows Cheiro's `same_as`
 * redirections and reports that it did so.
 *
 * @param {number} compound
 * @param {object} meaningsFile  the parsed chaldean_compound_meanings.json
 */
export function compoundMeaning(compound, meaningsFile) {
  const table = meaningsFile.numbers || {};
  const key = String(compound);

  if (!Object.prototype.hasOwnProperty.call(table, key)) {
    return {
      found: false,
      classification: 'unrated',
      title: null,
      inheritedFrom: null,
      text: 'no sourced interpretation available',
      reason: compound < 10
        ? 'Cheiro’s compound list begins at 10. A single-digit total has no compound entry.'
        : 'Cheiro’s published compound list ends at 52. This tool does not extrapolate beyond it.',
      source: null
    };
  }

  const record = table[key];
  if (record.same_as != null) {
    const target = table[String(record.same_as)] || null;
    return {
      found: true,
      classification: record.classification,
      title: target && target.title ? target.title : null,
      text: target && target.summary ? target.summary : record.summary,
      inheritedFrom: record.same_as,
      inheritanceNote: 'Cheiro records ' + compound + ' as having no potency of its own; it carries the meaning of ' + record.same_as + '.',
      source: record.source
    };
  }

  return {
    found: true,
    classification: record.classification,
    title: record.title || null,
    text: record.summary,
    inheritedFrom: null,
    source: record.source
  };
}

/**
 * Single-digit meaning. Descriptive only: these records are deliberately
 * `unrated`, because no consulted source classifies a bare single digit as
 * favourable or unfavourable for a business name.
 */
export function singleDigitMeaning(digit, numberMeanings) {
  const table = (numberMeanings && numberMeanings.chaldean_single) || {};
  const record = table[String(digit)];
  if (!record) {
    return { found: false, text: 'no sourced interpretation available', classification: 'unrated', source: null };
  }
  return {
    found: true,
    text: record.summary,
    planet: record.planet_western || null,
    classification: record.classification,
    source: record.source
  };
}

/**
 * engine/compatibility.js
 *
 * Number-to-number compatibility, derived from the Vedic naisargik (natural)
 * planetary friendship table so that every verdict can state WHICH PLANETS
 * produced it.
 *
 * PURE.
 *
 * Three honesty rules are enforced here:
 *  1. The table is not symmetric. A -> B and B -> A are reported separately.
 *  2. Rahu and Ketu are absent from the classical seven-planet rows. Where a row
 *     is silent, the reciprocal row is used and the result is marked derived.
 *  3. Where a published number table disagrees, the pair is marked contested and
 *     every position is shown with its source.
 */

const CATEGORY_PLURAL = { friend: 'friends', neutral: 'neutrals', enemy: 'enemies' };

const CATEGORY_LABEL = {
  friend: 'friend',
  neutral: 'neutral',
  enemy: 'enemy',
  same: 'same ruler',
  unknown: 'not stated in source'
};

function planetOf(number, rulership) {
  const rec = rulership && rulership.vedic ? rulership.vedic[String(number)] : null;
  return rec ? rec.planet : null;
}

function lookupRow(planetA, planetB, maitri) {
  const row = maitri[planetA];
  if (!row) return null;
  if ((row.friends || []).includes(planetB)) return 'friend';
  if ((row.neutral || []).includes(planetB)) return 'neutral';
  if ((row.enemies || []).includes(planetB)) return 'enemy';
  return null;
}

/**
 * Directed relation from number A to number B.
 *
 * @param {number} a
 * @param {number} b
 * @param {object} relationships  parsed planetary_relationships.json
 * @param {object} rulership      parsed planetary_rulership.json
 */
export function relate(a, b, relationships, rulership) {
  const maitri = relationships.naisargik_maitri || {};
  const planetA = planetOf(a, rulership);
  const planetB = planetOf(b, rulership);

  if (!planetA || !planetB) {
    return {
      a, b, category: 'unknown', label: CATEGORY_LABEL.unknown,
      why: 'One of the numbers has no planetary ruler in the knowledge base.',
      classification: 'unrated', source: null
    };
  }

  if (a === b) {
    return {
      a, b, planetA, planetB,
      category: 'same',
      label: CATEGORY_LABEL.same,
      why: 'Both numbers are ruled by ' + planetA + '. The naisargik table assigns no friend, neutral or enemy value to a planet with itself.',
      classification: 'unrated',
      unratedReason: 'No sourced verdict exists for a planet paired with itself, so this pair is excluded from tallies rather than guessed.',
      derivedReciprocal: false,
      source: relationships.naisargik_maitri._source || null
    };
  }

  let category = lookupRow(planetA, planetB, maitri);
  let derivedReciprocal = false;

  if (!category) {
    category = lookupRow(planetB, planetA, maitri);
    if (category) derivedReciprocal = true;
  }

  if (!category) {
    return {
      a, b, planetA, planetB,
      category: 'unknown',
      label: CATEGORY_LABEL.unknown,
      why: 'Neither the ' + planetA + ' row nor the ' + planetB + ' row of the naisargik table mentions the other. The relation is not stated in the source.',
      classification: 'unrated',
      unratedReason: 'Not stated in the source; excluded from tallies rather than guessed.',
      derivedReciprocal: false,
      source: relationships.naisargik_maitri._source || null
    };
  }

  const classification =
    category === 'friend' ? 'favourable' :
    category === 'enemy' ? 'unfavourable' : 'neutral';

  const why = derivedReciprocal
    ? 'The ' + planetA + ' row does not list ' + planetB + ' — the classical seven-planet rows omit Rahu and Ketu — so the ' +
      planetB + ' row was read instead, which places ' + planetA + ' among its ' + CATEGORY_PLURAL[category] + '.'
    : 'The ' + planetA + ' row of the naisargik table places ' + planetB + ' among its ' + CATEGORY_PLURAL[category] + '.';

  const contested = checkContested(a, b, category, relationships);

  return {
    a, b, planetA, planetB,
    category,
    label: CATEGORY_LABEL[category],
    classification,
    why,
    derivedReciprocal,
    source: relationships.naisargik_maitri._source || null,
    contested: contested.contested,
    contestedPositions: contested.positions,
    contestedNote: contested.note
  };
}

/** Compare the derived verdict against the published alternate number tables. */
function checkContested(a, b, category, relationships) {
  const positions = [{
    category,
    source: relationships.naisargik_maitri._source || null,
    basis: 'derived from the naisargik planetary table'
  }];
  let contested = false;
  const silent = [];

  for (const alt of relationships.alternate_number_tables || []) {
    const row = alt.table ? alt.table[String(a)] : null;
    if (!row) continue;
    let altCategory = null;
    if (Array.isArray(row.friends) && row.friends.includes(b)) altCategory = 'friend';
    else if (Array.isArray(row.neutral) && row.neutral.includes(b)) altCategory = 'neutral';
    else if (Array.isArray(row.enemies) && row.enemies.includes(b)) altCategory = 'enemy';

    if (altCategory === null) {
      silent.push(alt.id);
      continue;
    }
    positions.push({ category: altCategory, source: alt.source, basis: 'published number table (' + alt.id + ')' });
    if (altCategory !== category) contested = true;
  }

  return {
    contested,
    positions: contested ? positions : null,
    note: contested
      ? 'Published tables disagree about this pair. Every position is shown; none is averaged away.' +
        (silent.length ? ' The following table(s) are silent on this cell and are not counted as agreeing: ' + silent.join(', ') + '.' : '')
      : null
  };
}

/**
 * Full compatibility report between a business-name number and one person's
 * core numbers. Every entry carries its own classification, so nothing is
 * blended.
 *
 * @param {number} businessNumber
 * @param {Array<{label:string, value:number}>} personNumbers
 */
export function compatibilityReport(businessNumber, personNumbers, relationships, rulership) {
  const entries = personNumbers
    .filter((p) => Number.isInteger(p.value) && p.value >= 1 && p.value <= 9)
    .map((p) => ({
      personLabel: p.label,
      personValue: p.value,
      forward: relate(businessNumber, p.value, relationships, rulership),
      reverse: relate(p.value, businessNumber, relationships, rulership)
    }));

  const tally = { favourable: 0, neutral: 0, unfavourable: 0, unrated: 0 };
  for (const e of entries) {
    const cls = e.forward.classification || 'unrated';
    if (tally[cls] === undefined) tally.unrated += 1;
    else tally[cls] += 1;
  }

  const asymmetric = entries.filter((e) => e.forward.category !== e.reverse.category);

  return {
    businessNumber,
    entries,
    tally,
    asymmetric: asymmetric.map((e) => ({
      personLabel: e.personLabel,
      forward: e.forward.category,
      reverse: e.reverse.category,
      note: 'The naisargik table is directional here: the business number reads the person’s number as ' +
        e.forward.category + ', while the person’s number reads the business number as ' + e.reverse.category + '.'
    })),
    tag: 'INTERPRETATION',
    tallyNote: 'The tally counts the business-number-to-person direction only. Unrated pairs are excluded from the three counts, never defaulted.'
  };
}

/**
 * engine/name_match.js
 *
 * The namakarana (nāmākṣara) name test: does a name begin with the syllable the
 * Moon's nakshatra pada prescribes?
 *
 * PURE.
 *
 * This is the only place in the tool where a tradition rates a NAME against a
 * PERSON on grounds other than numerology, which is why the natal chart exists
 * at all. It is also an adaptation, and is labelled as one: the prescribed
 * syllables are Devanagari and a romanised brand name has no reliable
 * syllabification. The mechanical rule applied is stated in full below and
 * printed on screen.
 */

import { transliterate } from './normalize.js';

/**
 * Consonant units that behave as a single sound. Longest first: the scanner
 * takes the first match, so 'chh' must be tried before 'ch', and 'ch' before 'c'.
 */
const CONSONANT_UNITS = ['chh', 'bh', 'ch', 'dh', 'gh', 'jh', 'kh', 'ph', 'sh', 'th', 'ng', 'ny'];
const VOWELS = 'aeiou';

export const ONSET_RULE =
  'The name is folded to plain Latin letters and lower-cased. The tool then reads the leading ' +
  'consonant cluster and the first vowel that follows it. The first sound of that cluster is taken ' +
  'as the consonant unit, treating ch, chh, sh, th, ph, bh, dh, gh, jh, kh, ng and ny as single ' +
  'sounds. A name beginning with a vowel has an empty consonant unit. The onset compared against ' +
  'the tradition is the consonant unit plus that vowel; the full cluster plus the vowel is compared ' +
  'as well, so a name like Shravan matches on "sha" as well as "shra".';

/**
 * Break a name into its opening sound.
 * Returns null when there is nothing pronounceable to read.
 */
export function extractOnset(rawName) {
  const folded = transliterate(String(rawName == null ? '' : rawName)).text;
  const letters = folded.toLowerCase().replace(/[^a-z]/g, '');
  if (!letters) return null;

  // Leading consonant cluster.
  let i = 0;
  while (i < letters.length && !VOWELS.includes(letters[i])) i += 1;
  const cluster = letters.slice(0, i);
  const vowel = i < letters.length ? letters[i] : '';

  // The first consonant unit inside the cluster.
  let unit = '';
  if (cluster) {
    unit = CONSONANT_UNITS.find((u) => cluster.startsWith(u)) || cluster[0];
  }

  return {
    letters,
    cluster,
    vowel,
    unit,
    onsetUnit: unit + vowel,        // 'sh' + 'a' = 'sha'
    onsetCluster: cluster + vowel,  // 'shr' + 'a' = 'shra'
    vowelInitial: cluster === ''
  };
}

/** Every acceptable spelling for one pada, lower-cased. */
function padaMatches(pada) {
  return (pada.match || []).map((m) => String(m).toLowerCase());
}

/** Split a prescribed syllable into consonant unit and vowel, the same way a name is split. */
function syllableParts(syllable) {
  const s = String(syllable).toLowerCase();
  let i = 0;
  while (i < s.length && !VOWELS.includes(s[i])) i += 1;
  const cluster = s.slice(0, i);
  const vowel = i < s.length ? s[i] : '';
  const unit = cluster ? (CONSONANT_UNITS.find((u) => cluster.startsWith(u)) || cluster[0]) : '';
  return { unit, vowel };
}

/**
 * Compare a name against the Moon's nakshatra and pada.
 *
 * @param {string} name         the business name (already the core brand name)
 * @param {object} moonNakshatra the nakshatraOf() result for the Moon
 * @param {object} nakshatraFile knowledge_base/nakshatras.json
 */
export function namakaranaMatch(name, moonNakshatra, nakshatraFile) {
  const onset = extractOnset(name);
  const record = nakshatraFile.nakshatras[moonNakshatra.index];

  if (!onset) {
    return {
      matched: false,
      level: 'unreadable',
      classification: 'unrated',
      text: 'The name contains no Latin letter that can be read as an opening sound, so the namakarana test cannot be applied. Nothing is guessed.',
      onset: null,
      tag: 'FACT'
    };
  }

  const prescribedPada = record.padas[moonNakshatra.padaIndex];
  const exactSet = padaMatches(prescribedPada);
  const nakshatraSet = record.padas.flatMap(padaMatches);

  const candidates = [onset.onsetUnit, onset.onsetCluster].filter(Boolean);

  let level = 'no_match';
  let matchedOn = null;
  let matchedPada = null;

  if (candidates.some((c) => exactSet.includes(c))) {
    level = 'exact_pada';
    matchedOn = candidates.find((c) => exactSet.includes(c));
    matchedPada = moonNakshatra.pada;
  } else if (candidates.some((c) => nakshatraSet.includes(c))) {
    level = 'same_nakshatra';
    matchedOn = candidates.find((c) => nakshatraSet.includes(c));
    matchedPada = record.padas.findIndex((p) => padaMatches(p).includes(matchedOn)) + 1;
  } else {
    // Consonant-only: the leading sound matches a prescribed syllable, the vowel does not.
    const hit = record.padas.findIndex((p) =>
      padaMatches(p).some((m) => syllableParts(m).unit === onset.unit && onset.unit !== ''));
    if (hit >= 0) {
      level = 'consonant_only';
      matchedPada = hit + 1;
      matchedOn = onset.unit;
    }
  }

  const levelSpec = nakshatraFile.match_levels[level] || nakshatraFile.match_levels.no_match;

  return {
    matched: level === 'exact_pada' || level === 'same_nakshatra',
    level,
    classification: levelSpec.classification,
    text: levelSpec.text,
    source: levelSpec.source,
    onset,
    matchedOn,
    matchedPada,
    prescribed: {
      nakshatra: record.name,
      nakshatraNumber: record.n,
      pada: moonNakshatra.pada,
      syllable: prescribedPada.roman,
      devanagari: prescribedPada.devanagari,
      allPadas: record.padas.map((p, i) => ({ pada: i + 1, roman: p.roman, devanagari: p.devanagari }))
    },
    contested: Boolean(record.contested),
    contestedNote: record.contested_note || null,
    contestedPositions: prescribedPada.positions || null,
    boundaryWarning: moonNakshatra.nearBoundary ? moonNakshatra.boundaryNote : null,
    neighbourAlternative: moonNakshatra.neighbour,
    rule: ONSET_RULE,
    tag: 'INTERPRETATION (method-dependent)',
    adaptationNote: nakshatraFile._meta.matching_disclosure
  };
}

/**
 * Compare the business name's Namank with the planetary lords the chart
 * produces, reusing the SAME naisargik friendship matrix the rest of the tool
 * uses. Nothing new is introduced: a chart lord is mapped back to its number and
 * fed into the existing relate().
 *
 * @param {number} businessNamank
 * @param {object} chart      the natalChart() result
 * @param {function} relate   engine/compatibility.js relate()
 */
export function chartLordCompatibility(businessNamank, chart, relate, kb) {
  if (!chart.computed) return null;

  const lordToNumber = kb.rashis.lord_to_number;
  const entries = [];

  const add = (label, lord, why) => {
    const number = lordToNumber[lord];
    if (!Number.isInteger(number)) return;
    entries.push({
      label,
      lord,
      lordNumber: number,
      why,
      relation: relate(businessNamank, number, kb.planetary_relationships, kb.planetary_rulership)
    });
  };

  add('Moon sign lord (Janma Rashi lord)', chart.bodies.moon.rashi.lord,
    'The Moon sits in ' + chart.bodies.moon.rashi.name + ' (' + chart.bodies.moon.rashi.english +
    '), which ' + chart.bodies.moon.rashi.lord + ' rules.');

  add('Moon nakshatra lord', chart.bodies.moon.nakshatra.lord,
    'The Moon sits in ' + chart.bodies.moon.nakshatra.name + ', whose Vimshottari lord is ' +
    chart.bodies.moon.nakshatra.lord + '.');

  if (chart.lagna.computed) {
    add('Ascendant lord (Lagnesha)', chart.lagna.rashi.lord,
      'The ascendant falls in ' + chart.lagna.rashi.name + ' (' + chart.lagna.rashi.english +
      '), which ' + chart.lagna.rashi.lord + ' rules. This entry exists only because a latitude was supplied.');
  }

  const tally = { favourable: 0, neutral: 0, unfavourable: 0, unrated: 0 };
  for (const e of entries) {
    const cls = e.relation.classification || 'unrated';
    if (tally[cls] === undefined) tally.unrated += 1;
    else tally[cls] += 1;
  }

  return {
    businessNamank,
    entries,
    tally,
    tag: 'INTERPRETATION',
    method: 'Each chart lord is mapped back to the number it rules in planetary_rulership.json, then compared with the business Namank through the same naisargik friendship table used everywhere else in this tool. No new relationship data was introduced for the chart.',
    source: 'vedicmarga_naisargik_maitri'
  };
}

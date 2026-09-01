/**
 * engine/analyze.js
 *
 * Orchestration. The UI calls into this file and formats what comes back; it
 * performs no arithmetic of its own and looks up no meanings of its own.
 *
 * PURE: every function here takes the knowledge base as an argument and returns
 * a plain object. No I/O, no clock, no randomness.
 */

import { normalizeName } from './normalize.js';
import { chaldeanName, compoundMeaning, singleDigitMeaning } from './chaldean.js';
import { pythagoreanName, lifePath, pythagoreanMeaning } from './pythagorean.js';
import { namank, mulank, bhagyank, ruler, vedicMeaning, businessSuitability } from './vedic.js';
import {
  nameTo81, chart81Entry, digitReadings, loShu,
  solarYear, zodiac, kua, hourBranch
} from './chinese.js';
import { compatibilityReport, relate } from './compatibility.js';
import { natalChart } from './natal.js';
import { namakaranaMatch, chartLordCompatibility } from './name_match.js';
import { bySystem, plainLanguage, composite, tally, acrossPeople } from './aggregate.js';

/** Build the "this system does not use X" lines for one system. */
export function notUsedLines(systemId, kb) {
  const matrix = kb.input_applicability.matrix[systemId] || {};
  const template = kb.input_applicability.not_used_text;
  const labels = {};
  for (const inp of kb.input_applicability.inputs) labels[inp.id] = inp.label;

  return Object.keys(matrix)
    .filter((inputId) => matrix[inputId].used === 'no')
    .map((inputId) => ({
      input: inputId,
      text: template.replace('{input}', labels[inputId].toLowerCase()),
      detail: matrix[inputId].detail,
      tag: 'FACT'
    }));
}

/**
 * Tab 1: analyse a business name on its own.
 *
 * @param {string} businessName
 * @param {object} kb   the loaded knowledge base
 * @param {object} options { includeLegalSuffix, yRule, vedicTable }
 */
export function analyzeName(businessName, kb, options = {}) {
  const norm = normalizeName(businessName, {
    includeLegalSuffix: options.includeLegalSuffix,
    legalSuffixes: kb.normalization.legal_suffixes.patterns,
    stripDescriptors: Boolean(options.stripDescriptors),
    descriptorWords: kb.normalization.descriptor_words.patterns
  });

  const chaldeanTable = kb.chaldean_letters.letters;
  const pythagoreanTable = kb.pythagorean_letters.letters;

  /* ---------------------------------------------------------- Chaldean */
  const ch = chaldeanName(norm.letters, chaldeanTable);
  const chCompound = compoundMeaning(ch.compound, kb.chaldean_compound_meanings);
  const chSingle = singleDigitMeaning(ch.reduced, kb.number_meanings);

  /* ------------------------------------------------------- Pythagorean */
  const py = pythagoreanName(
    norm.letters,
    pythagoreanTable,
    kb.pythagorean_letters.vowels,
    options.yRule
  );
  const pyExpressionMeaning = pythagoreanMeaning(py.expressionNumber.reduced, kb.number_meanings);
  const pySoulMeaning = pythagoreanMeaning(py.soulUrge.reduced, kb.number_meanings);
  const pyPersonalityMeaning = pythagoreanMeaning(py.personality.reduced, kb.number_meanings);

  /* -------------------------------------------------------------- Vedic */
  const vedicTable = options.vedicTable === 'pythagorean' ? pythagoreanTable : chaldeanTable;
  const vedicTableName = options.vedicTable === 'pythagorean' ? 'Pythagorean' : 'Chaldean';
  const nk = namank(norm.letters, vedicTable, vedicTableName);
  const nkRuler = ruler(nk.reduced, kb.planetary_rulership);
  const nkMeaning = vedicMeaning(nk.reduced, kb.number_meanings);
  const nkBusiness = businessSuitability(nk.reduced, kb.business_name_numbers);

  /* ------------------------------------------------------------ Chinese */
  const cn81 = nameTo81(norm.letters, pythagoreanTable, chaldeanTable);
  const cnPrimary = chart81Entry(cn81.methods.pythagorean.value, kb.chinese_81_numbers);
  const cnSecondary = chart81Entry(cn81.methods.chaldean.value, kb.chinese_81_numbers);
  const cnHomophonePrimary = digitReadings(cn81.methods.pythagorean.value, kb.chinese_digit_homophones, '81-chart value (Pythagorean-sum method)');
  const cnHomophoneChaldean = digitReadings(ch.compound, kb.chinese_digit_homophones, 'Chaldean compound number');

  /* ----------------------------------------------------------- findings */
  const findings = [
    {
      system: 'chaldean',
      label: 'Compound number ' + ch.compound,
      number: ch.compound,
      classification: chCompound.classification,
      text: chCompound.text,
      title: chCompound.title || null,
      source: chCompound.source,
      tag: 'INTERPRETATION',
      unratedReason: chCompound.found ? null : chCompound.reason
    },
    {
      system: 'chaldean',
      label: 'Reduced digit ' + ch.reduced,
      number: ch.reduced,
      classification: 'unrated',
      text: chSingle.text,
      source: chSingle.source,
      tag: 'INTERPRETATION',
      unratedReason: 'Cheiro describes the single digits but does not classify a bare digit as favourable or unfavourable for a name. Excluded from the tally rather than guessed.'
    },
    {
      system: 'pythagorean',
      label: 'Expression ' + py.expressionNumber.display,
      number: py.expressionNumber.reduced,
      classification: 'unrated',
      text: pyExpressionMeaning.text,
      source: pyExpressionMeaning.source,
      tag: 'INTERPRETATION',
      unratedReason: 'The Pythagorean line describes what an Expression number is like. It does not issue a favourable / unfavourable verdict on a name. This tool will not invent one.'
    },
    {
      system: 'vedic',
      label: 'Namank ' + nk.reduced + ' — commercial suitability',
      number: nk.reduced,
      classification: nkBusiness.classification,
      text: nkBusiness.text,
      source: nkBusiness.source,
      tag: 'INTERPRETATION',
      contested: nkBusiness.contested,
      unratedReason: nkBusiness.classification === 'unrated'
        ? (nkBusiness.unratedReason || 'No consulted source rates this number for a business name.')
        : null
    },
    {
      system: 'vedic',
      label: 'Namank ' + nk.reduced + ' — character',
      number: nk.reduced,
      classification: 'unrated',
      text: nkMeaning.text,
      source: nkMeaning.source,
      tag: 'INTERPRETATION',
      unratedReason: 'A description of the number’s character, not a verdict on it. The commercial rating above is the rated line; the decisive Vedic test is friendship with a specific owner’s Mulank and Bhagyank, which needs the Personalised tab.'
    },
    {
      system: 'chinese',
      label: '81 chart, Pythagorean-sum method → ' + cn81.methods.pythagorean.value,
      number: cn81.methods.pythagorean.value,
      classification: cnPrimary.classification,
      text: cnPrimary.description,
      rating: cnPrimary.rating,
      source: cnPrimary.source,
      tag: 'INTERPRETATION (method-dependent)'
    },
    {
      system: 'chinese',
      label: '81 chart, Chaldean-sum method → ' + cn81.methods.chaldean.value,
      number: cn81.methods.chaldean.value,
      classification: cnSecondary.classification,
      text: cnSecondary.description,
      rating: cnSecondary.rating,
      source: cnSecondary.source,
      tag: 'INTERPRETATION (method-dependent)'
    }
  ];

  const rollups = bySystem(findings);

  return {
    kind: 'generic',
    input: { raw: businessName, options: { includeLegalSuffix: Boolean(options.includeLegalSuffix), stripDescriptors: Boolean(options.stripDescriptors), yRule: py.yRule.key, vedicTable: vedicTableName } },
    normalization: norm,
    systems: {
      chaldean: {
        id: 'chaldean',
        label: 'Chaldean',
        calc: ch,
        compoundMeaning: chCompound,
        singleMeaning: chSingle,
        notUsed: notUsedLines('chaldean', kb),
        letterTableSource: kb.chaldean_letters._meta.source
      },
      pythagorean: {
        id: 'pythagorean',
        label: 'Pythagorean',
        calc: py,
        meanings: {
          expression: pyExpressionMeaning,
          soulUrge: pySoulMeaning,
          personality: pyPersonalityMeaning
        },
        notUsed: notUsedLines('pythagorean', kb),
        letterTableSource: kb.pythagorean_letters._meta.source
      },
      vedic: {
        id: 'vedic',
        label: 'Vedic (Ank Jyotish)',
        calc: nk,
        ruler: nkRuler,
        meaning: nkMeaning,
        business: nkBusiness,
        notUsed: notUsedLines('vedic', kb),
        letterTableSource: kb.chaldean_letters._meta.source,
        tableChoiceNote: 'Namank was computed from the ' + vedicTableName + ' letter table. ' +
          'Most modern Indian numerologists adopt the Chaldean table for name work; a minority use variants. ' +
          'The table in use is shown in full so the choice is visible, and it is configurable.'
      },
      chinese: {
        id: 'chinese',
        label: 'Chinese',
        calc: cn81,
        entries: { pythagorean: cnPrimary, chaldean: cnSecondary },
        homophones: [cnHomophonePrimary, cnHomophoneChaldean],
        notUsed: notUsedLines('chinese', kb),
        scopeNote: 'Chinese numerology works on characters and on the sound of digits. Everything in this panel that starts from Latin letters is an adaptation and is tagged as such.'
      }
    },
    findings,
    rollups,
    tally: tally(findings),
    summary: plainLanguage(rollups),
    composite: composite(findings)
  };
}

/**
 * Analyse one person against a business name.
 *
 * @param {object} person { id, name, dob:{year,month,day}, time, gender, includeName,
 *                          latitude, longitude, utcOffsetMinutes }
 */
export function analyzePerson(person, business, kb, options = {}) {
  const hasLat = typeof person.latitude === 'number' && isFinite(person.latitude);
  const hasLon = typeof person.longitude === 'number' && isFinite(person.longitude);

  const out = {
    id: person.id,
    displayName: person.name && person.name.trim() ? person.name.trim() : 'Unnamed person',
    includeName: Boolean(person.includeName),
    provided: {
      name: Boolean(person.name && person.name.trim()),
      dob: Boolean(person.dob),
      time: Boolean(person.time),
      latitude: hasLat,
      longitude: hasLon,
      gender: person.gender === 'male' || person.gender === 'female'
    },
    timeZoneLabel: person.timeZoneLabel || person.timeZone || null,
    coordinates: {
      latitude: hasLat ? person.latitude : null,
      longitude: hasLon ? person.longitude : null,
      utcOffsetMinutes: typeof person.utcOffsetMinutes === 'number' && isFinite(person.utcOffsetMinutes)
        ? person.utcOffsetMinutes : null
    },
    disclosures: [],
    verdicts: {}
  };

  if (!person.includeName) {
    out.disclosures.push({
      tag: 'FACT',
      text: 'Person’s name excluded by user choice. Only date-of-birth-derived numbers were used for this person.'
    });
  }

  if (!person.dob) {
    out.disclosures.push({
      tag: 'FACT',
      text: 'No date of birth supplied. Life Path, Mulank, Bhagyank, zodiac, Kua and Lo Shu cannot be computed and are not shown.'
    });
  }

  /* --------------------------------------------- person's own name numbers */
  let personNorm = null;
  let personChaldean = null;
  let personPythagorean = null;
  let personNamank = null;

  if (person.includeName && person.name && person.name.trim()) {
    personNorm = normalizeName(person.name, {
      includeLegalSuffix: true,
      legalSuffixes: []
    });
    personChaldean = chaldeanName(personNorm.letters, kb.chaldean_letters.letters);
    personPythagorean = pythagoreanName(
      personNorm.letters,
      kb.pythagorean_letters.letters,
      kb.pythagorean_letters.vowels,
      options.yRule
    );
    personNamank = namank(personNorm.letters, kb.chaldean_letters.letters, 'Chaldean');
  }

  /* ---------------------------------------------------------- DOB numbers */
  let lp = null; let mk = null; let bk = null;
  let sy = null; let zd = null; let ku = null; let ls = null;

  if (person.dob) {
    lp = lifePath(person.dob);
    mk = mulank(person.dob.day);
    bk = bhagyank(person.dob);
    sy = solarYear(person.dob, kb.chinese_context);
    zd = zodiac(sy.solarYear, kb.chinese_context);
    ku = kua(sy.solarYear, person.gender, kb.chinese_context);

    let loShuDigits = String(person.dob.day).padStart(2, '0').split('')
      .concat(String(person.dob.month).padStart(2, '0').split(''))
      .concat(String(person.dob.year).split(''));
    let loShuNameNote = 'Built from the date of birth only.';
    if (person.includeName && personNorm && personNorm.digits.length) {
      loShuDigits = loShuDigits.concat(personNorm.digits);
      loShuNameNote = 'Built from the date of birth plus the digit characters found in the person’s name.';
    }
    ls = loShu(loShuDigits, kb.lo_shu);
    ls.inputNote = loShuNameNote;
  }

  const hb = hourBranch(person.time, kb.chinese_context, {
    longitude: person.longitude,
    utcOffsetMinutes: person.utcOffsetMinutes
  });

  /* ------------------------------------------------- Vedic natal-chart layer */
  const chart = natalChart(person, kb);

  // The namakarana test runs on the business name as analysed (core brand name).
  const nameMatch = chart.computed
    ? namakaranaMatch(
        business.normalization.analysedDisplay,
        chart.bodies.moon.nakshatra,
        kb.nakshatras)
    : null;

  const chartCompat = chart.computed
    ? chartLordCompatibility(business.systems.vedic.calc.reduced, chart, relate, kb)
    : null;

  /* ------------------------------------------------- Vedic compatibility */
  const businessNamank = business.systems.vedic.calc.reduced;
  const personNumbers = [];
  if (mk) personNumbers.push({ label: 'Mulank', value: mk.reduced });
  if (bk) personNumbers.push({ label: 'Bhagyank', value: bk.reduced });
  if (personNamank) personNumbers.push({ label: 'Person’s Namank', value: personNamank.reduced });

  const vedicCompat = personNumbers.length
    ? compatibilityReport(businessNamank, personNumbers, kb.planetary_relationships, kb.planetary_rulership)
    : null;

  /* ------------------------------------------- Pythagorean Life Path check */
  let pyCheck = null;
  if (lp) {
    const businessExpression = business.systems.pythagorean.calc.expressionNumber.reduced;
    pyCheck = {
      businessExpression,
      businessDisplay: business.systems.pythagorean.calc.expressionNumber.display,
      lifePath: lp.reduced,
      lifePathDisplay: lp.display,
      match: businessExpression === lp.reduced,
      statement: businessExpression === lp.reduced
        ? 'The business Expression number and this person’s Life Path are the same number (' + lp.display + ').'
        : 'The business Expression number (' + business.systems.pythagorean.calc.expressionNumber.display +
          ') and this person’s Life Path (' + lp.display + ') are different numbers.',
      tag: 'FACT',
      classification: 'unrated',
      unratedReason: 'The Pythagorean line has no sourced friend / enemy table for numbers. The comparison above is arithmetic only. No consulted source turns it into a favourable or unfavourable verdict, so this tool does not either.'
    };
  }

  /* ---------------------------------------------- Chaldean name-to-name check */
  let chCheck = null;
  if (personChaldean) {
    const businessChaldean = business.systems.chaldean.calc.reduced;
    chCheck = {
      businessCompound: business.systems.chaldean.calc.compound,
      businessReduced: businessChaldean,
      personCompound: personChaldean.compound,
      personReduced: personChaldean.reduced,
      match: businessChaldean === personChaldean.reduced,
      statement: businessChaldean === personChaldean.reduced
        ? 'Both names reduce to ' + businessChaldean + ' in the Chaldean table.'
        : 'The business name reduces to ' + businessChaldean + ' and this person’s name to ' +
          personChaldean.reduced + ' in the Chaldean table.',
      tag: 'FACT',
      classification: 'unrated',
      unratedReason: 'Cheiro publishes compound-number meanings, not a name-to-name compatibility table. The comparison above is arithmetic only; no verdict is issued because no consulted source issues one.'
    };
  }

  /* -------------------------------------------------------------- verdicts */
  out.verdicts.chaldean = 'unrated';
  out.verdicts.pythagorean = 'unrated';
  out.verdicts.chinese = business.rollups.find((r) => r.system === 'chinese')
    ? business.rollups.find((r) => r.system === 'chinese').verdict
    : 'unrated';

  if (vedicCompat) {
    const t = vedicCompat.tally;
    if (t.favourable > 0 && t.unfavourable === 0) out.verdicts.vedic = 'favourable';
    else if (t.unfavourable > 0 && t.favourable === 0) out.verdicts.vedic = 'unfavourable';
    else if (t.favourable > 0 && t.unfavourable > 0) out.verdicts.vedic = 'mixed';
    else out.verdicts.vedic = 'unrated';
  } else {
    out.verdicts.vedic = 'unrated';
  }

  // The natal layer gets its own verdict row. It is a different discipline from
  // the numerology and is never folded into the Vedic number verdict.
  out.verdicts.natal = nameMatch ? nameMatch.classification : 'unrated';

  /* --------------------------------------------- time / coordinate honesty */
  if (person.time || hasLat || hasLon) {
    out.disclosures.push({
      tag: 'FACT',
      text: kb.input_applicability.time_location_disclosure
    });
  }
  if (hasLat && !(chart.computed && chart.lagna.computed)) {
    out.disclosures.push({
      tag: 'FACT',
      text: kb.input_applicability.latitude_never_used +
        ' The latitude you entered (' + person.latitude + '°) changed nothing here.'
    });
  }
  if (hasLon && !person.time) {
    out.disclosures.push({
      tag: 'FACT',
      text: 'Longitude was supplied but no time of birth was. The only calculation longitude can affect is the true-solar-time correction to the Ba Zi hour branch, and that branch needs a time. The longitude changed nothing in this report.'
    });
  }
  if (hasLon && person.time && out.coordinates.utcOffsetMinutes === null) {
    out.disclosures.push({
      tag: 'FACT',
      text: 'Longitude was supplied but no UTC offset was. The solar correction is measured against the meridian of the birth time zone, so both are needed. No correction was applied and the clock time was used as entered.'
    });
  }
  if (person.gender !== 'male' && person.gender !== 'female') {
    out.disclosures.push({
      tag: 'FACT',
      text: 'No gender supplied, so the Kua number is not computed. The published Eight Mansions formula branches on gender and the tool will not choose a branch for you. Nothing else in this report uses it.'
    });
  }

  return {
    ...out,
    name: personNorm ? {
      normalization: personNorm,
      chaldean: personChaldean,
      pythagorean: personPythagorean,
      namank: personNamank
    } : null,
    dobNumbers: person.dob ? { lifePath: lp, mulank: mk, bhagyank: bk } : null,
    chineseContext: person.dob ? { solarYear: sy, zodiac: zd, kua: ku, loShu: ls, hourBranch: hb } : { hourBranch: hb },
    vedicCompatibility: vedicCompat,
    pythagoreanCheck: pyCheck,
    chaldeanCheck: chCheck,
    natal: {
      chart,
      nameMatch,
      lordCompatibility: chartCompat
    }
  };
}

/**
 * Tab 2: analyse a business name against one or more people.
 */
export function analyzePersonalised(businessName, people, kb, options = {}) {
  const business = analyzeName(businessName, kb, options);
  const results = people.map((p) => analyzePerson(p, business, kb, options));

  const combined = acrossPeople(results.map((r) => ({ person: r.displayName, verdicts: r.verdicts })));

  return {
    kind: 'personalised',
    business,
    people: results,
    combined,
    combinedNote: 'Each owner is reported independently above. The table below is a tally of those independent results. No blended owner score is produced anywhere in this tool.'
  };
}

/* ========================================================================== *
 *  BULK MODE
 *
 *  Everything below runs the SAME engine over a list of candidate names. There
 *  is no separate, cheaper code path: a row in the comparison table is a
 *  projection of the full single-name result, and the full working for every
 *  name is still available underneath it.
 * ========================================================================== */

export const BULK_LIMIT = 250;

/**
 * Turn a pasted block of text into a list of candidate names.
 *
 * Splits on newlines first. A line containing no newline but several commas or
 * semicolons is split on those too, so a single pasted CSV row works as well as
 * a column. Blank lines are dropped and exact duplicates (case-insensitive,
 * whitespace-collapsed) are removed — both are counted and disclosed.
 *
 * PURE.
 */
export function parseNameList(text, opts = {}) {
  const limit = opts.limit || BULK_LIMIT;
  const raw = String(text == null ? '' : text);

  const lines = raw.split(/\r?\n/);
  const pieces = [];
  for (const line of lines) {
    // Only split a line on delimiters when it has no newline siblings doing the job.
    if (lines.length === 1 && /[;,]/.test(line)) pieces.push(...line.split(/[;,]/));
    else if (/;/.test(line) && !/,/.test(line)) pieces.push(...line.split(';'));
    else pieces.push(line);
  }

  const names = [];
  const seen = new Set();
  let blanks = 0;
  let duplicates = 0;

  for (const piece of pieces) {
    const trimmed = piece.trim().replace(/\s+/g, ' ');
    if (!trimmed) { blanks += 1; continue; }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) { duplicates += 1; continue; }
    seen.add(key);
    names.push(trimmed);
  }

  const truncated = names.length > limit;
  const kept = truncated ? names.slice(0, limit) : names;

  const notes = [];
  if (blanks) notes.push({ tag: 'FACT', text: blanks + ' blank line(s) were skipped.' });
  if (duplicates) {
    notes.push({
      tag: 'FACT',
      text: duplicates + ' duplicate name(s) were removed. Matching ignores case and repeated spaces, so "Origin Labs" and "origin  labs" count as one.'
    });
  }
  if (truncated) {
    notes.push({
      tag: 'FACT',
      text: 'The list was cut to the first ' + limit + ' names. ' + (names.length - limit) +
        ' further name(s) were not analysed, and are not silently folded into any total below.'
    });
  }

  return { names: kept, blanks, duplicates, truncated, droppedForLimit: truncated ? names.length - limit : 0, notes };
}

/**
 * Flatten one analyzeName result into a comparison row.
 *
 * Nothing new is computed here: every value is read straight out of the result
 * object, so a row can never disagree with the detail panel it summarises.
 */
export function comparisonRow(res, index) {
  const ch = res.systems.chaldean;
  const py = res.systems.pythagorean;
  const vd = res.systems.vedic;
  const cn = res.systems.chinese;

  const verdictOf = (system) => {
    const r = res.rollups.find((x) => x.system === system);
    return r ? r.verdict : 'unrated';
  };

  const counts = { favourable: 0, neutral: 0, mixed: 0, unfavourable: 0, unrated: 0 };
  for (const system of ['chaldean', 'pythagorean', 'vedic', 'chinese']) counts[verdictOf(system)] += 1;

  return {
    index,
    input: res.input.raw,
    analysed: res.normalization.analysedDisplay,
    suffixesRemoved: res.normalization.suffixesRemoved,
    flagCodes: res.normalization.flags.map((f) => f.code),

    chaldean: {
      compound: ch.calc.compound,
      reduced: ch.calc.reduced,
      verdict: verdictOf('chaldean'),
      title: ch.compoundMeaning.title || null,
      sourced: ch.compoundMeaning.found
    },
    pythagorean: {
      expression: py.calc.expressionNumber.display,
      soulUrge: py.calc.soulUrge.display,
      personality: py.calc.personality.display,
      verdict: verdictOf('pythagorean')
    },
    vedic: {
      namank: vd.calc.reduced,
      total: vd.calc.total,
      planet: vd.ruler.found ? vd.ruler.planet : null,
      verdict: verdictOf('vedic')
    },
    chinese: {
      pythagoreanMethod: cn.calc.methods.pythagorean.value,
      chaldeanMethod: cn.calc.methods.chaldean.value,
      ratingPythagorean: cn.entries.pythagorean.rating,
      ratingChaldean: cn.entries.chaldean.rating,
      methodsAgree: cn.calc.agreement,
      verdict: verdictOf('chinese')
    },

    counts,
    ratedSystems: 4 - counts.unrated,
    composite: res.composite.available ? res.composite.value : null,
    compositeFormula: res.composite.available ? res.composite.formula : null,
    summary: res.summary
  };
}

/**
 * Tab 1, bulk: run the generic check over a list of names.
 */
export function analyzeNames(names, kb, options = {}) {
  const results = names.map((n) => analyzeName(n, kb, options));
  const rows = results.map((r, i) => comparisonRow(r, i));

  const totals = { favourable: 0, neutral: 0, mixed: 0, unfavourable: 0, unrated: 0 };
  for (const row of rows) {
    for (const key of Object.keys(totals)) totals[key] += row.counts[key];
  }

  return {
    kind: 'generic-bulk',
    count: results.length,
    results,
    rows,
    totals,
    columnNotes: [
      { tag: 'FACT', text: 'Every cell in this table is read straight out of the full result for that name. Open a name below to see the arithmetic behind any cell.' },
      { tag: 'FACT', text: 'Pythagorean and Vedic show numbers but no verdict in this tab. Neither tradition rates a name on its own — Pythagorean describes an Expression number, and Vedic rates a name against a specific person. They are excluded from every tally rather than defaulted to neutral.' },
      { tag: 'OPINION (heuristic aggregation)', text: 'The composite column is invented by this tool. Its formula is printed under each name and it carries no traditional authority. Sorting by it sorts by an opinion.' }
    ]
  };
}

/**
 * Tab 2, bulk: run the personalised check over a list of names for a fixed set
 * of people. Each name keeps its own independent per-owner report.
 */
export function analyzePersonalisedNames(names, people, kb, options = {}) {
  const results = names.map((n) => analyzePersonalised(n, people, kb, options));

  const rows = results.map((res, i) => {
    const base = comparisonRow(res.business, i);
    const perOwner = res.people.map((p) => ({
      person: p.displayName,
      vedic: p.verdicts.vedic,
      chinese: p.verdicts.chinese,
      natal: p.verdicts.natal,
      natalDetail: p.natal && p.natal.nameMatch
        ? p.natal.nameMatch.level + ' (prescribed ' + p.natal.nameMatch.prescribed.syllable + ')'
        : 'no chart'
    }));
    const vedicFav = perOwner.filter((o) => o.vedic === 'favourable').map((o) => o.person);
    const vedicUnfav = perOwner.filter((o) => o.vedic === 'unfavourable').map((o) => o.person);
    const vedicMixed = perOwner.filter((o) => o.vedic === 'mixed').map((o) => o.person);

    let ownerScope;
    if (perOwner.length === 0) ownerScope = 'no owners entered';
    else if (vedicFav.length === perOwner.length) ownerScope = 'all owners';
    else if (vedicFav.length > 0) ownerScope = 'some owners';
    else if (vedicUnfav.length === perOwner.length) ownerScope = 'no owners';
    else ownerScope = 'none favourable';

    return {
      ...base,
      perOwner,
      vedicFavourableFor: vedicFav,
      vedicUnfavourableFor: vedicUnfav,
      vedicMixedFor: vedicMixed,
      ownerScope,
      ownerConflict: vedicFav.length > 0 && vedicUnfav.length > 0,
      ownerConflictNote: vedicFav.length > 0 && vedicUnfav.length > 0
        ? 'This name is Vedically favourable for ' + vedicFav.join(', ') + ' and unfavourable for ' +
          vedicUnfav.join(', ') + '. The conflict is stated, not resolved.'
        : null
    };
  });

  return {
    kind: 'personalised-bulk',
    count: results.length,
    people: people.map((p) => (p.name && p.name.trim() ? p.name.trim() : 'Unnamed person')),
    results,
    rows,
    columnNotes: [
      { tag: 'FACT', text: 'The owner columns come from the Vedic planetary friendship matrix, the only system in this tool that issues a sourced person-to-name verdict. Chaldean and Pythagorean name-to-name comparisons are reported inside each name as arithmetic, unrated, because no consulted source turns them into a verdict.' },
      { tag: 'INTERPRETATION', text: 'Where a name suits one owner and not another, the row says so. No blended cross-owner score is produced anywhere.' }
    ]
  };
}

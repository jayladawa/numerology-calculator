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
import { namank, mulank, bhagyank, ruler, vedicMeaning } from './vedic.js';
import {
  nameTo81, chart81Entry, digitReadings, loShu,
  solarYear, zodiac, kua, hourBranch
} from './chinese.js';
import { compatibilityReport } from './compatibility.js';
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
    legalSuffixes: kb.normalization.legal_suffixes.patterns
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
      label: 'Namank ' + nk.reduced,
      number: nk.reduced,
      classification: 'unrated',
      text: nkMeaning.text,
      source: nkMeaning.source,
      tag: 'INTERPRETATION',
      unratedReason: 'Ank Jyotish rates a name against a specific person’s Mulank and Bhagyank. With no person supplied there is nothing to rate it against. Use the Personalised tab.'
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
    input: { raw: businessName, options: { includeLegalSuffix: Boolean(options.includeLegalSuffix), yRule: py.yRule.key, vedicTable: vedicTableName } },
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
        notUsed: notUsedLines('vedic', kb),
        letterTableSource: kb.chaldean_letters._meta.source,
        tableChoiceNote: 'Namank was computed from the ' + vedicTableName + ' letter table. ' + nk.notes[0].text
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
 * @param {object} person { id, name, dob:{year,month,day}, time, place, gender,
 *                          includeName, longitude, utcOffsetMinutes, loShuIncludeName }
 */
export function analyzePerson(person, business, kb, options = {}) {
  const out = {
    id: person.id,
    displayName: person.name && person.name.trim() ? person.name.trim() : 'Unnamed person',
    includeName: Boolean(person.includeName),
    provided: {
      name: Boolean(person.name && person.name.trim()),
      dob: Boolean(person.dob),
      time: Boolean(person.time),
      place: Boolean(person.place && person.place.trim()),
      gender: person.gender === 'male' || person.gender === 'female'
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

  /* ------------------------------------------------- time / place honesty */
  if (person.time || (person.place && person.place.trim())) {
    out.disclosures.push({
      tag: 'FACT',
      text: kb.input_applicability.time_place_disclosure
    });
  }
  if (person.place && person.place.trim() && !(typeof person.longitude === 'number')) {
    out.disclosures.push({
      tag: 'FACT',
      text: 'Place of birth was entered as text. It changed nothing in this report: the tool makes no network calls, so it cannot turn a place name into coordinates. Supply a longitude and UTC offset to apply the true-solar-time correction to the Ba Zi hour branch — the only calculation place can affect.'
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
    chaldeanCheck: chCheck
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

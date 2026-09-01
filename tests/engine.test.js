/**
 * tests/engine.test.js
 *
 * The arithmetic test vectors from section 11 of the build spec, plus the
 * disclosure assertions. FACT-level: these must reproduce exactly.
 *
 * Run with:  npm test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadKb } from './load-kb.js';
import { normalizeName, reduceDigits, formatMaster, stripLegalSuffixes } from '../engine/normalize.js';
import { chaldeanName, compoundMeaning } from '../engine/chaldean.js';
import { pythagoreanName, lifePath } from '../engine/pythagorean.js';
import { mulank, bhagyank, namank } from '../engine/vedic.js';
import { solarYear, zodiac, kua, wrapTo81, loShu, hourBranch } from '../engine/chinese.js';
import { relate } from '../engine/compatibility.js';
import { analyzeName, analyzePersonalised } from '../engine/analyze.js';

const kb = loadKb();
const CH = kb.chaldean_letters.letters;
const PY = kb.pythagorean_letters.letters;

function lettersOf(name, opts = {}) {
  return normalizeName(name, {
    includeLegalSuffix: opts.includeLegalSuffix,
    legalSuffixes: kb.normalization.legal_suffixes.patterns
  });
}

/* ================================================== Chaldean test vectors */

test('Chaldean ORIGIN: letter-by-letter, compound 19, reduces 19 -> 10 -> 1', () => {
  const n = lettersOf('ORIGIN');
  const r = chaldeanName(n.letters, CH);
  assert.deepEqual(r.breakdown.map((b) => [b.char, b.value]),
    [['O', 7], ['R', 2], ['I', 1], ['G', 3], ['I', 1], ['N', 5]]);
  assert.equal(r.compound, 19);
  assert.deepEqual(r.reductionSteps.map((s) => [s.from, s.to]), [[19, 10], [10, 1]]);
  assert.equal(r.reduced, 1);
});

test('Chaldean RADIAN: compound 14, reduces to 5', () => {
  const n = lettersOf('RADIAN');
  const r = chaldeanName(n.letters, CH);
  assert.deepEqual(r.breakdown.map((b) => [b.char, b.value]),
    [['R', 2], ['A', 1], ['D', 4], ['I', 1], ['A', 1], ['N', 5]]);
  assert.equal(r.compound, 14);
  assert.equal(r.reduced, 5);
});

test('Chaldean DATUM: compound 19, reduces to 1', () => {
  const r = chaldeanName(lettersOf('DATUM').letters, CH);
  assert.deepEqual(r.breakdown.map((b) => [b.char, b.value]),
    [['D', 4], ['A', 1], ['T', 4], ['U', 6], ['M', 4]]);
  assert.equal(r.compound, 19);
  assert.equal(r.reduced, 1);
});

test('Chaldean NABHI: compound 14, reduces to 5', () => {
  const r = chaldeanName(lettersOf('NABHI').letters, CH);
  assert.deepEqual(r.breakdown.map((b) => [b.char, b.value]),
    [['N', 5], ['A', 1], ['B', 2], ['H', 5], ['I', 1]]);
  assert.equal(r.compound, 14);
  assert.equal(r.reduced, 5);
});

test('Chaldean table never assigns 9 to any letter', () => {
  assert.equal(Object.values(CH).includes(9), false);
});

/* ============================================== Pythagorean test vectors */

test('Pythagorean ORIGIN Expression: 45 -> 9', () => {
  const r = pythagoreanName(lettersOf('ORIGIN').letters, PY, kb.pythagorean_letters.vowels, 'contextual');
  assert.deepEqual(r.expressionNumber.breakdown.map((b) => [b.char, b.value]),
    [['O', 6], ['R', 9], ['I', 9], ['G', 7], ['I', 9], ['N', 5]]);
  assert.equal(r.expressionNumber.total, 45);
  assert.equal(r.expressionNumber.reduced, 9);
  assert.equal(r.expressionNumber.display, '9');
});

test('Pythagorean RADIAN Expression: 29 -> 11, master preserved, displayed 11/2', () => {
  const r = pythagoreanName(lettersOf('RADIAN').letters, PY, kb.pythagorean_letters.vowels, 'contextual');
  assert.deepEqual(r.expressionNumber.breakdown.map((b) => [b.char, b.value]),
    [['R', 9], ['A', 1], ['D', 4], ['I', 9], ['A', 1], ['N', 5]]);
  assert.equal(r.expressionNumber.total, 29);
  assert.equal(r.expressionNumber.reduced, 11);
  assert.equal(r.expressionNumber.isMaster, true);
  assert.equal(r.expressionNumber.display, '11/2');
  assert.deepEqual(r.expressionNumber.reductionSteps.map((s) => [s.from, s.to]), [[29, 11]]);
});

test('Master numbers are preserved in Pythagorean and NOT in Chaldean, on the same name', () => {
  // RADIAN reaches 11 in Pythagorean. Chaldean must never stop at a master.
  const py = pythagoreanName(lettersOf('RADIAN').letters, PY, kb.pythagorean_letters.vowels, 'contextual');
  assert.equal(py.expressionNumber.reduced, 11);

  // A Chaldean total that passes through 11 must keep going to 2.
  assert.equal(reduceDigits(29, []).value, 2);
  assert.equal(reduceDigits(29, [11, 22, 33]).value, 11);

  // And the Chaldean engine itself never preserves.
  const chal = chaldeanName(lettersOf('RADIAN').letters, CH);
  assert.equal(chal.masterPreserved, false);
  assert.equal([11, 22, 33].includes(chal.reduced), false);
});

test('formatMaster writes masters the way the tradition writes them', () => {
  assert.equal(formatMaster(11), '11/2');
  assert.equal(formatMaster(22), '22/4');
  assert.equal(formatMaster(33), '33/6');
  assert.equal(formatMaster(7), '7');
});

test('Soul Urge and Personality partition the letters exactly', () => {
  const n = lettersOf('ORIGIN');
  const r = pythagoreanName(n.letters, PY, kb.pythagorean_letters.vowels, 'contextual');
  assert.equal(r.soulUrge.total + r.personality.total, r.expressionNumber.total);
});

test('Y rule is applied and reported', () => {
  const n = lettersOf('LYNX');
  const asVowel = pythagoreanName(n.letters, PY, kb.pythagorean_letters.vowels, 'contextual');
  const yEntry = asVowel.vowelMap.find((v) => v.char === 'Y');
  // No A/E/I/O/U beside Y in LYNX, so the contextual rule makes it a vowel.
  assert.equal(yEntry.isVowel, true);
  assert.match(asVowel.yRule.label, /Y is a vowel when/);

  const forced = pythagoreanName(n.letters, PY, kb.pythagorean_letters.vowels, 'always_consonant');
  assert.equal(forced.vowelMap.find((v) => v.char === 'Y').isVowel, false);
  assert.equal(forced.yRule.key, 'always_consonant');

  // MAYA has vowels on both sides of Y, so contextual makes it a consonant.
  const maya = pythagoreanName(lettersOf('MAYA').letters, PY, kb.pythagorean_letters.vowels, 'contextual');
  assert.equal(maya.vowelMap.find((v) => v.char === 'Y').isVowel, false);
});

/* ==================================================== Vedic test vectors */

test('Vedic from DOB 15/08/1990: Mulank 6, Bhagyank 33 -> 6', () => {
  const mk = mulank(15);
  assert.equal(mk.reduced, 6);
  assert.deepEqual(mk.reductionSteps.map((s) => [s.from, s.to]), [[15, 6]]);

  const bk = bhagyank({ year: 1990, month: 8, day: 15 });
  assert.equal(bk.total, 33);
  assert.equal(bk.reduced, 6);
  // Bhagyank must NOT preserve the master 33.
  assert.deepEqual(bk.reductionSteps.map((s) => [s.from, s.to]), [[33, 6]]);
});

test('Namank uses the Chaldean table by default', () => {
  const nk = namank(lettersOf('ORIGIN').letters, CH, 'Chaldean');
  assert.equal(nk.total, 19);
  assert.equal(nk.reduced, 1);
  assert.equal(nk.tableName, 'Chaldean');
});

/* ============================================== normalisation disclosures */

test('An unmappable character is skipped AND disclosed', () => {
  const n = lettersOf('ZEN漢');
  assert.deepEqual(n.letters, ['Z', 'E', 'N']);
  assert.deepEqual(n.skipped, ['漢']);
  const flag = n.flags.find((f) => f.code === 'UNMAPPABLE_SKIPPED');
  assert.ok(flag, 'an UNMAPPABLE_SKIPPED flag must be emitted');
  assert.match(flag.message, /No value was guessed/);

  // and the Chaldean engine agrees there was nothing to map for it
  const r = chaldeanName(n.letters, CH);
  assert.equal(r.compound, 7 + 5 + 5);
});

test('Diacritics are folded AND the fold is disclosed', () => {
  const n = lettersOf('CAFÉ');
  assert.deepEqual(n.letters, ['C', 'A', 'F', 'E']);
  const flag = n.flags.find((f) => f.code === 'TRANSLITERATED');
  assert.ok(flag);
  assert.match(flag.message, /É → E/);
});

test('Digits contribute face value AND the convention is disclosed', () => {
  const n = lettersOf('A1');
  const r = chaldeanName(n.letters, CH);
  assert.equal(r.compound, 2); // A=1, digit 1 = 1
  assert.ok(n.flags.find((f) => f.code === 'DIGITS_PRESENT'));
  assert.equal(r.breakdown[1].basis, 'digit-face-value');
});

test('Only the STATUTORY suffix is stripped by default — trade words are part of the name', () => {
  // The bug this replaces: "Radian Systems" was silently analysed as "Radian".
  const r = lettersOf('Radian Systems');
  assert.equal(r.analysedDisplay, 'Radian Systems');
  assert.deepEqual(r.suffixesRemoved, []);
  assert.deepEqual(r.descriptorsRemoved, []);
  assert.equal(chaldeanName(r.letters, CH).compound, 37); // RADIAN 14 + SYSTEMS 23

  for (const name of ['Acme Solutions', 'Nova Group', 'Vertex Technologies', 'Prime Labs']) {
    const n = lettersOf(name);
    assert.equal(n.analysedDisplay, name, name + ' must be analysed whole');
    assert.deepEqual(n.suffixesRemoved, []);
  }
});

test('Legal suffix toggle: statutory suffix stripped by default, kept when asked, disclosed either way', () => {
  const off = lettersOf('Origin Ventures Pvt Ltd');
  assert.equal(off.analysedDisplay, 'Origin Ventures');
  assert.deepEqual(off.suffixesRemoved, ['Pvt Ltd']);
  assert.ok(off.flags.find((f) => f.code === 'SUFFIX_STRIPPED'));

  const on = lettersOf('Origin Ventures Pvt Ltd', { includeLegalSuffix: true });
  assert.equal(on.suffixesRemoved.length, 0);
  assert.ok(on.flags.find((f) => f.code === 'SUFFIX_INCLUDED'));
  assert.ok(chaldeanName(on.letters, CH).compound > chaldeanName(off.letters, CH).compound);
});

test('Trade words come off only when explicitly asked, and the removal is disclosed', () => {
  const opt = {
    legalSuffixes: kb.normalization.legal_suffixes.patterns,
    stripDescriptors: true,
    descriptorWords: kb.normalization.descriptor_words.patterns
  };
  const n = normalizeName('Radian Systems', opt);
  assert.equal(n.analysedDisplay, 'Radian');
  assert.deepEqual(n.descriptorsRemoved, ['Systems']);
  const flag = n.flags.find((f) => f.code === 'DESCRIPTORS_STRIPPED');
  assert.ok(flag);
  assert.match(flag.message, /kept by default/);

  // Statutory and descriptor stripping compose, and are reported separately.
  const both = normalizeName('Origin Ventures Pvt Ltd', opt);
  assert.equal(both.analysedDisplay, 'Origin');
  assert.deepEqual(both.suffixesRemoved, ['Pvt Ltd']);
  assert.deepEqual(both.descriptorsRemoved, ['Ventures']);
});

test('No descriptor word appears in the statutory suffix list', () => {
  const statutory = kb.normalization.legal_suffixes.patterns.map((p) => p.toUpperCase());
  for (const word of kb.normalization.descriptor_words.patterns) {
    assert.equal(statutory.includes(word.toUpperCase()), false,
      word + ' is a trade word and must not be stripped by default');
  }
});

test('Suffix stripping never consumes the entire name', () => {
  const r = stripLegalSuffixes('Limited', kb.normalization.legal_suffixes.patterns);
  assert.equal(r.core, 'Limited');
  assert.deepEqual(r.removed, []);
});

/* ================================================= Chinese test vectors */

test('January birth rolls back to the previous Chinese solar year', () => {
  const jan = solarYear({ year: 1990, month: 1, day: 20 }, kb.chinese_context);
  assert.equal(jan.solarYear, 1989);
  assert.equal(jan.rolledBack, true);
  assert.match(jan.rolledBackNote, /belongs to the solar year 1989/);

  const z = zodiac(jan.solarYear, kb.chinese_context);
  assert.equal(z.animal, 'Snake'); // 1989 solar year

  const march = solarYear({ year: 1990, month: 3, day: 20 }, kb.chinese_context);
  assert.equal(march.solarYear, 1990);
  assert.equal(march.rolledBack, false);
  assert.equal(zodiac(march.solarYear, kb.chinese_context).animal, 'Horse');
});

test('A birth on the Li Chun boundary is flagged as uncertain, not silently resolved', () => {
  const edge = solarYear({ year: 1990, month: 2, day: 4 }, kb.chinese_context);
  assert.equal(edge.boundaryUncertain, true);
  assert.match(edge.boundaryNote, /may be off by one/);
});

test('Zodiac anchor is correct for known years', () => {
  assert.equal(zodiac(1900, kb.chinese_context).animal, 'Rat');
  assert.equal(zodiac(2024, kb.chinese_context).animal, 'Dragon');
  assert.equal(zodiac(1988, kb.chinese_context).animal, 'Dragon');
});

test('Kua follows the published formula and refuses to guess a gender', () => {
  assert.equal(kua(1990, 'male', kb.chinese_context).value, 1);
  assert.equal(kua(1990, 'female', kb.chinese_context).value, 8); // 9+5=14 -> 5 -> no Kua 5 -> 8
  assert.equal(kua(2000, 'male', kb.chinese_context).value, 9);
  assert.equal(kua(2000, 'female', kb.chinese_context).value, 6);

  const none = kua(1990, null, kb.chinese_context);
  assert.equal(none.computed, false);
  assert.match(none.reason, /does not pick a branch/);
});

test('The 81 chart wrap rule subtracts 80 and shows the working', () => {
  assert.deepEqual(wrapTo81(45), { value: 45, steps: [] });
  const w = wrapTo81(140);
  assert.equal(w.value, 60);
  assert.deepEqual(w.steps.map((s) => [s.from, s.to]), [[140, 60]]);
});

test('The 81 chart carries all 81 ratings and no invented descriptions', () => {
  const nums = kb.chinese_81_numbers.numbers;
  assert.equal(Object.keys(nums).length, 81);
  for (let i = 1; i <= 81; i++) {
    const rec = nums[String(i)];
    assert.ok(rec, 'missing 81-chart record for ' + i);
    assert.ok(rec.rating, 'missing rating for ' + i);
    assert.ok(['favourable', 'mixed', 'unfavourable'].includes(rec.classification));
    if (rec.description !== null) assert.ok(rec.description_source, 'a description without a source at ' + i);
  }
  assert.equal(nums['44'].classification, 'unfavourable');
  assert.equal(nums['8'].classification, 'favourable');
});

test('Lo Shu skips zeros and reports missing and repeated digits', () => {
  const g = loShu('15081990'.split(''), kb.lo_shu);
  assert.equal(g.zerosSkipped, 2);
  assert.equal(g.counts['9'], 2);
  assert.ok(g.repeated.includes(9));
  assert.ok(g.missing.includes(2));
  assert.equal(g.missingReadings.find((m) => m.number === 2).text.length > 0, true);
});

test('Hour branch is computed only from time, and says so when time is absent', () => {
  const none = hourBranch(null, kb.chinese_context);
  assert.equal(none.computed, false);
  assert.match(none.reason, /do not use time/);

  const noon = hourBranch('11:30', kb.chinese_context);
  assert.equal(noon.animal, 'Horse');
  assert.match(noon.correctionNote, /No true-solar-time correction/);

  const midnight = hourBranch('23:10', kb.chinese_context);
  assert.equal(midnight.animal, 'Rat');

  const corrected = hourBranch('11:30', kb.chinese_context, { longitude: 72.87, utcOffsetMinutes: 330 });
  assert.match(corrected.correctionNote, /True-solar-time correction applied/);
  assert.notEqual(corrected.correctionMinutes, 0);
});

/* ================================================= compatibility vectors */

test('Number relations are derived from the naisargik table and name their planets', () => {
  const r = relate(1, 2, kb.planetary_relationships, kb.planetary_rulership);
  assert.equal(r.planetA, 'Sun');
  assert.equal(r.planetB, 'Moon');
  assert.equal(r.category, 'friend');
  assert.match(r.why, /Sun row/);

  const enemy = relate(1, 8, kb.planetary_relationships, kb.planetary_rulership);
  assert.equal(enemy.planetB, 'Saturn');
  assert.equal(enemy.category, 'enemy');
  assert.equal(enemy.classification, 'unfavourable');
});

test('Rahu and Ketu relations fall back to the reciprocal row and say so', () => {
  const r = relate(1, 4, kb.planetary_relationships, kb.planetary_rulership); // Sun -> Rahu
  assert.equal(r.planetB, 'Rahu');
  assert.equal(r.derivedReciprocal, true);
  assert.match(r.why, /omit Rahu and Ketu/);
});

test('A number against itself is reported as same-ruler and left unrated', () => {
  const r = relate(5, 5, kb.planetary_relationships, kb.planetary_rulership);
  assert.equal(r.category, 'same');
  assert.equal(r.classification, 'unrated');
  assert.match(r.unratedReason, /excluded from tallies/);
});

test('Disagreement with a published table is flagged contested with both positions', () => {
  // 1 -> 4: naisargik derives enemy; the webastrologers table calls 4 a friend of 1.
  const r = relate(1, 4, kb.planetary_relationships, kb.planetary_rulership);
  assert.equal(r.contested, true);
  assert.ok(r.contestedPositions.length >= 2);
  assert.ok(r.contestedPositions.every((p) => p.source));
});

/* ===================================================== full-pipeline runs */

test('analyzeName produces per-system panels, findings and a tally', () => {
  const res = analyzeName('Origin', kb, {});
  assert.equal(res.systems.chaldean.calc.compound, 19);
  assert.equal(res.systems.chaldean.compoundMeaning.classification, 'favourable');
  assert.equal(res.systems.pythagorean.calc.expressionNumber.total, 45);
  assert.equal(res.systems.vedic.calc.reduced, 1);
  assert.ok(res.systems.chinese.calc.methods.pythagorean.value >= 1);
  assert.ok(res.summary.length > 0);
  assert.ok(res.composite.formula, 'a composite must never be shown without its formula');
});

test('Every system panel prints an explicit "does not use" line where the matrix says so', () => {
  const res = analyzeName('Origin', kb, {});
  const chal = res.systems.chaldean.notUsed.map((n) => n.input);
  assert.deepEqual(chal.sort(), ['dob', 'latitude', 'longitude', 'time']);
  assert.match(res.systems.chaldean.notUsed[0].text, /does not use/);

  const py = res.systems.pythagorean.notUsed.map((n) => n.input).sort();
  assert.deepEqual(py, ['latitude', 'longitude', 'time']);

  // Chaldean and Pythagorean touch no coordinate and no time at all.
  for (const sys of ['chaldean', 'pythagorean']) {
    for (const input of ['latitude', 'longitude', 'time']) {
      assert.ok(res.systems[sys].notUsed.some((n) => n.input === input),
        sys + ' must state that it does not use ' + input);
    }
  }

  // Vedic and Chinese are conditional on those inputs, so they must NOT print a
  // flat "does not use" line for them: Vedic consumes them in the natal layer,
  // Chinese in the hour branch.
  for (const input of ['latitude', 'longitude', 'time']) {
    assert.equal(res.systems.vedic.notUsed.some((n) => n.input === input), false,
      'vedic is conditional on ' + input + ', not flatly unused');
  }
  assert.equal(res.systems.chinese.notUsed.some((n) => n.input === 'longitude'), false);
  assert.equal(res.systems.chinese.notUsed.some((n) => n.input === 'time'), false);
  // Chinese genuinely never uses latitude.
  assert.ok(res.systems.chinese.notUsed.some((n) => n.input === 'latitude'));
});

test('An out-of-range compound number returns the refusal text, never a guess', () => {
  const m = compoundMeaning(96, kb.chaldean_compound_meanings);
  assert.equal(m.found, false);
  assert.equal(m.text, 'no sourced interpretation available');
  assert.match(m.reason, /does not extrapolate/);

  const low = compoundMeaning(7, kb.chaldean_compound_meanings);
  assert.equal(low.found, false);
  assert.match(low.reason, /begins at 10/);
});

test('Cheiro same_as records inherit and disclose the inheritance', () => {
  const m = compoundMeaning(33, kb.chaldean_compound_meanings);
  assert.equal(m.found, true);
  assert.equal(m.inheritedFrom, 24);
  assert.match(m.inheritanceNote, /no potency of its own/);
});

test('Personalised run: name toggle off uses DOB only and says so', () => {
  const res = analyzePersonalised('Origin', [{
    id: 'p1', name: 'Asha Menon', dob: { year: 1990, month: 8, day: 15 },
    time: '', place: '', gender: 'female', includeName: false
  }], kb, {});

  const p = res.people[0];
  assert.equal(p.includeName, false);
  assert.equal(p.name, null);
  assert.ok(p.disclosures.some((d) => /excluded by user choice/.test(d.text)));
  assert.equal(p.dobNumbers.mulank.reduced, 6);
  assert.equal(p.dobNumbers.bhagyank.reduced, 6);
  assert.equal(p.vedicCompatibility.entries.length, 2); // Mulank + Bhagyank only
});

test('Personalised run: name toggle on adds the person Namank', () => {
  const res = analyzePersonalised('Origin', [{
    id: 'p1', name: 'Asha Menon', dob: { year: 1990, month: 8, day: 15 },
    gender: 'female', includeName: true
  }], kb, {});
  const p = res.people[0];
  assert.ok(p.name.namank.reduced >= 1);
  assert.equal(p.vedicCompatibility.entries.length, 3);
});

test('Time and coordinates entered but unused are disclosed, not silently absorbed', () => {
  const res = analyzePersonalised('Origin', [{
    id: 'p1', name: 'Asha', dob: { year: 1990, month: 8, day: 15 },
    time: '11:30', latitude: 19.076, longitude: 72.8777, utcOffsetMinutes: 330,
    gender: 'female', includeName: false
  }], kb, {});
  const p = res.people[0];
  assert.ok(p.disclosures.some((d) => /not used by the Chaldean or Pythagorean/.test(d.text)));
  assert.equal(p.coordinates.latitude, 19.076);
  assert.equal(p.coordinates.longitude, 72.8777);
  assert.equal(p.chineseContext.hourBranch.computed, true);
  assert.match(p.chineseContext.hourBranch.correctionNote, /True-solar-time correction applied/);
});

test('Latitude now drives the Lagna, and only the Lagna', () => {
  const base = {
    id: 'p1', name: 'Asha', dob: { year: 1990, month: 8, day: 15 },
    time: '11:30', longitude: 72.8777, utcOffsetMinutes: 330,
    gender: 'female', includeName: true
  };
  const a = analyzePersonalised('Origin', [{ ...base, latitude: 19.076 }], kb, {});
  const b = analyzePersonalised('Origin', [{ ...base, latitude: -33.87 }], kb, {});

  // The ascendant must differ...
  assert.notEqual(a.people[0].natal.chart.lagna.sidereal, b.people[0].natal.chart.lagna.sidereal);

  // ...and nothing else may. Strip the chart and the echoed inputs, compare the rest.
  const strip = (res) => {
    const p = { ...res.people[0] };
    delete p.disclosures;
    delete p.coordinates;
    delete p.natal;
    return JSON.stringify(p);
  };
  assert.equal(strip(a), strip(b), 'latitude must touch nothing but the ascendant');

  // The numerology numbers are byte-identical either way.
  assert.equal(JSON.stringify(a.business), JSON.stringify(b.business));
});

test('With no chart to compute, latitude is disclosed as having changed nothing', () => {
  const res = analyzePersonalised('Origin', [{
    id: 'p1', name: 'Asha', dob: { year: 1990, month: 8, day: 15 },
    latitude: 19.076, gender: 'female', includeName: false
  }], kb, {});
  const p = res.people[0];
  assert.equal(p.natal.chart.computed, false);
  assert.ok(p.disclosures.some((d) => /nothing in this report used it/.test(d.text)));
});

test('Longitude without a time, and longitude without a UTC offset, are both disclosed', () => {
  const noTime = analyzePersonalised('Origin', [{
    id: 'p1', name: 'Asha', dob: { year: 1990, month: 8, day: 15 },
    longitude: 72.8777, utcOffsetMinutes: 330, includeName: false
  }], kb, {});
  assert.ok(noTime.people[0].disclosures.some((d) => /no time of birth was/.test(d.text)));

  const noOffset = analyzePersonalised('Origin', [{
    id: 'p1', name: 'Asha', dob: { year: 1990, month: 8, day: 15 },
    time: '11:30', longitude: 72.8777, includeName: false
  }], kb, {});
  assert.ok(noOffset.people[0].disclosures.some((d) => /no UTC offset was/.test(d.text)));
  assert.match(noOffset.people[0].chineseContext.hourBranch.correctionNote, /No true-solar-time correction/);
});

test('Multiple owners produce independent results and a stated conflict, never a blend', () => {
  const res = analyzePersonalised('Origin', [
    { id: 'p1', name: 'A', dob: { year: 1990, month: 8, day: 15 }, includeName: false },
    { id: 'p2', name: 'B', dob: { year: 1985, month: 1, day: 8 }, includeName: false }
  ], kb, {});
  assert.equal(res.people.length, 2);
  const vedicRow = res.combined.rows.find((r) => r.system === 'vedic');
  assert.ok(['all owners', 'some owners', 'no owners'].includes(vedicRow.scope));
  assert.match(res.combinedNote, /No blended owner score/);
});

test('The engine is deterministic: the same input gives an identical result twice', () => {
  const a = JSON.stringify(analyzeName('Radian Systems Pvt Ltd', kb, { yRule: 'contextual' }));
  const b = JSON.stringify(analyzeName('Radian Systems Pvt Ltd', kb, { yRule: 'contextual' }));
  assert.equal(a, b);
});

test('An empty name produces no numbers and says why', () => {
  const n = lettersOf('   ');
  assert.equal(n.letters.length, 0);
  assert.ok(n.flags.find((f) => f.code === 'NOTHING_TO_COUNT'));
});

/* ============================== Vedic commercial rating (Tab 1 verdict) === */

test('The Vedic panel issues a real, sourced verdict on a name alone', () => {
  const res = analyzeName('Radian Systems', kb, {});
  const v = res.systems.vedic;

  // RADIAN 14 + SYSTEMS 23 = 37 -> 3+7 = 10 -> 1. Namank 1 is rated favourable
  // by both sources, so the panel now issues a verdict instead of shrugging.
  assert.equal(v.calc.total, 37);
  assert.equal(v.calc.reduced, 1);
  assert.equal(v.business.classification, 'favourable');
  assert.ok(v.business.source, 'a rated verdict must carry a source');
  assert.equal(v.business.positions.length, 2);

  const rollup = res.rollups.find((r) => r.system === 'vedic');
  assert.equal(rollup.verdict, 'favourable');
  assert.notEqual(rollup.verdict, 'unrated');
});

test('Every digit 1-9 either carries a sourced business rating or an explicit reason for none', () => {
  for (let d = 1; d <= 9; d++) {
    const rec = kb.business_name_numbers.numbers[String(d)];
    assert.ok(rec, 'no business record for ' + d);
    assert.ok(['favourable', 'mixed', 'unfavourable', 'unrated'].includes(rec.classification));
    if (rec.classification === 'unrated') {
      assert.ok(rec.unratedReason, 'unrated ' + d + ' must say why');
      assert.equal(rec.source, null);
    } else {
      assert.ok(rec.source, 'rated ' + d + ' must cite a source');
      assert.ok(rec.summary && rec.summary.length > 0);
    }
    // Every position names its source, silence included.
    for (const p of rec.positions) assert.ok(p.source, 'a position without a source at ' + d);
  }
});

test('Where the two sources disagree the number is contested and both positions survive', () => {
  const four = kb.business_name_numbers.numbers['4'];
  assert.equal(four.contested, true);
  assert.equal(four.classification, 'mixed');
  const classes = four.positions.map((p) => p.classification).sort();
  assert.deepEqual(classes, ['mixed', 'unfavourable']);

  // Numbers both sources agree on must NOT be flagged contested.
  for (const d of ['1', '5', '6', '9']) {
    assert.equal(kb.business_name_numbers.numbers[d].contested, false);
    assert.equal(kb.business_name_numbers.numbers[d].classification, 'favourable');
  }
});

test('Silence is recorded as silence, never as agreement', () => {
  // 2 is rated by neither source.
  const two = kb.business_name_numbers.numbers['2'];
  assert.equal(two.classification, 'unrated');
  assert.ok(two.positions.every((p) => p.classification === 'silent'));

  // 3 and 7 are rated by exactly one source each, and say so.
  for (const d of ['3', '7']) {
    const rec = kb.business_name_numbers.numbers[d];
    assert.ok(rec.singleSourceNote, d + ' must disclose that only one source rates it');
    assert.equal(rec.positions.filter((p) => p.classification === 'silent').length, 1);
  }
});

test('A name whose Namank is unrated still reports the number and says why', () => {
  // Find any name reducing to 2 in the Chaldean table: "BA" = 2 + 1 = 3, try "AA" = 2.
  const res = analyzeName('Aa', kb, {});
  assert.equal(res.systems.vedic.calc.reduced, 2);
  assert.equal(res.systems.vedic.business.classification, 'unrated');
  assert.match(res.systems.vedic.business.unratedReason, /Neither consulted source/);
  assert.equal(res.rollups.find((r) => r.system === 'vedic').verdict, 'unrated');
});

test('The commercial rating is labelled the weaker of the two Vedic readings', () => {
  const res = analyzeName('Radian Systems', kb, {});
  assert.match(res.systems.vedic.business.strengthWarning, /friendly to the owner/);
});

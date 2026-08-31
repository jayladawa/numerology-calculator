/**
 * tests/natal.test.js
 *
 * The astronomy is the one part of this tool that can be checked against the
 * outside world, so it is: Julian Day against Meeus's own worked examples, the
 * Moon against the Meeus chapter 47 example, and the Sun/Moon geometry against
 * two documented eclipses. If these drift, the nakshatra — and therefore the
 * name verdict — drifts with them.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadKb } from './load-kb.js';
import {
  julianDay, julianCenturies, sunLongitude, moonLongitude, meanAscendingNode,
  obliquity, greenwichSiderealTime, ascendant, ayanamsa, norm360, localToJulianDay
} from '../engine/astronomy.js';
import { natalChart, rashiOf, nakshatraOf, formatDegrees } from '../engine/natal.js';
import { extractOnset, namakaranaMatch, chartLordCompatibility } from '../engine/name_match.js';
import { relate } from '../engine/compatibility.js';
import { analyzePersonalised } from '../engine/analyze.js';

const kb = loadKb();

/** Shortest signed angular difference, in degrees. */
function angdiff(a, b) {
  let d = (a - b) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

/* ============================================================== Julian Day */

test('Julian Day reproduces Meeus worked examples exactly', () => {
  assert.equal(julianDay(2000, 1, 1, 12, 0, 0), 2451545.0);
  assert.equal(julianDay(1987, 1, 27, 0, 0, 0), 2446822.5);
  assert.equal(julianDay(1999, 1, 1, 0, 0, 0), 2451179.5);
  assert.ok(Math.abs(julianDay(1957, 10, 4, 19, 26, 24) - 2436116.31) < 0.001);
});

test('A local time plus a UTC offset lands on the right instant', () => {
  // 11:30 in India (+05:30) is 06:00 UTC.
  const withOffset = localToJulianDay({ year: 1990, month: 8, day: 15 }, '11:30', 330);
  const asUtc = julianDay(1990, 8, 15, 6, 0, 0);
  assert.ok(Math.abs(withOffset - asUtc) < 1e-9);
});

/* ============================================================== positions */

test('Moon longitude matches the Meeus chapter 47 worked example', () => {
  // Meeus gives an apparent longitude of 133.162655 for 1992 April 12, 0h TD.
  // This build omits nutation and aberration, so a residual of a few thousandths
  // of a degree is expected and anything larger is a real error.
  const T = julianCenturies(julianDay(1992, 4, 12, 0, 0, 0));
  const got = moonLongitude(T);
  const error = Math.abs(got - 133.162655);
  assert.ok(error < 0.01, 'Moon longitude off by ' + error.toFixed(5) + '°');
});

test('Sun longitude matches the Meeus chapter 25 worked example', () => {
  const T = julianCenturies(julianDay(1992, 10, 13, 0, 0, 0));
  const got = sunLongitude(T);
  assert.ok(Math.abs(got - 199.90895) < 0.01, 'Sun longitude was ' + got);
});

test('At the March 2000 equinox the Sun sits at tropical 0°', () => {
  const T = julianCenturies(julianDay(2000, 3, 20, 7, 35, 0));
  assert.ok(Math.abs(angdiff(sunLongitude(T), 0)) < 0.05);
});

test('At the total lunar eclipse of 2000-01-21 the Moon is opposite the Sun', () => {
  const T = julianCenturies(julianDay(2000, 1, 21, 4, 44, 0));
  const separation = Math.abs(angdiff(moonLongitude(T), sunLongitude(T)));
  assert.ok(Math.abs(separation - 180) < 0.2, 'separation was ' + separation.toFixed(4) + '°');
});

test('At the total solar eclipse of 1999-08-11 the Moon is conjunct the Sun', () => {
  const T = julianCenturies(julianDay(1999, 8, 11, 11, 3, 0));
  const separation = Math.abs(angdiff(moonLongitude(T), sunLongitude(T)));
  assert.ok(separation < 0.2, 'separation was ' + separation.toFixed(4) + '°');
});

test('The Moon moves about 13.2° per day, as it must', () => {
  const t0 = julianCenturies(julianDay(2010, 6, 1, 0, 0, 0));
  const t1 = julianCenturies(julianDay(2010, 6, 2, 0, 0, 0));
  const motion = Math.abs(angdiff(moonLongitude(t1), moonLongitude(t0)));
  assert.ok(motion > 11 && motion < 16, 'daily motion was ' + motion.toFixed(2) + '°');
});

test('The mean node regresses about 19.3° per year', () => {
  const t0 = julianCenturies(julianDay(2000, 1, 1, 0, 0, 0));
  const t1 = julianCenturies(julianDay(2001, 1, 1, 0, 0, 0));
  const motion = angdiff(meanAscendingNode(t1), meanAscendingNode(t0));
  assert.ok(motion < 0, 'the node must move backwards');
  assert.ok(Math.abs(motion + 19.34) < 0.5, 'annual node motion was ' + motion.toFixed(3));
});

test('Obliquity and sidereal time match published values for J2000', () => {
  assert.ok(Math.abs(obliquity(0) - 23.4392911) < 1e-4);
  // GMST at 2000-01-01 00:00 UT is 6h 39m 52s = 99.9679°.
  assert.ok(Math.abs(greenwichSiderealTime(julianDay(2000, 1, 1, 0, 0, 0)) - 99.9679) < 0.01);
});

test('Ayanamsa hits the standardised J2000 value and tracks published Lahiri', () => {
  const j2000 = ayanamsa(julianCenturies(julianDay(2000, 1, 1, 12, 0, 0)), kb.astronomy.ayanamsa);
  assert.ok(Math.abs(j2000 - 23.853222) < 1e-6);
  // Published Lahiri for 2026 is about 24°14'; allow an arcminute either way.
  const y2026 = ayanamsa(julianCenturies(julianDay(2026, 1, 1, 0, 0, 0)), kb.astronomy.ayanamsa);
  assert.ok(Math.abs(y2026 - 24.233) < 0.03, 'ayanamsa 2026 was ' + y2026.toFixed(4));
});

/* ============================================================== ascendant */

test('The ascendant behaves correctly at known geometry', () => {
  // At the equator with 0h local sidereal time the ascendant is 90°.
  assert.ok(Math.abs(ascendant(0, 0, 23.4393) - 90) < 1e-6);
  assert.ok(Math.abs(ascendant(90, 0, 23.4393) - 180) < 1e-6);
});

test('The ascendant depends on latitude — that is the whole point of asking for it', () => {
  const a = ascendant(120, 19.076, 23.4393);
  const b = ascendant(120, 51.5, 23.4393);
  assert.notEqual(a.toFixed(3), b.toFixed(3));
  assert.ok(Math.abs(angdiff(a, b)) > 1, 'latitude must move the ascendant materially');
});

test('The ascendant moves roughly a degree every four minutes of birth time', () => {
  const jd0 = julianDay(1990, 8, 15, 6, 0, 0);
  const jd1 = julianDay(1990, 8, 15, 7, 0, 0);
  const eps = obliquity(julianCenturies(jd0));
  const a0 = ascendant(norm360(greenwichSiderealTime(jd0) + 72.8777), 19.076, eps);
  const a1 = ascendant(norm360(greenwichSiderealTime(jd1) + 72.8777), 19.076, eps);
  const moved = Math.abs(angdiff(a1, a0));
  assert.ok(moved > 5 && moved < 40, 'one hour moved the ascendant ' + moved.toFixed(1) + '°');
});

/* ======================================================= divisions of the zodiac */

test('Rashi and nakshatra boundaries fall exactly where they should', () => {
  assert.equal(rashiOf(0, kb.rashis).name, 'Mesha');
  assert.equal(rashiOf(29.99, kb.rashis).name, 'Mesha');
  assert.equal(rashiOf(30, kb.rashis).name, 'Vrishabha');
  assert.equal(rashiOf(359.9, kb.rashis).name, 'Meena');
  assert.equal(rashiOf(120, kb.rashis).lord, 'Sun');

  assert.equal(nakshatraOf(0, kb.nakshatras).name, 'Ashwini');
  assert.equal(nakshatraOf(0, kb.nakshatras).pada, 1);
  assert.equal(nakshatraOf(3.4, kb.nakshatras).pada, 2);
  assert.equal(nakshatraOf(13.32, kb.nakshatras).name, 'Ashwini');
  assert.equal(nakshatraOf(13.34, kb.nakshatras).name, 'Bharani');
  assert.equal(nakshatraOf(359.9, kb.nakshatras).name, 'Revati');
  assert.equal(nakshatraOf(359.9, kb.nakshatras).pada, 4);
});

test('All 108 padas are reachable and each carries a syllable', () => {
  const seen = new Set();
  for (let i = 0; i < 108; i++) {
    const lon = i * (360 / 108) + 0.5;
    const n = nakshatraOf(lon, kb.nakshatras);
    seen.add(n.number + '-' + n.pada);
    assert.ok(n.padaRecord.roman, 'no syllable at pada ' + i);
    assert.ok(Array.isArray(n.padaRecord.match) && n.padaRecord.match.length > 0);
  }
  assert.equal(seen.size, 108);
});

test('A position near a pada boundary is flagged, not silently resolved', () => {
  const edge = nakshatraOf(3.3333 - 0.05, kb.nakshatras); // just before pada 1 ends
  assert.equal(edge.nearBoundary, true);
  assert.ok(edge.neighbour);
  assert.match(edge.boundaryNote, /pada boundary/);

  const middle = nakshatraOf(1.6, kb.nakshatras);
  assert.equal(middle.nearBoundary, false);
});

test('formatDegrees renders sexagesimal cleanly', () => {
  assert.equal(formatDegrees(23.5), '23° 30\' 00"');
  assert.equal(formatDegrees(0), '0° 00\' 00"');
});

/* ============================================================ name matching */

test('Onset extraction reads consonant clusters and digraphs the documented way', () => {
  assert.deepEqual(pick(extractOnset('Chandra')), { unit: 'ch', vowel: 'a', onsetUnit: 'cha', onsetCluster: 'cha' });
  assert.deepEqual(pick(extractOnset('Shravan')), { unit: 'sh', vowel: 'a', onsetUnit: 'sha', onsetCluster: 'shra' });
  assert.deepEqual(pick(extractOnset('Origin')), { unit: '', vowel: 'o', onsetUnit: 'o', onsetCluster: 'o' });
  assert.deepEqual(pick(extractOnset('Bhavya')), { unit: 'bh', vowel: 'a', onsetUnit: 'bha', onsetCluster: 'bha' });
  assert.deepEqual(pick(extractOnset('Kumar')), { unit: 'k', vowel: 'u', onsetUnit: 'ku', onsetCluster: 'ku' });
  assert.equal(extractOnset('漢字'), null);
  assert.equal(extractOnset(''), null);

  function pick(o) {
    return { unit: o.unit, vowel: o.vowel, onsetUnit: o.onsetUnit, onsetCluster: o.onsetCluster };
  }
});

test('An exact pada syllable is recognised as the strongest match', () => {
  // Ashwini pada 1 prescribes "Chu".
  const moon = nakshatraOf(1.0, kb.nakshatras);
  assert.equal(moon.name, 'Ashwini');
  assert.equal(moon.pada, 1);

  const hit = namakaranaMatch('Chulani Exports', moon, kb.nakshatras);
  assert.equal(hit.level, 'exact_pada');
  assert.equal(hit.classification, 'favourable');
  assert.equal(hit.matched, true);
  assert.ok(hit.source);
});

test('A syllable from another pada of the same nakshatra is a weaker but real match', () => {
  const moon = nakshatraOf(1.0, kb.nakshatras); // Ashwini pada 1, prescribes Chu
  const hit = namakaranaMatch('Lakshmi Traders', moon, kb.nakshatras); // "La" is pada 4
  assert.equal(hit.level, 'same_nakshatra');
  assert.equal(hit.classification, 'favourable');
  assert.equal(hit.matchedPada, 4);
});

test('A matching consonant with the wrong vowel is reported as partial, not as a match', () => {
  const moon = nakshatraOf(1.0, kb.nakshatras); // Chu / Che / Cho / La
  const hit = namakaranaMatch('Chandra Foods', moon, kb.nakshatras); // "cha"
  assert.equal(hit.level, 'consonant_only');
  assert.equal(hit.classification, 'mixed');
  assert.equal(hit.matched, false);
});

test('No match is reported as neutral, never as unfavourable', () => {
  const moon = nakshatraOf(1.0, kb.nakshatras);
  const hit = namakaranaMatch('Zenith Works', moon, kb.nakshatras);
  assert.equal(hit.level, 'no_match');
  assert.equal(hit.classification, 'neutral');
  assert.match(hit.text, /do not declare other initials unlucky/);
});

test('An unreadable name leaves the test unrated rather than guessed', () => {
  const moon = nakshatraOf(1.0, kb.nakshatras);
  const hit = namakaranaMatch('漢字商号', moon, kb.nakshatras);
  assert.equal(hit.level, 'unreadable');
  assert.equal(hit.classification, 'unrated');
});

test('The contested Shravana syllables match under EITHER source', () => {
  const moon = nakshatraOf(281, kb.nakshatras);
  assert.equal(moon.name, 'Shravana');
  assert.equal(moon.contested, true);

  const drik = namakaranaMatch('Khimji Trading', moon, kb.nakshatras);  // Khi, drikpanchang
  const wiki = namakaranaMatch('Juhi Exports', moon, kb.nakshatras);    // Ju, wikipedia
  assert.equal(drik.level, 'exact_pada');
  assert.equal(wiki.level, 'exact_pada');
  assert.equal(drik.contested, true);
  assert.ok(drik.contestedPositions.length >= 2);
});

/* ================================================================== chart */

const PERSON = {
  id: 'p1', name: 'Asha Menon',
  dob: { year: 1990, month: 8, day: 15 },
  time: '11:30', utcOffsetMinutes: 330,
  latitude: 19.076, longitude: 72.8777,
  timeZoneLabel: 'Asia/Kolkata (GMT+5:30)',
  gender: 'female', includeName: false
};

test('A full chart computes, and every point lands in a real division', () => {
  const chart = natalChart(PERSON, kb);
  assert.equal(chart.computed, true);
  for (const key of ['moon', 'sun', 'rahu', 'ketu']) {
    const b = chart.bodies[key];
    assert.ok(b.sidereal >= 0 && b.sidereal < 360);
    assert.ok(b.rashi.name);
    assert.ok(b.rashi.lord);
  }
  assert.ok(chart.bodies.moon.nakshatra.name);
  assert.ok(chart.bodies.moon.nakshatra.pada >= 1 && chart.bodies.moon.nakshatra.pada <= 4);
  // Rahu and Ketu are always exactly opposite.
  assert.ok(Math.abs(Math.abs(angdiff(chart.bodies.rahu.sidereal, chart.bodies.ketu.sidereal)) - 180) < 1e-6);
});

test('Without a time there is no chart, and the tool says why', () => {
  const chart = natalChart({ ...PERSON, time: '' }, kb);
  assert.equal(chart.computed, false);
  assert.ok(chart.missing.includes('time of birth'));
  assert.match(chart.reason, /rather than filling the gap/);
});

test('Without a UTC offset there is no chart', () => {
  const chart = natalChart({ ...PERSON, utcOffsetMinutes: undefined }, kb);
  assert.equal(chart.computed, false);
  assert.match(chart.reason, /UTC offset/);
});

test('Without latitude the chart still computes but the Lagna does not', () => {
  const chart = natalChart({ ...PERSON, latitude: undefined }, kb);
  assert.equal(chart.computed, true);
  assert.equal(chart.lagna.computed, false);
  assert.deepEqual(chart.lagna.missing, ['latitude']);
  assert.match(chart.lagna.reason, /latitude fixes the horizon/);
  // The Moon is unaffected: it needs no coordinates.
  const full = natalChart(PERSON, kb);
  assert.equal(chart.bodies.moon.sidereal, full.bodies.moon.sidereal);
});

test('Latitude changes the Lagna and nothing else in the chart', () => {
  const a = natalChart(PERSON, kb);
  const b = natalChart({ ...PERSON, latitude: 51.5 }, kb);
  assert.equal(a.bodies.moon.sidereal, b.bodies.moon.sidereal);
  assert.equal(a.bodies.sun.sidereal, b.bodies.sun.sidereal);
  assert.notEqual(a.lagna.sidereal, b.lagna.sidereal);
});

test('The chart is deterministic', () => {
  assert.equal(JSON.stringify(natalChart(PERSON, kb)), JSON.stringify(natalChart(PERSON, kb)));
});

test('Chart lords are compared through the SAME friendship matrix, not a new one', () => {
  const chart = natalChart(PERSON, kb);
  const compat = chartLordCompatibility(5, chart, relate, kb);
  assert.ok(compat.entries.length >= 2);
  for (const e of compat.entries) {
    assert.ok(Number.isInteger(e.lordNumber) && e.lordNumber >= 1 && e.lordNumber <= 9);
    assert.equal(e.relation.a, 5);
    assert.equal(e.relation.b, e.lordNumber);
    assert.ok(e.relation.source);
  }
  assert.equal(compat.source, 'vedicmarga_naisargik_maitri');
  // With a latitude supplied, the ascendant lord must appear.
  assert.ok(compat.entries.some((e) => /Ascendant/.test(e.label)));
});

test('Every rashi and nakshatra lord maps back to a numerology digit', () => {
  const map = kb.rashis.lord_to_number;
  for (const r of kb.rashis.rashis) {
    assert.ok(Number.isInteger(map[r.lord]), 'no number for rashi lord ' + r.lord);
  }
  for (const n of kb.nakshatras.nakshatras) {
    assert.ok(Number.isInteger(map[n.lord]), 'no number for nakshatra lord ' + n.lord);
  }
});

/* =========================================================== integration */

test('A personalised run carries the chart, the name match and its own verdict', () => {
  const res = analyzePersonalised('Chulani Exports', [PERSON], kb, {});
  const p = res.people[0];
  assert.equal(p.natal.chart.computed, true);
  assert.ok(p.natal.nameMatch);
  assert.ok(p.natal.lordCompatibility);
  assert.ok(['favourable', 'mixed', 'neutral', 'unrated'].includes(p.verdicts.natal));
  // The natal layer must never alter the numerology numbers.
  const withoutChart = analyzePersonalised('Chulani Exports', [{ ...PERSON, time: '' }], kb, {});
  assert.equal(
    JSON.stringify(res.business),
    JSON.stringify(withoutChart.business),
    'computing a chart must not change any numerology result'
  );
  assert.equal(withoutChart.people[0].verdicts.natal, 'unrated');
  assert.equal(withoutChart.people[0].verdicts.vedic, res.people[0].verdicts.vedic);
});

test('This reference chart lands where an ephemeris says it should', () => {
  // 15 August 1990, 11:30 IST, Mumbai (19.076 N, 72.8777 E).
  const chart = natalChart(PERSON, kb);
  const moon = chart.bodies.moon;
  assert.equal(moon.rashi.english, 'Taurus');
  assert.equal(moon.nakshatra.name, 'Rohini');
  assert.equal(moon.nakshatra.pada, 3);
  assert.equal(moon.nakshatra.padaRecord.roman, 'Vi');
  // Independent cross-check: the sidereal Sun does not leave Cancer for Leo
  // until about 17 August, so on the 15th it must still be in Karka.
  assert.equal(chart.bodies.sun.rashi.english, 'Cancer');
  assert.equal(chart.lagna.rashi.english, 'Libra');
});

test('The name match runs on the core brand name, matching what the numerology analysed', () => {
  const res = analyzePersonalised('Vishal Exports Pvt Ltd', [PERSON], kb, {});
  const p = res.people[0];
  // "Pvt Ltd" is a legal suffix and is stripped; "Exports" is not one, so it stays.
  assert.equal(res.business.normalization.analysedDisplay, 'Vishal Exports');
  // This person's Moon is Rohini pada 3, which prescribes "Vi".
  assert.equal(p.natal.nameMatch.onset.onsetUnit, 'vi');
  assert.equal(p.natal.nameMatch.level, 'exact_pada');
  assert.equal(p.verdicts.natal, 'favourable');

  // A name opening on a different sound is neutral, not condemned.
  const other = analyzePersonalised('Zenith Exports', [PERSON], kb, {});
  assert.equal(other.people[0].natal.nameMatch.level, 'no_match');
  assert.equal(other.people[0].verdicts.natal, 'neutral');
});

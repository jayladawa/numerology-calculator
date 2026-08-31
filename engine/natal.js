/**
 * engine/natal.js
 *
 * A Vedic (sidereal) natal chart, to the extent this build can honestly compute
 * one: the Sun, the Moon, the mean lunar nodes and the ascendant.
 *
 * PURE. It receives a UTC offset as a number — never a zone name — so it makes
 * no time-zone lookup and stays deterministic.
 *
 * Scope discipline: this is Jyotisha, not Ank Jyotish. It is a SEPARATE layer
 * from the numerology, it is labelled as such everywhere, and the numerology
 * results do not change because of it. What it adds is the one traditional test
 * that genuinely rates a NAME against a PERSON: the namakarana syllable of the
 * Moon's nakshatra pada.
 */

import {
  localToJulianDay, julianCenturies, sunLongitude, moonLongitude,
  meanAscendingNode, obliquity, localSiderealTime, ascendant,
  ayanamsa, toSidereal, norm360
} from './astronomy.js';

const NAKSHATRA_SPAN = 360 / 27;      // 13°20'
const PADA_SPAN = NAKSHATRA_SPAN / 4; // 3°20'
const BOUNDARY_TOLERANCE = 0.25;      // degrees

/** Format a longitude as sign-relative degrees, minutes and seconds. */
export function formatDegrees(deg) {
  const d = Math.floor(deg);
  const mFull = (deg - d) * 60;
  const m = Math.floor(mFull);
  const s = Math.round((mFull - m) * 60);
  return d + '° ' + String(m).padStart(2, '0') + "' " + String(s).padStart(2, '0') + '"';
}

/** Which rashi a sidereal longitude falls in. */
export function rashiOf(siderealDeg, rashiFile) {
  const index = Math.floor(norm360(siderealDeg) / 30);
  const rec = rashiFile.rashis[index];
  return {
    index,
    number: rec.n,
    name: rec.name,
    english: rec.english,
    lord: rec.lord,
    degreesInSign: norm360(siderealDeg) - index * 30,
    source: rec.source
  };
}

/** Which nakshatra and pada a sidereal longitude falls in, with a boundary check. */
export function nakshatraOf(siderealDeg, nakshatraFile) {
  const lon = norm360(siderealDeg);
  const nIndex = Math.floor(lon / NAKSHATRA_SPAN);
  const rec = nakshatraFile.nakshatras[nIndex];
  const intoNakshatra = lon - nIndex * NAKSHATRA_SPAN;
  const pIndex = Math.min(3, Math.floor(intoNakshatra / PADA_SPAN));
  const intoPada = intoNakshatra - pIndex * PADA_SPAN;

  const distanceToPadaStart = intoPada;
  const distanceToPadaEnd = PADA_SPAN - intoPada;
  const nearBoundary = Math.min(distanceToPadaStart, distanceToPadaEnd) < BOUNDARY_TOLERANCE;

  // Identify the neighbour a small error could put us in.
  let neighbour = null;
  if (nearBoundary) {
    const goingBack = distanceToPadaStart < distanceToPadaEnd;
    const absolutePada = nIndex * 4 + pIndex + (goingBack ? -1 : 1);
    const wrapped = ((absolutePada % 108) + 108) % 108;
    const nbN = Math.floor(wrapped / 4);
    const nbP = wrapped % 4;
    neighbour = {
      nakshatra: nakshatraFile.nakshatras[nbN].name,
      nakshatraNumber: nakshatraFile.nakshatras[nbN].n,
      pada: nbP + 1,
      syllable: nakshatraFile.nakshatras[nbN].padas[nbP].roman,
      direction: goingBack ? 'the previous pada' : 'the next pada'
    };
  }

  return {
    number: rec.n,
    name: rec.name,
    lord: rec.lord,
    index: nIndex,
    pada: pIndex + 1,
    padaIndex: pIndex,
    padaRecord: rec.padas[pIndex],
    degreesIntoNakshatra: intoNakshatra,
    degreesIntoPada: intoPada,
    nearBoundary,
    boundaryDistance: Math.min(distanceToPadaStart, distanceToPadaEnd),
    neighbour,
    boundaryNote: nearBoundary
      ? 'The Moon lies ' + Math.min(distanceToPadaStart, distanceToPadaEnd).toFixed(3) +
        '° from a pada boundary. A birth time recorded to the nearest minute is enough to move it into ' +
        neighbour.direction + ' (' + neighbour.nakshatra + ' pada ' + neighbour.pada +
        ', syllable ' + neighbour.syllable + '). Both readings are shown rather than one being asserted.'
      : null,
    contested: Boolean(rec.contested),
    contestedNote: rec.contested_note || null,
    lordSource: nakshatraFile.lords_source,
    source: nakshatraFile._meta.primary_source
  };
}

/**
 * Compute the chart.
 *
 * @param {object} person { dob:{year,month,day}, time:'HH:MM', utcOffsetMinutes,
 *                          latitude, longitude, timeZoneLabel }
 * @param {object} kb
 */
export function natalChart(person, kb) {
  const missing = [];
  if (!person.dob) missing.push('date of birth');
  if (!person.time) missing.push('time of birth');
  if (!Number.isFinite(person.utcOffsetMinutes)) missing.push('a resolved UTC offset (choose a time zone)');

  if (missing.length) {
    return {
      computed: false,
      missing,
      reason: 'No natal chart was computed. It needs ' + missing.join(', ') +
        '. The tool leaves the chart out rather than filling the gap with an assumed value — an assumed birth time would move the ascendant by up to 15° per hour and could change the Moon’s pada, and therefore the name verdict.',
      tag: 'FACT'
    };
  }

  const jd = localToJulianDay(person.dob, person.time, person.utcOffsetMinutes);
  const T = julianCenturies(jd);
  const ay = ayanamsa(T, kb.astronomy.ayanamsa);
  const eps = obliquity(T);

  const sunTrop = sunLongitude(T);
  const moonTrop = moonLongitude(T);
  const rahuTrop = meanAscendingNode(T);

  const sunSid = toSidereal(sunTrop, ay);
  const moonSid = toSidereal(moonTrop, ay);
  const rahuSid = toSidereal(rahuTrop, ay);
  const ketuSid = norm360(rahuSid + 180);

  const hasLat = Number.isFinite(person.latitude);
  const hasLon = Number.isFinite(person.longitude);

  let lagna = null;
  if (hasLat && hasLon) {
    const lst = localSiderealTime(jd, person.longitude);
    const ascTrop = ascendant(lst, person.latitude, eps);
    const ascSid = toSidereal(ascTrop, ay);
    lagna = {
      computed: true,
      localSiderealTime: lst,
      tropical: ascTrop,
      sidereal: ascSid,
      rashi: rashiOf(ascSid, kb.rashis),
      nakshatra: nakshatraOf(ascSid, kb.nakshatras),
      latitudeNote: kb.astronomy.computed.ascendant.latitude_note,
      accuracyNote: kb.astronomy.computed.ascendant.stated_accuracy,
      source: kb.astronomy.computed.ascendant.source
    };
  } else {
    const lack = [];
    if (!hasLat) lack.push('latitude');
    if (!hasLon) lack.push('longitude');
    lagna = {
      computed: false,
      reason: 'The ascendant (Lagna) was not computed because ' + lack.join(' and ') +
        ' ' + (lack.length > 1 ? 'were' : 'was') + ' not supplied. The ascendant is the point of the ecliptic rising on the local horizon: longitude fixes the local sidereal time and latitude fixes the horizon, so both are required. This is the calculation that makes latitude matter.',
      missing: lack
    };
  }

  return {
    computed: true,
    tag: 'FACT (astronomy) / TRADITION (the sidereal frame and the divisions)',
    scopeNote: 'This is a Jyotisha chart, a different discipline from the Ank Jyotish numbers above. It does not change any numerology result on this page; it adds the one traditional test that rates a name against a person.',
    input: {
      dob: person.dob,
      localTime: person.time,
      utcOffsetMinutes: person.utcOffsetMinutes,
      timeZoneLabel: person.timeZoneLabel || null,
      latitude: hasLat ? person.latitude : null,
      longitude: hasLon ? person.longitude : null
    },
    julianDay: jd,
    ayanamsa: {
      name: kb.astronomy.ayanamsa.name,
      value: ay,
      formatted: formatDegrees(ay),
      formula: kb.astronomy.ayanamsa.formula,
      contested: kb.astronomy.ayanamsa.contested,
      contestedNote: kb.astronomy.ayanamsa.contested_note,
      source: kb.astronomy.ayanamsa.source
    },
    obliquity: eps,
    bodies: {
      moon: {
        label: 'Moon (Chandra)',
        tropical: moonTrop,
        sidereal: moonSid,
        formatted: formatDegrees(moonSid),
        rashi: rashiOf(moonSid, kb.rashis),
        nakshatra: nakshatraOf(moonSid, kb.nakshatras),
        accuracyNote: kb.astronomy.computed.moon.stated_accuracy,
        source: kb.astronomy.computed.moon.source
      },
      sun: {
        label: 'Sun (Surya)',
        tropical: sunTrop,
        sidereal: sunSid,
        formatted: formatDegrees(sunSid),
        rashi: rashiOf(sunSid, kb.rashis),
        nakshatra: nakshatraOf(sunSid, kb.nakshatras),
        accuracyNote: kb.astronomy.computed.sun.stated_accuracy,
        source: kb.astronomy.computed.sun.source
      },
      rahu: {
        label: 'Rahu (mean north node)',
        tropical: rahuTrop,
        sidereal: rahuSid,
        formatted: formatDegrees(rahuSid),
        rashi: rashiOf(rahuSid, kb.rashis),
        limitation: kb.astronomy.computed.lunar_nodes.limitation,
        source: kb.astronomy.computed.lunar_nodes.source
      },
      ketu: {
        label: 'Ketu (mean south node)',
        tropical: norm360(rahuTrop + 180),
        sidereal: ketuSid,
        formatted: formatDegrees(ketuSid),
        rashi: rashiOf(ketuSid, kb.rashis),
        limitation: kb.astronomy.computed.lunar_nodes.limitation,
        source: kb.astronomy.computed.lunar_nodes.source
      }
    },
    lagna,
    notComputed: kb.astronomy.not_computed,
    notComputedNote: 'The five star planets, the houses, aspects, dashas and yogas are NOT computed. This chart is the Sun, the Moon, the mean nodes and the ascendant. Nothing on this page draws a conclusion from a body it did not calculate.'
  };
}

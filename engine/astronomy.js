/**
 * engine/astronomy.js
 *
 * Real astronomy, computed rather than looked up. Every formula is from Meeus,
 * Astronomical Algorithms (2nd ed.); the chapter is named at each function and
 * the accuracy limits are declared in knowledge_base/astronomy.json.
 *
 * PURE. No clock read, no network, no ephemeris file. Given the same UTC instant
 * and the same coordinates it returns the same numbers forever.
 *
 * What this file does NOT do is as important as what it does: it computes the
 * Sun, the Moon, the mean lunar nodes and the ascendant. It does not compute the
 * five star planets, houses, aspects, dashas or yogas, and nothing downstream
 * pretends otherwise.
 */

const DEG = Math.PI / 180;
const sin = (d) => Math.sin(d * DEG);
const cos = (d) => Math.cos(d * DEG);
const tan = (d) => Math.tan(d * DEG);

/** Normalise an angle into [0, 360). */
export function norm360(x) {
  const r = x % 360;
  return r < 0 ? r + 360 : r;
}

/**
 * Julian Day from a UTC calendar date and time. Meeus ch. 7.
 * Gregorian calendar only, which covers every date this tool accepts.
 */
export function julianDay(year, month, day, hour = 0, minute = 0, second = 0) {
  let y = year;
  let m = month;
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  const dayFraction = (hour + minute / 60 + second / 3600) / 24;
  return Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day + dayFraction + b - 1524.5;
}

/** Julian centuries from J2000.0. */
export function julianCenturies(jd) {
  return (jd - 2451545.0) / 36525;
}

/**
 * Convert a local civil date/time plus a UTC offset into a Julian Day.
 * The offset is a plain number of minutes: this file never sees a zone name,
 * which is what keeps it pure.
 */
export function localToJulianDay(dob, timeHHMM, utcOffsetMinutes) {
  const [hh, mm] = String(timeHHMM).split(':').map(Number);
  const offset = Number.isFinite(utcOffsetMinutes) ? utcOffsetMinutes : 0;
  const localMinutes = hh * 60 + mm;
  const utcMinutes = localMinutes - offset;
  // Let the day roll: julianDay accepts fractional and out-of-range hours fine
  // because the fraction is added directly.
  return julianDay(dob.year, dob.month, dob.day, 0, 0, 0) + utcMinutes / 1440;
}

/** Mean obliquity of the ecliptic, in degrees. Meeus ch. 22. */
export function obliquity(T) {
  return 23.439291111
    - 0.0130041667 * T
    - 1.638889e-7 * T * T
    + 5.036111e-7 * T * T * T;
}

/**
 * Apparent-enough Greenwich mean sidereal time in degrees. Meeus ch. 12 (12.4).
 * Nutation is not applied; see astronomy.json.
 */
export function greenwichSiderealTime(jd) {
  const T = julianCenturies(jd);
  const theta = 280.46061837
    + 360.98564736629 * (jd - 2451545.0)
    + 0.000387933 * T * T
    - (T * T * T) / 38710000;
  return norm360(theta);
}

/** Local sidereal time in degrees. East longitude is positive. */
export function localSiderealTime(jd, longitudeEast) {
  return norm360(greenwichSiderealTime(jd) + longitudeEast);
}

/**
 * Geometric longitude of the Sun, tropical, in degrees. Meeus ch. 25.
 * Stated accuracy about 0.01°.
 */
export function sunLongitude(T) {
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M)
    + (0.019993 - 0.000101 * T) * sin(2 * M)
    + 0.000289 * sin(3 * M);
  return norm360(L0 + C);
}

/**
 * Apparent longitude of the Moon, tropical, in degrees. Meeus ch. 47, carrying
 * the leading terms of the ΣL series. Stated accuracy better than about 0.05°.
 *
 * The `E` factor corrects the terms involving the Sun's anomaly for the slowly
 * changing eccentricity of the Earth's orbit (Meeus 47.6).
 */
export function moonLongitude(T) {
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T
    + (T * T * T) / 538841 - (T * T * T * T) / 65194000;   // mean longitude
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T
    + (T * T * T) / 545868 - (T * T * T * T) / 113065000;  // mean elongation
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T
    + (T * T * T) / 24490000;                              // Sun's mean anomaly
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T
    + (T * T * T) / 69699 - (T * T * T * T) / 14712000;    // Moon's mean anomaly
  const F = 93.2720950 + 483202.0175233 * T - 0.0036539 * T * T
    - (T * T * T) / 3526000 + (T * T * T * T) / 863310000; // argument of latitude

  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const E2 = E * E;

  // [coefficient in 1e-6 degrees, D, M, M', F, power of E]
  const TERMS = [
    [6288774, 0, 0, 1, 0, 0],
    [1274027, 2, 0, -1, 0, 0],
    [658314, 2, 0, 0, 0, 0],
    [213618, 0, 0, 2, 0, 0],
    [-185116, 0, 1, 0, 0, 1],
    [-114332, 0, 0, 0, 2, 0],
    [58793, 2, 0, -2, 0, 0],
    [57066, 2, -1, -1, 0, 1],
    [53322, 2, 0, 1, 0, 0],
    [45758, 2, -1, 0, 0, 1],
    [-40923, 0, 1, -1, 0, 1],
    [-34720, 1, 0, 0, 0, 0],
    [-30383, 0, 1, 1, 0, 1],
    [15327, 2, 0, 0, -2, 0],
    [-12528, 0, 0, 1, 2, 0],
    [10980, 0, 0, 1, -2, 0],
    [10675, 4, 0, -1, 0, 0],
    [10034, 0, 0, 3, 0, 0],
    [8548, 4, 0, -2, 0, 0],
    [-7888, 2, 1, -1, 0, 1],
    [-6766, 2, 1, 0, 0, 1],
    [-5163, 1, 0, -1, 0, 0],
    [4987, 1, 1, 0, 0, 1],
    [4036, 2, -1, 1, 0, 1],
    [3994, 2, 0, 2, 0, 0],
    [3861, 4, 0, 0, 0, 0],
    [3665, 2, 0, -3, 0, 0],
    [-2689, 0, 1, -2, 0, 1],
    [-2602, 2, 0, -1, 2, 0],
    [2390, 2, -1, -2, 0, 1],
    [-2348, 1, 0, 1, 0, 0],
    [2236, 2, -2, 0, 0, 2],
    [-2120, 0, 1, 2, 0, 1],
    [-2069, 0, 2, 0, 0, 2],
    [2048, 2, -2, -1, 0, 2],
    [-1773, 2, 0, 1, -2, 0],
    [-1595, 2, 0, 0, 2, 0],
    [1215, 4, -1, -1, 0, 1],
    [-1110, 0, 0, 2, 2, 0],
    [-892, 3, 0, -1, 0, 0],
    [-810, 2, 1, 1, 0, 1],
    [759, 4, -1, -2, 0, 1],
    [-713, 0, 2, -1, 0, 2],
    [-700, 2, 2, -1, 0, 2],
    [691, 2, 1, -2, 0, 1],
    [596, 2, -1, 0, -2, 1],
    [549, 4, 0, 1, 0, 0],
    [537, 0, 0, 4, 0, 0],
    [520, 4, -1, 0, 0, 1],
    [-487, 1, 0, -2, 0, 0],
    [-399, 2, 1, 0, -2, 1],
    [-381, 0, 0, 2, -2, 0],
    [351, 1, 1, 1, 0, 1],
    [-340, 3, 0, -2, 0, 0],
    [330, 4, 0, -3, 0, 0],
    [327, 2, -1, 2, 0, 1],
    [-323, 0, 2, 1, 0, 2],
    [299, 1, 1, -1, 0, 1],
    [294, 2, 0, 3, 0, 0]
  ];

  let sumL = 0;
  for (const [coef, cD, cM, cMp, cF, ePow] of TERMS) {
    const arg = cD * D + cM * M + cMp * Mp + cF * F;
    const factor = ePow === 0 ? 1 : (ePow === 1 ? E : E2);
    sumL += coef * factor * sin(arg);
  }

  return norm360(Lp + sumL / 1000000);
}

/**
 * Mean longitude of the Moon's ascending node (mean Rahu), in degrees.
 * Meeus ch. 47. This is the MEAN node, not the true node.
 */
export function meanAscendingNode(T) {
  return norm360(125.0445479
    - 1934.1362891 * T
    + 0.0020754 * T * T
    + (T * T * T) / 467441
    - (T * T * T * T) / 60616000);
}

/**
 * Tropical ascendant in degrees.
 *
 * This is the one calculation in the entire tool that needs LATITUDE: the
 * ascendant is where the ecliptic meets the local eastern horizon, and the
 * horizon's tilt is set by the observer's latitude. Longitude only enters by
 * fixing the local sidereal time.
 */
export function ascendant(localSiderealDeg, latitude, obliquityDeg) {
  const theta = localSiderealDeg;
  const y = cos(theta);
  const x = -(sin(theta) * cos(obliquityDeg) + tan(latitude) * sin(obliquityDeg));
  return norm360(Math.atan2(y, x) / DEG);
}

/**
 * Lahiri (Chitrapaksha) ayanamsa in degrees, from the standardised J2000 value
 * and the published precession polynomial.
 */
export function ayanamsa(T, spec) {
  const base = spec && typeof spec.j2000_value_degrees === 'number'
    ? spec.j2000_value_degrees : 23.853222;
  return base + (5029.0966 * T + 1.11113 * T * T) / 3600;
}

/** Tropical longitude to sidereal, given an ayanamsa. */
export function toSidereal(tropicalDeg, ayanamsaDeg) {
  return norm360(tropicalDeg - ayanamsaDeg);
}

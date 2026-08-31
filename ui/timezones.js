/**
 * ui/timezones.js
 *
 * The time-zone boundary. This is deliberately OUTSIDE engine/: resolving a zone
 * name to an offset consults the browser's time-zone database, which is a lookup
 * against outside data and therefore not pure. The engine only ever receives the
 * resolved number of minutes.
 *
 * Why a zone rather than a raw offset: an offset is not a property of a place,
 * it is a property of a place ON A DATE. India has been +05:30 throughout living
 * memory, but most of Europe and North America shift twice a year, and plenty of
 * countries have changed their standard offset outright. Asking for a zone and
 * resolving it against the birth date gets daylight saving and historical rules
 * right; asking for a number makes the user do that themselves and get it wrong.
 */

export const DEFAULT_ZONE = 'Asia/Kolkata';

/**
 * Fallback list, used only if the browser cannot enumerate zones itself.
 * Deliberately short: the full list comes from Intl when it is available.
 */
const FALLBACK_ZONES = [
  'Asia/Kolkata', 'Asia/Colombo', 'Asia/Kathmandu', 'Asia/Karachi', 'Asia/Dhaka',
  'Asia/Dubai', 'Asia/Tehran', 'Asia/Jerusalem', 'Asia/Bangkok', 'Asia/Singapore',
  'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Tokyo', 'Asia/Seoul', 'Asia/Jakarta',
  'Australia/Perth', 'Australia/Sydney', 'Pacific/Auckland',
  'Europe/London', 'Europe/Dublin', 'Europe/Lisbon', 'Europe/Paris', 'Europe/Madrid',
  'Europe/Berlin', 'Europe/Rome', 'Europe/Amsterdam', 'Europe/Zurich', 'Europe/Athens',
  'Europe/Istanbul', 'Europe/Moscow', 'Europe/Kyiv', 'Europe/Warsaw', 'Europe/Stockholm',
  'Africa/Cairo', 'Africa/Lagos', 'Africa/Nairobi', 'Africa/Johannesburg', 'Africa/Casablanca',
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix',
  'America/Los_Angeles', 'America/Anchorage', 'America/Toronto', 'America/Vancouver',
  'America/Mexico_City', 'America/Bogota', 'America/Lima', 'America/Sao_Paulo',
  'America/Argentina/Buenos_Aires', 'America/Santiago', 'Atlantic/Reykjavik',
  'Pacific/Honolulu', 'UTC'
];

/**
 * Zones that have been renamed. Runtimes disagree about which spelling they
 * expose — this build's browser offers Asia/Calcutta and not Asia/Kolkata — and
 * both names denote the same zone, so a lookup has to try each.
 */
const ALIASES = {
  'Asia/Kolkata': ['Asia/Calcutta'],
  'Asia/Calcutta': ['Asia/Kolkata'],
  'Asia/Kathmandu': ['Asia/Katmandu'],
  'Asia/Katmandu': ['Asia/Kathmandu'],
  'Asia/Ho_Chi_Minh': ['Asia/Saigon'],
  'Asia/Yangon': ['Asia/Rangoon'],
  'Africa/Asmara': ['Africa/Asmera'],
  'Europe/Kyiv': ['Europe/Kiev'],
  'America/Argentina/Buenos_Aires': ['America/Buenos_Aires']
};

/** Zones offered at the top of the list, in this order, when the runtime has them. */
export const COMMON_ZONES = [
  'Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Tokyo',
  'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles',
  'Australia/Sydney', 'UTC'
];

/** Every zone the runtime knows, or the fallback list. */
export function listZones() {
  try {
    if (typeof Intl.supportedValuesOf === 'function') {
      const zones = Intl.supportedValuesOf('timeZone');
      if (Array.isArray(zones) && zones.length) {
        return zones.includes('UTC') ? zones.slice() : zones.concat('UTC');
      }
    }
  } catch (_) { /* fall through */ }
  return FALLBACK_ZONES.slice();
}

/**
 * Resolve a preferred zone name against what the runtime actually offers,
 * trying its aliases. Returns null when neither spelling is available.
 */
export function findZone(preferred, zones) {
  if (zones.includes(preferred)) return preferred;
  for (const alias of ALIASES[preferred] || []) {
    if (zones.includes(alias)) return alias;
  }
  return null;
}

/** The zone the form should start on: India, or the nearest thing available. */
export function defaultZone(zones) {
  return findZone(DEFAULT_ZONE, zones) || findZone('UTC', zones) || zones[0];
}

/**
 * Resolve an IANA zone to its UTC offset in minutes FOR A GIVEN LOCAL DATE-TIME.
 *
 * Works by asking Intl what the wall-clock time in that zone is for a candidate
 * UTC instant, then correcting. Two passes settle the ambiguity that arises at a
 * daylight-saving transition.
 *
 * Returns { minutes, label, ok } — or ok:false when the zone is unknown, in
 * which case the caller must not pretend an offset was applied.
 */
export function resolveOffsetMinutes(timeZone, dob, timeHHMM) {
  if (!timeZone || !dob) return { ok: false, minutes: null, label: null, reason: 'no time zone or date supplied' };

  const [hh, mm] = String(timeHHMM || '00:00').split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) {
    return { ok: false, minutes: null, label: null, reason: 'unreadable time' };
  }

  let fmt;
  try {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  } catch (_) {
    return { ok: false, minutes: null, label: null, reason: 'the runtime does not know the zone "' + timeZone + '"' };
  }

  // The wall-clock instant we are trying to place, expressed as if it were UTC.
  const wantUtcMs = Date.UTC(dob.year, dob.month - 1, dob.day, hh, mm, 0);

  const zonedUtcMs = (utcMs) => {
    const parts = fmt.formatToParts(new Date(utcMs));
    const get = (type) => Number(parts.find((p) => p.type === type).value);
    return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  };

  // First pass: how far does this zone sit from UTC around that instant?
  let guessMs = wantUtcMs;
  let offsetMs = 0;
  for (let i = 0; i < 2; i += 1) {
    offsetMs = zonedUtcMs(guessMs) - guessMs;
    guessMs = wantUtcMs - offsetMs;
  }

  const minutes = Math.round(offsetMs / 60000);

  let label = timeZone;
  try {
    const nameFmt = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' });
    const nameParts = nameFmt.formatToParts(new Date(guessMs));
    const abbr = nameParts.find((p) => p.type === 'timeZoneName');
    if (abbr) label = timeZone + ' (' + abbr.value + ')';
  } catch (_) { /* label stays the bare zone */ }

  return { ok: true, minutes, label, offsetText: formatOffset(minutes) };
}

/** "+05:30" from 330. */
export function formatOffset(minutes) {
  if (!Number.isFinite(minutes)) return '—';
  const sign = minutes < 0 ? '−' : '+';
  const abs = Math.abs(minutes);
  return sign + String(Math.floor(abs / 60)).padStart(2, '0') + ':' + String(abs % 60).padStart(2, '0');
}

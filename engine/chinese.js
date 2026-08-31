/**
 * engine/chinese.js
 *
 * Chinese components: the 81-number chart, digit homophone readings, the Lo Shu
 * grid, and the feng-shui / astrology context items (zodiac branch, Kua number,
 * Ba Zi hour branch).
 *
 * PURE. No clock, no network, no geocoding.
 *
 * Honesty note carried through every function here: Chinese numerology is built
 * on characters and on the SOUND of digits, not on Latin letters. Mapping a
 * romanised brand name onto the 81 chart is an adaptation, not a tradition. The
 * tool computes it two ways, shows both, and tags the whole thing
 * method-dependent.
 */

import { reduceDigits } from './normalize.js';

/* ------------------------------------------------------------------ 81 chart */

/**
 * Bring a total into the 1-81 range by the traditional wrap rule: subtract 80
 * until the value is 81 or less. The wrap is recorded so it can be shown.
 */
export function wrapTo81(total) {
  const steps = [];
  let n = total;
  let guard = 0;
  while (n > 81 && guard < 64) {
    steps.push({ from: n, expression: n + ' − 80', to: n - 80 });
    n -= 80;
    guard += 1;
  }
  return { value: n, steps };
}

/**
 * Map a name onto the 81 chart by BOTH documented adaptations, because the
 * choice of adaptation is genuinely contested for romanised names.
 *
 * @param {string[]} letters
 * @param {object} pythagoreanTable
 * @param {object} chaldeanTable
 */
export function nameTo81(letters, pythagoreanTable, chaldeanTable) {
  function run(table, label, rationale) {
    const breakdown = [];
    let total = 0;
    for (const ch of letters) {
      if (Object.prototype.hasOwnProperty.call(table, ch)) {
        breakdown.push({ char: ch, value: table[ch], basis: label });
        total += table[ch];
      } else if (/^[0-9]$/.test(ch)) {
        breakdown.push({ char: ch, value: Number(ch), basis: 'digit-face-value' });
        total += Number(ch);
      } else {
        breakdown.push({ char: ch, value: null, basis: 'skipped-no-entry' });
      }
    }
    const wrapped = wrapTo81(total);
    return {
      method: label,
      rationale,
      breakdown,
      expression: breakdown.filter((b) => b.value !== null).map((b) => b.char + b.value).join(' + '),
      total,
      wrapSteps: wrapped.steps,
      value: wrapped.value
    };
  }

  const pythagorean = run(
    pythagoreanTable,
    'pythagorean-sum',
    'The 81 chart is fed by a stroke COUNT. The closest Latin analogue is an ordinal 1-9 letter value, which is what the Pythagorean table is, so this method is offered as the primary adaptation.'
  );
  const chaldean = run(
    chaldeanTable,
    'chaldean-sum',
    'Practitioners who already work in Chaldean commonly carry the Chaldean total onto the 81 chart. Shown because it frequently produces a different chart entry.'
  );

  return {
    system: 'chinese',
    methods: { pythagorean, chaldean },
    agreement: pythagorean.value === chaldean.value,
    tag: 'INTERPRETATION (method-dependent)',
    disclosure:
      'No source defines a canonical way to put a romanised name on the 81 chart, which was built for counting the strokes of Chinese characters. Two documented adaptations are computed and both are shown. Neither is presented as settled.'
  };
}

/** Look up an 81-chart entry. Never invents a description. */
export function chart81Entry(value, chart81) {
  const rec = chart81 && chart81.numbers ? chart81.numbers[String(value)] : null;
  if (!rec) {
    return {
      found: false,
      classification: 'unrated',
      rating: null,
      description: 'no sourced interpretation available',
      source: null
    };
  }
  return {
    found: true,
    rating: rec.rating,
    ratingRomaji: rec.rating_romaji,
    ratingEnglish: rec.rating_english,
    classification: rec.classification,
    element: rec.element,
    description: rec.description || 'no sourced interpretation available',
    descriptionSource: rec.description_source || null,
    hasDescription: Boolean(rec.description),
    contested: Boolean(rec.contested),
    contestedPositions: rec.positions || null,
    contestedNote: rec.note || null,
    source: rec.source
  };
}

/* ------------------------------------------------------- digit homophones */

/**
 * Read the digits of a number through the homophone table, keeping Mandarin and
 * Cantonese apart. `subject` just labels what is being read.
 */
export function digitReadings(number, homophones, subject) {
  const digits = String(number).split('');
  const readings = digits.map((d) => {
    const rec = homophones && homophones.digits ? homophones.digits[d] : null;
    if (!rec) {
      return { digit: d, found: false, mandarin: null, cantonese: null };
    }
    return { digit: d, found: true, mandarin: rec.mandarin, cantonese: rec.cantonese };
  });

  function tally(lang) {
    const counts = { favourable: 0, neutral: 0, mixed: 0, unfavourable: 0, unrated: 0 };
    for (const r of readings) {
      const cls = r.found && r[lang] ? (r[lang].classification || 'unrated') : 'unrated';
      if (counts[cls] === undefined) counts.unrated += 1;
      else counts[cls] += 1;
    }
    return counts;
  }

  return {
    subject,
    number,
    readings,
    tally: { mandarin: tally('mandarin'), cantonese: tally('cantonese') },
    note: 'Mandarin and Cantonese are reported separately because they disagree. No combined verdict is produced.',
    tag: 'TRADITION (homophony) / INTERPRETATION (auspiciousness)'
  };
}

/* --------------------------------------------------------------- Lo Shu */

/**
 * Build the Lo Shu presence grid from a list of digit characters.
 * Zeros are skipped: the square has no cell for 0.
 */
export function loShu(digitChars, loShuFile) {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 };
  let zerosSkipped = 0;

  for (const ch of digitChars) {
    if (ch === '0') { zerosSkipped += 1; continue; }
    if (/^[1-9]$/.test(ch)) counts[ch] += 1;
  }

  const present = Object.keys(counts).filter((k) => counts[k] > 0).map(Number);
  const missing = Object.keys(counts).filter((k) => counts[k] === 0).map(Number);
  const repeated = Object.keys(counts).filter((k) => counts[k] > 1).map(Number);

  const grid = (loShuFile.grid || [[4, 9, 2], [3, 5, 7], [8, 1, 6]]).map((row) =>
    row.map((n) => ({
      number: n,
      count: counts[n],
      theme: loShuFile.cells && loShuFile.cells[String(n)] ? loShuFile.cells[String(n)].theme : null,
      position: loShuFile.cells && loShuFile.cells[String(n)] ? loShuFile.cells[String(n)].position : null
    }))
  );

  const missingReadings = missing.map((n) => {
    const cell = loShuFile.cells ? loShuFile.cells[String(n)] : null;
    return {
      number: n,
      text: cell && cell.missing_reading ? cell.missing_reading : 'no sourced interpretation available',
      source: cell ? cell.source : null
    };
  });

  // Lines are reported as FACT; the tool holds no sourced text for reading them.
  const lines = [
    { name: 'top row', cells: [4, 9, 2] },
    { name: 'middle row', cells: [3, 5, 7] },
    { name: 'bottom row', cells: [8, 1, 6] },
    { name: 'left column', cells: [4, 3, 8] },
    { name: 'centre column', cells: [9, 5, 1] },
    { name: 'right column', cells: [2, 7, 6] },
    { name: 'diagonal 4-5-6', cells: [4, 5, 6] },
    { name: 'diagonal 2-5-8', cells: [2, 5, 8] }
  ].map((l) => ({
    ...l,
    complete: l.cells.every((n) => counts[n] > 0),
    empty: l.cells.every((n) => counts[n] === 0)
  }));

  return {
    counts,
    grid,
    present,
    missing,
    repeated,
    zerosSkipped,
    missingReadings,
    lines,
    linesNote: loShuFile.arrows_note || null,
    magicConstant: loShuFile.magic_constant || 15,
    source: loShuFile._meta ? loShuFile._meta.source : null,
    tag: 'FACT (placement) / INTERPRETATION (reading)'
  };
}

/* ---------------------------------------- solar year, zodiac, Kua, hour */

/**
 * Resolve a Gregorian date to the Chinese SOLAR year, honouring the Li Chun
 * boundary on 4 February. A birth before that belongs to the previous year.
 */
export function solarYear(dob, ctx) {
  const { year, month, day } = dob;
  const boundaryMonth = 2;
  const boundaryDay = 4;
  const before = month < boundaryMonth || (month === boundaryMonth && day < boundaryDay);
  const resolved = before ? year - 1 : year;
  const uncertain = month === 2 && day >= 3 && day <= 5;

  return {
    gregorianYear: year,
    solarYear: resolved,
    rolledBack: before,
    rolledBackNote: before
      ? 'This date falls before 4 February, so for zodiac and Kua purposes it belongs to the solar year ' + resolved + ', not ' + year + '.'
      : null,
    boundaryUncertain: uncertain,
    boundaryNote: uncertain
      ? 'This date sits on the Li Chun boundary, which moves between 3 and 5 February depending on the year and the time zone. The solar year shown may be off by one. The tool flags this rather than claiming precision it does not have.'
      : null,
    rule: ctx && ctx.solar_year_boundary ? ctx.solar_year_boundary.rule : null,
    source: ctx && ctx.solar_year_boundary ? ctx.solar_year_boundary.source : null,
    tag: 'TRADITION'
  };
}

/** Zodiac earthly branch of a solar year. */
export function zodiac(solarYearValue, ctx) {
  const spec = ctx && ctx.zodiac_branches ? ctx.zodiac_branches : null;
  if (!spec) return { found: false };
  const anchor = spec.anchor || { solar_year: 1900, index: 0 };
  const cycle = spec.cycle || [];
  const idx = (((solarYearValue - anchor.solar_year + anchor.index) % 12) + 12) % 12;
  const rec = cycle[idx];
  return {
    found: Boolean(rec),
    index: idx,
    branch: rec ? rec.branch : null,
    animal: rec ? rec.animal : null,
    workings: 'solar year ' + solarYearValue + ' − ' + anchor.solar_year + ' = ' + (solarYearValue - anchor.solar_year) + ', mod 12 → index ' + idx,
    source: spec._source || null,
    tag: 'TRADITION (feng-shui / astrology context, not name numerology)'
  };
}

/**
 * Kua number. Requires the solar year AND the gender branch the published
 * formula uses. Without a gender the tool refuses to pick a branch.
 */
export function kua(solarYearValue, gender, ctx) {
  if (gender !== 'male' && gender !== 'female') {
    return {
      computed: false,
      reason: 'The Eight Mansions formula branches on gender and no gender was supplied. The Kua number is not computed. The tool does not pick a branch on the user’s behalf.',
      tag: 'TRADITION (feng-shui context)'
    };
  }

  const lastTwo = ((solarYearValue % 100) + 100) % 100;
  const digitSum = String(lastTwo).padStart(2, '0').split('').map(Number).reduce((a, b) => a + b, 0);
  const base = reduceDigits(digitSum, []);
  const modern = solarYearValue >= 2000;

  const steps = [
    { label: 'last two digits of the solar year', value: String(lastTwo).padStart(2, '0') },
    { label: 'sum of those digits', value: String(digitSum) }
  ];
  base.steps.forEach((s) => steps.push({ label: 'reduce', value: s.expression + ' = ' + s.to }));

  let raw;
  if (gender === 'male') {
    raw = (modern ? 9 : 10) - base.value;
    steps.push({ label: modern ? 'male, born 2000 or later: 9 − n' : 'male, born before 2000: 10 − n', value: String(raw) });
  } else {
    raw = base.value + (modern ? 6 : 5);
    steps.push({ label: modern ? 'female, born 2000 or later: n + 6' : 'female, born before 2000: n + 5', value: String(raw) });
  }

  const afterReduce = reduceDigits(raw, []);
  afterReduce.steps.forEach((s) => steps.push({ label: 'reduce', value: s.expression + ' = ' + s.to }));
  let value = afterReduce.value;

  let substitution = null;
  if (value === 5) {
    value = gender === 'male' ? 2 : 8;
    substitution = 'There is no Kua 5. A male result of 5 becomes 2 and a female result of 5 becomes 8.';
    steps.push({ label: 'no Kua 5 substitution', value: String(value) });
  }

  const groups = ctx && ctx.kua ? ctx.kua.groups : null;
  let group = null;
  let directions = null;
  if (groups) {
    if ((groups.east.kua || []).includes(value)) { group = 'East group'; directions = groups.east.auspicious_directions; }
    else if ((groups.west.kua || []).includes(value)) { group = 'West group'; directions = groups.west.auspicious_directions; }
  }

  return {
    computed: true,
    value,
    gender,
    solarYear: solarYearValue,
    steps,
    substitution,
    group,
    directions,
    source: ctx && ctx.kua ? ctx.kua._source : null,
    tag: 'TRADITION (feng-shui context, not name numerology)'
  };
}

/**
 * Ba Zi hour BRANCH. The only legitimate use of time of birth in this tool.
 *
 * @param {string} timeHHMM        "14:30"
 * @param {object} ctx             chinese_context.json
 * @param {object} solarOpts       { longitude, utcOffsetMinutes } - optional
 */
export function hourBranch(timeHHMM, ctx, solarOpts = {}) {
  if (!timeHHMM || !/^\d{1,2}:\d{2}$/.test(timeHHMM)) {
    return {
      computed: false,
      reason: 'No time of birth was supplied, so the Ba Zi hour branch is not computed. Every other calculation in this tool is unaffected: they do not use time.',
      tag: 'TRADITION'
    };
  }

  const [hh, mm] = timeHHMM.split(':').map(Number);
  const clockMinutes = hh * 60 + mm;

  const hasLongitude = typeof solarOpts.longitude === 'number' && isFinite(solarOpts.longitude);
  const hasOffset = typeof solarOpts.utcOffsetMinutes === 'number' && isFinite(solarOpts.utcOffsetMinutes);
  let correctionMinutes = 0;
  let correctionNote;

  if (hasLongitude && hasOffset) {
    const zoneMeridian = (solarOpts.utcOffsetMinutes / 60) * 15;
    correctionMinutes = (solarOpts.longitude - zoneMeridian) * 4;
    correctionNote = 'True-solar-time correction applied: longitude ' + solarOpts.longitude +
      '° against the zone meridian ' + zoneMeridian.toFixed(2) + '° gives ' +
      correctionMinutes.toFixed(1) + ' minutes. The equation of time (up to about 16 minutes) is NOT applied.';
  } else {
    correctionNote = 'No true-solar-time correction was applied. Supply BOTH a longitude and a UTC offset to apply it. Birth location is taken as coordinates rather than a place name because this tool makes no network calls and therefore cannot geocode; latitude plays no part in this correction.';
  }

  const adjusted = ((Math.round(clockMinutes + correctionMinutes) % 1440) + 1440) % 1440;
  const idx = Math.floor((((adjusted + 60) % 1440)) / 120);
  const branches = ctx && ctx.bazi_hour_branch ? ctx.bazi_hour_branch.branches : [];
  const rec = branches[idx] || null;

  return {
    computed: true,
    clockTime: timeHHMM,
    correctionMinutes: Math.round(correctionMinutes * 10) / 10,
    correctionNote,
    adjustedTime: String(Math.floor(adjusted / 60)).padStart(2, '0') + ':' + String(adjusted % 60).padStart(2, '0'),
    index: idx,
    branch: rec ? rec.branch : null,
    animal: rec ? rec.animal : null,
    window: rec ? rec.from + '–' + rec.to : null,
    stemNote: ctx && ctx.bazi_hour_branch ? ctx.bazi_hour_branch.stem_limitation : null,
    source: ctx && ctx.bazi_hour_branch ? ctx.bazi_hour_branch._source : null,
    tag: 'TRADITION (feng-shui / astrology context, not name numerology)'
  };
}

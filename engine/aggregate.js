/**
 * engine/aggregate.js
 *
 * Transparent aggregation. There is no hidden score anywhere in this file.
 *
 * PURE.
 *
 * Rules from section 8 of the build spec:
 *  - Every rating decomposes into computed number -> sourced classification -> citation.
 *  - Unrated components are reported as unrated and EXCLUDED from tallies.
 *  - A composite may only be shown together with its full formula, tagged OPINION.
 */

export const CLASSES = ['favourable', 'neutral', 'mixed', 'unfavourable'];

/**
 * @param {Array} findings  each { system, label, classification, number, text, source, tag }
 */
export function tally(findings) {
  const counts = { favourable: 0, neutral: 0, mixed: 0, unfavourable: 0, unrated: 0 };
  const rated = [];
  const unrated = [];

  for (const f of findings) {
    const cls = f.classification || 'unrated';
    if (CLASSES.includes(cls)) {
      counts[cls] += 1;
      rated.push(f);
    } else {
      counts.unrated += 1;
      unrated.push(f);
    }
  }

  return { counts, rated, unrated, ratedCount: rated.length, totalCount: findings.length };
}

/** Per-system roll-up: one verdict line per system, listing what it was built from. */
export function bySystem(findings) {
  const systems = {};
  for (const f of findings) {
    const key = f.system;
    if (!systems[key]) systems[key] = { system: key, findings: [], counts: { favourable: 0, neutral: 0, mixed: 0, unfavourable: 0, unrated: 0 } };
    systems[key].findings.push(f);
    const cls = CLASSES.includes(f.classification) ? f.classification : 'unrated';
    systems[key].counts[cls] += 1;
  }

  return Object.values(systems).map((s) => {
    const c = s.counts;
    let verdict;
    let verdictReason;
    if (c.favourable + c.neutral + c.mixed + c.unfavourable === 0) {
      verdict = 'unrated';
      verdictReason = 'This system produced no classification that any consulted source actually issues. Its numbers are reported, but it contributes no verdict and is excluded from the tally.';
    } else if (c.unfavourable > 0 && c.favourable === 0) {
      verdict = 'unfavourable';
      verdictReason = 'Every rated component in this system is unfavourable.';
    } else if (c.favourable > 0 && c.unfavourable === 0 && c.mixed === 0) {
      verdict = 'favourable';
      verdictReason = 'Every rated component in this system is favourable or neutral.';
    } else if (c.favourable > 0 && c.unfavourable > 0) {
      verdict = 'mixed';
      verdictReason = 'This system rates ' + c.favourable + ' component(s) favourable and ' + c.unfavourable + ' unfavourable. The split is reported rather than averaged.';
    } else {
      verdict = 'mixed';
      verdictReason = 'This system produced at least one component the sources themselves call mixed.';
    }
    return { ...s, verdict, verdictReason };
  });
}

/** Plain-language sentence describing the cross-system standing. */
export function plainLanguage(systemRollups) {
  const rated = systemRollups.filter((s) => s.verdict !== 'unrated');
  const fav = rated.filter((s) => s.verdict === 'favourable');
  const unfav = rated.filter((s) => s.verdict === 'unfavourable');
  const mixed = rated.filter((s) => s.verdict === 'mixed');
  const unrated = systemRollups.filter((s) => s.verdict === 'unrated');

  if (rated.length === 0) {
    return 'No system produced a verdict that its own sources actually issue. The numbers are reported above; no standing is claimed.';
  }

  const parts = [];
  parts.push('Rated in ' + rated.length + ' of ' + systemRollups.length + ' systems.');
  if (fav.length) parts.push('Favourable in ' + fav.length + ' (' + fav.map((s) => s.system).join(', ') + ').');
  if (mixed.length) parts.push('Mixed in ' + mixed.length + ' (' + mixed.map((s) => s.system).join(', ') + ').');
  if (unfav.length) parts.push('Unfavourable in ' + unfav.length + ' (' + unfav.map((s) => s.system).join(', ') + ').');
  if (unrated.length) {
    parts.push('Unrated in ' + unrated.length + ' (' + unrated.map((s) => s.system).join(', ') + ') — ' +
      (unrated.length === 1
        ? 'that tradition describes the number but does not classify a name, so it is excluded rather than guessed at.'
        : 'those traditions describe the numbers but do not classify a name, so they are excluded rather than guessed at.'));
  }
  return parts.join(' ');
}

/**
 * Optional heuristic composite. Section 8 permits this ONLY with the weighting
 * formula printed on screen, tagged OPINION. The formula is returned with the
 * value so the caller cannot show one without the other.
 */
export function composite(findings) {
  const WEIGHTS = { favourable: 1, neutral: 0, mixed: 0, unfavourable: -1 };
  const rated = findings.filter((f) => CLASSES.includes(f.classification));

  if (rated.length === 0) {
    return {
      available: false,
      reason: 'No rated component, so no composite is produced.',
      formula: null,
      tag: 'OPINION (heuristic aggregation)'
    };
  }

  const raw = rated.reduce((acc, f) => acc + WEIGHTS[f.classification], 0);
  const scaled = Math.round(((raw / rated.length) + 1) * 50);

  return {
    available: true,
    raw,
    ratedCount: rated.length,
    value: scaled,
    scale: '0 to 100, where 50 means the favourable and unfavourable components cancel out',
    formula:
      'score = round(((Σw / n) + 1) × 50), where w = +1 favourable, 0 neutral, 0 mixed, −1 unfavourable, ' +
      'and n = the number of RATED components (' + rated.length + '). Unrated components are excluded from both Σw and n. ' +
      'Σw = ' + raw + ', n = ' + rated.length + ', so score = ' + scaled + '.',
    components: rated.map((f) => ({ system: f.system, label: f.label, classification: f.classification, weight: WEIGHTS[f.classification] })),
    warning: 'This number is invented by this tool for convenience. No numerological source issues it. It has no authority whatsoever and is shown only because its formula is shown with it.',
    tag: 'OPINION (heuristic aggregation)'
  };
}

/**
 * Combined panel across several people: per system, is the business name
 * favourable for all, some or none of them? Never a blended score.
 */
export function acrossPeople(perPersonSystemVerdicts) {
  const systems = new Set();
  for (const p of perPersonSystemVerdicts) {
    for (const key of Object.keys(p.verdicts)) systems.add(key);
  }

  const rows = [];
  for (const system of systems) {
    const favourable = [];
    const unfavourable = [];
    const mixed = [];
    const unrated = [];
    for (const p of perPersonSystemVerdicts) {
      const v = p.verdicts[system];
      if (v === 'favourable') favourable.push(p.person);
      else if (v === 'unfavourable') unfavourable.push(p.person);
      else if (v === 'mixed') mixed.push(p.person);
      else unrated.push(p.person);
    }

    let scope;
    if (unrated.length === perPersonSystemVerdicts.length) scope = 'not rated — this system issues no verdict here';
    else if (favourable.length === perPersonSystemVerdicts.length) scope = 'all owners';
    else if (favourable.length > 0) scope = 'some owners';
    else scope = 'no owners';

    rows.push({
      system,
      scope,
      favourable,
      unfavourable,
      mixed,
      unrated,
      conflict: favourable.length > 0 && unfavourable.length > 0,
      conflictNote: favourable.length > 0 && unfavourable.length > 0
        ? 'Conflict: this name is favourable for ' + favourable.join(', ') + ' and unfavourable for ' +
          unfavourable.join(', ') + ' in the ' + system + ' system. The tool states the conflict rather than resolving it into a single number.'
        : null
    });
  }

  return { rows, tag: 'INTERPRETATION', note: 'A transparent tally. No blended cross-owner score is produced.' };
}

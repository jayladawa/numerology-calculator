/**
 * ui/app.js
 *
 * Presentation only. This file performs NO arithmetic and looks up NO meanings
 * of its own: it calls the engine and formats what comes back. Every number on
 * screen arrived in an engine result object; every meaning arrived with its own
 * source key attached.
 */

import { loadKb } from './kb.js';
import { listZones, resolveOffsetMinutes, formatOffset, findZone, defaultZone, COMMON_ZONES, DEFAULT_ZONE } from './timezones.js';
import {
  analyzeName, analyzePersonalised,
  analyzeNames, analyzePersonalisedNames,
  parseNameList, BULK_LIMIT
} from '../engine/analyze.js';

let KB = null;

/* --------------------------------------------------------------- helpers */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const TAG_CLASS = (tag) => {
  const t = String(tag || '').toUpperCase();
  if (t.startsWith('FACT')) return 'fact';
  if (t.startsWith('TRADITION')) return 'tradition';
  if (t.startsWith('OPINION')) return 'opinion';
  return 'interpretation';
};

function tag(t) {
  if (!t) return '';
  return '<span class="tag ' + TAG_CLASS(t) + '">' + esc(t) + '</span>';
}

const VERDICT_ICON = {
  favourable: '✓', neutral: '=', mixed: '±', unfavourable: '✕', unrated: '○'
};
const VERDICT_WORD = {
  favourable: 'favourable', neutral: 'neutral', mixed: 'mixed',
  unfavourable: 'unfavourable', unrated: 'unrated'
};

function verdict(cls) {
  const key = VERDICT_WORD[cls] ? cls : 'unrated';
  return '<span class="verdict v-' + key + '"><span class="ico" aria-hidden="true">' +
    VERDICT_ICON[key] + '</span>' + VERDICT_WORD[key] + '</span>';
}

/** Inline citation. The full reference is in the title attribute and in the sources card. */
function cite(key) {
  if (!key) return '';
  const keys = Array.isArray(key) ? key : [key];
  return keys.map((k) => {
    const s = KB.sources[k];
    if (!s) return '<cite class="src">[' + esc(k) + ' — not in sources.json]</cite>';
    const label = s.author ? s.author.split(/[,(]/)[0].trim() : (s.title || k);
    const full = [s.author, s.title, s.year, s.url].filter(Boolean).join(' · ');
    return '<cite class="src" title="' + esc(full) + '">source: ' + esc(label) + '</cite>';
  }).join(' ');
}

function steps(list) {
  if (!list || !list.length) return 'already a single digit — no reduction needed';
  return list.map((s) => s.expression + ' = ' + s.to).join('  →  ');
}

function letterRow(breakdown) {
  return '<div class="letters">' + breakdown.map((b) =>
    b.value === null
      ? '<span class="lt skip" title="skipped: ' + esc(b.basis) + '"><b>' + esc(b.char) + '</b><span class="v">–</span></span>'
      : '<span class="lt" title="' + esc(b.basis) + '"><b>' + esc(b.char) + '</b><span class="v">' + b.value + '</span></span>'
  ).join('') + '</div>';
}

function notes(list, cls = '') {
  if (!list || !list.length) return '';
  return list.map((n) => '<p class="note ' + cls + '">' + tag(n.tag) + ' ' + esc(n.text) + '</p>').join('');
}

function flagList(flags) {
  if (!flags || !flags.length) return '';
  return '<div class="subhead">What the tool did to your input before counting</div>' +
    flags.map((f) => '<p class="note flag">' + tag('FACT') + ' ' + esc(f.message) + '</p>').join('');
}

function notUsedList(list) {
  if (!list || !list.length) return '';
  return list.map((n) =>
    '<p class="note notused">' + tag('FACT') + ' <strong>' + esc(n.text) + '</strong> ' + esc(n.detail) + '</p>'
  ).join('');
}

/* ------------------------------------------------------ static furniture */

function renderMatrix() {
  const m = KB.input_applicability;
  const SYMBOL = {
    core: '<span class="verdict v-favourable"><span class="ico" aria-hidden="true">✓</span>core</span>',
    yes: '<span class="verdict v-favourable"><span class="ico" aria-hidden="true">✓</span>used</span>',
    context: '<span class="verdict v-neutral"><span class="ico" aria-hidden="true">≈</span>context</span>',
    conditional: '<span class="verdict v-neutral"><span class="ico" aria-hidden="true">!</span>conditional</span>',
    no: '<span class="verdict v-unfavourable"><span class="ico" aria-hidden="true">✕</span>not used</span>'
  };

  const head = '<tr><th>Input</th>' + m.systems.map((s) => '<th class="c">' + esc(s.label) + '</th>').join('') + '</tr>';
  const body = m.inputs.map((inp) =>
    '<tr><th>' + esc(inp.label) + '</th>' +
    m.systems.map((sys) => {
      const cell = m.matrix[sys.id][inp.id];
      return '<td class="c" title="' + esc(cell.detail) + '">' + SYMBOL[cell.used] + '</td>';
    }).join('') + '</tr>'
  ).join('');

  $('#matrixHere').innerHTML =
    '<div class="tablewrap"><table><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
    '<p class="note notused">' + tag('FACT') + ' ' + esc(m.time_location_disclosure) + '</p>';
}

function renderSources() {
  const rows = Object.keys(KB.sources).filter((k) => k !== '_meta').map((k) => {
    const s = KB.sources[k];
    const who = [s.author, s.title].filter(Boolean).join(' — ');
    const link = s.url ? '<a href="' + esc(s.url) + '" rel="noopener noreferrer" target="_blank">' + esc(s.url) + '</a>' : '';
    const verified = s.verified_against
      ? '<br><span class="hint">verified against: ' + s.verified_against.map((u) => '<a href="' + esc(u) + '" rel="noopener noreferrer" target="_blank">' + esc(u) + '</a>').join(', ') + '</span>'
      : '';
    return '<tr><td><code>' + esc(k) + '</code></td><td>' + esc(who) + (s.year ? ' (' + esc(s.year) + ')' : '') +
      (link ? '<br>' + link : '') + verified +
      (s.note ? '<br><span class="hint">' + esc(s.note) + '</span>' : '') + '</td></tr>';
  }).join('');

  $('#sourcesHere').innerHTML =
    '<div class="tablewrap"><table><thead><tr><th>Key</th><th>Reference</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}

/* --------------------------------------------------------- system panels */

function panelChaldean(sys) {
  const c = sys.calc;
  const cm = sys.compoundMeaning;
  return section('Chaldean', c.reduced, cm.classification, `
    <div class="subhead">Letter by letter ${tag('FACT')}</div>
    ${letterRow(c.breakdown)}
    <div class="work">${esc(c.expression)} = ${c.compound}</div>
    <p>Compound number <span class="big">${c.compound}</span> — reported verbatim, as this tradition requires. ${cite(sys.letterTableSource)}</p>

    <div class="subhead">Reduction ${tag('FACT')}</div>
    <div class="work">${esc(steps(c.reductionSteps))}</div>
    <p>Reduced digit <span class="big">${c.reduced}</span></p>
    ${notes(c.notes)}

    <div class="subhead">Compound meaning ${tag('INTERPRETATION')}</div>
    ${cm.found
      ? `<p>${verdict(cm.classification)} ${cm.title ? '<strong>' + esc(cm.title) + '</strong> — ' : ''}${esc(cm.text)} ${cite(cm.source)}</p>` +
        (cm.inheritanceNote ? `<p class="note">${tag('TRADITION')} ${esc(cm.inheritanceNote)}</p>` : '')
      : `<p>${verdict('unrated')} <strong>${esc(cm.text)}</strong></p><p class="note">${tag('FACT')} ${esc(cm.reason)}</p>`}

    <div class="subhead">Single-digit description ${tag('INTERPRETATION')}</div>
    <p>${verdict('unrated')} ${esc(sys.singleMeaning.text)}${sys.singleMeaning.planet ? ' <em>(' + esc(sys.singleMeaning.planet) + ')</em>' : ''} ${cite(sys.singleMeaning.source)}</p>
    <p class="note">${tag('FACT')} Cheiro describes the single digits but issues no favourable or unfavourable verdict on them, so this line is unrated and is excluded from every tally.</p>

    <div class="subhead">Inputs this system does not use</div>
    ${notUsedList(sys.notUsed)}
  `);
}

function panelPythagorean(sys) {
  const p = sys.calc;
  function block(num, meaning) {
    return `
      <div class="subhead">${esc(num.label)} ${tag('FACT')}</div>
      ${letterRow(num.breakdown)}
      <div class="work">${esc(num.expression || '(no letters in this group)')} = ${num.total}
${esc(steps(num.reductionSteps))}</div>
      <p><span class="big">${esc(num.display)}</span>${num.isMaster ? ' <span class="tag tradition">master number preserved</span>' : ''}</p>
      <p>${verdict('unrated')} ${esc(meaning.text)} ${cite(meaning.source)}</p>`;
  }

  return section('Pythagorean', p.expressionNumber.display, 'unrated', `
    <p class="note">${tag(p.yRule.tag)} <strong>Y rule in force:</strong> ${esc(p.yRule.label)}. ${esc(p.yRule.definition || '')} ${cite(p.yRule.source)}</p>
    <p class="hint">Vowel assignment: ${p.vowelMap.map((v) => esc(v.char) + (v.isVowel ? ' (vowel)' : '')).filter((s) => s.includes('vowel')).join(', ') || 'no vowels found'}</p>
    ${block(p.expressionNumber, sys.meanings.expression)}
    ${block(p.soulUrge, sys.meanings.soulUrge)}
    ${block(p.personality, sys.meanings.personality)}
    ${notes(p.notes)}
    <p class="note">${tag('FACT')} This system is reported as <strong>unrated</strong> for a business name. The Pythagorean line describes what a number is like; it does not issue a favourable or unfavourable verdict on a name, and this tool will not invent one. It is excluded from the cross-system tally rather than guessed at.</p>
    <div class="subhead">Inputs this system does not use</div>
    ${notUsedList(sys.notUsed)}
  `);
}

function panelVedic(sys) {
  const v = sys.calc;
  const r = sys.ruler;
  const b = sys.business;

  const positions = (b.positions || []).map((p) => p.classification === 'silent'
    ? '<li><em>silent — this source gives no rating for ' + v.reduced + '</em> ' + cite(p.source) + '</li>'
    : '<li>' + verdict(p.classification) + ' ' + esc(p.note || '') + ' ' + cite(p.source) + '</li>').join('');

  return section('Vedic (Ank Jyotish)', v.reduced, b.classification, `
    <p class="note">${tag('TRADITION')} ${esc(sys.tableChoiceNote)} ${cite(sys.letterTableSource)}</p>

    <div class="subhead">Namank, the name number ${tag('FACT')}</div>
    ${letterRow(v.breakdown)}
    <div class="work">${esc(v.expression)} = ${v.total}
${esc(steps(v.reductionSteps))}</div>
    <p>Namank <span class="big">${v.reduced}</span></p>

    <div class="subhead">Planetary rulership ${tag('TRADITION')}</div>
    ${r.found ? `<p>${v.reduced} is ruled by <strong>${esc(r.planet)}</strong> (${esc(r.sanskrit)}). ${cite(r.source)}</p>` +
      (r.contested
        ? `<p class="note contested">${tag('TRADITION')} Contested: the Western attribution gives <strong>${esc(r.westernPlanet)}</strong> instead. ${esc(r.contestedNote)} ${cite(r.westernSource)}</p>`
        : `<p class="hint">Western attribution agrees: ${esc(r.westernPlanet)}.</p>`)
      : '<p>no sourced interpretation available</p>'}

    <div class="subhead">Commercial suitability of Namank ${v.reduced} ${tag('INTERPRETATION')}</div>
    <p>${verdict(b.classification)} ${esc(b.text)} ${b.source ? cite(b.source) : ''}</p>
    ${positions ? `<p class="hint">What each consulted source says:</p><ul class="hint">${positions}</ul>` : ''}
    ${b.contested ? `<p class="note contested">${tag('INTERPRETATION')} <strong>Contested.</strong> ${esc(b.contestedNote)}</p>` : ''}
    ${b.singleSourceNote ? `<p class="note">${tag('FACT')} ${esc(b.singleSourceNote)}</p>` : ''}
    ${b.unratedReason ? `<p class="note">${tag('FACT')} ${esc(b.unratedReason)}</p>` : ''}
    <p class="note">${tag('FACT')} ${esc(b.strengthWarning)}</p>

    <div class="subhead">Character of the number ${tag('INTERPRETATION')}</div>
    <p>${verdict('unrated')} ${esc(sys.meaning.text)} ${cite(sys.meaning.source)}</p>
    <p class="note">${tag('FACT')} This line describes the number, it does not judge it, so it carries no verdict and is excluded from the tally. The rated line is the commercial one above.</p>

    <div class="subhead">Inputs this system does not use</div>
    ${notUsedList(sys.notUsed)}
  `);
}

function homophoneTable(h) {
  const rows = h.readings.map((r) => {
    if (!r.found) return `<tr><td class="c">${esc(r.digit)}</td><td colspan="2">no sourced interpretation available</td></tr>`;
    const cell = (x) => x
      ? `${verdict(x.classification)}<br><span class="hint">${esc(x.character || '')} ${esc(x.homophone || '—')}</span>${x.note ? '<br><span class="hint">' + esc(x.note) + '</span>' : ''}`
      : 'no sourced interpretation available';
    return `<tr><td class="c"><strong>${esc(r.digit)}</strong></td><td>${cell(r.mandarin)}</td><td>${cell(r.cantonese)}</td></tr>`;
  }).join('');

  return `<p class="hint">${esc(h.subject)} → ${esc(String(h.number))}</p>
    <div class="tablewrap"><table><thead><tr><th class="c">Digit</th><th>Mandarin</th><th>Cantonese</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">${tag(h.tag)} ${esc(h.note)} ${cite('wikipedia_chinese_numerology')}</p>`;
}

function panelChinese(sys) {
  const c = sys.calc;

  function method(m, entry) {
    return `
      <div class="subhead">${esc(m.method)} ${tag('FACT')}</div>
      <p class="hint">${esc(m.rationale)}</p>
      ${letterRow(m.breakdown)}
      <div class="work">${esc(m.expression)} = ${m.total}${m.wrapSteps.length ? '\n' + esc(steps(m.wrapSteps)) + '   (the 81 chart wrap rule: subtract 80 until the value is 81 or less)' : ''}</div>
      <p>81-chart entry <span class="big">${m.value}</span>
        ${entry.found ? verdict(entry.classification) + ' <strong>' + esc(entry.rating) + '</strong> (' + esc(entry.ratingRomaji) + ', ' + esc(entry.ratingEnglish) + ') · element ' + esc(entry.element) : verdict('unrated')}
        ${cite(entry.source)}</p>
      <p>${entry.hasDescription
        ? esc(entry.description) + ' ' + cite(entry.descriptionSource)
        : '<em>no sourced interpretation available</em> — this build carries a verified rating for all 81 numbers but descriptive text for only two of them, and refuses to write the rest.'}</p>
      ${entry.contested ? `<p class="note contested">${tag('TRADITION')} Contested: ${entry.contestedPositions.map((p) => esc(p.rating) + ' (' + esc(p.classification) + ') ' + cite(p.source)).join(' vs ')}. ${esc(entry.contestedNote || '')}</p>` : ''}`;
  }

  const worst = [sys.entries.pythagorean, sys.entries.chaldean];
  const overall = worst.some((e) => e.classification === 'unfavourable') && worst.some((e) => e.classification === 'favourable')
    ? 'mixed'
    : worst[0].classification;

  return section('Chinese', c.methods.pythagorean.value, overall, `
    <p class="note contested">${tag(c.tag)} ${esc(c.disclosure)}</p>
    <p class="note">${tag('FACT')} ${esc(sys.scopeNote)}</p>
    ${method(c.methods.pythagorean, sys.entries.pythagorean)}
    ${method(c.methods.chaldean, sys.entries.chaldean)}
    <p class="note">${tag('FACT')} The two adaptations ${c.agreement ? 'agree on ' + c.methods.pythagorean.value + '.' : 'disagree — ' + c.methods.pythagorean.value + ' against ' + c.methods.chaldean.value + '. Both are carried into the tally, so a disagreement shows up as a mixed verdict rather than being resolved silently.'}</p>

    <div class="subhead">Digit homophone readings ${tag('TRADITION')}</div>
    ${sys.homophones.map(homophoneTable).join('')}
    <p class="note">${tag('FACT')} Homophone readings are shown as detail. They do not feed the cross-system tally, because Mandarin and Cantonese disagree and no consulted source combines them into one verdict.</p>

    <div class="subhead">Inputs this system does not use</div>
    ${notUsedList(sys.notUsed)}
  `);
}

function section(title, headline, classification, inner) {
  return `<details class="sys"><summary>
      <h3>${esc(title)}</h3>
      <span class="big">${esc(headline)}</span>
      ${verdict(classification)}
    </summary><div class="body">${inner}</div></details>`;
}

/* ------------------------------------------------------------- tab 1 view */

function renderGeneric(res) {
  const rollupRows = res.rollups.map((r) => `
    <tr>
      <th>${esc(r.system)}</th>
      <td class="c">${verdict(r.verdict)}</td>
      <td>${esc(r.verdictReason)}</td>
    </tr>`).join('');

  const unratedRows = res.tally.unrated.map((f) =>
    `<li><strong>${esc(f.system)}</strong> · ${esc(f.label)} — ${esc(f.unratedReason || 'no sourced classification')}</li>`
  ).join('');

  const comp = res.composite;

  return `
  <div class="card">
    <h2>Result for “${esc(res.normalization.analysedDisplay || res.input.raw)}”</h2>
    <p class="hint">
      Analysed text: <code>${esc(res.normalization.analysedDisplay)}</code>
      ${res.normalization.suffixesRemoved.length ? ' · removed from the end: <code>' + esc(res.normalization.suffixesRemoved.join(', ')) + '</code>' : ''}
      · Y rule: <code>${esc(res.input.options.yRule)}</code>
    </p>
    ${flagList(res.normalization.flags)}

    <div class="subhead">Cross-system tally ${tag('FACT')}</div>
    <p>${esc(res.summary)}</p>
    <div class="tablewrap"><table><thead><tr><th>System</th><th class="c">Verdict</th><th>Why that verdict</th></tr></thead><tbody>${rollupRows}</tbody></table></div>
    ${unratedRows ? `<div class="subhead">Reported but excluded from the tally</div><ul class="hint">${unratedRows}</ul>` : ''}

    <div class="subhead">Optional composite ${tag('OPINION (heuristic aggregation)')}</div>
    ${comp.available
      ? `<p><span class="big">${comp.value}</span> / 100 <span class="hint">(${esc(comp.scale)})</span></p>
         <div class="work">${esc(comp.formula)}</div>
         <p class="note contested">${tag('OPINION')} ${esc(comp.warning)}</p>`
      : `<p class="hint">${esc(comp.reason)}</p>`}
  </div>

  <div class="card">
    <h2>Full working, system by system</h2>
    <p class="hint">Open a panel to see every letter, every sum and every reduction step.</p>
    ${panelChaldean(res.systems.chaldean)}
    ${panelPythagorean(res.systems.pythagorean)}
    ${panelVedic(res.systems.vedic)}
    ${panelChinese(res.systems.chinese)}
  </div>`;
}

/* ------------------------------------------------------------- tab 2 view */

function compatBlock(cr) {
  if (!cr) return `<p class="hint">No date of birth and no included name, so there is nothing to compare against.</p>`;

  const rows = cr.entries.map((e) => {
    const f = e.forward;
    return `<tr>
      <th>${esc(e.personLabel)} = ${e.personValue}</th>
      <td class="c">${verdict(f.classification)} <span class="hint">${esc(f.label)}</span></td>
      <td>${esc(f.why)} ${cite(f.source)}
        ${f.derivedReciprocal ? '<br><span class="tag tradition">reciprocal row used</span>' : ''}
        ${f.unratedReason ? '<br><span class="hint">' + esc(f.unratedReason) + '</span>' : ''}
        ${f.contested ? '<br><span class="note contested">' + tag('TRADITION') + ' Contested — ' +
            f.contestedPositions.map((p) => esc(p.category) + ' per ' + esc(p.basis) + ' ' + cite(p.source)).join('; ') +
            '. ' + esc(f.contestedNote || '') + '</span>' : ''}
      </td>
    </tr>`;
  }).join('');

  const asym = cr.asymmetric.map((a) => `<p class="note">${tag('TRADITION')} ${esc(a.note)}</p>`).join('');

  return `<div class="tablewrap"><table><thead><tr>
      <th>Owner number</th><th class="c">Relation to business Namank ${cr.businessNumber}</th><th>Which planets, and per whom</th>
    </tr></thead><tbody>${rows}</tbody></table></div>
    ${asym}
    <p class="note">${tag('FACT')} ${esc(cr.tallyNote)}</p>`;
}

function loShuBlock(ls) {
  if (!ls) return '';
  const cells = ls.grid.flat().map((c) =>
    `<div class="cell ${c.count ? 'full' : 'empty'}" title="${esc(c.theme || '')}">
       ${c.count ? esc(String(c.number).repeat(Math.min(c.count, 4))) : esc(String(c.number))}
       <small>${c.count ? c.count + '×' : 'missing'}</small>
     </div>`).join('');

  return `<div class="subhead">Lo Shu grid ${tag('FACT (placement) / INTERPRETATION (reading)')}</div>
    <p class="hint">${esc(ls.inputNote)} ${ls.zerosSkipped ? ls.zerosSkipped + ' zero(s) skipped — the square has no cell for 0.' : ''}</p>
    <div class="grid3">${cells}</div>
    <p class="hint">Present: ${ls.present.join(', ') || 'none'} · repeated: ${ls.repeated.join(', ') || 'none'} · missing: ${ls.missing.join(', ') || 'none'}</p>
    ${ls.missingReadings.map((m) => `<p class="note">${tag('INTERPRETATION')} <strong>${m.number} missing:</strong> ${esc(m.text)} ${cite(m.source)}</p>`).join('')}
    <p class="note">${tag('FACT')} ${esc(ls.linesNote || '')}</p>
    <p class="hint">Complete lines: ${ls.lines.filter((l) => l.complete).map((l) => l.name).join(', ') || 'none'} · empty lines: ${ls.lines.filter((l) => l.empty).map((l) => l.name).join(', ') || 'none'}</p>`;
}

function natalBlock(natal) {
  if (!natal) return '';
  const { chart, nameMatch, lordCompatibility } = natal;

  if (!chart.computed) {
    return `<div class="subhead">Vedic natal chart ${tag('FACT')}</div>
      <p class="note flag">${tag(chart.tag)} ${esc(chart.reason)}</p>`;
  }

  const moon = chart.bodies.moon;
  const nak = moon.nakshatra;

  const body = (b) => `<tr>
      <th>${esc(b.label)}</th>
      <td class="num">${esc(b.formatted)}</td>
      <td>${esc(b.rashi.name)} <span class="hint">(${esc(b.rashi.english)}, lord ${esc(b.rashi.lord)})</span></td>
      <td>${b.nakshatra ? esc(b.nakshatra.name) + ' <span class="hint">pada ' + b.nakshatra.pada + '</span>' : '<span class="hint">—</span>'}</td>
    </tr>`;

  const lagnaRow = chart.lagna.computed
    ? `<tr>
        <th>Ascendant (Lagna)</th>
        <td class="num">${esc(formatDeg(chart.lagna.sidereal))}</td>
        <td>${esc(chart.lagna.rashi.name)} <span class="hint">(${esc(chart.lagna.rashi.english)}, lord ${esc(chart.lagna.rashi.lord)})</span></td>
        <td>${esc(chart.lagna.nakshatra.name)} <span class="hint">pada ${chart.lagna.nakshatra.pada}</span></td>
      </tr>`
    : '';

  const compat = lordCompatibility && lordCompatibility.entries.length
    ? `<div class="subhead">Chart lords against the business Namank ${tag('INTERPRETATION')}</div>
       <div class="tablewrap"><table><thead><tr><th>Chart point</th><th class="c">Relation to Namank ${lordCompatibility.businessNamank}</th><th>Why</th></tr></thead><tbody>
       ${lordCompatibility.entries.map((e) => `<tr>
          <th>${esc(e.label)}<br><span class="hint">${esc(e.lord)} → number ${e.lordNumber}</span></th>
          <td class="c">${verdict(e.relation.classification)} <span class="hint">${esc(e.relation.label)}</span></td>
          <td>${esc(e.why)}<br><span class="hint">${esc(e.relation.why)}</span> ${cite(e.relation.source)}</td>
        </tr>`).join('')}
       </tbody></table></div>
       <p class="note">${tag('FACT')} ${esc(lordCompatibility.method)}</p>`
    : '';

  const match = nameMatch ? `
    <div class="subhead">Namakarana — does the name begin as the tradition prescribes? ${tag(nameMatch.tag)}</div>
    <p>${verdict(nameMatch.classification)} ${esc(nameMatch.text)} ${cite(nameMatch.source)}</p>
    <div class="work">Moon in ${esc(nameMatch.prescribed.nakshatra)} pada ${nameMatch.prescribed.pada} → prescribed syllable ${esc(nameMatch.prescribed.syllable)} (${esc(nameMatch.prescribed.devanagari)})
All four padas of this nakshatra: ${nameMatch.prescribed.allPadas.map((p) => p.pada + '=' + p.roman).join('  ')}
Name opens with: cluster "${esc(nameMatch.onset ? nameMatch.onset.cluster || '(vowel-initial)' : '—')}" + vowel "${esc(nameMatch.onset ? nameMatch.onset.vowel : '—')}" → compared as "${esc(nameMatch.onset ? nameMatch.onset.onsetUnit : '—')}"${nameMatch.onset && nameMatch.onset.onsetCluster !== nameMatch.onset.onsetUnit ? ' and "' + esc(nameMatch.onset.onsetCluster) + '"' : ''}
Result: ${esc(nameMatch.level)}${nameMatch.matchedOn ? ' on "' + esc(nameMatch.matchedOn) + '"' : ''}${nameMatch.matchedPada ? ' (pada ' + nameMatch.matchedPada + ')' : ''}</div>
    <p class="note">${tag('FACT')} <strong>The rule applied:</strong> ${esc(nameMatch.rule)}</p>
    <p class="note contested">${tag('INTERPRETATION (method-dependent)')} ${esc(nameMatch.adaptationNote)}</p>
    ${nameMatch.contested ? `<p class="note contested">${tag('TRADITION')} Contested nakshatra: ${esc(nameMatch.contestedNote)}${nameMatch.contestedPositions ? ' Positions for this pada: ' + nameMatch.contestedPositions.map((p) => esc(p.roman) + ' ' + cite(p.source)).join(' vs ') + '.' : ''}</p>` : ''}
    ${nameMatch.boundaryWarning ? `<p class="note contested">${tag('FACT')} ${esc(nameMatch.boundaryWarning)}</p>` : ''}
  ` : '';

  return `
    <div class="subhead">Vedic natal chart — Jyotisha, not numerology ${tag(chart.tag)}</div>
    <p class="note notused">${tag('FACT')} ${esc(chart.scopeNote)}</p>
    <div class="work">Birth instant: ${esc(chart.input.dob.year)}-${String(chart.input.dob.month).padStart(2,'0')}-${String(chart.input.dob.day).padStart(2,'0')} ${esc(chart.input.localTime)} local, zone ${esc(chart.input.timeZoneLabel || '—')}, offset ${esc(formatOffset(chart.input.utcOffsetMinutes))}
Julian Day ${chart.julianDay.toFixed(6)}
Ayanamsa (${esc(chart.ayanamsa.name)}): ${esc(chart.ayanamsa.formatted)}
Coordinates: lat ${chart.input.latitude === null ? '—' : esc(chart.input.latitude) + '°'}, lon ${chart.input.longitude === null ? '—' : esc(chart.input.longitude) + '°'}</div>
    <p class="note ${chart.ayanamsa.contested ? 'contested' : ''}">${tag('TRADITION')} ${esc(chart.ayanamsa.contestedNote)} ${cite(chart.ayanamsa.source)}</p>

    <div class="tablewrap"><table><thead><tr><th>Point</th><th>Sidereal longitude</th><th>Rashi</th><th>Nakshatra</th></tr></thead><tbody>
      ${body(chart.bodies.moon)}
      ${body(chart.bodies.sun)}
      ${body(chart.bodies.rahu)}
      ${body(chart.bodies.ketu)}
      ${lagnaRow}
    </tbody></table></div>
    <p class="hint">${cite('meeus_astronomical_algorithms')} · Moon accuracy: ${esc(moon.accuracyNote)}</p>
    ${chart.lagna.computed
      ? `<p class="note notused">${tag('FACT')} <strong>Why latitude matters:</strong> ${esc(chart.lagna.latitudeNote)} ${esc(chart.lagna.accuracyNote)}</p>`
      : `<p class="note flag">${tag('FACT')} ${esc(chart.lagna.reason)}</p>`}
    <p class="note">${tag('FACT')} ${esc(chart.bodies.rahu.limitation)}</p>
    <p class="note">${tag('FACT')} ${esc(chart.notComputedNote)}</p>
    ${nak.nearBoundary ? `<p class="note contested">${tag('FACT')} ${esc(nak.boundaryNote)}</p>` : ''}
    ${match}
    ${compat}`;
}

/** Degrees to d° mm' ss" — formatting only; the number came from the engine. */
function formatDeg(deg) {
  const d = Math.floor(deg);
  const mFull = (deg - d) * 60;
  const m = Math.floor(mFull);
  const s = Math.round((mFull - m) * 60);
  return d + '° ' + String(m).padStart(2, '0') + "' " + String(s).padStart(2, '0') + '"';
}

function personBlock(p, index) {
  const d = p.dobNumbers;
  const cc = p.chineseContext || {};

  const dobPart = d ? `
    <div class="subhead">Numbers from the date of birth ${tag('FACT')}</div>
    <div class="work">Life Path (period-sum method): ${esc(d.lifePath.periodExpression)}
${esc(steps(d.lifePath.reductionSteps))}   →   ${esc(d.lifePath.display)}
Alternate all-digits method: ${esc(d.lifePath.alternate.expression)} → ${esc(d.lifePath.alternate.display)}</div>
    <p class="note ${d.lifePath.agreement ? '' : 'contested'}">${tag('TRADITION')} ${esc(d.lifePath.contestedNote)} ${cite('decoz_goodwin_modern_pythagorean')}</p>
    <div class="work">Mulank: ${esc(d.mulank.expression)}   →   ${esc(steps(d.mulank.reductionSteps))}   →   ${d.mulank.reduced}
Bhagyank: ${esc(d.bhagyank.expression)}   →   ${esc(steps(d.bhagyank.reductionSteps))}   →   ${d.bhagyank.reduced}</div>
    <p class="hint">${cite('dwivedi_practicals_of_numerology')}</p>` : '';

  const namePart = p.name ? `
    <div class="subhead">Numbers from this person's name ${tag('FACT')}</div>
    ${letterRow(p.name.chaldean.breakdown)}
    <div class="work">Chaldean: ${esc(p.name.chaldean.expression)} = ${p.name.chaldean.compound} → ${p.name.chaldean.reduced}
Pythagorean Expression: ${p.name.pythagorean.expressionNumber.total} → ${esc(p.name.pythagorean.expressionNumber.display)}
Namank: ${p.name.namank.reduced}</div>` : '';

  const vedicPart = `
    <div class="subhead">Vedic compatibility ${tag('INTERPRETATION')}</div>
    ${compatBlock(p.vedicCompatibility)}`;

  const pyPart = p.pythagoreanCheck ? `
    <div class="subhead">Pythagorean check ${tag('FACT')}</div>
    <p>${esc(p.pythagoreanCheck.statement)}</p>
    <p class="note">${verdict('unrated')} ${esc(p.pythagoreanCheck.unratedReason)}</p>` : '';

  const chPart = p.chaldeanCheck ? `
    <div class="subhead">Chaldean check ${tag('FACT')}</div>
    <p>${esc(p.chaldeanCheck.statement)}</p>
    <p class="note">${verdict('unrated')} ${esc(p.chaldeanCheck.unratedReason)}</p>` : '';

  const chinesePart = `
    <div class="subhead">Chinese context — feng shui and astrology, not name numerology ${tag('TRADITION')}</div>
    ${cc.solarYear ? `<p>Chinese solar year: <strong>${cc.solarYear.solarYear}</strong>. ${esc(cc.solarYear.rolledBackNote || 'The birth date falls on or after 4 February, so the solar year matches the calendar year.')} ${cite(cc.solarYear.source)}</p>
      ${cc.solarYear.boundaryUncertain ? `<p class="note contested">${tag('FACT')} ${esc(cc.solarYear.boundaryNote)}</p>` : ''}` : ''}
    ${cc.zodiac && cc.zodiac.found ? `<p>Zodiac branch: <strong>${esc(cc.zodiac.branch)} — ${esc(cc.zodiac.animal)}</strong>. <span class="hint">${esc(cc.zodiac.workings)}</span> ${cite(cc.zodiac.source)}</p>` : ''}
    ${cc.kua ? (cc.kua.computed
      ? `<p>Kua number: <strong>${cc.kua.value}</strong> — ${esc(cc.kua.group || 'group not resolved')}${cc.kua.directions ? ', auspicious directions ' + esc(cc.kua.directions.join(', ')) : ''}. ${cite(cc.kua.source)}</p>
         <div class="work">${cc.kua.steps.map((s) => esc(s.label) + ': ' + esc(s.value)).join('\n')}</div>
         ${cc.kua.substitution ? `<p class="note">${tag('TRADITION')} ${esc(cc.kua.substitution)}</p>` : ''}`
      : `<p class="note">${tag('FACT')} ${esc(cc.kua.reason)}</p>`) : ''}
    ${cc.hourBranch ? (cc.hourBranch.computed
      ? `<p>Ba Zi hour branch: <strong>${esc(cc.hourBranch.branch)} — ${esc(cc.hourBranch.animal)}</strong> (${esc(cc.hourBranch.window)}), from ${esc(cc.hourBranch.clockTime)}${cc.hourBranch.correctionMinutes ? ' corrected to ' + esc(cc.hourBranch.adjustedTime) : ''}. ${cite(cc.hourBranch.source)}</p>
         <p class="note">${tag('FACT')} ${esc(cc.hourBranch.correctionNote)}</p>
         <p class="note">${tag('FACT')} ${esc(cc.hourBranch.stemNote)}</p>`
      : `<p class="note">${tag('FACT')} ${esc(cc.hourBranch.reason)}</p>`) : ''}
    ${loShuBlock(cc.loShu)}`;

  const coords = p.coordinates || {};
  const coordLine = (coords.latitude !== null || coords.longitude !== null || coords.utcOffsetMinutes !== null)
    ? `<p class="hint">Birth coordinates:
        latitude ${coords.latitude === null ? '—' : esc(coords.latitude) + '°'} ·
        longitude ${coords.longitude === null ? '—' : esc(coords.longitude) + '°'} ·
        zone ${esc(p.timeZoneLabel || '—')} → UTC${esc(formatOffset(coords.utcOffsetMinutes))}</p>`
    : '';

  return `<div class="card">
    <h2>${esc(p.displayName)} <span class="hint">(person ${index + 1})</span></h2>
    <p>${Object.keys(p.verdicts).map((k) => esc(k) + ' ' + verdict(p.verdicts[k])).join(' &nbsp; ')}</p>
    ${coordLine}
    ${p.disclosures.map((x) => `<p class="note flag">${tag(x.tag)} ${esc(x.text)}</p>`).join('')}
    ${namePart}
    ${dobPart}
    ${vedicPart}
    ${natalBlock(p.natal)}
    ${pyPart}
    ${chPart}
    ${chinesePart}
  </div>`;
}

function renderPersonal(res) {
  const combinedRows = res.combined.rows.map((r) => `
    <tr>
      <th>${esc(r.system)}</th>
      <td class="c">${esc(r.scope)}</td>
      <td>
        favourable for: ${esc(r.favourable.join(', ') || '—')}<br>
        unfavourable for: ${esc(r.unfavourable.join(', ') || '—')}<br>
        mixed: ${esc(r.mixed.join(', ') || '—')} · unrated: ${esc(r.unrated.join(', ') || '—')}
        ${r.conflict ? `<p class="note contested">${tag('INTERPRETATION')} ${esc(r.conflictNote)}</p>` : ''}
      </td>
    </tr>`).join('');

  return `
    ${renderGeneric(res.business)}
    ${res.people.map(personBlock).join('')}
    <div class="card">
      <h2>All owners together</h2>
      <p class="hint">${esc(res.combinedNote)}</p>
      <div class="tablewrap"><table><thead><tr><th>System</th><th class="c">Favourable for</th><th>Breakdown</th></tr></thead><tbody>${combinedRows}</tbody></table></div>
      <p class="note">${tag(res.combined.tag)} ${esc(res.combined.note)}</p>
    </div>`;
}

/* --------------------------------------------------------------- bulk view */

/** Sort comparison rows. Input order is the default: nothing is implicitly ranked. */
function sortRows(rows, mode) {
  const copy = rows.slice();
  if (mode === 'favourable') {
    copy.sort((a, b) =>
      b.counts.favourable - a.counts.favourable ||
      a.counts.unfavourable - b.counts.unfavourable ||
      a.index - b.index);
  } else if (mode === 'composite') {
    copy.sort((a, b) => (b.composite ?? -1) - (a.composite ?? -1) || a.index - b.index);
  } else if (mode === 'name') {
    copy.sort((a, b) => a.analysed.localeCompare(b.analysed) || a.index - b.index);
  }
  return copy;
}

function compareCell(numbers, verdictKey) {
  return '<td class="c"><span class="num">' + esc(numbers) + '</span><br>' + verdict(verdictKey) + '</td>';
}

function compareTable(rows, opts = {}) {
  const ownerCols = Boolean(opts.owners && opts.owners.length);

  const head = '<tr>' +
    '<th>Name</th>' +
    '<th class="c">Chaldean<br><span class="hint">compound → digit</span></th>' +
    '<th class="c">Pythagorean<br><span class="hint">expression</span></th>' +
    '<th class="c">Vedic<br><span class="hint">Namank</span></th>' +
    '<th class="c">Chinese<br><span class="hint">81: Py / Ch</span></th>' +
    (ownerCols ? '<th class="c">Vedic, per owner</th>' : '') +
    '<th class="c">Systems rated</th>' +
    '<th class="c">Composite<br><span class="tag opinion">OPINION</span></th>' +
    '</tr>';

  const body = rows.map((r) => {
    const owners = ownerCols
      ? '<td class="c">' + esc(r.ownerScope) + '<br>' +
        r.perOwner.map((o) => '<span class="hint">' + esc(o.person) + '</span> ' + verdict(o.vedic)).join('<br>') +
        (r.ownerConflict ? '<br><span class="tag opinion">conflict</span>' : '') +
        '</td>'
      : '';

    return '<tr>' +
      '<td class="rowname">' + esc(r.analysed) +
        (r.suffixesRemoved.length ? '<small>suffix removed: ' + esc(r.suffixesRemoved.join(', ')) + '</small>' : '') +
        (r.analysed !== r.input ? '<small>typed: ' + esc(r.input) + '</small>' : '') +
      '</td>' +
      compareCell(r.chaldean.compound + ' → ' + r.chaldean.reduced, r.chaldean.verdict) +
      compareCell(r.pythagorean.expression, r.pythagorean.verdict) +
      compareCell(r.vedic.namank + (r.vedic.planet ? ' · ' + r.vedic.planet : ''), r.vedic.verdict) +
      compareCell(r.chinese.pythagoreanMethod + ' / ' + r.chinese.chaldeanMethod, r.chinese.verdict) +
      owners +
      '<td class="c num">' + r.ratedSystems + ' of 4</td>' +
      '<td class="c num">' + (r.composite === null ? '—' : r.composite) + '</td>' +
      '</tr>';
  }).join('');

  return '<div class="tablewrap"><table class="compare"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
}

function nameDetail(res, row, innerHtml) {
  return '<details class="namedetail"><summary>' +
    '<strong>' + esc(row.analysed) + '</strong>' +
    verdict(row.chaldean.verdict === 'unrated' ? 'unrated' : row.chaldean.verdict) +
    '<span class="hint">' + esc(row.summary) + '</span>' +
    '</summary><div class="inner">' + innerHtml + '</div></details>';
}

function bulkNotes(list) {
  if (!list || !list.length) return '';
  return list.map((n) => '<p class="note ' + (TAG_CLASS(n.tag) === 'opinion' ? 'contested' : '') + '">' +
    tag(n.tag) + ' ' + esc(n.text) + '</p>').join('');
}

let CSV_STATE = { rows: [], owners: [], filename: 'numerology-comparison.csv' };

function toCsv(rows, owners) {
  const header = ['#', 'Name as typed', 'Name analysed', 'Suffix removed',
    'Chaldean compound', 'Chaldean digit', 'Chaldean verdict', 'Chaldean compound title',
    'Pythagorean expression', 'Pythagorean soul urge', 'Pythagorean personality', 'Pythagorean verdict',
    'Vedic namank', 'Vedic ruling planet', 'Vedic verdict',
    'Chinese 81 (Pythagorean-sum)', 'Chinese 81 (Chaldean-sum)', 'Chinese rating (Py)', 'Chinese rating (Ch)', 'Chinese methods agree', 'Chinese verdict',
    'Systems rated (of 4)', 'Composite (OPINION)', 'Summary'];

  if (owners && owners.length) {
    header.push('Vedic favourable for', 'Vedic unfavourable for', 'Owner conflict');
  }

  const cell = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };

  const lines = [header.map(cell).join(',')];
  for (const r of rows) {
    const line = [
      r.index + 1, r.input, r.analysed, r.suffixesRemoved.join(' | '),
      r.chaldean.compound, r.chaldean.reduced, r.chaldean.verdict, r.chaldean.title || '',
      r.pythagorean.expression, r.pythagorean.soulUrge, r.pythagorean.personality, r.pythagorean.verdict,
      r.vedic.namank, r.vedic.planet || '', r.vedic.verdict,
      r.chinese.pythagoreanMethod, r.chinese.chaldeanMethod, r.chinese.ratingPythagorean || '',
      r.chinese.ratingChaldean || '', r.chinese.methodsAgree ? 'yes' : 'no', r.chinese.verdict,
      r.ratedSystems, r.composite === null ? '' : r.composite, r.summary
    ];
    if (owners && owners.length) {
      line.push((r.vedicFavourableFor || []).join(' | '), (r.vedicUnfavourableFor || []).join(' | '),
        r.ownerConflict ? 'yes' : 'no');
    }
    lines.push(line.map(cell).join(','));
  }
  return lines.join('\r\n');
}

function downloadCsv() {
  const csv = toCsv(CSV_STATE.rows, CSV_STATE.owners);
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = CSV_STATE.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Wire the sort control and CSV button of a freshly rendered bulk block. */
function wireBulkControls(container, rows, renderTable, owners) {
  const sel = $('[data-sort]', container);
  const host = $('[data-comparehost]', container);
  if (sel && host) {
    sel.onchange = () => { host.innerHTML = renderTable(sortRows(rows, sel.value)); };
  }
  const btn = $('[data-csv]', container);
  if (btn) {
    CSV_STATE = { rows, owners: owners || [], filename: CSV_STATE.filename };
    btn.onclick = downloadCsv;
  }
}

function renderGenericBulk(bulk, parse) {
  const html = `
  <div class="card">
    <h2>${bulk.count} names compared</h2>
    ${bulkNotes(parse.notes)}
    <div class="bulkbar">
      <label>Sort:
        <select data-sort>
          <option value="input">as entered</option>
          <option value="name">by name</option>
          <option value="favourable">most favourable systems first</option>
          <option value="composite">by composite (an OPINION)</option>
        </select>
      </label>
      <div class="spacer"></div>
      <button class="btn small" type="button" data-csv>Download CSV</button>
    </div>
    <div data-comparehost>${compareTable(bulk.rows)}</div>
    ${bulkNotes(bulk.columnNotes)}
    <div class="subhead">Across all ${bulk.count} names ${tag('FACT')}</div>
    <p class="hint">System verdicts issued in total — favourable ${bulk.totals.favourable} ·
      mixed ${bulk.totals.mixed} · neutral ${bulk.totals.neutral} ·
      unfavourable ${bulk.totals.unfavourable} · unrated ${bulk.totals.unrated}
      (out of ${bulk.count * 4} name-system pairs).</p>
  </div>

  <div class="card">
    <h2>Full working for each name</h2>
    <p class="hint">Every name below carries the same complete report a single-name check produces.</p>
    ${bulk.results.map((res, i) => nameDetail(res, bulk.rows[i], renderGeneric(res))).join('')}
  </div>`;
  return html;
}

function renderPersonalBulk(bulk, parse) {
  return `
  <div class="card">
    <h2>${bulk.count} names compared against ${bulk.people.length} owner${bulk.people.length === 1 ? '' : 's'}</h2>
    <p class="hint">Owners: ${esc(bulk.people.join(', '))}</p>
    ${bulkNotes(parse.notes)}
    <div class="bulkbar">
      <label>Sort:
        <select data-sort>
          <option value="input">as entered</option>
          <option value="name">by name</option>
          <option value="favourable">most favourable systems first</option>
          <option value="composite">by composite (an OPINION)</option>
        </select>
      </label>
      <div class="spacer"></div>
      <button class="btn small" type="button" data-csv>Download CSV</button>
    </div>
    <div data-comparehost>${compareTable(bulk.rows, { owners: bulk.people })}</div>
    ${bulkNotes(bulk.columnNotes)}
    ${bulk.rows.filter((r) => r.ownerConflict).map((r) =>
      `<p class="note contested">${tag('INTERPRETATION')} <strong>${esc(r.analysed)}:</strong> ${esc(r.ownerConflictNote)}</p>`).join('')}
  </div>

  <div class="card">
    <h2>Full working for each name</h2>
    <p class="hint">Each name below carries its own complete per-owner report.</p>
    ${bulk.results.map((res, i) => nameDetail(res.business, bulk.rows[i], renderPersonal(res))).join('')}
  </div>`;
}

/* ------------------------------------------------------------------ wiring */

function readPeople() {
  return $$('[data-person]').map((el, i) => {
    const get = (f) => {
      const node = $('[data-f="' + f + '"]', el);
      if (!node) return '';
      return node.type === 'checkbox' ? node.checked : node.value;
    };
    const dobRaw = get('dob');
    let dob = null;
    if (dobRaw) {
      const [y, m, d] = dobRaw.split('-').map(Number);
      if (y && m && d) dob = { year: y, month: m, day: d };
    }
    const num = (f) => {
      const raw = get(f);
      if (raw === '' || raw === null || raw === undefined) return undefined;
      const n = Number(raw);
      return Number.isFinite(n) ? n : undefined;
    };

    // The zone is resolved to an offset HERE, at the impure boundary. The engine
    // only ever receives the number.
    const zone = get('timeZone') || DEFAULT_ZONE;
    const resolved = resolveOffsetMinutes(zone, dob, get('time'));

    return {
      id: 'p' + (i + 1),
      name: get('name'),
      dob,
      time: get('time'),
      gender: get('gender') || null,
      includeName: Boolean(get('includeName')),
      latitude: num('latitude'),
      longitude: num('longitude'),
      timeZone: zone,
      timeZoneLabel: resolved.ok ? resolved.label : zone,
      utcOffsetMinutes: resolved.ok ? resolved.minutes : undefined
    };
  });
}

/** Fill a person card's zone dropdown and keep its resolved-offset readout live. */
function wirePersonZone(card) {
  const select = $('[data-tzselect]', card);
  if (!select || select.options.length) return;

  const zones = listZones();
  const frag = document.createDocumentFragment();

  const mkOption = (z) => {
    const opt = document.createElement('option');
    opt.value = z;
    opt.textContent = z.replace(/_/g, ' ');
    return opt;
  };

  // A short "common" group first, then everything the runtime knows.
  const common = COMMON_ZONES.map((z) => findZone(z, zones)).filter(Boolean);
  if (common.length) {
    const group = document.createElement('optgroup');
    group.label = 'Common';
    for (const z of common) group.appendChild(mkOption(z));
    frag.appendChild(group);
  }
  const all = document.createElement('optgroup');
  all.label = 'All time zones';
  for (const z of zones) all.appendChild(mkOption(z));
  frag.appendChild(all);

  select.appendChild(frag);
  select.value = defaultZone(zones);

  const readout = $('[data-tzresolved] .work', card);
  const update = () => {
    const dobRaw = $('[data-f="dob"]', card).value;
    const time = $('[data-f="time"]', card).value;
    if (!dobRaw) { readout.textContent = 'enter a date to resolve'; return; }
    const [y, m, d] = dobRaw.split('-').map(Number);
    const r = resolveOffsetMinutes(select.value, { year: y, month: m, day: d }, time || '12:00');
    readout.textContent = r.ok
      ? 'UTC' + r.offsetText + '  (' + r.minutes + ' min)  ' + r.label
      : 'not resolved — ' + r.reason;
  };

  select.addEventListener('change', update);
  $('[data-f="dob"]', card).addEventListener('change', update);
  $('[data-f="time"]', card).addEventListener('change', update);
  update();
}

function addPerson() {
  const tpl = $('#personTpl');
  const node = tpl.content.cloneNode(true);
  $('#peopleList').appendChild(node);
  const cards = $$('[data-person]');
  wirePersonZone(cards[cards.length - 1]);
  renumberPeople();
}

function renumberPeople() {
  const cards = $$('[data-person]');
  cards.forEach((el, i) => {
    $('[data-index]', el).textContent = String(i + 1);
    const btn = $('[data-remove]', el);
    btn.disabled = cards.length === 1;
    btn.onclick = () => { el.remove(); renumberPeople(); };
  });
}

function showTab(which) {
  const genericOn = which === 'generic';
  $('#tabBtnGeneric').setAttribute('aria-selected', String(genericOn));
  $('#tabBtnPersonal').setAttribute('aria-selected', String(!genericOn));
  $('#tabGeneric').hidden = !genericOn;
  $('#tabPersonal').hidden = genericOn;
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  $('#themeToggle').textContent = theme === 'dark' ? 'Light' : 'Dark';
  try { localStorage.setItem('numerology-theme', theme); } catch (_) { /* storage may be blocked */ }
}

async function main() {
  try {
    KB = await loadKb();
  } catch (err) {
    document.querySelector('main').insertAdjacentHTML('afterbegin',
      '<div class="card"><p class="err">The knowledge base could not be loaded, so nothing can be calculated. ' +
      esc(err.message) + '</p><p class="hint">If you opened this file directly from disk, serve the folder over HTTP instead ' +
      '(for example <code>npx serve .</code>) — browsers block same-folder fetches on the file: protocol.</p></div>');
    return;
  }

  renderMatrix();
  renderSources();

  let stored = null;
  try { stored = localStorage.getItem('numerology-theme'); } catch (_) { /* ignore */ }
  applyTheme(stored || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  $('#themeToggle').onclick = () =>
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');

  $('#tabBtnGeneric').onclick = () => showTab('generic');
  $('#tabBtnPersonal').onclick = () => showTab('personal');

  addPerson();
  $('#addPerson').onclick = addPerson;

  wireCounter('#genericName', '#genericCount');
  wireCounter('#personalName', '#personalCount');

  $('#genericForm').onsubmit = (e) => {
    e.preventDefault();
    const parse = parseNameList($('#genericName').value, { limit: BULK_LIMIT });
    if (!parse.names.length) return;
    const options = {
      includeLegalSuffix: $('#genericSuffix').checked,
      stripDescriptors: $('#genericDescriptors').checked,
      yRule: $('#genericY').value
    };
    const host = $('#genericResult');

    if (parse.names.length === 1) {
      host.innerHTML = bulkNotes(parse.notes) + renderGeneric(analyzeName(parse.names[0], KB, options));
    } else {
      const bulk = analyzeNames(parse.names, KB, options);
      CSV_STATE.filename = 'numerology-names-' + bulk.count + '.csv';
      host.innerHTML = renderGenericBulk(bulk, parse);
      wireBulkControls(host, bulk.rows, (rows) => compareTable(rows), []);
    }
    host.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  $('#personalForm').onsubmit = (e) => {
    e.preventDefault();
    const parse = parseNameList($('#personalName').value, { limit: BULK_LIMIT });
    if (!parse.names.length) return;
    const people = readPeople();
    const options = {
      includeLegalSuffix: $('#personalSuffix').checked,
      stripDescriptors: $('#personalDescriptors').checked
    };
    const host = $('#personalResult');

    if (parse.names.length === 1) {
      host.innerHTML = bulkNotes(parse.notes) +
        renderPersonal(analyzePersonalised(parse.names[0], people, KB, options));
    } else {
      const bulk = analyzePersonalisedNames(parse.names, people, KB, options);
      CSV_STATE.filename = 'numerology-names-owners-' + bulk.count + '.csv';
      host.innerHTML = renderPersonalBulk(bulk, parse);
      wireBulkControls(host, bulk.rows, (rows) => compareTable(rows, { owners: bulk.people }), bulk.people);
    }
    host.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
}

/** Live "n names" hint under a bulk textarea. Counting only — no analysis. */
function wireCounter(textareaSel, labelSel) {
  const ta = $(textareaSel);
  const label = $(labelSel);
  if (!ta || !label) return;
  const update = () => {
    const parse = parseNameList(ta.value, { limit: BULK_LIMIT });
    const bits = [parse.names.length + (parse.names.length === 1 ? ' name' : ' names')];
    if (parse.duplicates) bits.push(parse.duplicates + ' duplicate(s) will be dropped');
    if (parse.truncated) bits.push('over the ' + BULK_LIMIT + '-name limit — ' + parse.droppedForLimit + ' will not be analysed');
    label.textContent = bits.join(' · ');
  };
  ta.addEventListener('input', update);
  update();
}

main();

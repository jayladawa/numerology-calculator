/**
 * ui/app.js
 *
 * Presentation only. This file performs NO arithmetic and looks up NO meanings
 * of its own: it calls the engine and formats what comes back. Every number on
 * screen arrived in an engine result object; every meaning arrived with its own
 * source key attached.
 */

import { loadKb } from './kb.js';
import { analyzeName, analyzePersonalised } from '../engine/analyze.js';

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
    '<p class="note notused">' + tag('FACT') + ' ' + esc(m.time_place_disclosure) + '</p>';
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
  return section('Vedic (Ank Jyotish)', v.reduced, 'unrated', `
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

    <div class="subhead">Description ${tag('INTERPRETATION')}</div>
    <p>${verdict('unrated')} ${esc(sys.meaning.text)} ${cite(sys.meaning.source)}</p>
    <p class="note">${tag('FACT')} Ank Jyotish rates a name <em>against a particular person</em>, using the planetary friendship matrix. With no owner supplied there is nothing to rate it against, so this system is unrated here. Use the Personalised tab for a Vedic verdict.</p>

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

  return `<div class="card">
    <h2>${esc(p.displayName)} <span class="hint">(person ${index + 1})</span></h2>
    <p>${Object.keys(p.verdicts).map((k) => esc(k) + ' ' + verdict(p.verdicts[k])).join(' &nbsp; ')}</p>
    ${p.disclosures.map((x) => `<p class="note flag">${tag(x.tag)} ${esc(x.text)}</p>`).join('')}
    ${namePart}
    ${dobPart}
    ${vedicPart}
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
    const lon = get('longitude');
    const utc = get('utcOffsetMinutes');
    return {
      id: 'p' + (i + 1),
      name: get('name'),
      dob,
      time: get('time'),
      place: get('place'),
      gender: get('gender') || null,
      includeName: Boolean(get('includeName')),
      longitude: lon === '' ? undefined : Number(lon),
      utcOffsetMinutes: utc === '' ? undefined : Number(utc)
    };
  });
}

function addPerson() {
  const tpl = $('#personTpl');
  const node = tpl.content.cloneNode(true);
  $('#peopleList').appendChild(node);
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

  $('#genericForm').onsubmit = (e) => {
    e.preventDefault();
    const name = $('#genericName').value.trim();
    if (!name) return;
    const res = analyzeName(name, KB, {
      includeLegalSuffix: $('#genericSuffix').checked,
      yRule: $('#genericY').value
    });
    $('#genericResult').innerHTML = renderGeneric(res);
    $('#genericResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  $('#personalForm').onsubmit = (e) => {
    e.preventDefault();
    const name = $('#personalName').value.trim();
    if (!name) return;
    const people = readPeople();
    const res = analyzePersonalised(name, people, KB, {
      includeLegalSuffix: $('#personalSuffix').checked
    });
    $('#personalResult').innerHTML = renderPersonal(res);
    $('#personalResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
}

main();

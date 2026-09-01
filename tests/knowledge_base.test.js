/**
 * tests/knowledge_base.test.js
 *
 * Knowledge-base integrity. These are the anti-hallucination guarantees:
 * every meaning record must carry a source that resolves, and every number a
 * system can produce must either have an entry or be explicitly unrated.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';

import { loadKb, KB_DIR } from './load-kb.js';
import { KB_FILES, SOURCE_REQUIRED } from '../engine/kb-manifest.js';
import { compoundMeaning, singleDigitMeaning } from '../engine/chaldean.js';
import { pythagoreanMeaning } from '../engine/pythagorean.js';
import { vedicMeaning } from '../engine/vedic.js';
import { chart81Entry } from '../engine/chinese.js';

const kb = loadKb();
const sourceKeys = new Set(Object.keys(kb.sources).filter((k) => k !== '_meta'));

/** Walk every leaf object that looks like a record (has a `source` key anywhere below). */
function collectRecords(node, path, out) {
  if (node === null || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    node.forEach((v, i) => collectRecords(v, path + '[' + i + ']', out));
    return;
  }
  if (Object.prototype.hasOwnProperty.call(node, 'source')) {
    out.push({ path, source: node.source, record: node });
  }
  for (const key of Object.keys(node)) {
    collectRecords(node[key], path + '.' + key, out);
  }
}

/**
 * A record may carry `source: null` ONLY if it also says, in the data, that it
 * is deliberately unrated. Silence has to be declared, not merely left blank.
 */
function declaresItsOwnSilence(record) {
  if (!record) return false;
  return record.classification === 'unrated' ||
    record.classification === 'silent' ||
    Boolean(record.unratedReason);
}

test('the manifest matches the files on disk exactly', () => {
  const onDisk = readdirSync(KB_DIR).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();
  assert.deepEqual(onDisk, [...KB_FILES].sort());
});

test('every knowledge-base file parses', () => {
  for (const name of KB_FILES) {
    assert.ok(kb[name], 'failed to load ' + name);
    assert.equal(typeof kb[name], 'object');
  }
});

test('every `source` value in the knowledge base resolves to sources.json', () => {
  const bad = [];
  for (const name of KB_FILES) {
    if (name === 'sources') continue;
    const found = [];
    collectRecords(kb[name], name, found);
    for (const rec of found) {
      if (rec.source === null || rec.source === undefined) continue;
      const keys = Array.isArray(rec.source) ? rec.source : [rec.source];
      for (const k of keys) {
        if (!sourceKeys.has(k)) bad.push(rec.path + ' -> ' + k);
      }
    }
  }
  assert.deepEqual(bad, [], 'unresolved source keys: ' + bad.join(', '));
});

test('every citation in sources.json is attributable', () => {
  for (const key of sourceKeys) {
    const s = kb.sources[key];
    const hasAttribution = Boolean(s.author || s.title);
    assert.ok(hasAttribution, key + ' has neither an author nor a title');
    // A source is either a printed work (author + title) or a fetched page (title + url).
    if (!s.author) assert.ok(s.url || s.verified_against, key + ' has no url and no printed attribution');
  }
});

test('every meaning record in the source-required files carries a non-empty source', () => {
  for (const name of SOURCE_REQUIRED) {
    const found = [];
    collectRecords(kb[name], name, found);
    assert.ok(found.length > 0, name + ' produced no source-bearing records');
    for (const rec of found) {
      assert.notEqual(rec.source, '', 'empty-string source at ' + rec.path);
      assert.notEqual(rec.source, undefined, 'missing source at ' + rec.path);
      if (rec.source === null) {
        assert.ok(declaresItsOwnSilence(rec.record),
          'null source at ' + rec.path + ' without an unrated classification or a stated reason. ' +
          'A gap has to declare itself, not just be left blank.');
      }
    }
  }
});

test('every Chaldean compound 10-52 has an entry, and outside that range the lookup refuses', () => {
  for (let n = 10; n <= 52; n++) {
    const m = compoundMeaning(n, kb.chaldean_compound_meanings);
    assert.equal(m.found, true, 'missing compound meaning for ' + n);
    assert.ok(m.text && m.text.length > 0);
    assert.ok(m.source);
    assert.ok(['favourable', 'neutral', 'mixed', 'unfavourable'].includes(m.classification));
  }
  for (const n of [1, 9, 53, 77, 130]) {
    const m = compoundMeaning(n, kb.chaldean_compound_meanings);
    assert.equal(m.found, false);
    assert.equal(m.text, 'no sourced interpretation available');
  }
});

test('every same_as target exists', () => {
  const nums = kb.chaldean_compound_meanings.numbers;
  for (const key of Object.keys(nums)) {
    const rec = nums[key];
    if (rec.same_as != null) {
      assert.ok(nums[String(rec.same_as)], key + ' points at missing target ' + rec.same_as);
    }
  }
});

test('every single digit a system can produce has a meaning or is explicitly unrated', () => {
  for (let d = 1; d <= 9; d++) {
    const c = singleDigitMeaning(d, kb.number_meanings);
    assert.equal(c.found, true, 'no Chaldean single-digit record for ' + d);
    assert.equal(c.classification, 'unrated');
    assert.ok(c.source);

    const p = pythagoreanMeaning(d, kb.number_meanings);
    assert.equal(p.found, true, 'no Pythagorean record for ' + d);
    assert.ok(p.source);

    const v = vedicMeaning(d, kb.number_meanings);
    assert.equal(v.found, true, 'no Vedic record for ' + d);
    assert.ok(v.source);
  }
  for (const m of [11, 22, 33]) {
    const p = pythagoreanMeaning(m, kb.number_meanings);
    assert.equal(p.found, true, 'no Pythagorean record for master ' + m);
    assert.ok(p.source);
  }
});

test('every 81-chart number resolves and no description exists without a source', () => {
  for (let n = 1; n <= 81; n++) {
    const e = chart81Entry(n, kb.chinese_81_numbers);
    assert.equal(e.found, true, 'missing 81-chart entry for ' + n);
    assert.ok(e.rating);
    assert.ok(e.source);
    if (e.hasDescription) assert.ok(e.descriptionSource, 'description without source at ' + n);
    else assert.equal(e.description, 'no sourced interpretation available');
  }
});

test('every digit 0-9 has both a Mandarin and a Cantonese record', () => {
  for (let d = 0; d <= 9; d++) {
    const rec = kb.chinese_digit_homophones.digits[String(d)];
    assert.ok(rec, 'missing homophone record for ' + d);
    assert.ok(rec.mandarin, 'missing Mandarin reading for ' + d);
    assert.ok(rec.cantonese, 'missing Cantonese reading for ' + d);
    assert.ok(rec.mandarin.source && rec.cantonese.source);
  }
});

test('the planetary rulership covers 1-9 in both attributions and flags the divergences', () => {
  for (let d = 1; d <= 9; d++) {
    assert.ok(kb.planetary_rulership.vedic[String(d)], 'no Vedic ruler for ' + d);
    assert.ok(kb.planetary_rulership.western_cheiro[String(d)], 'no Western ruler for ' + d);
  }
  const contested = kb.planetary_rulership.divergences.map((d) => d.number).sort();
  assert.deepEqual(contested, [4, 7]);
});

test('every planet named in the maitri table is a planet the table also has a row for', () => {
  const table = kb.planetary_relationships.naisargik_maitri;
  const rows = Object.keys(table).filter((k) => !k.startsWith('_'));
  for (const row of rows) {
    for (const bucket of ['friends', 'neutral', 'enemies']) {
      for (const p of table[row][bucket] || []) {
        assert.ok(rows.includes(p), row + '.' + bucket + ' names unknown planet ' + p);
      }
    }
  }
});

test('every planet in the Vedic rulership has a maitri row', () => {
  const table = kb.planetary_relationships.naisargik_maitri;
  for (let d = 1; d <= 9; d++) {
    const planet = kb.planetary_rulership.vedic[String(d)].planet;
    assert.ok(table[planet], 'no maitri row for ' + planet + ' (number ' + d + ')');
  }
});

test('the input-applicability matrix covers every system and every input', () => {
  const inputs = kb.input_applicability.inputs.map((i) => i.id);
  for (const sys of kb.input_applicability.systems) {
    const row = kb.input_applicability.matrix[sys.id];
    assert.ok(row, 'no matrix row for ' + sys.id);
    for (const inp of inputs) {
      assert.ok(row[inp], 'matrix ' + sys.id + ' is missing ' + inp);
      assert.ok(['core', 'yes', 'no', 'conditional', 'context'].includes(row[inp].used));
      assert.ok(row[inp].detail && row[inp].detail.length > 0);
    }
  }
  assert.match(kb.input_applicability.not_used_text, /\{input\}/);
});

test('the Lo Shu file describes all nine cells and the grid is a magic square', () => {
  for (let n = 1; n <= 9; n++) {
    const cell = kb.lo_shu.cells[String(n)];
    assert.ok(cell, 'no Lo Shu cell for ' + n);
    assert.ok(cell.theme && cell.missing_reading && cell.source);
  }
  const g = kb.lo_shu.grid;
  const k = kb.lo_shu.magic_constant;
  for (let i = 0; i < 3; i++) {
    assert.equal(g[i][0] + g[i][1] + g[i][2], k, 'row ' + i);
    assert.equal(g[0][i] + g[1][i] + g[2][i], k, 'column ' + i);
  }
  assert.equal(g[0][0] + g[1][1] + g[2][2], k);
  assert.equal(g[0][2] + g[1][1] + g[2][0], k);
});

/**
 * tests/bulk.test.js
 *
 * Bulk mode. The guarantee under test is that bulk is the SAME engine run many
 * times — a comparison row must never disagree with the full report it
 * summarises, and nothing may be silently dropped from a total.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { loadKb } from './load-kb.js';
import {
  parseNameList, analyzeName, analyzeNames,
  analyzePersonalised, analyzePersonalisedNames, comparisonRow, BULK_LIMIT
} from '../engine/analyze.js';

const kb = loadKb();

/* ============================================================ list parsing */

test('One name per line is the primary form', () => {
  const r = parseNameList('Origin Ventures\nRadian Labs\nNabhi Trading');
  assert.deepEqual(r.names, ['Origin Ventures', 'Radian Labs', 'Nabhi Trading']);
  assert.equal(r.blanks, 0);
  assert.equal(r.duplicates, 0);
});

test('Blank lines are dropped and counted, never silently', () => {
  const r = parseNameList('Origin\n\n  \nRadian\n');
  assert.deepEqual(r.names, ['Origin', 'Radian']);
  assert.equal(r.blanks, 3);
  assert.ok(r.notes.some((n) => /blank line/.test(n.text)));
});

test('Duplicates are removed case- and whitespace-insensitively, and disclosed', () => {
  const r = parseNameList('Origin Labs\norigin  labs\nORIGIN LABS\nRadian');
  assert.deepEqual(r.names, ['Origin Labs', 'Radian']);
  assert.equal(r.duplicates, 2);
  assert.ok(r.notes.some((n) => /duplicate/.test(n.text)));
});

test('Whitespace inside a kept name is collapsed but the name is otherwise as typed', () => {
  const r = parseNameList('  Origin   Ventures  Pvt Ltd  ');
  assert.deepEqual(r.names, ['Origin Ventures Pvt Ltd']);
});

test('A single pasted CSV row is split on its delimiters', () => {
  const r = parseNameList('Origin, Radian, Nabhi');
  assert.deepEqual(r.names, ['Origin', 'Radian', 'Nabhi']);
});

test('A comma inside a multi-line list is left alone — only newlines split it', () => {
  const r = parseNameList('Origin, Radian & Co\nNabhi Trading');
  assert.deepEqual(r.names, ['Origin, Radian & Co', 'Nabhi Trading']);
});

test('Semicolon-separated lines split even in a multi-line paste', () => {
  const r = parseNameList('Origin; Radian\nNabhi');
  assert.deepEqual(r.names, ['Origin', 'Radian', 'Nabhi']);
});

test('Over-long lists are cut at the limit and the cut is disclosed, not hidden', () => {
  const many = Array.from({ length: BULK_LIMIT + 7 }, (_, i) => 'Name' + i).join('\n');
  const r = parseNameList(many);
  assert.equal(r.names.length, BULK_LIMIT);
  assert.equal(r.truncated, true);
  assert.equal(r.droppedForLimit, 7);
  assert.ok(r.notes.some((n) => /were not analysed/.test(n.text)));
});

test('An empty paste yields no names and no crash', () => {
  const r = parseNameList('');
  assert.deepEqual(r.names, []);
  assert.equal(r.truncated, false);
});

/* ======================================================== generic bulk run */

test('A bulk row agrees exactly with the full single-name result it summarises', () => {
  const names = ['Origin Ventures Pvt Ltd', 'Radian Labs', 'Nabhi Trading Co'];
  const bulk = analyzeNames(names, kb, {});

  assert.equal(bulk.count, 3);
  assert.equal(bulk.rows.length, 3);

  names.forEach((name, i) => {
    const single = analyzeName(name, kb, {});
    const row = bulk.rows[i];
    assert.equal(row.chaldean.compound, single.systems.chaldean.calc.compound);
    assert.equal(row.chaldean.reduced, single.systems.chaldean.calc.reduced);
    assert.equal(row.pythagorean.expression, single.systems.pythagorean.calc.expressionNumber.display);
    assert.equal(row.vedic.namank, single.systems.vedic.calc.reduced);
    assert.equal(row.chinese.pythagoreanMethod, single.systems.chinese.calc.methods.pythagorean.value);
    assert.equal(row.chinese.chaldeanMethod, single.systems.chinese.calc.methods.chaldean.value);
    assert.equal(row.summary, single.summary);
    assert.equal(row.composite, single.composite.value);
    // and the full result is carried alongside the row, not thrown away
    assert.equal(JSON.stringify(bulk.results[i]), JSON.stringify(single));
  });
});

test('Bulk carries the same normalisation and options as a single run', () => {
  const withSuffix = analyzeNames(['Origin Ventures Pvt Ltd'], kb, { includeLegalSuffix: true });
  const without = analyzeNames(['Origin Ventures Pvt Ltd'], kb, { includeLegalSuffix: false });

  assert.equal(without.rows[0].analysed, 'Origin Ventures');
  assert.deepEqual(without.rows[0].suffixesRemoved, ['Pvt Ltd']);
  assert.equal(withSuffix.rows[0].analysed, 'Origin Ventures Pvt Ltd');
  assert.deepEqual(withSuffix.rows[0].suffixesRemoved, []);
  assert.notEqual(withSuffix.rows[0].chaldean.compound, without.rows[0].chaldean.compound);
});

test('Every row counts exactly four systems, and unrated ones stay unrated', () => {
  const bulk = analyzeNames(['Origin', 'Radian Labs'], kb, {});
  for (const row of bulk.rows) {
    const total = row.counts.favourable + row.counts.neutral + row.counts.mixed +
      row.counts.unfavourable + row.counts.unrated;
    assert.equal(total, 4);
    assert.equal(row.ratedSystems, 4 - row.counts.unrated);
    // Pythagorean issues no verdict on a bare name anywhere in this tool.
    assert.equal(row.pythagorean.verdict, 'unrated');
    // Vedic now carries a sourced commercial rating, so it must be a real value.
    assert.ok(['favourable', 'mixed', 'unfavourable', 'unrated'].includes(row.vedic.verdict));
  }
});

test('Bulk totals are the sum of the rows — nothing is dropped on the way up', () => {
  const bulk = analyzeNames(['Origin', 'Radian Labs', 'Nabhi', 'Datum'], kb, {});
  const summed = { favourable: 0, neutral: 0, mixed: 0, unfavourable: 0, unrated: 0 };
  for (const row of bulk.rows) {
    for (const key of Object.keys(summed)) summed[key] += row.counts[key];
  }
  assert.deepEqual(bulk.totals, summed);
  const grand = Object.values(bulk.totals).reduce((a, b) => a + b, 0);
  assert.equal(grand, bulk.count * 4);
});

test('A composite is never present in a row without its formula', () => {
  const bulk = analyzeNames(['Origin', 'Radian Labs'], kb, {});
  for (const row of bulk.rows) {
    if (row.composite !== null) assert.ok(row.compositeFormula, 'composite without a formula');
  }
});

test('Bulk mode is deterministic', () => {
  const names = ['Origin Ventures Pvt Ltd', 'Radian Labs'];
  const a = JSON.stringify(analyzeNames(names, kb, {}));
  const b = JSON.stringify(analyzeNames(names, kb, {}));
  assert.equal(a, b);
});

test('A name whose characters are all unmappable still produces a row and discloses the skip', () => {
  const bulk = analyzeNames(['漢字商号', 'Origin'], kb, {});
  assert.equal(bulk.rows.length, 2);
  assert.equal(bulk.rows[0].chaldean.compound, 0);
  assert.ok(bulk.rows[0].flagCodes.includes('UNMAPPABLE_SKIPPED'));
  assert.ok(bulk.rows[0].flagCodes.includes('NOTHING_TO_COUNT'));
  assert.equal(bulk.results[0].systems.chaldean.compoundMeaning.found, false);
});

/* =================================================== personalised bulk run */

const PEOPLE = [
  { id: 'p1', name: 'Asha Menon', dob: { year: 1990, month: 8, day: 15 }, gender: 'female', includeName: false },
  { id: 'p2', name: 'Ravi Kumar', dob: { year: 1985, month: 1, day: 8 }, gender: 'male', includeName: false }
];

test('Personalised bulk keeps each name independent and matches the single-name run', () => {
  const names = ['Origin', 'Radian Labs'];
  const bulk = analyzePersonalisedNames(names, PEOPLE, kb, {});

  assert.equal(bulk.count, 2);
  assert.deepEqual(bulk.people, ['Asha Menon', 'Ravi Kumar']);

  names.forEach((name, i) => {
    const single = analyzePersonalised(name, PEOPLE, kb, {});
    assert.equal(JSON.stringify(bulk.results[i]), JSON.stringify(single));
    assert.equal(bulk.rows[i].perOwner.length, 2);
    assert.equal(bulk.rows[i].perOwner[0].person, 'Asha Menon');
  });
});

test('A per-owner row reports each owner separately and states any conflict', () => {
  const bulk = analyzePersonalisedNames(['Origin', 'Radian Labs', 'Nabhi'], PEOPLE, kb, {});
  for (const row of bulk.rows) {
    const named = new Set(row.perOwner.map((o) => o.person));
    assert.equal(named.size, 2);
    // The favourable / unfavourable lists must partition into the owner set.
    for (const person of row.vedicFavourableFor) assert.ok(named.has(person));
    for (const person of row.vedicUnfavourableFor) assert.ok(named.has(person));
    assert.equal(
      row.ownerConflict,
      row.vedicFavourableFor.length > 0 && row.vedicUnfavourableFor.length > 0
    );
    if (row.ownerConflict) assert.match(row.ownerConflictNote, /stated, not resolved/);
  }
});

test('Personalised bulk with no people still runs and says no owners were entered', () => {
  const bulk = analyzePersonalisedNames(['Origin'], [], kb, {});
  assert.equal(bulk.rows[0].ownerScope, 'no owners entered');
  assert.deepEqual(bulk.rows[0].perOwner, []);
});

test('comparisonRow computes nothing of its own — it only reads the result object', () => {
  const res = analyzeName('Origin Ventures Pvt Ltd', kb, {});
  const row = comparisonRow(res, 0);
  assert.equal(row.input, 'Origin Ventures Pvt Ltd');
  assert.equal(row.analysed, res.normalization.analysedDisplay);
  assert.equal(row.chaldean.title, res.systems.chaldean.compoundMeaning.title);
  assert.equal(row.chaldean.sourced, res.systems.chaldean.compoundMeaning.found);
  assert.equal(row.vedic.planet, res.systems.vedic.ruler.planet);
  assert.equal(row.chinese.methodsAgree, res.systems.chinese.calc.agreement);
});

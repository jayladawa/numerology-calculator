# Multi-System Numerology Business-Name Analyzer

A deterministic calculator that evaluates a **business name** across four numerological
systems — **Chaldean, Pythagorean, Vedic (Ank Jyotish) and Chinese** — and shows every step
of every calculation alongside the source of every meaning.

**Live site:** https://jayladawa.github.io/numerology-calculator/

---

## The one rule this project is built around

> This tool is a deterministic calculator over a static, source-cited knowledge base.
> It is not a generative model that writes readings on the fly.

Concretely:

- Every **number** on screen is arithmetic on a fixed letter table, with the working shown.
- Every **meaning** on screen was looked up in `knowledge_base/*.json`, and carries the key of
  the source it came from.
- Where a value has no sourced interpretation, the tool prints **"no sourced interpretation
  available"** instead of inventing one. That happens often and on purpose — for example the
  81-number chart ships with a verified rating for all 81 entries but descriptive text for only
  two of them, and the tool refuses to write the other seventy-nine.
- Where published sources disagree, the tool says **contested** and shows every position with
  its own citation, rather than averaging them into a single answer.
- Nothing is generated at runtime. There are no LLM calls, no `Math.random`, no clock reads and
  no network requests once the page has loaded.

## What each system is actually rated on

The four systems do not all issue verdicts, and the tool does not pretend they do:

| System | Rated on | Verdict in tab 1? |
|---|---|---|
| Chaldean | Cheiro's compound-number chart (10–52) | **yes** |
| Pythagorean | — | **no**: this tradition describes an Expression number, it does not call a name good or bad |
| Vedic | the planetary friendship matrix, against a specific person | **no** in tab 1, **yes** in tab 2 |
| Chinese | the 81-number chart | **yes** |

Systems that issue no verdict are reported as `unrated` and are **excluded from the tally**,
never defaulted to neutral. This is the honest reading of the sources, and it is why a name can
come back "rated in 2 of 4 systems".

## The two tabs

**Tab 1 — Generic name check.** Paste the business name. No personal data is used or needed.
Returns the per-system standing of the name itself.

**Tab 2 — Personalised check.** One card per owner (name, date of birth, time, coordinates,
gender) plus the business name. Each card has an *"Include this person's name in the analysis"*
toggle, off by default. Returns each owner's result independently, then a combined tally that
states plainly when the name is favourable for one owner and unfavourable for another.

## Bulk mode

Both tabs accept **one name per line**. Paste a shortlist and you get a comparison table instead
of a single report — same engine, run once per name:

- Every cell is read straight out of that name's full result, so a row can never disagree with
  the detail panel beneath it. A test asserts exactly that.
- The full working for every name is still there, collapsed under the table.
- Sort by input order (the default — nothing is implicitly ranked), by name, by most favourable
  systems, or by the composite. Sorting by the composite sorts by an **opinion**, and the control
  says so.
- **Download CSV** exports every column, including the per-owner Vedic verdicts in Tab 2.
- Blank lines, duplicates (case- and whitespace-insensitive) and anything past the 250-name limit
  are dropped — and each is counted and disclosed, never silently absorbed into a total.

A single line behaves exactly as before, so nothing is lost by pasting one name.

## Which inputs each system actually uses

This matrix is displayed in the app, and it is enforced: where a system does not use an input,
that system's panel literally prints *"This system does not use date of birth"* rather than
silently ignoring what you typed.

| Input | Chaldean | Pythagorean | Vedic | Chinese |
|---|:-:|:-:|:-:|:-:|
| Business name | core | core | core (Namank) | core (81 chart) |
| Person's name *(toggle)* | yes | yes | yes | context |
| Date of birth | **not used** | Life Path only | Mulank + Bhagyank | zodiac / Kua / Lo Shu |
| Time of birth | **not used** | **not used** | **not used** | only for the Ba Zi hour branch |
| Latitude | **not used** | **not used** | **not used** | **not used** |
| Longitude | **not used** | **not used** | **not used** | only for true-solar-time correction |

Three deliberate honesty notes on those rows:

- **Birth location is coordinates, not a place name.** The spec forbids runtime network calls, so
  the tool cannot geocode and does not pretend to.
- **Latitude is used by nothing.** It is accepted so a birth location can be recorded in full, but
  the mean-solar-time correction depends on longitude alone and this tool computes no chart that
  would need a latitude. Every report that receives one says so. There is a test asserting that two
  runs differing only in latitude produce identical numbers.
- **Only the hour *branch* is computed.** The hour *stem* needs a sexagenary day count this build
  does not carry, and the tool says so rather than guessing one. Longitude without a time of birth,
  or without a UTC offset, changes nothing — and each of those cases is disclosed too.

## Epistemic tags

Every output line carries one of four tags:

- **FACT** — deterministic arithmetic. Letter sums, reductions, Lo Shu placement.
- **TRADITION** — a mapping rule or rulership as defined by the cited system.
- **INTERPRETATION** — meaning text, favourable/unfavourable readings, compatibility conclusions.
- **OPINION** — the one heuristic composite this tool constructs, shown only together with its
  full weighting formula.

## Layout

```
knowledge_base/   source-cited JSON — the ONLY place meanings live
engine/           pure functions: zero I/O, zero randomness, fully unit-tested
ui/               reads engine output and renders it; performs no arithmetic
tests/            the spec test vectors, bulk-mode tests, knowledge-base integrity tests
tools/serve.js    a tiny dev server; not part of the published site
```

`engine/` never imports a knowledge-base file. The knowledge base is passed in as an argument,
which is what makes every engine function pure and testable in isolation.

## Running it

```bash
npm test               # 77 tests: arithmetic vectors, disclosures, bulk mode, KB integrity
node tools/serve.js    # then open http://localhost:8000
```

The site is plain static files — no build step, no bundler, no dependencies. Opening
`index.html` straight off disk will not work, because browsers block `fetch` on the `file:`
protocol; serve the folder over HTTP.

DM Sans is bundled locally in `ui/fonts/`. The page loads no CDN and no remote asset.

## Test coverage

The build is not complete until `npm test` passes. It asserts, among other things:

- the spec's Chaldean vectors (`ORIGIN` → 19 → 10 → 1, `RADIAN` → 14 → 5, `DATUM` → 19 → 1, `NABHI` → 14 → 5)
- the spec's Pythagorean vectors (`ORIGIN` → 45 → 9, `RADIAN` → 29 → **11/2**, master preserved)
- that masters are preserved in Pythagorean and **not** in Chaldean, on the same name
- the spec's Vedic vectors (15/08/1990 → Mulank 6, Bhagyank 33 → 6, master **not** preserved)
- a January birth rolling back to the previous Chinese solar year, and a 3–5 February birth
  being flagged boundary-uncertain rather than silently resolved
- that an unmappable character is skipped **and** disclosed, that diacritics are folded **and**
  disclosed, and that the legal-suffix toggle is disclosed either way
- that every meaning record carries a `source` that resolves against `sources.json`
- that every number each system can produce has an entry or is explicitly `unrated`
- that the engine is deterministic: identical input, byte-identical output
- that latitude changes nothing — two runs differing only in latitude are byte-identical apart
  from the disclosure that says so
- that a bulk comparison row matches the full single-name result it summarises, cell for cell,
  and that bulk totals are the exact sum of the rows

## Sources

Full citations, with the URLs verified during the research phase, are in
`knowledge_base/sources.json` and are rendered at the bottom of the app. Principal sources:
Cheiro's *Book of Numbers* (Chaldean letter table and compound meanings); Juno Jordan and
Florence Campbell, with Decoz/Goodwin for the master-number rule (Pythagorean); Harish Johari and
Bhojraj Dwivedi (Vedic), with the naisargik planetary friendship table supplying the compatibility
matrix; the Kumazaki Kenou seimei-handan 81-number chart and Wikipedia's digit homophones for
Chinese; plus published Kua and Lo Shu method sources.

## Disclaimer

Numerology is a traditional interpretive system, not an empirically validated science. This tool
reports calculations and sourced traditional meanings; it does not assert factual predictions.

## Licence

MIT — see [LICENSE](LICENSE). The bundled DM Sans font is under the SIL Open Font License 1.1.

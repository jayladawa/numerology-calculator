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
| Vedic | the commercial rating of the name number, and the planetary friendship matrix against a specific person | **yes** (commercial rating); the person-specific test needs tab 2 |
| Chinese | the 81-number chart | **yes** |

Systems that issue no verdict are reported as `unrated` and are **excluded from the tally**,
never defaulted to neutral. This is the honest reading of the sources, and it is why a name can
come back "rated in 3 of 4 systems".

The Vedic reading has two layers, and the tool says which is which. The **commercial rating** of the
name number is published by practitioner sources and applies to a name on its own — the two sources
agree on 1, 5, 6 and 9, disagree outright on 4, rate 8 conditional, and are silent on 2, so 2 stays
unrated. The **stronger** test is whether the number is friendly to a specific owner's Mulank and
Bhagyank, which needs tab 2, and both sources say so themselves.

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

## What gets stripped from a name

Only **statutory company-form suffixes** come off by default — Pvt Ltd, LLP, Inc, GmbH, Co and the
like. Trade words such as Systems, Solutions, Group, Labs and Ventures are **part of the brand name
and are kept**: in "Radian Systems" the word Systems is what the business is called, and dropping it
silently changed every number. A toggle removes them for anyone who wants the bare first word, and
when it is on the removal is disclosed like any other change to your input.

A single line behaves exactly as before, so nothing is lost by pasting one name.

## Which inputs each system actually uses

This matrix is displayed in the app, and it is enforced: where a system does not use an input,
that system's panel literally prints *"This system does not use date of birth"* rather than
silently ignoring what you typed.

| Input | Chaldean | Pythagorean | Vedic | Chinese |
|---|:-:|:-:|:-:|:-:|
| Business name | core | core | core (Namank + namakarana) | core (81 chart) |
| Person's name *(toggle)* | yes | yes | yes | context |
| Date of birth | **not used** | Life Path only | Mulank + Bhagyank, chart epoch | zodiac / Kua / Lo Shu |
| Time of birth | **not used** | **not used** | natal layer only | only for the Ba Zi hour branch |
| Latitude | **not used** | **not used** | natal layer only (Lagna) | **not used** |
| Longitude | **not used** | **not used** | natal layer only (Lagna) | true-solar-time correction |

The Vedic column covers **two different disciplines**, and they consume different inputs:

- **Ank Jyotish** — Mulank, Bhagyank, Namank — is **date-only**. No time, no coordinates, exactly
  as the classical sources define it. This is unchanged and a test asserts that computing a chart
  does not alter a single numerology number.
- **The natal layer** is Jyotisha, and it genuinely needs time, latitude and longitude.

Two further notes:

- **Birth location is coordinates, not a place name.** No runtime network calls, so no geocoding.
- **Latitude is consumed by exactly one calculation in the whole tool**: the ascendant. When no
  chart can be computed, the report says the latitude changed nothing.
- **Only the Chinese hour *branch* is computed.** The hour *stem* needs a sexagenary day count
  this build does not carry, and the tool says so rather than guessing one.

## Time zone, not UTC offset

Birth time is entered as local clock time plus an **IANA time zone**, defaulting to `Asia/Kolkata`.
The zone is resolved to an offset **for the birth date**, so daylight saving and historical rules
are honoured rather than assumed away — `Europe/London` resolves to +01:00 for an August birth and
+00:00 for a January one. The resolved offset is shown in the form and echoed in the report, so the
value actually used is always visible.

That resolution happens in `ui/timezones.js`, deliberately **outside** `engine/`: consulting the
browser's time-zone database is a lookup against outside data and therefore not pure. The engine
only ever receives a number of minutes.

## The Vedic natal chart

Given a date, a time, a zone and coordinates, the tool computes a real sidereal chart — the
astronomy is calculated, not looked up, and there is no ephemeris file and no network call.

**What it computes**: the Moon, the Sun, the mean lunar nodes, and the ascendant (Lagna), each
placed in its rashi and nakshatra, using the Lahiri ayanamsa.

**What it does not compute, and says so**: the five star planets, houses, aspects, dashas and
yogas. Nothing on the page draws a conclusion from a body it did not calculate.

**What the chart is *for*** — this is the point of it. Namakarana practice assigns each of the 108
nakshatra padas a name-initial syllable, and the first syllable of a name is classically drawn from
the pada the Moon occupied at birth. That is a genuine, sourced test of a **name** against a
**person**, and it is the only one in this tool that is not numerology. The report shows the
prescribed syllable, the syllable the business name actually opens with, the mechanical rule used
to compare them, and the result: exact pada, same nakshatra, consonant-only, or no match. A name
that does not match is reported **neutral, never unfavourable** — the sources prescribe an
auspicious initial, they do not declare other initials unlucky.

The chart lords (Moon sign lord, Moon nakshatra lord, ascendant lord) are also compared with the
business Namank — through the **same** naisargik friendship matrix used everywhere else. No new
relationship data was introduced for the chart.

Accuracy is stated rather than implied. The Moon is verified against the worked example in Meeus
chapter 47 to within 0.002°; a pada is 3°20' wide, and when the Moon sits within 0.25° of a
boundary the tool flags it and names the neighbouring pada instead of asserting one side.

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
ui/timezones.js   the one impure boundary: IANA zone -> offset, kept out of engine/
ui/               reads engine output and renders it; performs no arithmetic
tests/            the spec test vectors, bulk-mode tests, knowledge-base integrity tests
tools/serve.js    a tiny dev server; not part of the published site
```

`engine/` never imports a knowledge-base file. The knowledge base is passed in as an argument,
which is what makes every engine function pure and testable in isolation.

## Running it

```bash
npm test               # 123 tests: arithmetic vectors, astronomy, disclosures, bulk, KB integrity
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
- that latitude moves the ascendant and **nothing else** — two runs differing only in latitude are
  byte-identical apart from the Lagna
- that a bulk comparison row matches the full single-name result it summarises, cell for cell,
  and that bulk totals are the exact sum of the rows
- Julian Day against three Meeus worked examples, the Moon against the Meeus chapter 47 example,
  and the Sun/Moon geometry against two documented eclipses (the total lunar eclipse of
  2000-01-21 and the total solar eclipse of 1999-08-11)
- that all 108 nakshatra padas are reachable and each carries a sourced syllable
- that computing a natal chart changes no numerology result anywhere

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

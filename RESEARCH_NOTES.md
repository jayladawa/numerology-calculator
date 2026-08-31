# Research notes

What was actually checked during the research phase, what was found, and — importantly — what
could **not** be sourced and was therefore left as `null` in the knowledge base rather than
written from memory.

Every URL below was fetched and read on 2026-08-30. The full citation list lives in
`knowledge_base/sources.json`; these notes record the *decisions* that came out of the research.

---

## Chaldean

**Letter table** — matches the canonical table in Cheiro's *Book of Numbers*: values 1–8 only,
9 never assigned to a letter. Frozen as a constant in `knowledge_base/chaldean_letters.json` and
asserted by a test.

**Compound meanings 10–52** — extracted from a transcription of the classical chapter
(bostjanlovrat.com), cross-checked against astroccult.net. All 43 entries are present.

Cheiro records that a number of these have "no potency of their own" and carry the meaning of an
earlier number. Those are stored as `same_as` links rather than duplicated text, and the
inheritance is shown in the UI (33→24, 34→25, 35→26, 36→27, 38→29, 39→30, 40→31, 41→32, 42→24,
44→26, 45→27, 46→37, 47→29, 48→30, 49→31, 50→32, 52→43).

**Decision — nothing above 52.** Cheiro's published list stops at 52 and this tool does not
extrapolate past it. Business names commonly total above 52 in Chaldean; when they do, the tool
prints "no sourced interpretation available" for the compound and reports only the reduced digit.
This is a frequent, deliberate gap.

## Pythagorean

**Letter table** — the standard A=1…I=9 sequence (Juno Jordan). Uncontested.

**Master numbers** — preserved at 11/22/33 and written `11/2`, `22/4`, `33/6`
(Decoz/Goodwin). Chaldean explicitly does *not* preserve them; a test asserts both behaviours on
the same name.

**Decision — the Y rule is exposed, not hidden.** The sourced rule is "Y is a vowel when it
supplies the vowel sound of its syllable", which is not decidable for an invented brand name
without a pronunciation dictionary. The tool implements a deterministic approximation — Y is a
vowel when no A/E/I/O/U stands immediately beside it — states that mechanical rule on screen,
tags it `INTERPRETATION (method-dependent)`, and lets the user switch to always-vowel or
always-consonant.

**Decision — Life Path is contested and both methods are shown.** The period-sum method (reduce
month, day and year separately, then sum) and the all-digits method can disagree, and they do
disagree for 15/08/1990 in an interesting way: 6 versus 33/6. Both are printed.

## Vedic / Ank Jyotish

**Planetary rulership** — the Indian convention (4 = Rahu, 7 = Ketu) is used for the
compatibility engine. Cheiro's Western attribution (4 = Uranus, 7 = Neptune) is recorded
alongside it and flagged as a genuine divergence at exactly those two numbers.

**Friend / neutral / enemy matrix — the main research decision of this build.** Three sources
were consulted:

1. `vedicmarga.com` — the complete naisargik (natural) planetary maitri table for all nine
   grahas including Rahu and Ketu.
2. `webastrologers.com` — a published *number* table. Incomplete: the neutral and enemy columns
   are blank for 6, 7, 8 and 9.
3. `numerologyinsightsblog.wordpress.com` — a second published number table. Incomplete for 5,
   and it disagrees with (2) in many cells.

The two number tables disagree with each other substantially, and each has holes. The planetary
table is complete and, crucially, states *why* each relation holds — which the build spec
requires. So the engine derives number relations from the planetary table, and stores the two
number tables as alternates. Every pair is checked against both alternates; disagreement is
surfaced as "contested" with all positions and their sources side by side. Where an alternate
table is silent on a cell, it is reported as silent, never as agreeing.

Two consequences worth naming:

- **The matrix is not symmetric.** The Moon has no enemies, yet Mercury counts the Moon an enemy.
  The tool reports both directions separately instead of averaging them.
- **The classical seven-planet rows omit Rahu and Ketu.** Where a row is silent, the engine reads
  the reciprocal row and marks the result `derived_reciprocal`, which is shown in the UI.
- **A number against itself** has no sourced verdict — the maitri table assigns no value to a
  planet paired with itself — so it is reported as "same ruler" and left `unrated`.

## Chinese

**Digit homophones** — taken from the Wikipedia article on Chinese numerology, corroborated by
studycli.org, with **Mandarin and Cantonese stored as separate records** because they genuinely
differ (most sharply at 4 and 5). The tool never merges them into one verdict.

**81-number chart** — the full 1–81 rating table was fetched from a seimei-handan reference chart
(rokuyo.org) in the Kumazaki Kenou (熊﨑健翁, 1918) lineage. All 81 ratings are verbatim from that
chart; none is inferred.

**Decision — 79 of the 81 descriptions are `null`.** No accessible source carried the complete
per-number descriptive text. Only 13 and 19 could be sourced. The other seventy-nine records have
`description: null` and the UI prints "no sourced interpretation available" for them while still
showing the verified rating. Writing plausible text for the rest would have been the single
easiest place in this build to hallucinate, which is exactly why it was not done.

**Contested rating at 19** — the seimei-handan chart rates it 凶 (inauspicious); the Chinese
81-numerology literature rates it 半凶 (half-ominous). Both are stored and shown.

**Decision — the romanised-name method is contested and both are computed.** The 81 chart is fed
by a *stroke count*; there is no canonical way to put a Latin-letter name on it. The tool computes
the total two ways — Pythagorean-sum (the closest ordinal analogue to a stroke count) and
Chaldean-sum (what practitioners already working in Chaldean tend to carry over) — shows both,
tags the whole output `INTERPRETATION (method-dependent)`, and carries both into the tally so a
disagreement surfaces as a *mixed* verdict rather than being resolved silently.

**Solar year boundary** — Li Chun, 4 February, with a birth before it rolling back to the previous
year. The true instant moves between 3 and 5 February; any birth on those three days is flagged
boundary-uncertain rather than silently resolved.

**Kua** — the published Eight Mansions formula including the pre-2000 / 2000-onward split, the
gender branch, and the no-Kua-5 substitution (male 5→2, female 5→8). Verified against known
values: 1990 male 1, 1990 female 8, 2000 male 9, 2000 female 6.

**Lo Shu** — 3×3 placement with zeros skipped. Missing-digit readings are sourced per cell. The
"arrows of strength/weakness" practice is described by the source but no per-line text could be
sourced, so the tool reports which lines are complete or empty as a FACT and prints "no sourced
interpretation available" for the reading.

---

## Deviations from the build spec, and why

Three, all disclosed in the app itself:

1. **Birth location is latitude and longitude, not a place name.** §7 asks for "text with
   geocode"; §10 forbids runtime network calls. Those conflict, and network silence won: the tool
   takes coordinates directly, so there is nothing to geocode. Of the two coordinates only
   **longitude** feeds a calculation — the mean-solar-time correction to the Ba Zi hour branch.
   **Latitude is used by nothing in this build**, and the applicability matrix marks it "not used"
   under all four systems rather than implying otherwise. A test asserts that two runs differing
   only in latitude produce byte-identical numbers.

2. **A gender field was added to the person card.** §3.4 requires the Kua number, and the
   published Kua formula branches on gender, which §7's card did not include. The field is
   optional; without it the tool prints that the Kua number was not computed rather than
   picking a branch.

3. **Only the Ba Zi hour *branch* is computed, not the full pillar.** The hour stem is derived
   from the day stem, which needs a sexagenary day count this build does not carry. The tool
   reports the branch and says plainly that the stem is not computed.

# BUILD SPEC / PROMPT — Multi-System Numerology Business-Name Analyzer

> **How to use this document:** Paste this entire file into Claude Code as the project
> specification. It is written as an instruction set. Follow every section. Where it says
> **RESEARCH**, you must actually search authoritative sources before writing code. Where it
> says **HARD-CODED / CANONICAL**, the values are fixed reference data — verify them once
> against sources, then treat them as immutable constants.

---

## 0. THE ONE RULE THAT OVERRIDES EVERYTHING

**This tool is a deterministic calculator with a static, source-cited knowledge base. It is NOT a generative model that writes readings on the fly.**

Every number the tool displays must come from arithmetic on hard-coded mapping tables. Every meaning/interpretation the tool displays must come from a pre-built, source-cited JSON knowledge base — never generated at runtime, never improvised, never "filled in" because a value is missing.

If a value cannot be computed or a meaning is not present in the sourced knowledge base, the tool must say so explicitly ("no sourced interpretation available") rather than invent one.

You (Claude Code) are forbidden from:
- Inventing letter values, planetary rulerships, lucky/unlucky classifications, or meanings.
- "Reducing" numbers using a rule from one system inside another system.
- Presenting an interpretation as empirical fact.
- Claiming an input (name / DOB / time / place) affects a calculation when that system does not actually use it.
- Producing a single black-box "score" whose formula is hidden.

---

## 1. OBJECTIVE

Build a web tool with **two tabs** that evaluates how a **business name** fares numerologically across **four systems**: **Chaldean, Pythagorean, Vedic (Ank Jyotish), and Chinese**.

- **Tab 1 — Generic Name Check:** one text input (business name). No personal data. Output = per-system standing of the name itself.
- **Tab 2 — Personalised Check:** one or more **people** (Name, DOB, Time, Place — with the ability to add more people) plus a **business name**. Output = how well the business name suits those specific owner(s), factoring in DOB/Time/Place and (optionally) each person's name. A per-person toggle **"Include this person's name in the analysis"** controls whether the person's name participates.

---

## 2. RESEARCH PHASE (do this BEFORE coding)

Search the web and consult the **authoritative primary sources** below. Extract the exact mapping tables, reduction rules, and meaning tables. Store everything you extract in a `knowledge_base/` folder as JSON, with a `source` field on every record (author, book/title, and the URL you verified it against). If two authoritative sources disagree, record both and mark the record `contested: true` with a note.

**Chaldean**
- Cheiro (Count Louis Hamon) — *Cheiro's Book of Numbers* (letter table + compound-number meanings 10–52+ are canonical here).
- Sepharial — *The Kabala of Numbers*.
- Harish Johari — *Numerology: With Tantra, Ayurveda, and Astrology* (bridges Chaldean/Vedic).

**Pythagorean (Western)**
- Juno Jordan — *Numerology: The Romance in Your Name*.
- Florence Campbell — *Your Days Are Numbered*.
- Hans Decoz / Matthew Goodwin — modern systematisations (Expression, Soul Urge, Personality, Life Path; master numbers 11/22/33).

**Vedic / Ank Jyotish (Indian)**
- Harish Johari (as above) — planetary rulership of 1–9.
- Bhojraj Dwivedi — *Practicals of Numerology*.
- Note the modern Chaldean-adoption debate (many Indian numerologists use the Chaldean letter table; some use variants). Record which table each source uses.

**Chinese**
- Digit homophony / auspiciousness (Cantonese & Mandarin differ — record both).
- Lo Shu (洛書) magic square.
- The **81-number auspiciousness system** (五格剖象 / Seimei-Handan lineage, Kumazaki Kenou 熊﨑健翁) — the 1–81 lucky/neutral/unlucky chart with descriptions.
- Kua/Gua number (Eight Mansions) and Chinese zodiac (year branch) — flag these as **Feng-Shui / astrology-adjacent**, not name numerology, and scope accordingly (see §5).

**Deliverable of this phase:** `knowledge_base/*.json` containing letter tables, reduction rules, planetary rulerships, number-meaning tables, compound-number meanings, and the 81-number chart — every record source-cited. The code reads from these files; it never hard-codes meanings inline.

---

## 3. THE FOUR SYSTEMS — CANONICAL SPECS

For each system, the letter tables below are **CANONICAL**. During the research phase, verify them against the sources; once verified, freeze them as constants. Do **not** silently "improve" them.

### 3.1 Chaldean

**Letter → value (1–8; 9 is never assigned to a letter):**

| Value | Letters |
|------:|---------|
| 1 | A, I, J, Q, Y |
| 2 | B, K, R |
| 3 | C, G, L, S |
| 4 | D, M, T |
| 5 | E, H, N, X |
| 6 | U, V, W |
| 7 | O, Z |
| 8 | F, P |

**Reduction rule:** Sum letter values → this is the **compound number** (report it verbatim, two-or-more digits). Then reduce to a **single digit** by summing digits repeatedly.
**Meaning layers:** report BOTH (a) the **compound-number meaning** (Cheiro's named meanings, e.g. 10, 11, 13, 14, 19, 23, …) and (b) the single-digit meaning. Chaldean does **not** use Pythagorean-style master numbers; do not preserve 11/22/33 here.

### 3.2 Pythagorean (Western)

**Letter → value (1–9 in sequence):**

| Value | Letters |
|------:|---------|
| 1 | A, J, S |
| 2 | B, K, T |
| 3 | C, L, U |
| 4 | D, M, V |
| 5 | E, N, W |
| 6 | F, O, X |
| 7 | G, P, Y |
| 8 | H, Q, Z |
| 9 | I, R |

**Numbers to compute for a name:**
- **Expression / Destiny** = all letters.
- **Soul Urge** = vowels only (define Y-as-vowel handling per source; expose the rule).
- **Personality** = consonants only.
**Reduction rule:** reduce to single digit **but preserve master numbers 11, 22, 33** (report as `11/2`, `22/4`, `33/6`).

### 3.3 Vedic / Ank Jyotish

**Letter table:** use the **Chaldean table (§3.1)** for the name-derived number (**Namank**) UNLESS a chosen authoritative source specifies otherwise — if so, record which and make it configurable. Document the choice on-screen.

**Numbers:**
- **Mulank (Psychic)** = day-of-birth reduced to a single digit. *(Requires DOB.)*
- **Bhagyank (Destiny)** = full DOB (D+M+Y all digits) reduced to a single digit. *(Requires DOB.)*
- **Namank (Name number)** = from the name via the letter table.

**Planetary rulership of 1–9 (CANONICAL, Cheiro/Indian convention):**

| Number | Planet |
|-------:|--------|
| 1 | Sun (Surya) |
| 2 | Moon (Chandra) |
| 3 | Jupiter (Guru) |
| 4 | Rahu |
| 5 | Mercury (Budha) |
| 6 | Venus (Shukra) |
| 7 | Ketu |
| 8 | Saturn (Shani) |
| 9 | Mars (Mangal) |

**Friend / Neutral / Enemy relationships** between numbers are derived from planetary friendships. **RESEARCH** and store the full friend/neutral/enemy matrix from an authoritative source (record the source; note that some sources differ — mark contested cells). Compatibility of a business Namank with an owner's Mulank/Bhagyank uses this matrix.

### 3.4 Chinese

Chinese numerology is fundamentally about **characters and digit-sounds**, not Latin letters. Be honest about this in the UI. Apply these components:

1. **Digit homophone auspiciousness** — for any final digits produced, report the traditional lucky/neutral/unlucky reading (e.g. 8 wealth-發, 6 smooth-流, 9 longevity-久, 4 death-死, etc.). **Record Mandarin and Cantonese readings separately** — they differ. Source-cite.
2. **81-number system** — map the name's total (see method below) onto the **1–81 chart** and report its lucky/neutral/unlucky rating and description. **Do not reduce** below the 81 range; the two-digit total maps directly.
3. **Lo Shu grid** — from digits available (name and/or DOB) build the 3×3 Lo Shu presence grid; report missing/repeated numbers per the sourced interpretation.
4. **Zodiac (year branch) & Kua number** — DOB-derived, **Feng-Shui/astrology-adjacent**. Include ONLY in Tab 2, in a clearly separated "context (not name numerology)" panel, and honour the **solar-new-year boundary** (a January birth belongs to the previous zodiac year). If you compute Ba Zi hour pillar, that is the ONE place **Time** is legitimately used — otherwise do not use Time. **Place** is used only for timezone / true-solar-time correction when Time is used; otherwise do not use Place.

**Name→number method for the 81 chart on a romanized name is contested.** RESEARCH the most defensible documented adaptation, implement it, expose the method to the user, and tag the whole Chinese-name-number output `INTERPRETATION (method-dependent)`. Never present it as settled.

---

## 4. INPUT NORMALISATION (applies to all systems)

- Uppercase; strip spaces and punctuation for letter summation, but **preserve the original for display**.
- **Legal suffixes** (Pvt Ltd, LLP, Inc, Ltd, Co…): default to analysing the **core brand name only**, with a toggle "include legal suffix". Show which was used.
- **Diacritics:** transliterate to base Latin letters (é→e) and flag that transliteration occurred.
- **Digits inside a name:** in Pythagorean/Chaldean, digits contribute their face value (document this); flag it.
- **Y as vowel/consonant:** expose the rule in the UI; default per the cited Pythagorean source.
- Any character not mappable in a system → **skip it and disclose the skip** (never guess a value).

---

## 5. INPUT-APPLICABILITY MATRIX (mandatory, must be shown in the UI)

The tool must display this matrix so users see exactly which inputs each system consumes. Never fake a use.

| Input | Chaldean | Pythagorean | Vedic (Ank Jyotish) | Chinese |
|-------|:---:|:---:|:---:|:---:|
| **Business name** | ✅ core | ✅ core | ✅ (Namank) | ✅ (81/homophone) |
| **Person's name** *(if toggle on)* | ✅ compatibility | ✅ compatibility | ✅ (Namank match) | ✅ (context) |
| **DOB** | ❌ not used | ✅ Life Path (compat.) | ✅ Mulank + Bhagyank | ✅ zodiac / Kua / Lo Shu |
| **Time of birth** | ❌ not used | ❌ not used | ❌ not used (classical) | ⚠️ only if Ba Zi hour pillar computed |
| **Place of birth** | ❌ not used | ❌ not used | ❌ not used (classical) | ⚠️ only for timezone/true-solar-time when Time is used |

Wherever a cell is ❌, the per-system result panel must literally print **"This system does not use [input]"** rather than silently ignoring it. This transparency is a core anti-hallucination feature, not optional polish.

---

## 6. TAB 1 — GENERIC NAME CHECK

**Input:** single text field, business name.
**Action:** on submit, run all four systems on the name.
**Output — per system, show:**
1. The **letter-by-letter breakdown** (letter → value), fully visible. *(Matches the "show all arithmetic" principle.)*
2. The **running sum**, the **compound number**, and the **reduced number(s)** with each reduction step shown.
3. The **traditional classification** of the resulting number(s) (favourable / neutral / unfavourable) **with the sourced meaning text and citation**.
4. For Chinese: the 81-chart rating + digit-homophone reading (Mandarin & Cantonese) + method disclosure.
5. **Epistemic tags** on every line (see §9).

**Aggregate verdict (transparent, not black-box):** a small summary that counts favourable/neutral/unfavourable across the four systems and states the tally in plain language (e.g. "Favourable in 3 of 4 systems; unfavourable in Chaldean compound 14 — see warning"). If you show any numeric composite score, its formula must be printed on screen and tagged `OPINION (heuristic aggregation)`.

---

## 7. TAB 2 — PERSONALISED CHECK

**People panel (repeatable):** an "Add person" control that appends a person card. Each card:
- Name (text)
- DOB (date)
- Time of birth (time; optional — if absent, disable the Chinese hour-pillar feature and say so)
- Place of birth (text with geocode; used only per §5)
- Toggle: **"Include this person's name in the analysis"** (default off).

**Business name:** single text field.

**Action on submit — for EACH person:**
- Compute the person's core numbers: Pythagorean **Life Path** (from DOB), Vedic **Mulank** and **Bhagyank** (from DOB), Chinese zodiac/Kua/Lo Shu (from DOB, honouring solar-year boundary).
- Compute the **business name's** numbers in every system (as in Tab 1).
- **Compatibility:** report the friend/neutral/enemy relationship between the business-name number and the person's core numbers, using the **sourced planetary-relationship matrix** (§3.3). Show the relationship AND why (which planets, per source).
- If the name toggle is **on**, also compute the person's **Namank** and include name↔name resonance per the sourced rules. If **off**, print "Person's name excluded by user choice" and use only DOB-derived numbers.

**Multiple people:** show each person's result independently, then a **combined panel** that lists, per system, whether the business name is favourable for *all*, *some*, or *none* of the owners (transparent tally — never an invented blended score). If owners' core numbers conflict (name is friendly to one, enemy to another), state the conflict explicitly.

**Honesty on Time/Place:** if Time/Place were entered but the active systems don't use them, print "Time and Place were provided but are not used by Chaldean/Pythagorean/Vedic core calculations; used only for [Chinese Ba Zi / timezone] where applicable." Do not imply they influenced results they didn't.

---

## 8. SCORING / "HOW GOOD IT FARES" — RULES TO PREVENT FALSE PRECISION

- Never output a lone opaque score. Every rating decomposes into: **computed number → sourced classification → citation**.
- Allowed aggregate outputs: (a) per-system favourable/neutral/unfavourable label, (b) a cross-system tally, (c) optionally a heuristic composite **only if** its weighting formula is fully printed and tagged `OPINION`.
- If a component has no sourced classification, it is reported as **"unrated (no sourced basis)"** and **excluded** from tallies — never defaulted to a guess.
- Contested classifications (from §2) are shown as "contested — Source A says X, Source B says Y."

---

## 9. EPISTEMIC TAGGING (mandatory on every output line)

Tag each piece of output with one of:
- **FACT** — deterministic arithmetic (letter sums, reductions, Lo Shu placement). Verifiable and non-negotiable.
- **TRADITION** — the mapping rules and planetary rulerships as defined by the cited system/source.
- **INTERPRETATION** — meaning text, favourable/unfavourable readings, compatibility conclusions.
- **OPINION** — any heuristic aggregation or composite score the tool constructs.

Include a persistent, non-dismissive footer: *"Numerology is a traditional interpretive system, not an empirically validated science. This tool reports calculations and sourced traditional meanings; it does not assert factual predictions."* State it once, plainly; do not repeat it as nagging.

---

## 10. ARCHITECTURE

Separate the layers so the calculator can be tested in isolation from the UI and the meanings.

```
/knowledge_base/            # source-cited JSON, the ONLY place meanings live
    chaldean_letters.json
    chaldean_compound_meanings.json
    pythagorean_letters.json
    number_meanings.json
    planetary_rulership.json
    planetary_relationships.json      # friend/neutral/enemy, with contested flags
    chinese_digit_homophones.json     # mandarin + cantonese
    chinese_81_numbers.json
    lo_shu.json
    sources.json                      # master citation list
/engine/                    # PURE functions, zero I/O, zero randomness, fully unit-tested
    normalize.js
    chaldean.js
    pythagorean.js
    vedic.js
    chinese.js
    compatibility.js
    aggregate.js
/ui/                        # reads engine output + knowledge_base; renders. No math in the UI.
/tests/                     # test vectors (§11) — CI must pass before build is "done"
```

**Non-negotiables:**
- The `engine/` functions are **pure and deterministic**: same input → same output, always. No `Math.random`, no date-`now`, no network, no LLM calls at runtime.
- The UI **never computes** — it only formats what the engine returns and looks up text in the knowledge base.
- Meanings are **only** loaded from `knowledge_base/`; if a lookup misses, render "no sourced interpretation available."
- Recommended stack: a self-contained build (single-page app is fine). **Bundle all dependencies inline / locally — no external CDN links at runtime** (matches deployment preferences and keeps it offline-verifiable). Suitable for static hosting (e.g. GitHub Pages).

---

## 11. TESTING — THE ANTI-HALLUCINATION GUARANTEE

Write unit tests that assert the engine reproduces these **arithmetic** vectors exactly (these are FACT-level; interpretations are validated separately against the knowledge base). The build is not complete until all pass.

**Chaldean totals (verify letter-by-letter):**
- `ORIGIN` → O7 R2 I1 G3 I1 N5 = **19** → 1+9 = **10** → **1**. (compound 19, reduced 1)
- `RADIAN` → R2 A1 D4 I1 A1 N5 = **14** → **5**. (compound 14, reduced 5)
- `DATUM` → D4 A1 T4 U6 M4 = **19** → **1**.
- `NABHI` → N5 A1 B2 H5 I1 = **14** → **5**.

**Pythagorean Expression (verify letter-by-letter):**
- `ORIGIN` → O6 R9 I9 G7 I9 N5 = **45** → **9**.
- `RADIAN` → R9 A1 D4 I9 A1 N5 = **29** → 2+9 = **11** → **2** (report as **11/2**, master preserved).

**Vedic from DOB (example 15/08/1990):**
- Mulank = day 15 → 1+5 = **6**.
- Bhagyank = 1+5+0+8+1+9+9+0 = **33** → 3+3 = **6**.

Add at least: a master-number name (must preserve 11/22/33 in Pythagorean, must NOT preserve it in Chaldean), a name with an unmappable character (must be skipped + disclosed), a legal-suffix toggle case, and a January-birth Chinese zodiac case (must roll to previous solar year). Each test asserts both the number **and** that the correct disclosure/flag is emitted.

Also add **knowledge-base integrity tests**: every meaning record has a non-empty `source`; every number a system can produce has a lookup entry OR is explicitly marked "unrated."

---

## 12. UI / UX

- Two clear tabs (Generic / Personalised).
- Every result panel shows the **full working**, collapsible per system.
- Show the **Input-Applicability Matrix** (§5) prominently.
- Colour semantics: favourable = green, neutral = amber, unfavourable = red; keep colour-blind-safe (add icon/label, not colour alone).
- Light/dark theme toggle. Clean typographic sans (DM Sans acceptable — bundle the font locally, no CDN).
- Every meaning/classification shows a **source citation** inline or on hover, pulled from `sources.json`.
- Mobile-responsive.
- No dark patterns, no fake certainty; the epistemic tags are visible, not buried.

---

## 13. ACCEPTANCE CRITERIA (definition of done)

1. Research phase produced `knowledge_base/*.json` with a `source` on **every** record; `sources.json` lists full citations.
2. All §11 test vectors pass in CI; knowledge-base integrity tests pass.
3. Both tabs function; Tab 2 supports adding multiple people and the per-person name toggle.
4. The Input-Applicability Matrix is displayed and honoured — no input is claimed to affect a calculation it doesn't.
5. Every displayed number shows its full working; every meaning shows its source; every line carries an epistemic tag.
6. No runtime generative content anywhere; no external runtime CDN calls; engine is pure/deterministic.
7. Missing data and unmappable characters are disclosed, never guessed.
8. Contested rules are shown as contested, with both sources.

---

## 14. EXPLICIT "DO NOT" LIST

- ❌ Do not invent letter values, meanings, ratings, or relationships.
- ❌ Do not reduce numbers with the wrong system's rule (Chaldean ≠ Pythagorean ≠ 81-chart).
- ❌ Do not preserve master numbers in Chaldean; do not strip them in Pythagorean.
- ❌ Do not use Time or Place anywhere except the two ⚠️ Chinese cases in §5.
- ❌ Do not emit a hidden composite score.
- ❌ Do not present interpretation as fact or claim scientific validity.
- ❌ Do not fill gaps with plausible-sounding text — print "no sourced interpretation available."
- ❌ Do not fetch meanings from the web at runtime; all knowledge is frozen at build time and cited.

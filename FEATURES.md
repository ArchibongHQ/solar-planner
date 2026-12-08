# Solar Planner — FEATURES.md

Feature-completeness checklist: one row per feature the references, the
plan, or the spec require. Status key: **shipped** = present and
evidenced · **better** = present and exceeding the reference ·
**partial** = present in part or thinner than the reference ·
**missing** = not present · **decision** = deliberately not shipped by a
recorded decision, not a gap. A row with no evidence is an open row; an
unrecorded deviation is a P1.

References: the base planner (ANOR Solar Planner,
https://project.anor.openculture.org.ng/) and the feature round
(SolarPal, https://solarpal.taiwo.dev/). Checklist seeded from the
features audit of 7 Dec 2026 (`FINDINGS.md`, probe of repo HEAD
`ff89cf1`); rows re-verified against main `72c46f0` on 8 Dec 2026 are
marked so. All other rows carry the audit's evidence and are due a
re-probe before they are claimed against current main.

## P1 — the gap this file closes

| # | Required feature | Status | Evidence |
|---|---|---|---|
| G1 | Named-system batteries at the reference capacities: Medium 14.3 kWh, Big little 28.7 kWh, Large 57.3 kWh — or the reduction recorded as a deliberate deviation with its reason | **shipped** (restored 7 Dec 2026; re-verified on main `72c46f0`, 8 Dec 2026) | `src/data/systems.json`: Medium `batteryKwh` 14.3 (`deriy-14k` ×1), Big little 28.7 (×2), Large 57.3 (×4). `src/data/prices.json`: `deriy-14k` — Deriy PowerTower 14.3 kWh, ₦1,978,200, Dan-EL Energy, checked 7 Dec 2026, range ₦1,978,200–₦3,150,000; its note records the restore and that the 4 Dec 2026 check had cut the systems to SRNE 10.24 kWh packs with no recorded decision. `src/data/prices.test.ts`: `deriy-14k` in `NEW_IDS`, 77-entry assertion. `src/components/SystemDashboard.test.tsx`: flow-node detail asserts "14.3 kWh" + "usable" ("Deriy 14.3 kWh pack since the 7 Dec 2026 restore (was SRNE 10.24)"). README "How the sizing works" + "Prices" + Changelog ("battery restore (G1)") record the restore, the availability check, and the Medium equipment change ₦4,300,000 → ₦4,040,000. Availability cross-check 8 Dec 2026: the 14.3 kWh pack is listed by the official distributor (LU-1430 models) and on marketplaces (Jiji ₦2,075,000); the Dan-EL figure is the low end of the range, as the price note itself states. The SRNE 10.24 kWh pack stays on file (`srne-10k`) and the right-sized builds still snap to 10.24 kWh packs. |
| G1a | "Documented packages" section: for each named system, the exact battery in the priced package (brand, model, kWh, usable kWh) | **shipped** (re-verified on main `72c46f0`, 8 Dec 2026) | `src/components/SystemDashboard.tsx` — "Packages at a glance": every named system with its documented parts (`qty × name`, e.g. "1 × Deriy PowerTower 14.3 kWh 51.2V 280Ah"), kW / kWh / kWp / panel count, equipment and installed cost, computed from the same price file as the Parts & cost table. `src/components/SystemDashboard.test.tsx`: asserts the section lists every named system with its installed cost and a View button. |

## Checklist A — base planner vs the ANOR reference

| # | Reference feature | Status | Evidence |
|---|---|---|---|
| A1 | Appliance picker: state, sun hours, tariff, day/night use, budget, grouped appliance cards with qty + hours steppers | **better** | Audit 7 Dec 2026: live fetch + `src/App.tsx` (Planner tab) + `src/components/AppliancePicker.tsx`. |
| A2 | Appliance library (reference: 19 items) | **better** | `src/data/appliances.json` has 69 items; `src/data/appliances.test.ts` asserts 69. |
| A3 | Custom appliance builder (name, watts, qty, hours, motor 3× surge, max 20) | **shipped** | Audit 7 Dec 2026: live fetch + `src/lib/planner.ts` (`nextOwnId`, custom appliances). |
| A4 | Sizing rules: 80% inverter usable, 80% battery usable, 3% round-trip loss, PV ×0.75, worst-month sun, AC diversity (largest N at once) | **shipped** | README "How the sizing works" + `src/engine/sizing.ts`. |
| A5 | Verdict: smallest fitting named system, peak / surge / kWh KPIs, you-need vs system-has table, "why not smaller" reason, budget bar + within/over-budget pill | **shipped** | Audit 7 Dec 2026: design-audit pass-2 live probe + `src/components/VerdictCard.tsx`. |
| A6 | Out-of-scope handling: "Out of scope" verdict + cut-one / drop-one suggestions | **shipped** | `src/App.tsx` `dropSuggestions()`; reference has the same cut/drop logic. |
| A7 | "Needs X or bigger" per-appliance minimum-tier labels | **shipped** | Audit 7 Dec 2026: live fetch. |
| A8 | Seven named systems (Tiny, Small, Medium small, Medium, Big little, Large, Larger/out-of-scope) with panels, battery, inverter, roof area | **shipped** | `src/data/systems.json` (7 systems, same names/tags/roof m²/panel counts/PV kWp/AC limits as the reference). Battery capacities: see G1 above. Small kit's power station is the Bluetti AC180 (1,152 Wh) — the reference's own named alternative, now priced. |
| A9 | Reference prices table with source, range, stock, last-checked date; "a reference, not a quote" | **better** | `src/data/prices.json` v3: 77 entries, `lastChecked: 2026-12-04` (one entry checked 2026-12-07); `src/data/prices.test.ts`; `src/components/PricesPage.tsx`. Reference had 8 priced items (22 Nov 2026). |
| A10 | Per-system dashboards with wiring/parts, settings, sizing checks, roof area, install checklist | **shipped** | `src/components/SystemDashboard.tsx`: system selector, parts & cost table, 4 sizing checks, bank-voltage guidance, rainy-season note, kit-clipping note, settings & notes, install checklist (5 items), flow diagram. One in-app System tab replaces the reference's six subdomain pages. |
| A11 | Kit dashboards: live animated energy-flow diagram (day/night modes, clickable nodes with detail panel, per-part photos/links), "how it goes together" notes, "behind the numbers" | **partial** | `src/components/SystemDashboard.tsx`: static SVG flow diagram with clickable nodes + detail panel (see below), kit notes in `systems.json`, separate simulated Dashboard tab (`src/components/Dashboard.tsx`). Still missing vs the reference: day/night modes and per-part photos/links on the flow. Re-verified on main `72c46f0`, 8 Dec 2026: `FlowDiagram` nodes are buttons with `aria-label`, `onSelect` opens the detail panel; `src/components/SystemDashboard.test.tsx` asserts the Battery node detail shows the system's part. |
| A12 | "The build behind it" — author's own home build card | **decision** | Not carried over: the reference card is the author's own install and cannot be carried into a from-scratch rebuild. Replaced by the Real Builds page (13 crowdsourced builds, B-G1). |
| A13 | "Read more" — 5 blog articles | **decision** | Not carried over: the links point at the reference author's blog. Replaced in function by the How it works page (B-G10). |
| A14 | "Book a 1:1" consult card for out-of-scope / three-phase loads | **decision** | Not carried over: the reference's booking link is the author's own calendar. `systems.json` Larger note: "Above 16 kW, or for three-phase, ask an installer for a custom design." |
| A15 | Share: copy plan text + copy link (URL carries load, budget, state, sun, price, when, custom appliances) | **better** | `src/App.tsx`: Copy link, Share on WhatsApp, Download report (`src/lib/report.ts`); share URL also encodes brands, basis, generator and schedule (`src/lib/planner.ts` `shareQuery`). |
| A16 | Privacy page ("How your data is handled") + no-tracking footer | **shipped** (re-verified on main `72c46f0`, 8 Dec 2026) | `src/components/Privacy.tsx` — standalone page ("nothing you enter here is collected, stored or tracked"); footer no-tracking line in `src/App.tsx`. |
| A17 | 36 states + FCT with worst-month + yearly sun hours (NASA POWER), editable sun hours | **shipped** | `src/data/states.json`: 37 entries. Two figures differ slightly from the ANOR snapshot (Cross River worst 3.5 vs 3.1; Niger 4.4 vs 4.1) — a data refresh, recorded in the audit. |
| A18 | Tariff Bands A–D (NERC July 2025 Abuja rates) or custom ₦/kWh | **shipped** | `src/data/tariffs.json`; live fetch 7 Dec 2026: Band pills + "Or type yours: ₦/kWh". |
| A19 | Budget presets ₦1M / ₦3M / ₦5M / ₦10M / ₦20M | **shipped** | Repo presets ₦1m / ₦3m / ₦5m / ₦10m (`src/App.tsx`); the ₦20M preset is absent but any value is typeable. |
| A20 | Kit clipping stated plainly (650 W panel on 500 W input leaves 150 W) | **shipped** | `src/components/SystemDashboard.tsx`: "Clipping, stated plainly…". |
| A21 | Dark / light theme | **better** | Reference follows system preference only. Repo has a manual Dark toggle persisted in local storage (`src/App.tsx`); design-audit pass 2 verified dark mode renders fully and legibly live. |
| A22 | Grid cost ("On the grid" monthly cost) | **shipped** | `gridCost` in `src/engine/sizing.ts`; VerdictCard shows grid monthly/annual cost. |

## Checklist B — SolarPal round (HEAD) vs SolarPal

| # | SolarPal feature / plan decision | Status | Evidence |
|---|---|---|---|
| B-G1 | Real Builds page — 13 builds, owners, original source links, photos, costs, runtime, bank voltage, quote-check % | **shipped** | `src/data/builds.json`: 13 builds; `src/data/builds.test.ts` asserts 13, median exactly ₦2,200,000; `src/components/RealBuilds.tsx`. |
| B-G2 | Quote-check ("Is this quote fair?") — price a spec, show % vs the quote | **shipped** | `src/components/QuoteCheckTool.tsx` + `src/engine/quote.ts`, rendered inside Scam watch. Defaults to the installer-average basis with the basis shown; unpriceable specs return a cannot-price state, never a number. |
| B-G3 | Battery runtime table — hours at 200 / 500 / 1000 W | **shipped** | `src/engine/runtime.ts` (`runtimeHours`); used in RealBuilds cards and the loaded-build banner in `src/App.tsx`. |
| B-G4 | Bank-voltage guidance (24 V "limited room to grow" / 48 V "easy to expand later") | **shipped** | `src/engine/sizing.ts` `bankVoltageGuidance()`; rendered in `src/components/SystemDashboard.tsx` and per-build in RealBuilds. |
| B-G5 | Scenario / persona pages — 19 pre-sized systems by home/business type | **shipped** | `src/data/scenarios.json`: 19 scenarios; `src/data/scenarios.test.ts` asserts 19; `src/components/Scenarios.tsx`; one click pre-fills the planner (`applyScenario` in `src/App.tsx`). |
| B-G6 | "What can X kVA power" guides — 3 / 5 / 7.5 kVA envelopes | **shipped** | Three `kva-envelope` scenarios in `scenarios.json`, asserted in `scenarios.test.ts`. |
| B-G7 | Generator running-cost widget (₦760K/year) — honest version with visible assumptions | **shipped** | `src/components/MoneyTab.tsx`: editable litres/day (default 4), ₦/litre (default 1,000), maintenance/year (default 60,000), arithmetic shown, no escalation assumed. |
| B-G8 | Crowdsourced submit (6-step, anonymous allowed, reviewed before listing) + contribute (poster downloads, WhatsApp caption) | **partial** | Submit flow **shipped**: `src/components/SubmitBuild.tsx` — 6 steps, total the only required field, anonymous allowed, email never shown, local-storage draft, handoff via pre-filled WhatsApp message / copyable payload / mailto (`src/lib/submit.ts`), "nothing auto-lists". Contribute assets **missing**: no poster downloads and no paste-ready WhatsApp caption anywhere in the repo (audit 7 Dec 2026). |
| B-G9 | Scam-watch framing — overcharge stories, fake-breaker/panel/photo checks | **shipped** | `src/components/ScamWatch.tsx`: overcharge gap in real numbers, fake breakers, fake panels, fake photos, quote-check tool, "Share your build" link to submit. |
| B-G10 | "How it works" — sizing step by step, assumptions visible | **shipped** | `src/components/HowItWorks.tsx`: 6 steps incl. duty factors, DoD, surge-model limit quoted verbatim from the engine, and the price basis. |
| B-G11 | Pricing page | **better** | SolarPal has no dedicated pricing page. `src/components/PricesPage.tsx` lists all 77 sourced entries + all 38 generator levels. |
| B-G12 | Tubular batteries — 50%-vs-80% DoD correction, refresh at year 4 | **shipped** | Price `tubular-installer-avg` ₦80,000/kWh with DERIVED basis note; tubular battery class in the engine; HowItWorks step 3 states the 50%/80%/year-4 rule; `tubular-vs-lithium` scenario carries the note (asserted in `scenarios.test.ts`). |
| B-G13 | Rainy-season sizing guidance (size around the rainy month) | **shipped** | `src/components/SystemDashboard.tsx`: "Rainy season in {state}" section. |
| B-G14 | Brand picker (14 inverters / 13 batteries / 6 panels; recommended + best-value defaults; unpriced brands honest, never ₦0; reprices builds; share URL) | **shipped** | `src/data/brands.json` (test asserts 14 / 13 / 6); `src/components/BrandPicker.tsx` on Planner and System tabs; defaults Deye / Pylontech / Jinko. |
| B-G15 | DC solar pumps (no inverter needed) | **shipped** | Two DC pump entries in `appliances.json` (`dc-pump-1hp` 750 W, `dc-pump-2hp` 1500 W, both `dcOnly`, no inrush surge — asserted in `appliances.test.ts`); DC-only build path (`dcBalanced` in `src/App.tsx`). |
| B-G16 | Email capture ("Get a plan for your own home") | **decision** | Out of scope for this build (needs storage to capture anything); plan §1, amended D4. No email capture in the repo. |
| B-P1 | Price refresh v3: Jinko 615 W ₦135,000; LONGi/Canadian/Cworth panels; installer-average bases; Deiry/Africell/Deye/SAKO entries; tiered install ₦200K/₦300K/₦400K; tubular class | **shipped** | `prices.json` v3, 77 entries, `lastChecked 2026-12-04`; asserted in `src/data/prices.test.ts`. |
| B-P6/P8 | Old/undated prices flagged, not presented as current (Deiry 3.7 kWh Nov 2024 OLD; SAKO 2 kVA UNDATED) | **shipped** | Asserted in `prices.test.ts` (note contains OLD / Nov 2024 / UNDATED). |
| B-P7 | Deye 8 kW re-verified (₦1,575,000 → Jumia ₦1,392,717); Felicity/Firman 10 kWh kept with market range alongside | **shipped** | Asserted in `prices.test.ts` (deye-8k ₦1,392,717, source Jumia, "RE-VERIFIED 4 Dec 2026"; felicity-10k ₦2,417,241.38, firman-10k ₦2,413,793.11). |
| B-P9 | Existing inverter prices kept (Deye 6 kW, Growatt 6 kW, Hisense 6 kW, Cola 6.2 kVA, SRNE 3.3 kW) | **shipped** | Asserted in `prices.test.ts` (₦520,800 / ₦509,600 / ₦404,900 / ₦482,758.63 / ₦432,183.91). |
| B-P12 | SolarPal "about 1 yr" payback NOT imported (internally inconsistent) | **decision** | Correctly not imported. `scenarios.test.ts` asserts the payback scenario note contains "visible assumptions" and does NOT contain "about 1 yr". MoneyTab payback is computed from the planner's own figures. |
| B-P13 | Kano 6.5 sun-hours NOT imported (exceeds yearly 6.0) | **decision** | Correctly not imported. `src/data/states.json`: Kano worst 5.5 / yearly 6.0. |
| B-P14 | Prices re-dated; every entry keeps source + date; E14 basis measurement recorded (installer basis 12.1% cheaper: ₦2,970,000 vs ₦2,610,000) | **shipped** | `prices.test.ts` asserts the file note contains "E14 basis measurement", "12.1% cheaper", "₦2,970,000", "₦2,610,000"; every entry has source + note. |
| B-§4.2 | Appliance corrections: AC duty factor 0.55 inverter / 0.80 non-inverter; washing-machine split; freezer split; 2 HP inverter AC 1,500 → 1,700 W; pump locked-rotor warnings; dispenser 500 W correction | **shipped** | Asserted in `appliances.test.ts` (wash-top 500 W / wash-front 2,100 W, generic `wash` removed; freezer-small 0.78 / freezer-large 1.8 kWh/day, generic `freezer` removed; ac2 1,700 W; pump notes contain "10.1 kVA / locked-rotor / soft-start"; dispenser 500 W). Duty factor asserted in `scenarios.test.ts` methodology notes. |
| B-§3 | Brand picker repricing rules: totals/parts/Money/report follow brands; named systems do NOT reprice; share URL encodes brands | **shipped** | `src/App.tsx`: `optimizeBuilds(..., { brands: planner.brands, basis: planner.basis })`; BrandPicker on Planner + System tabs; rules in `src/engine/brands.ts` / `src/engine/optimizer.ts`. |
| B-§6 | Skill + scripts: `solar-planner-ops` skill + `refresh-prices` / `import-builds` maintainer scripts (dry-run by default, never write prices.json) | **shipped** | Repo `scripts/` (refresh-prices, import-builds) + README maintainer runbook. |

## Other gaps from the 7 Dec 2026 audit (not in the checklists above)

| # | Gap | Status | Evidence |
|---|---|---|---|
| G2 | Reference's live per-system flow dashboards only partially reproduced | **partial** | See A11: clickable flow nodes + detail panel shipped (design rebuild round 2); day/night modes and per-part photos/links still missing. |
| G3 | SolarPal "contribute" assets missing (poster downloads + paste-ready WhatsApp caption) | **missing** | See B-G8: submit flow shipped; poster downloads and paste-ready caption still missing (audit 7 Dec 2026, not re-probed). |
| G4 | README stale on the SolarPal round (appliance count + missing features) | **shipped** (re-verified on main `72c46f0`, 8 Dec 2026) | README: freshness line ("prices checked 4 December 2026… Deriy 14.3 kWh… 7 December 2026; appliance library 69 items; 13 real builds"), "What it does" covers Real Builds, Scenarios, Scam watch, Submit, quote-check, brand picker; "Data" lists `brands.json`, `builds.json`, `scenarios.json`; Changelog section present. |
| G5 | No standalone privacy page | **shipped** (re-verified on main `72c46f0`, 8 Dec 2026) | See A16: `src/components/Privacy.tsx`. |
| G6 | Install-tier cut points presented as clean rules while the plan records them as chosen, not observed | **shipped** (re-verified on main `72c46f0`, 8 Dec 2026) | `src/components/HowItWorks.tsx` step 5: "The 7.5 kVA boundary is a chosen cut point, not an observed one — an installer may charge differently for a system near it…"; the assumptions sidebar repeats the hedging with the ₦210,000 / ₦90,000 figures. |

## Deliberate non-imports (2026 research)

The 2026 research inventory records 8 deliberate non-adoptions
(Jumia as a primary price source; PVWatts/PVGIS as live dependencies;
the 12 V DC-home-system model; stale AfroTools tariff/fuel defaults;
Kano/Maiduguri 6.5 PSH; the installer's own WhatsApp handoff;
RV/campervan off-grid mode; the "23.3% module efficiency" audit
threshold as a number). Each is recorded with its reason in the audit's
`REFERENCES-2026.md` §7 — none is a gap.

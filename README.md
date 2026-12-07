# Solar Planner by ArchibongHQ

Pick your appliances and budget, and find the solar design that fits your
Nigerian home — with honest prices, a right-sized build (not just fixed
tiers), and the payback story.

Built by **ArchibongHQ**. No account, no tracking,
no backend: every sum runs on your own device, and your entries are never
collected or stored.

**Freshness:** prices checked **4 December 2026** (one entry — the Deriy
14.3 kWh battery pack — checked **7 December 2026**); appliance library
**69 items**; 13 real builds on file.

## Run it

```bash
npm install
npm run dev      # local development server
npm test         # unit + render tests (vitest)
npm run build    # production build into dist/
npm run preview  # serve the production build locally
```

The production output in `dist/` is a static site — host it anywhere that
serves files. Share links are URL parameters, so
nothing needs a server.

## Maintainer runbook — keeping the data honest

The data in `src/data/` is a dated, sourced dataset, refreshed by two
maintainer scripts in `scripts/` (plain Node, JSON only, never importing
`src/` TypeScript). Both call the local firecrawl-local HTTP API on
`127.0.0.1:3002`; if that server is not running they fail with a named
`FirecrawlDownError` and write nothing — check it first with
`curl -s http://127.0.0.1:3002/health`. Both are maintainer-run, not CI,
and both are dry-run by default. The full SOP is the `solar-planner-ops`
skill (`~/workspace/custom-skills/solar-planner-ops/SKILL.md`).

### Refresh prices

```bash
node scripts/refresh-prices.mjs [--out <dir>] [--date YYYY-MM-DD]
```

Re-checks every `prices.json` entry that has a listing URL (Fouani,
CDCare's shop app at cdcare.app, Betapawa, Jumia) and re-derives the
installer-average figures from the installer scenario pages. It emits a
dated report + a proposed prices.json diff under
`solarpal-rea/phase4/price-refresh-<date>/`. **It never writes
`prices.json`, in any mode.** A conflict is reported with both figures
(ours and the store's) — a human picks the resolution and edits the file
by hand, with source + date. Entries with no listing URL are reported
skipped, not marked verified; a page with no parseable figure is
`unparseable`, never filled in.

### Import builds

```bash
node scripts/import-builds.mjs            # dry-run: report + candidate only
node scripts/import-builds.mjs --write    # promote, only when the run passed
```

Re-crawls the builds list, validates each build against the `builds.json`
schema (owner name/handle may both be null on self-reported builds,
`sourceLink` may be null, `photoPaths` may be empty), rewords verification
to "Self-reported by the owner; not independently verified by us.",
rewrites photo attribution to cite the original source (X / YouTube /
TikTok) only, and downloads photos to `public/builds/<build-id>/` (HTTP
200, JPEG, > 1 KB). A dry run writes only to the staging area
(`solarpal-rea/phase4/builds-import-<date>/`). With `--write` the script
stages the candidate, re-validates it, backs the current `builds.json` up
to the staging dir, and only then copies the candidate over
`src/data/builds.json` — and only when validation passed, every crawled
build parsed, and no source link was dead. A parse failure, a schema
break, a build missing from the crawl, or a dead source link fails the run
loudly (exit 1) and nothing is promoted. A dead original-source link ships
owner-only, without that link; a failed photo download is recorded, not
fatal to the other builds.

**Takedown on objection:** the build photos are user-submitted, hosted on
an explicit decision. If an owner objects, remove the photo (and the build
if asked) — no argument, no delay.

### After any data change

```bash
npm test        # full suite green
npm run build   # clean
npm run lint    # 0 warnings, 0 errors
```

plus the three name gates from §6 of the skill (assistant-name, company-name
and source-site greps over `src/ public/ src/data/`) — all must read 0.
(The gate words are deliberately not printed here: a literal occurrence in
this file would trip the grep itself.)

## What it does

- **Help everywhere** — every appliance, system, part and dashboard component has a small “?” button next to its name. Clicking it opens a pop-up with what the product is, what it is used for, and the rationale for it (why it is in the plan / why this one was chosen). Content lives in `src/lib/help.ts`; a coverage test asserts every item id has all three parts.
- **Planner** — state (36 + FCT, worst-month sun hours, editable), tariff
  band (A–D) or your own ₦/kWh, day/night usage, budget, and an appliance
  picker with quantity and hours steppers. 69 appliances in the library,
  including non-inverter air conditioners and the everyday loads of a
  Lagos family home (rice cooker, steam iron, rechargeable fan, game
  console, UPS pass-through and more), plus a custom-appliance builder
  (motors count a 3× start-up surge). A brand picker (inverter, battery,
  panels) reprices the right-sized builds from the brands' real prices —
  recommended and best-value defaults included, unpriced brands left out
  of the total, never ₦0.
- **Verdict card** — the smallest named system that covers the load, cost
  against budget, peak / surge / kWh, a "you need vs it has" table, and
  "why not the smaller one" reasons, plus drop-one-appliance suggestions
  when the load is out of scope or over budget.
- **Compare** — right-sized Lean / Balanced / Comfort builds snapped to
  real parts, beside the named systems that fit, equipment and installed
  cost side by side.
- **Start with a solar generator** — a first-class setup choice for a
  home that cannot afford a built system yet: pick a generator level
  (itel, Cola, EcoFlow, Bluetti, Meco), pick your loads, and the planner
  shows what it can carry, what it won't power, the panels and cables
  needed to set it up, and the built system to graduate to as loads grow.
- **Run one after the other** — heavy loads (kitchen, heavy loads,
  cooling) can run on an ordered day schedule instead of all at once:
  iron → pump → washing machine → induction burner + blender → AC in
  peak sun → standing fan at night, as a preset you can edit. The peak
  becomes the largest single step, never the sum, and night energy
  counts only the night-window steps.
- **Protection, priced line by line** — no percentage markup. Every
  protection, cabling and earthing part is its own priced line, sized
  from the build (DC breaker from array Isc, MCCB from battery current,
  SPD from string Voc, AC MCB from inverter output, combiner only with
  2+ strings, earth rod + busbar always), or one pre-made protection
  box as a single line — your choice, and the totals, parts list and
  downloadable report all follow it.
- **Money** — grid cost, monthly savings, payback years, a 10-year
  cost-of-ownership table (tariffs rising 10% a year, panels losing 0.5%
  of output a year, battery replacement in year 9), and load-shifting tips
  ("run it in the daytime and the battery can be X kWh smaller"). The
  generator comparison shows the 10-year generator cost as a ±30% fuel
  band, not a point — and when payback is longer than the panels' 25-year
  life (or never), the tab says "Don't buy yet" plainly, with the reason.
- **System dashboards** — parts with prices and sources, an energy-flow
  diagram (tap any part to see what it does in this system), sizing checks
  against your load, roof area, settings, "Packages at a glance" (every
  named system with its documented parts and installed cost), and an
  install checklist. Kit clipping is stated plainly (a 650 W panel on a
  500 W input leaves 150 W on the table).
- **Prices** — the full reference price table with source, range, stock
  and last-checked date, plus all 38 solar generator levels, smallest
  to largest, with capacity, output, price, stock and source link.
- **Real Builds** — 13 real Nigerian builds with their parts, what they
  paid, photos, and the safety flags the research audit raised (a 12 V
  bank at 2 kVA, used panels with no age data) — load any build into the
  planner to price it yourself.
- **Scenarios** — named household situations (a 2-bedroom flat, a
  4-bedroom house, a shop) with their appliance sets, one click to load.
- **Scam watch** — real overcharge stories with sources, the red flags to
  check before you pay, and a quote-check tool: type any installer quote
  and see it against the planner's priced estimate for the same system.
- **Submit a build** — add your own build to the collection (it builds a
  message from what you wrote; nothing is sent until you send it).
- **Privacy** — the page behind the footer's promise: no account, no
  analytics, nothing collected or stored.
- **Share** — copy a link (the URL carries the whole plan), share on
  WhatsApp, or download a standalone HTML report.
- **Dashboard** — a simulated live day on the system the planner picked:
  play/pause time scrubber (1 second ≈ 10 simulated minutes), cards for
  solar panels, battery, inverters, loads, grid and EV charger, a forecast
  strip, and Power / Energy sub-views. Labelled in the app as a simulated
  day — modelled from the plan, not measured from hardware.

## How the day simulation works

The dashboard models one day in 15-minute steps (`src/engine/simulation.ts`,
pure functions, no UI imports). Solar follows a bell curve peaking at
midday whose total is exactly PV kWp × sun hours × 0.75. The load curve
comes from the appliance schedule — fridges run flat, timed appliances
split their hours between day and night by the usage setting — plus the
inverter's idle draw. The battery charges when solar beats the load and
discharges at night, never below its 20% floor (80% depth of discharge),
with a 3% round-trip loss. Spare solar (battery full) and unserved load
(battery empty) are shown, never hidden. Energy balances exactly: solar =
load served + spare + battery change + charging losses. The day starts at
its steady state, so the battery ends the day where it started.

## How the sizing works

Sized for the **worst sun month** in your state, so the system keeps up all
year. The rules:

| Rule | Value |
|---|---|
| Inverter usable load | 80% of nameplate |
| Battery usable energy | 80% (lithium depth of discharge) |
| Battery round-trip loss | 3% |
| PV system loss (heat, dust, wiring, inverter) | 25% (× 0.75) |
| Custom motor start-up surge | 3× running watts |
| Month | 30 days |

- Daily energy = Σ watts × qty × hours ÷ 1000. Fridges and freezers use
  a fixed kWh/day (1.2 / 1.0) because their compressor cycles.
- Peak = all running watts at once. Air conditioners count with
  diversity: a system only has to carry the largest N at once. With
  the sequential schedule on, peak is the largest single schedule step
  instead of the sum across steps, and night energy counts only the
  night-window steps (a solar-hours AC uses no battery at night).
- Surge = peak + the largest single motor start-up extra.
- Night energy = (daily + inverter idle) × night share (day 30% /
  even 50% / night 70%).
- Battery needed = night energy ÷ 0.80.
- PV needed = [day energy + night ÷ (1 − 0.03)] ÷ (worst-month sun
  hours × 0.75).
- Inverter needed = peak ÷ 0.80.
- A named system fits only when peak, surge, battery, PV and the
  air-conditioner limits all hold.

The optimizer sizes the exact system and snaps it to real parts: 650 W
panels, 5.12 kWh and 10.24 kWh lithium batteries (cheapest mix that covers
the need), and 6 / 8 kW inverters on the 48 V ladder. The named systems use
Deriy 14.3 kWh packs instead — Medium one (14.3 kWh), Big little two
(28.7 kWh), Large four (57.3 kWh) — restored 7 December 2026 after the
pack was verified stocked in Nigeria (Dan-EL Energy, ₦1,978,200); the
SRNE 10.24 kWh pack stays on file and the right-sized builds still snap
to 10.24 kWh packs. The 3.3 kW SRNE
hybrid is a 24 V unit, so it only appears in the 24 V Medium-small tier
(SRNE 3.3 kW + 25.6 V battery) — never in a 48 V build. Lean is the
cheapest fit, Balanced adds 15% headroom, Comfort holds two nights of
battery. Installed cost adds itemised protection, cabling and earthing
(every line priced from a real listing — no percentage markup),
installation, delivery and 7.5% VAT; plug-in kits have no installer or
VAT on top of the shelf price.

The engine is pure functions in `src/engine/sizing.ts` and
`src/engine/optimizer.ts`, with no UI imports — see the tests in
`src/engine/*.test.ts`, `src/lib/share.test.ts` and `src/App.test.tsx`.

## Worked example (the approved load)

8 LED bulbs × 6 h, 3 ceiling fans × 10 h, 1 TV × 6 h, decoder + router ×
12 h, 1 laptop × 8 h, 3 phone chargers × 3 h, 1 fridge — FCT Abuja,
₦209.50/kWh (Band A), usage about even day/night, budget ₦5,000,000:

- **5.38 kWh/day, 660 W peak, 1,110 W surge**
- Needs **4.11 kWh of battery, 2.17 kWp of panels, 0.83 kW of inverter**
- Grid cost **~₦33,813/month** (~₦405,760/year)
- Verdict: **Medium small, ~₦2,600,000 equipment** — ₦2.4m under budget
- Right-sized Balanced build: 4 × 650 W panels, one 5.12 kWh battery, 6 kW
  inverter, **~₦2,600,000 installed**

## Prices

A reference, not a quote. Figures come from public online listings in
Nigeria, checked **4 December 2026** — Fouani and CDCare (cdcare.app;
www.cdcare-ng.com has no store) for equipment, Jumia, Konga and Jiji for
protection parts — and may not match what the market charges today. One
entry is newer: the Deriy PowerTower 14.3 kWh pack, checked **7 December
2026** at Dan-EL Energy (₦1,978,200; the official distributor lists 14.3
kWh packs at ₦2,450,000–₦3,150,000). A
listing doesn't mean the part is in stock. Parts with no stocked price
are shown unpriced, never charged; ultra-cheap "DC" breakers are flagged
as relabel risk and never the recommended price. Do your own checks on
price and availability before you budget. Equipment prices only —
installation, delivery and VAT are shown separately. See
`src/data/prices.json` (each entry carries its source) and the Prices tab
in the app.

## Data

All data lives in `src/data/` as JSON: `appliances.json` (69 items),
`systems.json` (6 named tiers + out-of-scope), `prices.json` (77 entries),
`brands.json` (inverter / battery / panel brands for the brand picker),
`builds.json` (13 real builds with photos under `public/builds/`),
`scenarios.json` (named household scenarios),
`generators.json` (38 solar generator levels, smallest to largest),
`panel.json` (the 650 W panel's Voc / Isc), `states.json` (worst-month
and yearly sun hours — indicative, from NASA POWER climatology, editable
in the app), `tariffs.json` (NERC July 2025, Abuja DisCo).

## Changelog

- **7 December 2026 — design rebuild, round 2.** One shared token
  system (`src/tokens.css`, house amber #FFB800); light-mode muted text
  darkened to pass WCAG AA on every surface; the dead flow-line
  animation removed; the mobile nav collapsed to one scrollable tab
  row; brand price lists rebuilt as two columns; the results parts
  table stacks on mobile; every tap target raised to 44px; the System
  flow diagram made clickable with a detail panel, plus "Packages at a
  glance"; the Money tab gained the fuel ±30% band and the "Don't buy
  yet" verdict; the install-tier cut point hedged in How it works; a
  Privacy page behind the footer's promise; the 13 Real Builds photos
  restored to the repo (they were referenced but never committed).
- **7 December 2026 — battery restore (G1).** The named systems'
  reference capacities are back: Medium 14.3 kWh, Big little 28.7 kWh,
  Large 57.3 kWh, on Deriy PowerTower 14.3 kWh packs (Dan-EL Energy,
  ₦1,978,200, checked that day). The 4 Dec 2026 check had cut them to
  SRNE 10.24 kWh packs (10.24 / 20.48 / 40.96 kWh) with no recorded
  decision; the Deriy pack is stocked in Nigeria, so the cut is
  reversed. Medium equipment ₦4,300,000 → ₦4,040,000.

## License

MIT — see `LICENSE`. Copyright (c) 2026 ArchibongHQ.

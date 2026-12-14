# Solar Planner

**Solar Planner is a web application to help Nigerian homeowners size an inverter and battery system before spending money with Nigerian load, price and payback modelling that runs entirely in the browser with no account.**

**Status:** active · version 1.0.0 · runs in the browser, no account

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/ArchibongHQ/solar-planner)](https://github.com/ArchibongHQ/solar-planner/releases/latest)

Pick your appliances and budget, and find the solar design that fits your Nigerian home — with sourced prices, a right-sized build (not just fixed tiers), and the payback story. No account, no tracking, no backend: every sum runs on your own device, and your entries are never collected or stored.

**Freshness:** prices checked **4 December 2026** (one entry — the Deriy 14.3 kWh battery pack — checked **7 December 2026**); appliance library **69 items**; 13 real builds on file.

**Sample output** — the approved worked example (FCT Abuja, Band A ₦209.50/kWh, budget ₦5,000,000): 5.38 kWh/day, 660 W peak, 1,110 W surge; needs 4.11 kWh of battery, 2.17 kWp of panels, 0.83 kW of inverter; verdict Medium small at about ₦2,600,000 equipment. Full example below.

**Try it:**

```bash
npm install
npm run dev
```

Then open the local address Vite prints. No key, account or payment is needed.

## Contents

- [What It Does](#what-it-does)
- [Why I Built It](#why-i-built-it)
- [Workflow](#workflow)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Standard Procedure](#standard-procedure)
- [Configuration, Privacy and Safety](#configuration-privacy-and-safety)
- [How the Sizing Works](#how-the-sizing-works)
- [How the Day Simulation Works](#how-the-day-simulation-works)
- [Prices and Data](#prices-and-data)
- [Repository Map](#repository-map)
- [Development](#development)
- [Status and Roadmap](#status-and-roadmap)
- [Contributing](#contributing)
- [Legal](#legal)
- [Licence](#licence)

## What It Does

- **Planner** — state (36 + FCT, worst-month sun hours, editable), tariff band (A–D) or your own ₦/kWh, day/night usage, budget, and an appliance picker with quantity and hours steppers. 69 appliances, plus a custom-appliance builder (motors count a 3× start-up surge). A brand picker reprices right-sized builds from real brand prices; unpriced brands are left out of the total, never ₦0.
- **Verdict card** — the smallest named system that covers the load, cost against budget, peak / surge / kWh, a "you need vs it has" table, "why not the smaller one" reasons, and drop-one-appliance suggestions when over budget.
- **Compare** — right-sized Lean / Balanced / Comfort builds snapped to real parts, beside the named systems that fit.
- **Start with a solar generator** — for a home that cannot afford a built system yet: what a generator level can carry, what it won't power, setup parts, and the built system to graduate to.
- **Run one after the other** — heavy loads on an ordered day schedule, so peak is the largest single step, never the sum.
- **Protection, priced line by line** — every protection, cabling and earthing part is its own priced line sized from the build, or one pre-made protection box. No percentage markup.
- **Money** — grid cost, monthly savings, payback years, a 10-year cost-of-ownership table, load-shifting tips, and a plain "Don't buy yet" verdict when payback exceeds the panels' 25-year life.
- **Prices** — the full reference price table with source, range, stock and last-checked date, plus 38 solar generator levels.
- **Real Builds** — 13 real Nigerian builds with parts, what they paid, photos and safety flags; load any build into the planner to price it yourself.
- **Scam watch** — overcharge stories with sources, red flags, and a quote-check tool against the planner's priced estimate.
- **Share** — copy a link (the URL carries the whole plan), share on WhatsApp, or download a standalone HTML report.
- **Dashboard** — a simulated live day on the picked system, labelled in the app as modelled, not measured from hardware.
- **Help everywhere** — a "?" button on every appliance, system, part and dashboard component: what it is, what it is used for, and why it is in the plan.

**What it does not do:** it is not a quote, not an installer, and not a substitute for a site survey. Prices are a dated reference from public listings; check price and stock before you budget.

## Why I Built It

**Problem.** A Nigerian household buying solar faces fixed package tiers, installer quotes it cannot check, and prices that move. The load in the home — not the package name — decides what system is needed, and that sum is rarely shown.

**Decisions.**

- Size from the appliance load and the worst sun month, not from a tier name; named systems are then checked against the need.
- Price every part from a sourced, dated listing; unpriced parts are shown unpriced, never charged at ₦0 and never hidden in a markup.
- Run entirely in the browser with no account and no backend, so a household's entries stay on its own device and a plan can be shared as a link.
- Say "Don't buy yet" when the payback maths says so, instead of always recommending a purchase.

**Outcome.** The package version is 1.0.0; the latest GitHub release is linked by the badge above. The planner covers 69 appliances, 38 generator levels, 13 real builds and a 77-entry sourced price table checked in December 2026. No user or download numbers are claimed; none are collected.

## Workflow

```mermaid
flowchart LR
  A[Pick state, tariff, budget] --> B[Pick appliances and hours]
  B --> C[Verdict: smallest system that fits]
  C --> D[Compare right-sized builds]
  D --> E[Money: savings and payback]
  E --> F[Share link or download report]
```

Text equivalent: set location and budget, build the appliance load, read the verdict, compare builds, check payback, then share or download the plan. Nothing is sent anywhere at any step; sharing happens only when you copy or send the link yourself.

## Architecture

| Part | Role |
|---|---|
| `src/engine/` | Pure sizing, optimizer and day-simulation functions. No UI imports. |
| `src/data/` | Dated JSON dataset: appliances, systems, prices, brands, builds, scenarios, generators, panel, states, tariffs. |
| `src/components/`, `src/App.tsx` | React interface: planner, verdict, compare, money, prices, builds, dashboard. |
| `src/lib/` | Help catalogue, share-link encoding and helpers. |
| `scripts/` | Maintainer-only data refresh scripts (plain Node, dry-run by default). |
| `public/builds/` | Photos for the real-builds collection. |

Stack: React 19 and TypeScript, built with Vite, styled with Tailwind CSS, tested with Vitest, linted with oxlint. The production output is a static site; share links are URL parameters, so nothing needs a server.

**Principles.** Sourced and dated data over invented figures. Unpriced means unpriced, never zero. The engine is pure functions with tests, separate from the interface. Privacy by construction: no account, no analytics, no backend.

**Data flow.** Your entries stay in the browser. A share link encodes the plan in the URL itself. The only outbound action is one you take: opening a source link, copying a share link, or sending a build submission message you composed.

## Quick Start

Prerequisites: Node.js and npm.

```bash
npm install
npm run dev      # local development server
npm test         # unit + render tests (vitest)
npm run build    # production build into dist/
npm run preview  # serve the production build locally
```

The production output in `dist/` is a static site — host it anywhere that serves files.

**First failure to expect:** if `npm run dev` cannot start, check that dependencies installed cleanly (`npm install` with no errors) and that no other process holds the printed port; Vite will offer the next free port.

## Standard Procedure

1. Choose your state and tariff band (or enter your own ₦/kWh).
2. Set day/night usage and your budget.
3. Add appliances with quantities and hours; add custom appliances where needed.
4. Read the verdict card; check "why not the smaller one".
5. Compare Lean / Balanced / Comfort builds and brand choices.
6. Check the Money tab: savings, payback, and the "Don't buy yet" verdict if it appears.
7. Share the link or download the HTML report before talking to an installer, and run any installer quote through the quote-check tool.

## Configuration, Privacy and Safety

There is nothing to configure and no key to supply. No account, no analytics, nothing collected or stored; the in-app Privacy page states the same. Entries exist only in your browser and in a share link you create.

Safety boundaries: this planner sizes and prices; it does not install, certify or guarantee a system. Protection parts are priced line by line so an installer quote can be checked, but final electrical design and installation belong to a qualified installer. Real-build photos are user-submitted; if an owner objects, the photo (and the build, if asked) is removed without argument or delay.

## How the Sizing Works

Sized for the **worst sun month** in your state, so the system keeps up all year.

| Rule | Value |
|---|---|
| Inverter usable load | 80% of nameplate |
| Battery usable energy | 80% (lithium depth of discharge) |
| Battery round-trip loss | 3% |
| PV system loss (heat, dust, wiring, inverter) | 25% (× 0.75) |
| Custom motor start-up surge | 3× running watts |
| Month | 30 days |

- Daily energy = Σ watts × qty × hours ÷ 1000. Fridges and freezers use a fixed kWh/day (1.2 / 1.0) because their compressor cycles.
- Peak = all running watts at once, with air-conditioner diversity; with the sequential schedule on, peak is the largest single schedule step.
- Surge = peak + the largest single motor start-up extra.
- Night energy = (daily + inverter idle) × night share (day 30% / even 50% / night 70%).
- Battery needed = night energy ÷ 0.80.
- PV needed = [day energy + night ÷ (1 − 0.03)] ÷ (worst-month sun hours × 0.75).
- Inverter needed = peak ÷ 0.80.
- A named system fits only when peak, surge, battery, PV and air-conditioner limits all hold.

The optimizer snaps the exact need to real parts: 650 W panels, 5.12 kWh and 10.24 kWh lithium batteries, and 6 / 8 kW inverters on the 48 V ladder. Named systems use Deriy 14.3 kWh packs (Medium one, Big little two, Large four), verified stocked in Nigeria on 7 December 2026. Lean is the cheapest fit, Balanced adds 15% headroom, Comfort holds two nights of battery. Installed cost adds itemised protection, cabling and earthing, installation, delivery and 7.5% VAT; plug-in kits have no installer or VAT on top of the shelf price.

**Worked example.** 8 LED bulbs × 6 h, 3 ceiling fans × 10 h, 1 TV × 6 h, decoder + router × 12 h, 1 laptop × 8 h, 3 phone chargers × 3 h, 1 fridge — FCT Abuja, ₦209.50/kWh (Band A), even day/night usage, budget ₦5,000,000: 5.38 kWh/day, 660 W peak, 1,110 W surge; needs 4.11 kWh battery, 2.17 kWp panels, 0.83 kW inverter; grid cost about ₦33,813/month; verdict Medium small at about ₦2,600,000 equipment, ₦2.4m under budget.

## How the Day Simulation Works

The dashboard models one day in 15-minute steps (`src/engine/simulation.ts`, pure functions). Solar follows a bell curve peaking at midday whose total is exactly PV kWp × sun hours × 0.75. The load curve comes from the appliance schedule plus inverter idle draw. The battery charges when solar beats the load and discharges at night, never below its 20% floor, with a 3% round-trip loss. Spare solar and unserved load are shown, never hidden. Energy balances exactly, and the day starts at steady state so the battery ends where it started.

## Prices and Data

A reference, not a quote. Figures come from public online listings in Nigeria, checked **4 December 2026** — Fouani and CDCare for equipment, Jumia, Konga and Jiji for protection parts — and may not match today's market. One entry is newer: the Deriy PowerTower 14.3 kWh pack, checked **7 December 2026** at Dan-EL Energy (₦1,978,200). A listing does not mean stock. Parts with no stocked price are shown unpriced, never charged. Equipment prices only; installation, delivery and VAT are shown separately.

All data lives in `src/data/` as JSON: `appliances.json` (69 items), `systems.json` (6 named tiers + out-of-scope), `prices.json` (77 entries, each with its source), `brands.json`, `builds.json` (13 real builds), `scenarios.json`, `generators.json` (38 levels), `panel.json`, `states.json` (sun hours, indicative, from NASA POWER climatology, editable in the app), `tariffs.json` (NERC July 2025, Abuja DisCo).

<details>
<summary>Maintainer runbook — keeping the data honest</summary>

The dataset is refreshed by two maintainer scripts in `scripts/` (plain Node, JSON only, never importing `src/` TypeScript). Both need a local scraping service on `127.0.0.1:3002`; if it is not running they fail with a named error and write nothing. Both are maintainer-run, not CI, and dry-run by default.

```bash
node scripts/refresh-prices.mjs [--out <dir>] [--date YYYY-MM-DD]
node scripts/import-builds.mjs            # dry-run: report + candidate only
node scripts/import-builds.mjs --write    # promote, only when the run passed
```

`refresh-prices` re-checks every priced entry with a listing URL and emits a dated report plus a proposed diff. It never writes `prices.json` in any mode; a human resolves conflicts and edits by hand, with source and date. Entries with no listing URL are reported skipped, not verified; an unparseable page is reported as such, never filled in.

`import-builds` re-crawls the builds list, validates against the schema, rewords verification to "Self-reported by the owner; not independently verified by us.", cites photo attribution to the original source only, and downloads photos to `public/builds/<build-id>/`. With `--write` it stages and re-validates the candidate, backs up the current file, and promotes only when validation passed, every build parsed, and no source link was dead. Any failure exits loudly and nothing is promoted.

After any data change: `npm test`, `npm run build` and `npm run lint` must all pass clean.

</details>

## Repository Map

| Path | Owns |
|---|---|
| `src/engine/` | Sizing, optimizer, simulation and their tests |
| `src/data/` | The dated JSON dataset |
| `src/components/` | Interface components |
| `src/lib/` | Help catalogue, share links, helpers and tests |
| `scripts/` | Maintainer data-refresh scripts |
| `public/builds/` | Real-build photos |
| `BUILD-REPORT.md` | Build and review record |
| `index.html`, `vite.config.ts` | App entry and build configuration |

## Development

```bash
npm install
npm test         # full suite (vitest)
npm run build    # type-check and production build
npm run lint     # oxlint
```

Tests cover the sizing engine, optimizer, simulation, share links, help-catalogue coverage and rendering. See [CONTRIBUTING.md](CONTRIBUTING.md) for the contribution path.

## Status and Roadmap

| Item | State |
|---|---|
| Version | 1.0.0 |
| State | Active |
| Prices last checked | 4 December 2026 (one entry 7 December 2026) |
| Latest release | [GitHub releases](https://github.com/ArchibongHQ/solar-planner/releases/latest) |
| Platforms | Any modern browser; static hosting |

Roadmap intentions, not promises: keep prices and builds refreshed on a regular cadence, and widen appliance and brand coverage where sourced prices exist. No dates are promised.

## Contributing

Bug reports, price corrections with a source link and date, and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## Legal

Brand and store names are used to identify real products and price sources; no affiliation or endorsement is claimed. Sun-hour data is indicative climatology, not a site measurement. Tariff figures follow the cited regulator publication and change over time. This planner is an estimating tool, not electrical design certification.

## Licence

MIT. You may use, copy, modify and distribute this software, including commercially, provided the copyright and permission notices are kept. See [LICENSE](LICENSE).

Maintained by Peter Archibong (ArchibongHQ).

If this saved you time, a star helps others find it.

# Solar Planner by ArchibongHQ

Pick your appliances and budget, and find the solar design that fits your
Nigerian home — with honest prices, a right-sized build (not just fixed
tiers), and the payback story.

Built by **Peter Archibong** (Defter Technologies). No account, no tracking,
no backend: every sum runs on your own device, and your entries are never
collected or stored.

## Run it

```bash
npm install
npm run dev      # local development server
npm test         # unit + render tests (vitest)
npm run build    # production build into dist/
npm run preview  # serve the production build locally
```

The production output in `dist/` is a static site — host it anywhere that
serves files (GitHub Pages included). Share links are URL parameters, so
nothing needs a server.

## What it does

- **Help everywhere** — every appliance, system, part and dashboard component has a small “?” button next to its name. Clicking it opens a pop-up with what the product is, what it is used for, and the rationale for it (why it is in the plan / why this one was chosen). Content lives in `src/lib/help.ts`; a coverage test asserts every item id has all three parts.
- **Planner** — state (36 + FCT, worst-month sun hours, editable), tariff
  band (A–D) or your own ₦/kWh, day/night usage, budget, and an appliance
  picker with quantity and hours steppers. 32 appliances in the library,
  plus a custom-appliance builder (motors count a 3× start-up surge).
- **Verdict card** — the smallest named system that covers the load, cost
  against budget, peak / surge / kWh, a "you need vs it has" table, and
  "why not the smaller one" reasons, plus drop-one-appliance suggestions
  when the load is out of scope or over budget.
- **Compare** — right-sized Lean / Balanced / Comfort builds snapped to
  real parts, beside the named systems that fit, equipment and installed
  cost side by side.
- **Money** — grid cost, monthly savings, payback years, a 10-year
  cost-of-ownership table (tariffs rising 10% a year, panels losing 0.5%
  of output a year, battery replacement in year 9), and load-shifting tips
  ("run it in the daytime and the battery can be X kWh smaller").
- **System dashboards** — parts with prices and sources, an energy-flow
  diagram, sizing checks against your load, roof area, settings, and an
  install checklist. Kit clipping is stated plainly (a 650 W panel on a
  500 W input leaves 150 W on the table).
- **Prices** — the full reference price table with source, range and
  last-checked date.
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
  diversity: a system only has to carry the largest N at once.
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
panels, 5 kWh and 14.3 kWh lithium batteries (cheapest mix that covers the
need), and 3.3 / 6 / 8 kW inverters. Lean is the cheapest fit, Balanced
adds 15% headroom, Comfort holds two nights of battery. Installed cost
adds balance-of-system (15%), installation, delivery and 7.5% VAT;
plug-in kits have no installer or VAT on top of the shelf price.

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
- Verdict: **Medium small, ~₦2,880,000 equipment** — ₦2.12m under budget
- Right-sized Balanced build: 4 × 650 W panels, one 5 kWh battery, 3.3 kW
  inverter, **~₦3,090,000 installed**

## Prices

A reference, not a quote. Figures come from public online listings in
Nigeria, checked **22 November 2026**, and may not match what the market
charges today. A listing doesn't mean the part is in stock. Do your own
checks on price and availability before you budget. Equipment prices only
— installation, delivery and VAT are shown separately. See
`src/data/prices.json` (each entry carries its source) and the Prices tab
in the app.

## Data

All data lives in `src/data/` as JSON: `appliances.json` (32 items),
`systems.json` (6 named tiers + out-of-scope), `prices.json`,
`states.json` (worst-month and yearly sun hours — indicative, from NASA
POWER climatology, editable in the app), `tariffs.json` (NERC July 2025,
Abuja DisCo).

## License

MIT — see `LICENSE`. Copyright (c) 2026 Peter Archibong.

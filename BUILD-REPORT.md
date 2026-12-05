# Solar Planner by ArchibongHQ — Build Report

## Feature round — "?" help pop-ups (4 Dec 2026)

**Request (the user, 4 Dec 2026):** every item and component on the planner gets a "?" button; clicking it opens a pop-up with what the product is, what it is used for, and the rationale for it.

### What changed

- **New: `src/lib/help.ts`** — the help catalogue: 61 entries, each with `title`, `what`, `usedFor`, `rationale` (2–4 sentences per part). Content derived from the data files (notes, wattages, tiers) and this project's own README — no specs, prices or claims invented.
  - 32 appliances (`appliance:<id>`) — every library appliance.
  - 7 systems (`system:<id>`) — Tiny, Small, Medium small, Medium, Big little, Large, Larger.
  - 10 parts (`part:<priceId>`) — panel, both power stations, three inverters, two batteries, installation, delivery.
  - 9 generic components (`comp:<id>`) — panels, battery, inverter, surge, loads, grid, EV charger, balance of system, your own appliance.
  - 3 build variants (`variant:lean|balanced|comfort`).
- **New: `src/components/HelpButton.tsx`** — one shared "?" button + modal, used everywhere (no per-item one-offs). Modal: `role="dialog"` + `aria-modal`, focus moves to the close button on open, Escape closes, visible close button, focus returns to the "?" on close. Bottom sheet on small screens, centred dialog on larger screens. Dark-mode aware, existing stone/amber styling, no new dependencies.
- **Wired in:** AppliancePicker (every appliance card, custom cards, "Add your own" form), SystemDashboard (system heading, every parts row including Installation and Delivery, balance-of-system row, all four sizing-check rows), Comparison (build-variant cards, named-system rows, parts rows including Balance of system / Installation / Delivery), VerdictCard (verdict name, inverter/battery/panels rows), Dashboard (all six component cards), PricesPage (every part row), MoneyTab (load-shift rows for library appliances; custom appliances fall back to the generic "Your own appliance" entry).
- **Tests:** `src/lib/help.test.ts` (7 tests) asserts every appliance/system/part id across the data files has non-empty what + used-for + rationale, every generic component and variant used in the UI resolves, all ids use known prefixes, no help text references another project, and unknown ids resolve to nothing. `src/components/HelpButton.test.tsx` (3 tests) covers the button label, dialog open with the three sections, Escape-close with focus return, and the unknown-id case.

### Verification (4 Dec 2026)

- `npm test` — **82 passed / 0 failed** (10 files; was 72 before this round).
- `npm run build` — clean (`tsc -b && vite build`, 36 modules).
- `npm run lint` — **0 warnings, 0 errors** (oxlint, 28 files).
- Gstack /review — verdict recorded below.

### Notes

- No charge-controller line item exists in the data (the hybrid inverters and power stations have charge controllers built in), so there is no separate charge-controller help entry; the inverter/power-station entries cover it.
- Custom (user-added) appliances get the generic "Your own appliance" help on their cards and on the add form; the MoneyTab shift rows fall back to the same generic entry for them.
- Nothing pushed to GitHub (solar push is blocked on a 403 — not attempted).

## Fix round — Gstack /review (GO WITH FIXES), 4 Dec 2026

All review findings fixed, nothing deferred:

- **H1** — The "Larger" scope system had a help entry (`system:xl`) but no "?" on its dashboard heading. Wired `HelpButton system:xl` into the `kind === 'scope'` heading in SystemDashboard.
- **H2** — A merged "Lean + Balanced" variant card opened Lean-only help under a heading promising both. Comparison now uses `mergedVariantHelpId()` (`src/lib/help.ts`): a merged card shows the Balanced entry (the recommended build). Unit-tested for merged, single-variant, and empty cases.
- **H3** — Installation and Delivery priced rows had no "?" though entries exist. Wired `part:install-built` and `part:delivery` into the Parts & cost rows in SystemDashboard and the build-variant details in Comparison, plus `comp:bos` on the Balance of system row there.
- **H4** — Modal had no focus trap. HelpButton now traps Tab/Shift+Tab inside the dialog (Escape, focus-return, and scroll lock as before). Tested: a Tab keydown inside the dialog is intercepted and focus stays on the close button.
- **H5** — "?" buttons were 20×20 px, below the WCAG 2.2 AA 24×24 minimum. Bumped to `h-6 w-6` (24 px); the "?" glyph stays small.
- **I1** — `comp:surge` said "often 3–7×"; the data tops out at ~4.2× (freezer 500/120 W). Now "often 3–4×".
- **I2** — `comp:inverter` claimed the continuous rating is 80% of nameplate for all systems; Tiny is 500 W on a 500 W nameplate. Qualified: 80% on built systems, plug-in kits rated at their continuous figure.
- **I3** — `appliance:ac15` "a fifth more draw" understated 1,100 W vs 900 W (22%). Now "just over a fifth more".
- **I4** — This report said "57 entries"; the catalogue has 61 keys (32 + 7 + 10 + 9 + 3). Corrected above.
- **I5** — Test structural caveat: `COMP_IDS`/`VARIANT_IDS` were hardcoded lists a new id could slip past. `help.test.ts` now asserts the lists cover every `comp:`/`variant:` key in the catalogue, and `HelpButton.test.tsx` renders a `HelpButton` for every help id and asserts a working button (aria-label "About …") renders for each — a render-level coverage check.
- **I6** — MoneyTab custom-appliance shift rows rendered no button. They now fall back to `comp:custom`. The other unwired surfaces named in the review (VerdictCard stat tiles, MoneyTab stat cards and year table, Dashboard forecast strip, Power/Energy sub-views, out-of-scope state) are computed figures, not pickable items or priced rows — deliberately left without "?" under the brief's coverage scope.

### Verification after the fix round

- `npm test` — **86 passed / 0 failed** (10 files).
- `npm run build` — clean.
- `npm run lint` — **0 warnings, 0 errors**.
- No push attempted (blocked on the 403 — not retried).

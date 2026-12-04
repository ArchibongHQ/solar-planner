/**
 * Solar Planner by ArchibongHQ — itemised balance of system.
 *
 * There is no percentage markup here. Every protection, cabling and
 * earthing component is its own priced line, and each line's recommended
 * spec is computed from the system's own selections:
 *
 *  - Strings: panels are wired in series strings of at most 5 (the
 *    Medium small tier's "five panels in a single string"), the largest
 *    series that divides the panel count evenly.
 *  - DC breaker: smallest standard size at or above 1.15 × the array
 *    short-circuit current (strings × panel Isc). The installation
 *    guide's 2S2P array (26 A) takes a 32 A breaker under this rule.
 *  - DC surge protector: smallest standard rating at or above 1.25 ×
 *    the string open-circuit voltage.
 *  - Battery breaker (MCCB): the battery must carry the larger of its
 *    own 1 C discharge current and the inverter's maximum draw from
 *    the battery; the breaker is the smallest standard size at or
 *    above 1.25 × that current. The guide's 5.12 kWh bank takes a
 *    125 A breaker under this rule.
 *  - AC breaker: smallest standard size at or above 1.25 × the
 *    inverter's continuous output current at 230 V.
 *  - Cable sizes and lengths follow the installation guide's cable
 *    table (6 mm² panel runs, 10 mm² combiner run, 16 mm² battery
 *    runs, 10 mm² earth).
 *
 * A line's options are the stocked parts that meet the recommended
 * spec. Where no stocked part meets it — or nothing was stocked at
 * all — the line is still shown, with a "not stocked" option and no
 * price, so the total never pretends the part is free. The user can
 * exclude a line or pick an alternative; the selection is UI state
 * and the engine prices whatever is selected.
 *
 * Panel electrical values come from src/data/panel.json: Voc about
 * 52 V (stated in the kit notes) and Isc about 13 A (Jinko Tiger Neo
 * family values in the installation guide). Confirm both against the
 * panel datasheet before buying.
 */

import panelData from '../data/panel.json';

export interface BosInput {
  kind: 'kit' | 'built' | 'scope';
  panels: number;
  batteryKwh: number;
  /** Nominal DC bus voltage, V. null for plug-in kits. */
  batteryVoltageV: number | null;
  inverterKw: number;
  /** Usable continuous output, W. */
  continuousW: number;
}

export interface BosOption {
  id: string;
  /** Price-list id, or null when the option has no stocked price. */
  priceId: string | null;
  label: string;
  /** Cost for the line's quantity, or null when unpriced. */
  cost: number | null;
  note: string;
}

export interface BosLine {
  id: string;
  name: string;
  /** Recommended spec, e.g. '32A · true DC-rated'. */
  spec: string;
  /** How the recommendation was derived from the system's selections. */
  rationale: string;
  qty: number;
  unit: string;
  helpId: string;
  options: BosOption[];
  defaultOptionId: string;
}

export type BosSelection = Record<string, { optionId: string } | null>;

export interface BosTotal {
  cost: number;
  unpricedCount: number;
  excludedCount: number;
  includedCount: number;
}

const PANEL_VOC_V = panelData.vocV as number;
const PANEL_ISC_A = panelData.iscA as number;
const MAX_SERIES = 5;

const DC_BREAKER_SIZES = [16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250];
const MCCB_SIZES = [63, 80, 100, 125, 160, 200, 250, 300, 350, 400, 500, 630, 800];
const AC_BREAKER_SIZES = [10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125];
const SPD_DC_RATINGS = [500, 600, 1000];

/** Smallest standard size at or above value, or null when none fits. */
export function sizeAtLeast(value: number, sizes: number[]): number | null {
  for (const s of sizes) if (s >= value) return s;
  return null;
}

/**
 * String layout for a panel count: the largest series (at most 5) that
 * divides the count evenly, falling back to 5 with a short last string.
 */
export function stringConfig(panels: number): {
  series: number;
  strings: number;
  stringVocV: number;
  arrayIscA: number;
} {
  let series = 1;
  for (const s of [5, 4, 3, 2, 1]) {
    if (panels % s === 0) {
      series = s;
      break;
    }
  }
  // panels < 5 that do not divide evenly (e.g. 7) fall through to 5.
  if (panels > 1 && series === 1) series = Math.min(MAX_SERIES, panels);
  const strings = Math.max(1, Math.ceil(panels / series));
  return {
    series,
    strings,
    stringVocV: series * PANEL_VOC_V,
    arrayIscA: strings * PANEL_ISC_A,
  };
}

/** A "not stocked" option: the line is shown, but adds nothing to the total. */
function unpricedOption(id: string, note: string): BosOption {
  return { id, priceId: null, label: 'Not stocked — ask your installer', cost: null, note };
}

/**
 * The ratings every protection line is sized from — one computation,
 * shared by the individual lines and the pre-made box, so the two
 * modes can never disagree about what the build needs.
 */
export interface BosRatings {
  series: number;
  strings: number;
  stringVocV: number;
  arrayIscA: number;
  spdRatingV: number;
  dcBreakerA: number | null;
  mccbA: number | null;
  acBreakerA: number | null;
  batteryAh: number | null;
  inverterDrawA: number | null;
}

export function bosRatings(input: BosInput): BosRatings {
  const cfg = stringConfig(input.panels);
  const spdRatingV = sizeAtLeast(cfg.stringVocV * 1.25, SPD_DC_RATINGS) ?? 1000;
  const dcBreakerA = sizeAtLeast(cfg.arrayIscA * 1.15, DC_BREAKER_SIZES);
  const batteryAh =
    input.batteryVoltageV != null && input.batteryVoltageV > 0
      ? (input.batteryKwh * 1000) / input.batteryVoltageV
      : null;
  const inverterDrawA =
    input.batteryVoltageV != null && input.batteryVoltageV > 0
      ? (input.inverterKw * 1000) / input.batteryVoltageV
      : null;
  const mccbBase =
    batteryAh != null && inverterDrawA != null ? Math.max(batteryAh, inverterDrawA) : null;
  const mccbA = mccbBase == null ? null : sizeAtLeast(mccbBase * 1.25, MCCB_SIZES);
  const acBreakerA = sizeAtLeast((input.continuousW / 230) * 1.25, AC_BREAKER_SIZES);
  return {
    series: cfg.series,
    strings: cfg.strings,
    stringVocV: cfg.stringVocV,
    arrayIscA: cfg.arrayIscA,
    spdRatingV,
    dcBreakerA,
    mccbA,
    acBreakerA,
    batteryAh,
    inverterDrawA,
  };
}

/**
 * Itemised protection, cabling and earthing for a system. Plug-in kits
 * need nothing wired, and out-of-scope designs get no lines at all.
 */
export function bosLinesFor(input: BosInput, prices: Record<string, number>): BosLine[] {
  if (input.kind !== 'built' || input.panels <= 0) return [];

  const r = bosRatings(input);
  const lines: BosLine[] = [];

  // -- DC surge protector ---------------------------------------------
  const spdRating = r.spdRatingV;
  lines.push({
    id: 'dc-spd',
    name: 'DC surge protector',
    spec: `≥${spdRating} V DC · Type 2 · 2-pole`,
    rationale: `String open-circuit voltage ${r.stringVocV} V × 1.25 → ${spdRating} V rating.`,
    qty: 1,
    unit: 'each',
    helpId: 'comp:dc-spd',
    options: [
      {
        id: 'fee-19k',
        priceId: 'spd-dc-feeo',
        label: 'Feeo 2-pole DC SPD 40kA, 500V (Jiji)',
        cost: prices['spd-dc-feeo'] ?? null,
        note: 'Branded 500V DC SPD, 40kA. Cheapest in the safe branded band — Lagos Island, Verified ID.',
      },
      {
        id: 'joyeelec-27k',
        priceId: 'spd-dc-joyeelec',
        label: 'JOYEELEC QY-PV40 500V DC SPD 20kA/40kA (Jumia)',
        cost: prices['spd-dc-joyeelec'] ?? null,
        note: 'Branded 500V DC SPD, 20kA/40kA. Seller MARKETER LIMITED (98%), in stock, 5 left.',
      },
      {
        id: 'ebox',
        priceId: 'spd-dc-ebox',
        label: 'Cworth E-Box Distribution Box AC/DC SPD Box (CDCare)',
        cost: prices['spd-dc-ebox'] ?? null,
        note: 'Combined AC/DC SPD box — far dearer than a standalone DC SPD, and it also covers the AC side.',
      },
      {
        id: 'generic-7k',
        priceId: 'spd-dc-generic',
        label: 'Generic DC SPD 500V, from ₦7,000 (Jiji / Konga)',
        cost: prices['spd-dc-generic'] ?? null,
        note: 'FLAG: bottom of a ₦7,000–10,500 range from no-review sellers and a budget brand. NOT recommended — the safe branded band is ₦19,000–26,999.',
      },
    ],
    defaultOptionId: 'fee-19k',
  });

  // -- DC breaker (array isolation) ------------------------------------
  const dcBreakerA = r.dcBreakerA;
  const dcBreakerOptions: BosOption[] = [];
  if (dcBreakerA != null && dcBreakerA <= 32) {
    dcBreakerOptions.push(
      {
        id: 'tomzn-32a',
        priceId: 'dcbreaker-32a-tomzn',
        label: 'Tomzn DC breaker 32A, 1000V (Jumia)',
        cost: prices['dcbreaker-32a-tomzn'] ?? null,
        note: 'Branded 32A DC breaker, 1000V. Seller Solar house solutions (86%), in stock.',
      },
      {
        id: 'jiji-32a',
        priceId: 'dcbreaker-32a-jiji',
        label: 'DC MCB PV circuit breaker 32A, 2-pole, 500V (Jiji)',
        cost: prices['dcbreaker-32a-jiji'] ?? null,
        note: 'The ONLY exact 500V 32A match found. Lagos Alimosho, Verified ID, 5+ years.',
      },
      {
        id: 'suntree-63a',
        priceId: 'dcbreaker-63a',
        label: 'Suntree DC Breaker 2P 550VDC 63A (CDCare)',
        cost: prices['dcbreaker-63a'] ?? null,
        note: 'Oversized for this array — safe for a breaker, and the smallest DC breaker stocked at CDCare.',
      },
      {
        id: 'chint-flag',
        priceId: 'dcbreaker-32a-chint-flag',
        label: '\u201cChint\u201d DC breaker 32A, ₦6,000 (Jiji)',
        cost: prices['dcbreaker-32a-chint-flag'] ?? null,
        note: 'FLAG: ₦6,000–6,500 for a \u201cChint\u201d 32A DC breaker vs ₦13,500 for a Chint NB1-63dc elsewhere — highest relabel risk. NEVER the recommended price.',
      },
    );
  } else if (dcBreakerA != null && dcBreakerA <= 63) {
    dcBreakerOptions.push({
      id: 'suntree-63a',
      priceId: 'dcbreaker-63a',
      label: 'Suntree DC Breaker 2P 550VDC 63A',
      cost: prices['dcbreaker-63a'] ?? null,
      note: 'Smallest Suntree DC breaker stocked — no 40A, 50A or 63A DC breaker was found on the marketplaces.',
    });
  } else if (dcBreakerA != null && dcBreakerA <= 125) {
    dcBreakerOptions.push(
      {
        id: 'tomzn-125a',
        priceId: 'dcbreaker-125a-tomzn',
        label: 'TOMZN 2-pole DC breaker 125A, 1000V (Jumia)',
        cost: prices['dcbreaker-125a-tomzn'] ?? null,
        note: 'Branded 125A DC breaker, 1000V.',
      },
      {
        id: 'jiji-125a',
        priceId: 'dcbreaker-125a-jiji',
        label: 'DC MCCB 125A, 550VDC, 2-pole (Jiji)',
        cost: prices['dcbreaker-125a-jiji'] ?? null,
        note: '125A DC MCCB, 550VDC. Lagos Ojo, Verified ID, 3+ years.',
      },
      {
        id: 'suntree-125a',
        priceId: 'dcbreaker-125a',
        label: 'Suntree DC Breaker 125A 2P 600VDC (CDCare)',
        cost: prices['dcbreaker-125a'] ?? null,
        note: 'Listed as a DC circuit breaker, not labelled MCCB.',
      },
      {
        id: 'konga-125a',
        priceId: 'dcbreaker-125a-konga',
        label: 'Tomzn 2-pole DC MCCB 600V, 125A (Konga)',
        cost: prices['dcbreaker-125a-konga'] ?? null,
        note: 'Exact 600V spec. Seller Solar and Automation (no reviews).',
      },
      {
        id: 'fee-125a',
        priceId: 'dcbreaker-125a-feeo',
        label: 'Feeo FPVM DC MCCB 125A, 2-pole (Jiji)',
        cost: prices['dcbreaker-125a-feeo'] ?? null,
        note: 'Feeo FPVM 125A DC MCCB — the premium 125A option.',
      },
    );
  }
  if (dcBreakerOptions.length === 0) {
    dcBreakerOptions.push(
      unpricedOption(
        'none',
        dcBreakerA == null
          ? 'No DC breaker stocked large enough for this array — your installer supplies it.'
          : `Needs a ${dcBreakerA} A DC breaker; the largest stocked is 125 A.`,
      ),
    );
  }
  lines.push({
    id: 'dc-breaker',
    name: 'DC breaker',
    spec: dcBreakerA == null ? 'Above 250 A · true DC-rated' : `${dcBreakerA}A · true DC-rated`,
    rationale: `Array short-circuit current ${r.arrayIscA} A (${r.strings} string${r.strings === 1 ? '' : 's'} × ${PANEL_ISC_A} A) × 1.15 → ${dcBreakerA ?? 'above 250'} A. Never use an AC breaker on a DC circuit.`,
    qty: 1,
    unit: 'each',
    helpId: 'comp:dc-breaker',
    options: dcBreakerOptions,
    defaultOptionId: dcBreakerOptions[0].id,
  });

  // -- Battery breaker (MCCB) ------------------------------------------
  const batteryAh = r.batteryAh;
  const inverterDrawA = r.inverterDrawA;
  const mccbBase =
    batteryAh != null && inverterDrawA != null ? Math.max(batteryAh, inverterDrawA) : null;
  const mccbA = r.mccbA;
  const mccbOptions: BosOption[] = [];
  if (mccbA != null && mccbA <= 125) {
    mccbOptions.push(
      {
        id: 'jiji-125a',
        priceId: 'dcbreaker-125a-jiji',
        label: 'DC MCCB 125A, 550VDC, 2-pole (Jiji)',
        cost: prices['dcbreaker-125a-jiji'] ?? null,
        note: 'Labelled MCCB, cheapest that meets the rating. Lagos Ojo, Verified ID, 3+ years.',
      },
      {
        id: 'tomzn-125a',
        priceId: 'dcbreaker-125a-tomzn',
        label: 'TOMZN 2-pole DC breaker 125A, 1000V (Jumia)',
        cost: prices['dcbreaker-125a-tomzn'] ?? null,
        note: 'Branded 125A DC breaker, 1000V.',
      },
      {
        id: 'suntree-125a',
        priceId: 'dcbreaker-125a',
        label: 'Suntree DC Breaker 125A 2P 600VDC (CDCare)',
        cost: prices['dcbreaker-125a'] ?? null,
        note: 'A DC breaker, not labelled MCCB — the CDCare option.',
      },
      {
        id: 'konga-125a',
        priceId: 'dcbreaker-125a-konga',
        label: 'Tomzn 2-pole DC MCCB 600V, 125A (Konga)',
        cost: prices['dcbreaker-125a-konga'] ?? null,
        note: 'Exact 600V spec. Seller Solar and Automation (no reviews).',
      },
      {
        id: 'fee-125a',
        priceId: 'dcbreaker-125a-feeo',
        label: 'Feeo FPVM DC MCCB 125A, 2-pole (Jiji)',
        cost: prices['dcbreaker-125a-feeo'] ?? null,
        note: 'Feeo FPVM 125A DC MCCB — the premium 125A option.',
      },
    );
  } else if (mccbA != null && mccbA <= 250) {
    mccbOptions.push({
      id: 'leiwei-250a',
      priceId: 'mccb-250a',
      label: 'Leiwei 250A DC MCCB',
      cost: prices['mccb-250a'] ?? null,
      note: 'A true DC MCCB — the 125 A breaker is too small for this rating.',
    });
  }
  if (mccbOptions.length === 0) {
    mccbOptions.push(
      unpricedOption(
        'none',
        mccbA == null
          ? 'Battery voltage unknown, so no breaker size can be recommended.'
          : `Needs a ${mccbA} A DC MCCB; the largest stocked is 250 A.`,
      ),
    );
  }
  lines.push({
    id: 'battery-breaker',
    name: 'Battery breaker (MCCB)',
    spec: mccbA == null ? 'Size unknown · DC MCCB' : `${mccbA}A DC MCCB`,
    rationale:
      mccbBase == null
        ? 'Battery voltage unknown.'
        : `Larger of battery 1 C discharge (${Math.round(batteryAh ?? 0)} A) and inverter draw (${Math.round(inverterDrawA ?? 0)} A) × 1.25 → ${mccbA ?? 'above 800'} A. One per battery pack if packs are paralleled.`,
    qty: 1,
    unit: 'each',
    helpId: 'comp:battery-breaker',
    options: mccbOptions,
    defaultOptionId: mccbOptions[0].id,
  });

  // -- AC surge protector ----------------------------------------------
  lines.push({
    id: 'ac-spd',
    name: 'AC surge protector',
    spec: 'Type 2 · 20 kA · 275 V',
    rationale: 'Grid switching spikes and nearby strikes reach the inverter through its AC output.',
    qty: 1,
    unit: 'each',
    helpId: 'comp:ac-spd',
    options: [
      {
        id: 'suntree-275v',
        priceId: 'spd-ac-20ka',
        label: 'Suntree Surge Protector 10-20KA 275VAC 2P (CDCare)',
        cost: prices['spd-ac-20ka'] ?? null,
        note: 'Type 2, 275 V. Cheapest stocked AC surge protector.',
      },
      {
        id: 'schneider-65ka',
        priceId: 'spd-ac-schneider',
        label: 'Schneider AC SPD 65kA, 2-pole (Jiji)',
        cost: prices['spd-ac-schneider'] ?? null,
        note: 'Schneider SPD, 65kA — a higher rating than the 20kA units. Ojo, Verified ID, 5+ years, DIAMOND seller.',
      },
      {
        id: 'suntree-385v',
        priceId: 'spd-ac-20ka-385',
        label: 'SUNTREE AC GUARD Surge 20KA-385VAC (CDCare)',
        cost: prices['spd-ac-20ka-385'] ?? null,
        note: 'Type 2, 385 V — the higher-voltage alternative.',
      },
      {
        id: 'tomzn-275v',
        priceId: 'spd-ac-tomzn',
        label: 'Tomzn AC SPD 275V (Jumia)',
        cost: prices['spd-ac-tomzn'] ?? null,
        note: 'Branded AC SPD, 275V. Low stock, 4.5 stars.',
      },
      {
        id: 'konga-10500',
        priceId: 'spd-ac-konga',
        label: 'AC SPD 275V, ₦10,500 (Konga)',
        cost: prices['spd-ac-konga'] ?? null,
        note: 'FLAG: seller Add Moore (no reviews); 20kA unstated. Not recommended.',
      },
      {
        id: 'generic-7k',
        priceId: 'spd-ac-generic',
        label: 'Generic AC SPD, ₦7,000 (Jiji)',
        cost: prices['spd-ac-generic'] ?? null,
        note: 'FLAG: cheapest AC SPD; 20kA/275V unstated. Not recommended.',
      },
    ],
    defaultOptionId: 'suntree-275v',
  });

  // -- AC breaker (inverter output) -------------------------------------
  const acA = r.acBreakerA;
  const acOptions: BosOption[] = [];
  if (acA != null && acA <= 16) {
    acOptions.push(
      {
        id: 'schneider-easy9',
        priceId: 'acbreaker-16a-schneider',
        label: 'Schneider Easy9 MCB 1P 16A, C curve (Jumia)',
        cost: prices['acbreaker-16a-schneider'] ?? null,
        note: 'Exact 16A match, Schneider Easy9, 6000A breaking capacity.',
      },
      {
        id: 'schneider-acti9',
        priceId: 'acbreaker-16a-acti9',
        label: 'Schneider Acti9 iC60N 16A, single-pole (Konga)',
        cost: prices['acbreaker-16a-acti9'] ?? null,
        note: 'Schneider Acti9 iC60N 16A. Seller Royal Ventures (no reviews).',
      },
      {
        id: 'schneider-jiji',
        priceId: 'acbreaker-16a-jiji',
        label: 'Schneider 16A single-pole MCB, Original (Jiji)',
        cost: prices['acbreaker-16a-jiji'] ?? null,
        note: 'Schneider Original 16A. Port-Harcourt, Verified ID, 5+ years.',
      },
      {
        id: 'suntree-20a',
        priceId: 'acbreaker-20a',
        label: 'Suntree AC Breaker 20A 2P (CDCare)',
        cost: prices['acbreaker-20a'] ?? null,
        note: 'Oversized for this output — safe for a breaker, and the only AC breaker stocked at CDCare.',
      },
    );
  } else if (acA != null && acA <= 20) {
    acOptions.push({
      id: 'suntree-20a',
      priceId: 'acbreaker-20a',
      label: 'Suntree AC Breaker 20A 2P',
      cost: prices['acbreaker-20a'] ?? null,
      note: 'The only AC breaker stocked that meets this rating — the 16A Schneider units are too small here.',
    });
  }
  if (acOptions.length === 0) {
    acOptions.push(
      unpricedOption(
        'none',
        acA == null
          ? 'No AC breaker stocked large enough for this output.'
          : `Needs a ${acA} A AC breaker; the largest found is 20 A, which would trip at this load.`,
      ),
    );
  }
  lines.push({
    id: 'ac-mcb',
    name: 'AC breaker',
    spec: acA == null ? 'Above 125 A' : `${acA}A · single-pole`,
    rationale: `Inverter continuous output ${input.continuousW.toLocaleString()} W ÷ 230 V × 1.25 → ${acA ?? 'above 125'} A.`,
    qty: 1,
    unit: 'each',
    helpId: 'comp:ac-mcb',
    options: acOptions,
    defaultOptionId: acOptions[0].id,
  });

  // -- Earthing: rod, wire and busbar are separate lines ----------------
  // No exact 2 m rod was found on any marketplace — the nearest
  // available is 4 ft (~1.22 m), and the 6 ft (~1.83 m) rod is the
  // closest to 2 m. Lengths are stated on the option, never as 2 m.
  lines.push({
    id: 'earth-rod',
    name: 'Earth rod',
    spec: 'Copper-clad rod — guide calls for 2 m; nearest available 4 ft / 6 ft',
    rationale: 'Every surge protector is useless without its own dedicated earth — never the house earth.',
    qty: 1,
    unit: 'each',
    helpId: 'comp:earth',
    options: [
      {
        id: 'konga-4ft',
        priceId: 'earth-rod-4ft-konga',
        label: 'Copper earth rod 4 ft (~1.22 m) (Konga)',
        cost: prices['earth-rod-4ft-konga'] ?? null,
        note: 'NEAREST AVAILABLE — 4 ft (~1.22 m), not the 2 m the guide calls for. Seller PELLY INTERIORS (no reviews).',
      },
      {
        id: 'jumia-4ft',
        priceId: 'earth-rod-4ft-jumia',
        label: 'Copper earth rod 4 ft (~1.22 m) (Jumia)',
        cost: prices['earth-rod-4ft-jumia'] ?? null,
        note: 'NEAREST AVAILABLE — 4 ft (~1.22 m), not the 2 m the guide calls for.',
      },
      {
        id: 'jiji-6ft',
        priceId: 'earth-rod-6ft-jiji',
        label: 'Copper earth rod 6 ft (~1.83 m) (Jiji)',
        cost: prices['earth-rod-6ft-jiji'] ?? null,
        note: '6 ft (~1.83 m) — closest to the 2 m the guide calls for. Price may vary by length — verify before buying.',
      },
    ],
    defaultOptionId: 'konga-4ft',
  });
  lines.push({
    id: 'earth-wire',
    name: 'Earth wire',
    spec: '10 mm² green/yellow earth wire',
    rationale: 'The wire from the rod to the busbar — 10 mm², green/yellow.',
    qty: 5,
    unit: 'm',
    helpId: 'comp:earth-wire',
    options: [
      unpricedOption(
        'none',
        'No per-metre price anywhere — Jiji lists a roll at ₦250,000 (almost certainly a full coil). Your installer supplies the wire; price it by the coil, not the metre.',
      ),
    ],
    defaultOptionId: 'none',
  });
  lines.push({
    id: 'earth-busbar',
    name: 'Earth busbar',
    spec: 'Common earth busbar',
    rationale: 'Ties the protectors to the one earth rod.',
    qty: 1,
    unit: 'each',
    helpId: 'comp:earth-busbar',
    options: [
      {
        id: 'jiji-9k',
        priceId: 'earth-busbar-jiji',
        label: 'Earthing busbar (Jiji)',
        cost: prices['earth-busbar-jiji'] ?? null,
        note: 'Lagos Ojo, Verified ID, brand new.',
      },
      {
        id: 'tinned-25k',
        priceId: 'earth-busbar-tinned',
        label: 'Tinned copper earth busbar (Jiji)',
        cost: prices['earth-busbar-tinned'] ?? null,
        note: 'Tinned copper. Ojo, Verified ID, 5-star DIAMOND seller.',
      },
    ],
    defaultOptionId: 'jiji-9k',
  });

  // -- Combiner box (two or more strings) -------------------------------
  // A 4-way box covers up to 4 strings; more strings need more boxes.
  if (r.strings >= 2) {
    const boxes = Math.ceil(r.strings / 4);
    lines.push({
      id: 'combiner',
      name: 'Combiner box',
      spec: `4-way MC4 · internal busbars · ${boxes} box${boxes === 1 ? '' : 'es'} for ${r.strings} strings`,
      rationale: `${r.strings} strings in parallel must be combined before the inverter — one box, one run down.`,
      qty: boxes,
      unit: 'each',
      helpId: 'comp:combiner',
      options: [
        {
          id: 'fscb',
          priceId: 'combiner-fscb',
          label: 'Solar combiner box 4-way (FSCB 4/2) (Jiji)',
          cost: prices['combiner-fscb'] == null ? null : prices['combiner-fscb'] * boxes,
          note: 'Exact 4-way combiner box. Lagos Island, Verified ID.',
        },
        {
          id: 'konga-premium',
          priceId: 'combiner-konga',
          label: 'Premium solar PV combiner box, lightning protection + DC breaker + AVS (Konga)',
          cost: prices['combiner-konga'] == null ? null : prices['combiner-konga'] * boxes,
          note: '4-way MC4 not confirmed in the title. Includes lightning protection, DC breaker and AVS. Seller Desourcetech (1 review).',
        },
        {
          id: 'four-string',
          priceId: 'combiner-4string',
          label: '4-string PV combiner box (Jiji)',
          cost: prices['combiner-4string'] == null ? null : prices['combiner-4string'] * boxes,
          note: '4-string PV combiner box. Ojo/Abuja.',
        },
      ],
      defaultOptionId: 'fscb',
    });
  }

  // -- Cables ------------------------------------------------------------
  lines.push({
    id: 'cable-6mm',
    name: 'Solar cable 6 mm²',
    spec: 'UV-rated · MC4 terminated',
    rationale: 'Panel runs to the combiner box — the guide’s standard 30 m run.',
    qty: 30,
    unit: 'm',
    helpId: 'comp:cable-6mm',
    options: [
      {
        id: 'fouani-roll',
        priceId: 'cable-6mm',
        label: 'Solar PV DC cable 6mm² (Fouani, per metre)',
        cost: prices['cable-6mm'] == null ? null : prices['cable-6mm'] * 30,
        note: 'Sold as a 500 m roll; priced here per metre.',
      },
      {
        id: 'cdcare-cut',
        priceId: 'cable-6mm-cdc',
        label: 'Suntree Cable DC-1C 6mm (CDCare, per metre)',
        cost: prices['cable-6mm-cdc'] == null ? null : prices['cable-6mm-cdc'] * 30,
        note: 'Cut lengths of 5–50 m.',
      },
      {
        id: 'jiji-3500',
        priceId: 'cable-6mm-jiji',
        label: 'Pure copper 6mm × 2-core flexible solar cable (Jiji, per metre)',
        cost: prices['cable-6mm-jiji'] == null ? null : prices['cable-6mm-jiji'] * 30,
        note: 'Pure copper 6mm × 2-core, per metre. Amuwo-Odofin, Verified ID, 3+ years, ENTERPRISE seller.',
      },
    ],
    defaultOptionId: 'fouani-roll',
  });
  lines.push({
    id: 'cable-10mm',
    name: 'Solar cable 10 mm²',
    spec: 'UV-rated · combiner to inverter, ≤ 10 m',
    rationale: 'Carries the combined string current — 10 mm² keeps the voltage drop under 1%.',
    qty: 5,
    unit: 'm',
    helpId: 'comp:cable-pv',
    options: [
      unpricedOption('none', 'Not sold per metre at either store — your installer supplies it.'),
    ],
    defaultOptionId: 'none',
  });
  lines.push({
    id: 'cable-16mm',
    name: 'Battery cable 16 mm²',
    spec: 'Flexible copper · ≤ 2 m runs',
    rationale: 'Battery to inverter: short as possible — the guide caps the run at 2 m.',
    qty: 4,
    unit: 'm',
    helpId: 'comp:cable-battery',
    options: [
      {
        id: 'jiji-3200',
        priceId: 'cable-16mm-jiji',
        label: '16mm single flex copper wire (Jiji, per metre)',
        cost: prices['cable-16mm-jiji'] == null ? null : prices['cable-16mm-jiji'] * 4,
        note: '16mm single flex copper wire, per metre. Sokoto, Verified ID, 5+ years.',
      },
    ],
    defaultOptionId: 'jiji-3200',
  });

  // -- Terminations and mounting ----------------------------------------
  lines.push({
    id: 'mc4',
    name: 'MC4 connectors',
    spec: '10 pairs · panel-to-combiner runs',
    rationale: 'Every panel-to-combiner joint needs a weatherproof MC4 pair.',
    qty: 10,
    unit: 'pairs',
    helpId: 'comp:mc4',
    options: [unpricedOption('none', 'Not stocked at either store — your installer supplies them.')],
    defaultOptionId: 'none',
  });
  lines.push({
    id: 'lugs',
    name: 'Copper cable lugs',
    spec: 'M8 and M10 · 10 pieces',
    rationale: 'Battery and breaker terminals need proper crimped lugs — loose terminals arc and burn.',
    qty: 10,
    unit: 'pieces',
    helpId: 'comp:lugs',
    options: [unpricedOption('none', 'Not stocked at either store — your installer supplies them.')],
    defaultOptionId: 'none',
  });
  lines.push({
    id: 'rails',
    name: 'Panel mounting rails',
    spec: 'Aluminium · per panel',
    rationale: 'Panels need rails, not a bare roof — one set per panel, priced by the installer.',
    qty: input.panels,
    unit: 'panels',
    helpId: 'comp:rails',
    options: [unpricedOption('none', 'Not stocked at either store — your installer supplies them.')],
    defaultOptionId: 'none',
  });
  lines.push({
    id: 'meter',
    name: 'Digital energy meter',
    spec: 'Monitors the inverter AC output',
    rationale: 'Lets you see what the system actually produced — without it you are guessing.',
    qty: 1,
    unit: 'each',
    helpId: 'comp:meter',
    options: [unpricedOption('none', 'Not stocked at either store — your installer supplies it.')],
    defaultOptionId: 'none',
  });
  lines.push({
    id: 'conduit',
    name: 'Conduit / trunking',
    spec: '50 × 50 mm · 5 m',
    rationale: 'Cable management and protection on the wall runs.',
    qty: 1,
    unit: 'each',
    helpId: 'comp:conduit',
    options: [unpricedOption('none', 'Not stocked at either store — your installer supplies it.')],
    defaultOptionId: 'none',
  });

  return lines;
}

/** Price the selected lines: defaults when no selection is given. */
export function bosCost(lines: BosLine[], selection?: BosSelection): BosTotal {
  let cost = 0;
  let unpricedCount = 0;
  let excludedCount = 0;
  let includedCount = 0;
  for (const line of lines) {
    const sel = selection?.[line.id];
    if (sel === null) {
      excludedCount++;
      continue;
    }
    const option =
      line.options.find((o) => o.id === (sel?.optionId ?? line.defaultOptionId)) ??
      line.options[0];
    includedCount++;
    if (option.cost == null) unpricedCount++;
    else cost += option.cost;
  }
  return { cost, unpricedCount, excludedCount, includedCount };
}

// ---------------------------------------------------------------------------
// Two modes: individual components, or one pre-made protection box
// ---------------------------------------------------------------------------

export type BosMode = 'individual' | 'premade';

/** The user's protection choice: which mode, and which lines/options in it. */
export interface BosChoice {
  mode: BosMode;
  selection: BosSelection;
}

export interface PremadeBoxContent {
  component: string;
  spec: string;
}

/**
 * A pre-assembled protection box: one line that replaces all the
 * individual components. Its contents are the same computed ratings
 * the individual lines use, so the two modes can never disagree about
 * what the build needs.
 */
export interface PremadeBox {
  name: string;
  contents: PremadeBoxContent[];
  /** Price-list id of the recommended pre-made box, or null when no listing is on file. */
  priceId: string | null;
  cost: number | null;
  /** The pre-made boxes on file: the recommended one first. */
  options: BosOption[];
  defaultOptionId: string;
  /** True when the box on file covers this build's computed ratings. */
  coversBuild: boolean;
  /** Whether this box is the recommended setup for this build. */
  recommended: boolean;
  recommendation: string;
}

/**
 * Rated capacities of the recommended pre-made protection box on
 * file — the Jiji Ventum Solar Protection Box (₦40,000, 4 Dec 2026).
 * Its surge rating is verified (Type 2, 2-pole, 1000 V max, 40 kA
 * max discharge); its breaker amperages are NOT stated in the
 * listing, so they are null and coverage cannot be verified from
 * the listing alone — the installer must confirm the breakers
 * inside the box cover the build.
 */
const PREMADE_BOX_SPEC: {
  maxDcBreakerA: number | null;
  maxMccbA: number | null;
  maxAcBreakerA: number | null;
  maxSpdV: number | null;
  maxStrings: number | null;
} = {
  maxDcBreakerA: null,
  maxMccbA: null,
  maxAcBreakerA: null,
  maxSpdV: 1000,
  maxStrings: null,
};

/** The pre-made protection box for a build, or null when no protection is needed. */
export function premadeBoxFor(input: BosInput, prices: Record<string, number>): PremadeBox | null {
  if (input.kind !== 'built' || input.panels <= 0) return null;
  const r = bosRatings(input);
  const contents: PremadeBoxContent[] = [
    { component: 'DC surge protector', spec: `Type 2 · ≥${r.spdRatingV} V DC` },
    {
      component: 'DC breaker',
      spec: r.dcBreakerA == null ? 'Above 250 A · true DC-rated' : `${r.dcBreakerA}A · true DC-rated`,
    },
    {
      component: 'Battery breaker (MCCB)',
      spec: r.mccbA == null ? 'Size unknown · DC MCCB' : `${r.mccbA}A DC MCCB`,
    },
    { component: 'AC surge protector', spec: 'Type 2 · 20 kA · 275 V' },
    { component: 'AC breaker', spec: r.acBreakerA == null ? 'Above 125 A' : `${r.acBreakerA}A` },
    { component: 'Voltage protector (AVS)', spec: 'Included in the box — no standalone AVS was priced' },
    { component: 'Earth rod + busbar', spec: '2 m copper-clad rod · 10 mm² earth wire' },
  ];
  if (r.strings >= 2) {
    contents.push({ component: 'Combiner box', spec: `${r.strings}-way MC4 · internal busbars` });
  }
  contents.push({
    component: 'Cabling, MC4 connectors, lugs, rails, meter, conduit',
    spec: 'Pre-wired in the box where applicable',
  });

  const options: BosOption[] = [];
  if (prices['premade-box'] != null) {
    options.push({
      id: 'ventum-40k',
      priceId: 'premade-box',
      label: 'Ventum Solar Protection Box (Jiji)',
      cost: prices['premade-box'],
      note: 'Recommended pre-made box — contents verified on the ad page: SPD, voltage protector, DC breaker, AC breaker, fuse base + fuse, MC4. Type 2, 2-pole, 1000V max, 40kA. Seller ventum global, 5+ years, Verified ID, CAC Verified, Alaba Market. Breaker amperages not stated — your installer must confirm they cover this build.',
    });
  }
  if (prices['combiner-konga'] != null) {
    options.push({
      id: 'konga-82k',
      priceId: 'combiner-konga',
      label: 'Premium solar PV combiner box, lightning protection + DC breaker + AVS (Konga)',
      cost: prices['combiner-konga'],
      note: 'Premium combiner with lightning protection, DC breaker and AVS. 4-way MC4 not confirmed in the title. Seller Desourcetech (1 review).',
    });
  }
  if (options.length === 0) {
    options.push(
      unpricedOption(
        'none',
        'No pre-made protection box was found at Fouani, CDCare, Jumia, Konga or Jiji — your installer assembles one from the individual components.',
      ),
    );
  }
  const priceId = options[0].priceId;
  const cost = options[0].cost;
  // Coverage is verified only where the listing states a rating.
  // The Ventum listing states the surge rating (1000 V) but not the
  // breaker amperages or the string count, so coverage cannot be
  // verified from the listing alone — the individual components stay
  // the recommended setup until a box with stated breaker ratings
  // is on file.
  const coversBuild =
    PREMADE_BOX_SPEC.maxDcBreakerA != null &&
    PREMADE_BOX_SPEC.maxMccbA != null &&
    PREMADE_BOX_SPEC.maxAcBreakerA != null &&
    PREMADE_BOX_SPEC.maxSpdV != null &&
    PREMADE_BOX_SPEC.maxStrings != null &&
    r.dcBreakerA != null &&
    r.dcBreakerA <= PREMADE_BOX_SPEC.maxDcBreakerA &&
    r.mccbA != null &&
    r.mccbA <= PREMADE_BOX_SPEC.maxMccbA &&
    r.acBreakerA != null &&
    r.acBreakerA <= PREMADE_BOX_SPEC.maxAcBreakerA &&
    r.spdRatingV <= PREMADE_BOX_SPEC.maxSpdV &&
    r.strings <= PREMADE_BOX_SPEC.maxStrings;
  const recommended = coversBuild;
  const ratings = `${r.dcBreakerA ?? 'above 250'} A DC breaker, ${r.mccbA ?? 'above 800'} A MCCB, ${r.acBreakerA ?? 'above 125'} A AC breaker, ${r.spdRatingV} V DC surge protection`;
  const recommendation = recommended
    ? `A pre-made protection box covers this build — its ${ratings} meet every rating this system needs, pre-wired in one box.`
    : priceId == null
      ? `No pre-made protection box is listed, so the individual components are the recommended setup for this build — each sized exactly to it: ${ratings}.`
      : `The pre-made box on file (Ventum, 1000 V / 40 kA surge) does not state its breaker amperages, so coverage cannot be verified from the listing — your installer must confirm the DC breaker, MCCB and AC breaker inside the box cover this build's ${ratings}. Until then the individual components are the recommended setup, each sized exactly to the build.`;
  return {
    name: 'Pre-made protection box',
    contents,
    priceId,
    cost,
    options,
    defaultOptionId: options[0].id,
    coversBuild,
    recommended,
    recommendation,
  };
}

/** The recommended protection mode for a build, with the reason in plain words. */
export function recommendBosMode(
  input: BosInput,
  prices: Record<string, number>,
): { mode: BosMode; reason: string } {
  const box = premadeBoxFor(input, prices);
  if (box == null) return { mode: 'individual', reason: 'Plug-in kit — no protection wiring needed.' };
  return { mode: box.recommended ? 'premade' : 'individual', reason: box.recommendation };
}

export interface BosSummary {
  mode: BosMode;
  lines: BosLine[];
  premade: PremadeBox | null;
  cost: number;
  unpricedCount: number;
  excludedCount: number;
  includedCount: number;
}

/**
 * Price the protection for a build in the selected mode. In individual
 * mode the lines are priced with the user's selection; in pre-made
 * mode the single box replaces them all. The pre-made box is also
 * returned in individual mode, so the UI can show the alternative
 * and its recommendation next to the lines.
 */
export function bosTotalFor(
  mode: BosMode,
  input: BosInput,
  prices: Record<string, number>,
  selection?: BosSelection,
): BosSummary {
  const box = premadeBoxFor(input, prices);
  if (mode === 'premade') {
    if (box == null) {
      return { mode, lines: [], premade: null, cost: 0, unpricedCount: 0, excludedCount: 0, includedCount: 0 };
    }
    const sel = selection?.['premade-box'];
    const option =
      box.options.find((o) => o.id === (sel?.optionId ?? box.defaultOptionId)) ?? box.options[0];
    return {
      mode,
      lines: [],
      premade: box,
      cost: option.cost ?? 0,
      unpricedCount: option.cost == null ? 1 : 0,
      excludedCount: 0,
      includedCount: 1,
    };
  }
  const lines = bosLinesFor(input, prices);
  const t = bosCost(lines, selection);
  return {
    mode,
    lines,
    premade: box,
    cost: t.cost,
    unpricedCount: t.unpricedCount,
    excludedCount: t.excludedCount,
    includedCount: t.includedCount,
  };
}

/**
 * Planner state: the single source of truth for the UI, plus the
 * shareable-URL encoding. The URL scheme matches the approved link, so
 * `?load=bulb:8:6,fan:3:10,...&budget=5000000&state=FCT%2C%20Abuja&price=209.5&when=even`
 * loads the same load in this planner.
 *
 * Load items are `id:qty:hours` (hours omitted for fridge/freezer, which
 * use a fixed kWh/day). Custom appliances travel as
 * `own=name~watts~qty~hours~motor~on`, separated by `|`.
 */

import type { ApplianceSelection } from '../engine/sizing';
import type { Schedule, WhenChoice } from '../engine/schedule';
import { DEFAULT_WHEN, canPair, presetItems, presetSchedule, stepWindowAllowed, whenOptionsFor } from '../engine/schedule';
import { pickableGenerators } from '../engine/generator';
import { DEFAULT_BRAND_SELECTION, type BrandSelection, type PriceBasis } from '../engine/brands';
import brandsData from '../data/brands.json';
import appliancesData from '../data/appliances.json';
import statesData from '../data/states.json';
import tariffsData from '../data/tariffs.json';

export type WhenId = 'day' | 'even' | 'night';

export interface CustomAppliance {
  id: string;
  name: string;
  watts: number;
  qty: number;
  hours: number;
  motor: boolean;
  on: boolean;
}

export interface SelectionState {
  on: boolean;
  qty: number;
  hours: number | null;
}

export interface PlannerState {
  state: string;
  sunHours: number;
  sunEdited: boolean;
  price: number;
  band: string;
  when: WhenId;
  budget: number;
  sel: Record<string, SelectionState>;
  custom: CustomAppliance[];
  /** Per-item WHEN choice, only for Kitchen / Heavy loads / Cooling
      items. Absent = the guide's recommended default (DEFAULT_WHEN,
      or 'anytime' when the guide gives no rule). */
  whenMap: Record<string, WhenChoice>;
  /** The sequential day schedule (off by default). */
  schedule: Schedule;
  /** The setup type: a standard built system, or a solar generator
      as the starting point. */
  setup: 'standard' | 'generator';
  /** The chosen generator level id, when setup is 'generator'. */
  generatorId: string | null;
  /** Brand picked per component class (brand ids from brands.json).
      Always an explicit selection starting from the recommended
      defaults (Deye / Pylontech / Jinko) — the picker never leaves
      this unset, so the optimizer's supplied-selection default
      applies, not its long-standing no-argument picks. */
  brands: Required<BrandSelection>;
  /** Price basis: branded retail (default) or installer average.
      One switch — the two bases are never mixed in one total. */
  basis: PriceBasis;
}

/** Brand ids the picker may offer, per class (from brands.json). */
const BRAND_IDS: Record<keyof Required<BrandSelection>, string[]> = {
  inverter: (brandsData.inverters as { id: string }[]).map((b) => b.id),
  battery: (brandsData.batteries as { id: string }[]).map((b) => b.id),
  panel: (brandsData.panels as { id: string }[]).map((b) => b.id),
};

/** A brand id from a share link, or the recommended default when the
    id is unknown — an unknown id never crashes the app. */
export function validBrandId(
  cls: keyof Required<BrandSelection>,
  id: string | null | undefined,
): string {
  if (id && BRAND_IDS[cls].includes(id)) return id;
  return DEFAULT_BRAND_SELECTION[cls];
}

export interface LibraryAppliance {
  id: string;
  group: string;
  name: string;
  watts: number;
  qty: number;
  hours: number | null;
  kwhPerDay: number | null;
  surgeWatts: number;
  isAC: boolean;
  isBigAC: boolean;
  /** Air-conditioner compressor kind (inverter / non-inverter) — drives the duty factor. */
  acKind?: 'inverter' | 'non-inverter';
  /** True for DC-only items (DC solar pumps): they need no inverter. */
  dcOnly?: boolean;
  minTier: number;
  note: string;
  on: boolean;
}

export const APPLIANCES = appliancesData.appliances as unknown as LibraryAppliance[];
export const STATES = statesData.states as { name: string; worst: number; worstMonth: string; yearly: number }[];
export const BANDS = tariffsData.bands as { id: string; name: string; note: string; price: number }[];
export const WHEN_OPTIONS = tariffsData.when as { id: WhenId; label: string; night: number }[];

export function nightShare(when: WhenId): number {
  return WHEN_OPTIONS.find((w) => w.id === when)?.night ?? 0.5;
}

export function stateInfo(name: string): { worst: number; worstMonth: string; yearly: number } {
  const found = STATES.find((s) => s.name === name);
  return found ?? STATES[0];
}

export function defaultState(): PlannerState {
  const sel: Record<string, SelectionState> = {};
  for (const a of APPLIANCES) {
    sel[a.id] = { on: a.on, qty: a.qty, hours: a.hours };
  }
  return {
    state: 'FCT, Abuja',
    sunHours: stateInfo('FCT, Abuja').worst,
    sunEdited: false,
    price: 209.5,
    band: 'A',
    when: 'even',
    budget: 5000000,
    sel,
    custom: [],
    whenMap: {},
    schedule: { enabled: false, steps: [] },
    setup: 'standard',
    generatorId: null,
    brands: { ...DEFAULT_BRAND_SELECTION },
    basis: 'retail',
  };
}

/** Apply the user's recommended preset sequence: switch on every item
    the preset needs (with the preset hours where it specifies them)
    and set the schedule to the preset. Items already on keep their
    quantity; their hours move to the preset's. */
export function applyPresetSchedule(state: PlannerState): PlannerState {
  const sel = { ...state.sel };
  for (const { id, hours } of presetItems()) {
    const a = APPLIANCES.find((x) => x.id === id);
    if (!a) continue;
    const prev = sel[id] ?? { on: false, qty: 1, hours: a.hours };
    sel[id] = {
      on: true,
      qty: prev.qty,
      hours: hours > 0 ? hours : (a.hours ?? prev.hours),
    };
  }
  return { ...state, sel, schedule: presetSchedule() };
}

/** The next free custom-appliance id: one past the highest `ownN` id
    already in the state. A share link rebuilds customs as `own1…ownN`,
    so an id from a bare counter would collide with a restored one —
    the id is always derived from the state at the moment of adding. */
export function nextOwnId(custom: CustomAppliance[]): string {
  let max = 0;
  for (const c of custom) {
    const m = /^own(\d+)$/.exec(c.id);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `own${max + 1}`;
}

/** Library + custom appliances currently switched on, as engine input. */
export function selectionsOf(state: PlannerState): ApplianceSelection[] {
  const out: ApplianceSelection[] = [];
  for (const a of APPLIANCES) {
    const s = state.sel[a.id];
    if (!s?.on) continue;
    out.push({
      id: a.id,
      name: a.name,
      watts: a.watts,
      qty: s.qty,
      hoursPerDay: a.kwhPerDay != null ? null : s.hours,
      kwhPerDay: a.kwhPerDay,
      surgeWatts: a.surgeWatts,
      isAC: a.isAC,
      isBigAC: a.isBigAC,
      acKind: a.acKind,
      dcOnly: a.dcOnly,
      minTier: a.minTier,
    });
  }
  for (const c of state.custom) {
    if (!c.on) continue;
    out.push({
      id: c.id,
      name: c.name,
      watts: c.watts,
      qty: c.qty,
      hoursPerDay: c.hours,
      kwhPerDay: null,
      surgeWatts: c.motor ? c.watts * 3 : 0,
      isAC: false,
      isBigAC: false,
      minTier: 0,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// URL encoding
// ---------------------------------------------------------------------------

export function stateToQuery(state: PlannerState): string {
  const params = new URLSearchParams();
  const loadParts: string[] = [];
  for (const a of APPLIANCES) {
    const s = state.sel[a.id];
    if (!s?.on) continue;
    const base = `${a.id}:${s.qty}`;
    loadParts.push(a.kwhPerDay != null ? base : `${base}:${s.hours ?? a.hours ?? 0}`);
  }
  for (const c of state.custom) {
    if (!c.on) continue;
    loadParts.push(`${c.id}:${c.qty}:${c.hours}`);
  }
  if (loadParts.length > 0) params.set('load', loadParts.join(','));
  params.set('budget', String(state.budget));
  params.set('state', state.state);
  params.set('price', String(state.price));
  params.set('when', state.when);
  if (state.sunEdited) params.set('sun', String(state.sunHours));
  // Per-item WHEN overrides (only those that differ from the guide's
  // default), e.g. `when2=micro:day,kettle:anytime`.
  const whenParts: string[] = [];
  for (const [id, when] of Object.entries(state.whenMap)) {
    const def = DEFAULT_WHEN[id] ?? 'anytime';
    if (when !== def && whenOptionsFor(id).includes(when)) whenParts.push(`${id}:${when}`);
  }
  if (whenParts.length > 0) params.set('when2', whenParts.join(','));
  // The sequential schedule, e.g. `sched=1&steps=iron:solar,pump:solar,
  // wash-top:solar,cooker+blend:solar,ac15:solar,standfan:night`.
  if (state.schedule.enabled && state.schedule.steps.length > 0) {
    params.set('sched', '1');
    params.set(
      'steps',
      state.schedule.steps.map((s) => `${s.items.join('+')}:${s.window}`).join(','),
    );
  }
  // The setup type: a solar generator as the starting point.
  if (state.setup === 'generator') {
    params.set('setup', 'generator');
    if (state.generatorId) params.set('gen', state.generatorId);
  }
  // encodeURIComponent leaves `~` unescaped, and `~` is the field
  // separator on read — percent-encode it so a name containing `~`
  // round-trips instead of mangling the parse.
  const ownParts = state.custom
    .filter((c) => c.on)
    .map(
      (c) =>
        `${encodeURIComponent(c.name).replace(/~/g, '%7E')}~${c.watts}~${c.qty}~${c.hours}~${c.motor ? 1 : 0}~1`,
    );
  if (ownParts.length > 0) params.set('own', ownParts.join('|'));
  // Brand picks: only the classes that differ from the recommended
  // defaults travel in the link (e.g. brand-inv=deye&brand-bat=
  // pylontech&brand-pv=jinko); an absent class restores to the
  // recommended default on read.
  if (state.brands.inverter !== DEFAULT_BRAND_SELECTION.inverter)
    params.set('brand-inv', state.brands.inverter);
  if (state.brands.battery !== DEFAULT_BRAND_SELECTION.battery)
    params.set('brand-bat', state.brands.battery);
  if (state.brands.panel !== DEFAULT_BRAND_SELECTION.panel)
    params.set('brand-pv', state.brands.panel);
  // Price basis: only the installer basis travels; retail is the default.
  if (state.basis === 'installer') params.set('basis', 'installer');
  return params.toString();
}

/** The shareable URL stays usable: beyond this length a link is too
    long to paste into WhatsApp or a chat without wrapping, and some
    browsers refuse to store it. The in-memory plan is unaffected —
    only the address-bar sync skips. */
export const MAX_SHARE_URL_CHARS = 2000;

/** The shareable query for a state, or null when it is too long to
    keep in the address bar (see MAX_SHARE_URL_CHARS). */
export function shareQuery(state: PlannerState): string | null {
  const query = stateToQuery(state);
  return query.length > MAX_SHARE_URL_CHARS ? null : query;
}

/** decodeURIComponent that never throws — returns null on bad escapes. */
function safeDecode(s: string): string | null {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
}

/** A finite number, or null when the text is not a number at all. */
function parseFinite(s: string | undefined): number | null {
  if (s == null || s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Clamp into range; null stays null (caller decides the fallback). */
function clamp(n: number | null, min: number, max: number): number | null {
  return n == null ? null : Math.min(max, Math.max(min, n));
}

export function stateFromQuery(query: string): PlannerState {
  const base = defaultState();
  const q = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);
  const load = q.get('load');
  if (load) {
    // Start from nothing selected; the link lists exactly what's on.
    for (const a of APPLIANCES) base.sel[a.id] = { ...base.sel[a.id], on: false };
    for (const part of load.split(',')) {
      const [id, qtyStr, hoursStr] = part.split(':');
      const a = APPLIANCES.find((x) => x.id === id);
      if (!a) continue;
      // Qty: a whole number, at least 1. Hours: finite, 0–24; a bad
      // value falls back to the library default instead of NaN.
      const qtyRaw = parseFinite(qtyStr);
      const qty = qtyRaw == null ? 1 : Math.max(1, Math.floor(qtyRaw));
      const hoursRaw = parseFinite(hoursStr);
      const hours =
        a.kwhPerDay != null
          ? a.hours
          : hoursRaw == null
            ? a.hours
            : clamp(hoursRaw, 0, 24);
      base.sel[a.id] = { on: true, qty, hours };
    }
  }
  const own = q.get('own');
  if (own) {
    let n = 0;
    for (const part of own.split('|')) {
      const [rawName, wattsStr, qtyStr, hoursStr, motor] = part.split('~');
      // A bad escape or an unusable number drops just this entry —
      // one hostile custom appliance must not kill the whole link.
      const name = rawName ? safeDecode(rawName) : null;
      const watts = parseFinite(wattsStr);
      const qtyRaw = parseFinite(qtyStr);
      const hours = clamp(parseFinite(hoursStr), 0, 24);
      if (!name || watts == null || watts <= 0 || hours == null) continue;
      n += 1;
      base.custom.push({
        id: `own${n}`,
        name,
        watts,
        qty: qtyRaw == null ? 1 : Math.max(1, Math.floor(qtyRaw)),
        hours,
        motor: motor === '1',
        on: true,
      });
    }
  }
  const st = q.get('state');
  if (st && STATES.some((s) => s.name === st)) {
    base.state = st;
    base.sunHours = stateInfo(st).worst;
  }
  const sun = parseFloat(q.get('sun') ?? '');
  if (sun >= 2 && sun <= 8) {
    base.sunHours = Math.round(sun * 10) / 10;
    base.sunEdited = true;
  }
  const price = parseFloat(q.get('price') ?? '');
  if (price >= 0) {
    base.price = price;
    base.band = BANDS.find((b) => b.price === price)?.id ?? 'custom';
  }
  const when = q.get('when');
  if (when === 'day' || when === 'even' || when === 'night') base.when = when;
  const budget = parseInt(q.get('budget') ?? '', 10);
  if (budget > 0) base.budget = budget;
  // Per-item WHEN overrides: only for schedulable library items, and
  // only a value that item may choose (ACs: solar hours / daytime).
  const when2 = q.get('when2');
  if (when2) {
    for (const part of when2.split(',')) {
      const [id, w] = part.split(':');
      const a = APPLIANCES.find((x) => x.id === id);
      if (!a || a.kwhPerDay != null) continue;
      if (w !== 'solar' && w !== 'day' && w !== 'anytime' && w !== 'night-eco') continue;
      if (!whenOptionsFor(id).includes(w)) continue;
      base.whenMap[id] = w;
    }
  }
  // The sequential schedule: steps list only items that are on, in
  // order, each step one item or a compatible pair.
  const steps = q.get('steps');
  if (steps && q.get('sched') === '1') {
    const parsed: { items: string[]; window: 'solar' | 'evening' | 'night' }[] = [];
    const used = new Set<string>();
    for (const part of steps.split(',')) {
      const [itemsPart, window] = part.split(':');
      if (window !== 'solar' && window !== 'evening' && window !== 'night') continue;
      const items = itemsPart.split('+').filter(Boolean);
      if (items.length < 1 || items.length > 2) continue;
      if (items.some((id) => used.has(id))) continue;
      if (items.some((id) => !base.sel[id]?.on)) continue;
      if (items.length === 2 && !canPair(items[0], items[1])) continue;
      // The window must suit every item in the step: an AC step is
      // solar hours only, a solar-only item never takes a night step.
      if (!stepWindowAllowed({ items, window })) continue;
      for (const id of items) used.add(id);
      parsed.push({ items, window });
    }
    if (parsed.length > 0) {
      base.schedule = {
        enabled: true,
        steps: parsed.map((s, i) => ({ id: `step-${i + 1}`, items: s.items, window: s.window })),
      };
    }
  }
  // The setup type: a solar generator as the starting point. The id
  // must be a level with a capacity, an output and a price — otherwise
  // it cannot be sized, and the picker falls back to the smallest.
  if (q.get('setup') === 'generator') {
    base.setup = 'generator';
    const genId = q.get('gen');
    const pickable = pickableGenerators();
    if (genId && pickable.some((g) => g.id === genId)) {
      base.generatorId = genId;
    } else {
      base.generatorId = pickable[0]?.id ?? null;
    }
  }
  // Brand picks from the share link: an unknown id falls back to the
  // recommended default for that class, never a crash.
  base.brands = {
    inverter: validBrandId('inverter', q.get('brand-inv')),
    battery: validBrandId('battery', q.get('brand-bat')),
    panel: validBrandId('panel', q.get('brand-pv')),
  };
  // Price basis: installer only when the link says so; anything else
  // (including a bad value) is branded retail, the default.
  if (q.get('basis') === 'installer') base.basis = 'installer';
  return base;
}

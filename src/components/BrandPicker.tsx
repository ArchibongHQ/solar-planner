/**
 * Solar Planner by ArchibongHQ — brand picker (§3).
 *
 * One selector per component class (inverter / battery / panel),
 * on the Planner tab near the build and on the System tab. Options
 * derive from brands.json — the one source of truth — and prices
 * from the price map passed in (brands reference priceIds, never
 * duplicate prices). Changing a brand reprices the build
 * immediately: the picker calls onChange and the App re-runs the
 * optimizer with the new selection.
 *
 * A brand with no verified price is shown honestly as unpriced and
 * contributes nothing to the total (never ₦0) — the optimizer flags
 * the build "excludes unpriced items" in that case. Named systems
 * keep their fixed parts and do NOT reprice by brand; only the
 * right-sized builds do.
 */
import { useMemo } from 'react';
import {
  BEST_VALUE_BRAND_SELECTION,
  DEFAULT_BRAND_SELECTION,
  type BrandSelection,
  type PriceBasis,
} from '../engine/brands';
import type { PriceMap } from '../engine/optimizer';
import { naira100 } from '../lib/format';
import brandsData from '../data/brands.json';

interface BrandModel {
  name: string;
  priceId: string | null;
  note?: string;
  unpricedReason?: string;
}

interface BrandEntry {
  id: string;
  name: string;
  models: BrandModel[];
  note?: string;
  positioning?: string;
  compatibility?: string;
  recommended?: boolean;
}

const BRANDS = brandsData as unknown as {
  inverters: BrandEntry[];
  batteries: BrandEntry[];
  panels: BrandEntry[];
};

const CLASSES: { key: keyof Required<BrandSelection>; label: string; list: BrandEntry[] }[] = [
  { key: 'inverter', label: 'Inverter', list: BRANDS.inverters },
  { key: 'battery', label: 'Battery', list: BRANDS.batteries },
  { key: 'panel', label: 'Solar panels', list: BRANDS.panels },
];

function modelPrice(model: BrandModel, prices: PriceMap): number | null {
  if (!model.priceId) return null;
  const entry = prices[model.priceId];
  if (!entry || entry.price <= 0) return null;
  if (entry.stock === 'out') return null;
  return entry.price;
}

interface Props {
  selection: Required<BrandSelection>;
  onChange: (selection: Required<BrandSelection>) => void;
  prices: PriceMap;
  /** The one price-basis switch (retail / installer). The picker
      itself does not reprice on the installer basis — a generic
      basis has no brands — it only labels the basis in force. */
  basis: PriceBasis;
}

export default function BrandPicker({ selection, onChange, prices, basis }: Props) {
  const bestValue = useMemo(() => BEST_VALUE_BRAND_SELECTION, []);
  const set = (key: keyof Required<BrandSelection>, id: string) =>
    onChange({ ...selection, [key]: id });

  return (
    <section
      aria-label="Choose your brands"
      className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
    >
      <h2 className="text-lg font-semibold">Choose your brands</h2>
      <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
        Pick the inverter, battery and panel brands and the builds reprice
        from those brands&apos; real prices. Recommended:{' '}
        <strong>
          {BRANDS.inverters.find((b) => b.id === DEFAULT_BRAND_SELECTION.inverter)?.name} inverter
          · {BRANDS.batteries.find((b) => b.id === DEFAULT_BRAND_SELECTION.battery)?.name} battery
          · {BRANDS.panels.find((b) => b.id === DEFAULT_BRAND_SELECTION.panel)?.name} panels
        </strong>
        . Best value:{' '}
        {BRANDS.inverters.find((b) => b.id === bestValue.inverter)?.name} /{' '}
        {BRANDS.batteries.find((b) => b.id === bestValue.battery)?.name} /{' '}
        {BRANDS.panels.find((b) => b.id === bestValue.panel)?.name}. A brand with no verified
        price is shown as unpriced and left out of the total — never ₦0. Named systems keep
        their fixed parts and do not reprice by brand; only the right-sized builds do.
        {basis === 'installer' &&
          ' The installer-average basis is on: builds are priced from the generic installer rates, so the brand picks do not change the total until you switch back to branded retail.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onChange({ ...bestValue })}
          className="min-h-11 rounded-full border border-stone-300 px-3 py-1.5 text-sm font-semibold hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
        >
          Use best value (
          {BRANDS.inverters.find((b) => b.id === bestValue.inverter)?.name} /{' '}
          {BRANDS.batteries.find((b) => b.id === bestValue.battery)?.name} /{' '}
          {BRANDS.panels.find((b) => b.id === bestValue.panel)?.name})
        </button>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_BRAND_SELECTION })}
          className="min-h-11 rounded-full border border-stone-300 px-3 py-1.5 text-sm font-semibold hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
        >
          Use recommended
        </button>
      </div>
      {/* Two columns at sm and up: on the Planner tab the picker sits
          in the narrow left column (~590px), where the old three
          174px columns wrapped model names mid-token — "Deye SUN- /
          8K- / SG05LP1-" over 5 lines. Two columns give each class
          ~270px there and ~460px on the full-width System tab; the
          third class wraps to a second row. Model names wrap at word
          boundaries only (break-words), never mid-token; prices stay
          on one line in their own column. */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {CLASSES.map(({ key, label, list }) => {
          const chosen = list.find((b) => b.id === selection[key]);
          return (
            <div key={key} className="min-w-0">
              <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
                {label}
                <select
                  aria-label={`${label} brand`}
                  value={selection[key]}
                  onChange={(e) => set(key, e.target.value)}
                  className="min-h-11 w-full min-w-0 rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                >
                  {list.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                      {/* One marker per brand: recommended wins over best
                          value, so a brand that is both never repeats
                          "(best value)" (Q1). */}
                      {b.recommended
                        ? ' (recommended)'
                        : b.id === bestValue[key]
                          ? ' (best value)'
                          : ''}
                    </option>
                  ))}
                </select>
              </label>
              {chosen && (
                <div className="mt-2 space-y-1 text-sm">
                  {chosen.positioning && (
                    <p className="text-xs font-semibold text-stone-600 capitalize dark:text-stone-300">
                      {chosen.positioning}
                    </p>
                  )}
                  {chosen.note && (
                    <p className="text-xs text-stone-500 dark:text-stone-400">{chosen.note}</p>
                  )}
                  {chosen.compatibility && (
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {chosen.compatibility}
                    </p>
                  )}
                  <ul className="space-y-1">
                    {chosen.models.map((m) => {
                      const price = modelPrice(m, prices);
                      return (
                        <li key={m.name} className="flex justify-between gap-2">
                          <span className="min-w-0 break-words">
                            {m.name}
                            {m.note && (
                              <span className="block text-xs text-stone-500 dark:text-stone-400">
                                {m.note}
                              </span>
                            )}
                          </span>
                          <span className="font-mono whitespace-nowrap">
                            {price != null ? (
                              naira100(price)
                            ) : (
                              <span className="whitespace-normal text-stone-500 dark:text-stone-400">
                                Not priced — no verified price found
                              </span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

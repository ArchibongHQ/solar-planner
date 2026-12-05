import type { PriceEntry } from '../engine/optimizer';
import type { PriceBasis } from '../engine/brands';
import { GENERATORS, type GeneratorLevel } from '../engine/generator';
import { naira100 } from '../lib/format';
import HelpButton from './HelpButton';
import brandsData from '../data/brands.json';

interface Props {
  prices: PriceEntry[];
  lastChecked: string;
  note: string;
  /** The one price-basis switch (branded retail / installer average),
      owned by the App — the two bases are never mixed in one total. */
  basis: PriceBasis;
  onBasisChange: (basis: PriceBasis) => void;
}

interface BrandModel {
  name: string;
  priceId: string | null;
  note?: string;
}

interface BrandEntry {
  id: string;
  name: string;
  models: BrandModel[];
  positioning?: string;
}

const BRANDS = brandsData as unknown as {
  inverters: BrandEntry[];
  batteries: BrandEntry[];
  panels: BrandEntry[];
};

/** The derived installer-average entries (no listing URL — a
    derivation note in their own note field instead). */
const INSTALLER_AVG_IDS = new Set([
  'lifepo4-installer-avg',
  'hybrid-installer-avg',
  'tubular-installer-avg',
  'install-small',
  'install-large',
  'install-xl',
]);

function formatChecked(lastChecked: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lastChecked);
  if (!m) return lastChecked;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${parseInt(m[3], 10)} ${months[parseInt(m[2], 10) - 1]} ${m[1]}`;
}

function stockBadge(stock: string | undefined): { label: string; cls: string } {
  switch (stock) {
    case 'in':
      return { label: 'In stock', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' };
    case 'out':
      return { label: 'Out of stock', cls: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' };
    case 'preorder':
      return { label: 'Pre-order', cls: 'bg-accent/15 text-accent-ink dark:bg-accent/15 dark:text-accent' };
    case 'listing':
      return { label: 'Listing active', cls: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300' };
    case 'unverified':
      return { label: 'Price unverified', cls: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300' };
    default:
      return { label: '—', cls: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300' };
  }
}

function GeneratorRow({ g }: { g: GeneratorLevel }) {
  const badge = stockBadge(g.stock);
  return (
    <tr className="border-b border-stone-100 align-top dark:border-stone-800">
      <td className="py-2 pr-2">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          {g.name}
          <HelpButton helpId={`gen:${g.id}`} label={g.name} />
        </span>
        <span className="block text-xs text-stone-500 dark:text-stone-400">
          {g.brand}
          {g.note ? ` · ${g.note}` : ''}
          {g.bundleOnly ? ' · Only sold as a bundle.' : ''}
        </span>
        {g.specs && (
          <span className="mt-1 block text-xs text-stone-500 dark:text-stone-400">
            {Object.entries(g.specs as Record<string, string>).map(([k, v]) => (
              <span key={k} className="block">
                {k}: {v}
              </span>
            ))}
          </span>
        )}
        {g.sources && (
          <span className="mt-1 block text-xs text-stone-500 dark:text-stone-400">
            {(
              g.sources as { source: string; price: number; stock: string; note?: string; url?: string }[]
            ).map((s) => (
              <span key={s.source} className="block">
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noreferrer" className="text-accent-ink hover:underline dark:text-accent">
                    {s.source}
                  </a>
                ) : (
                  s.source
                )}{' '}
                — {naira100(s.price)} ({stockBadge(s.stock).label}
                {s.note ? ` · ${s.note}` : ''})
              </span>
            ))}
          </span>
        )}
      </td>
      <td className="py-2 pr-2 font-mono whitespace-nowrap">{g.capacityLabel ?? '—'}</td>
      <td className="py-2 pr-2 font-mono whitespace-nowrap">
        {g.outputW != null ? `${g.outputW.toLocaleString()} W` : '—'}
      </td>
      <td className="py-2 pr-2 font-mono whitespace-nowrap">
        {g.price != null ? naira100(g.price) : '—'}
      </td>
      <td className="py-2 pr-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${badge.cls}`}>
          {badge.label}
        </span>
      </td>
      <td className="py-2">
        {g.url ? (
          <a href={g.url} target="_blank" rel="noreferrer" className="text-accent-ink hover:underline dark:text-accent">
            {g.source ?? 'Listing'}
          </a>
        ) : (
          (g.source ?? '—')
        )}
      </td>
    </tr>
  );
}

export default function PricesPage({ prices, lastChecked, note, basis, onBasisChange }: Props) {
  const generators = [...GENERATORS].sort((a, b) => {
    if (a.capacityWh == null && b.capacityWh == null) return 0;
    if (a.capacityWh == null) return 1;
    if (b.capacityWh == null) return -1;
    return a.capacityWh - b.capacityWh;
  });
  const byId = new Map(prices.map((p) => [p.id, p]));
  const branded = prices.filter((p) => !INSTALLER_AVG_IDS.has(p.id));
  const installerAvg = prices.filter((p) => INSTALLER_AVG_IDS.has(p.id));
  const checked = formatChecked(lastChecked);

  const priceRows = (list: PriceEntry[]) => (
    <tbody>
      {list.map((p) => {
        const badge = stockBadge(p.stock);
        return (
          <tr key={p.id} className="border-b border-stone-100 align-top dark:border-stone-800">
            <td className="py-2 pr-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                {p.name}
                <HelpButton helpId={`part:${p.id}`} label={p.name} />
              </span>
              <span className="block text-xs text-stone-500 dark:text-stone-400">
                {p.plain}
                {p.unit ? ` · ${p.unit}` : ''}
                {p.note ? ` · ${p.note}` : ''}
              </span>
            </td>
            <td className="py-2 pr-2 font-mono whitespace-nowrap">
              {p.price != null ? naira100(p.price) : '—'}
            </td>
            <td className="py-2 pr-2 whitespace-nowrap">{p.range || '—'}</td>
            <td className="py-2 pr-2">
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${badge.cls}`}>
                {badge.label}
              </span>
            </td>
            <td className="py-2 pr-2 whitespace-nowrap">{checked}</td>
            <td className="py-2">
              {p.url ? (
                <a href={p.url} target="_blank" rel="noreferrer" className="text-accent-ink hover:underline dark:text-accent">
                  {p.source}
                </a>
              ) : (
                p.source
              )}
            </td>
          </tr>
        );
      })}
    </tbody>
  );

  const priceTable = (list: PriceEntry[]) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase dark:border-stone-800 dark:text-stone-400">
            <th className="py-2 pr-2 font-medium">Part</th>
            <th className="py-2 pr-2 font-medium">Price</th>
            <th className="py-2 pr-2 font-medium">Range seen</th>
            <th className="py-2 pr-2 font-medium">Stock</th>
            <th className="py-2 pr-2 font-medium">Checked</th>
            <th className="py-2 font-medium">Source</th>
          </tr>
        </thead>
        {priceRows(list)}
      </table>
    </div>
  );

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-semibold">Reference prices</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Checked {lastChecked}. {note}
        </p>
      </div>

      <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
        <h3 className="font-semibold">Price basis</h3>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Price basis">
          {(['retail', 'installer'] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onBasisChange(b)}
              aria-pressed={basis === b}
              className={`min-h-11 rounded-full border px-3 py-1.5 text-sm font-semibold sm:min-h-10 ${
                basis === b
                  ? 'border-accent bg-accent text-on-accent'
                  : 'border-stone-300 hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800'
              }`}
            >
              {b === 'retail' ? 'Branded retail' : 'Installer average'}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
          {basis === 'retail'
            ? 'Branded retail is the basis in force: every build total is priced from per-model listings. The installer-average entries are shown below for comparison — the two bases are never mixed in one total.'
            : 'Installer average is the basis in force: every build total is priced from the generic installer rates (battery ₦130,000/kWh, hybrid inverter ₦95,000/kVA, tubular ₦80,000/kWh, tiered install). The branded listings are shown below for comparison — the two bases are never mixed in one total.'}{' '}
          Measured on the reference load, the installer basis is 12.1% cheaper than branded retail
          — not ~25% as once estimated.
        </p>
      </section>

      {basis === 'retail' ? (
        <>
          <section>
            <h3 className="text-lg font-semibold">Branded retail</h3>
            {priceTable(branded)}
          </section>
          <details>
            <summary className="cursor-pointer text-sm font-medium">
              Installer-average entries (derived, not listings)
            </summary>
            <div className="mt-2">{priceTable(installerAvg)}</div>
          </details>
        </>
      ) : (
        <>
          <section>
            <h3 className="text-lg font-semibold">Installer average</h3>
            <p className="text-sm text-stone-600 dark:text-stone-400">
              Generic rates derived from 19 Nigerian installer scenarios, Dec 2026 — no listing
              URL, a derivation note on each entry instead.
            </p>
            {priceTable(installerAvg)}
          </section>
          <details>
            <summary className="cursor-pointer text-sm font-medium">
              Branded retail listings
            </summary>
            <div className="mt-2">{priceTable(branded)}</div>
          </details>
        </>
      )}

      <section>
        <h3 className="text-lg font-semibold">Brand picker prices</h3>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Every model the brand picker can choose, with its price, source and check date. A model
          with no verified price is listed as unpriced, never ₦0.
        </p>
        <div className="mt-3 grid gap-4 md:grid-cols-3">
          {(
            [
              { label: 'Inverters', list: BRANDS.inverters },
              { label: 'Batteries', list: BRANDS.batteries },
              { label: 'Panels', list: BRANDS.panels },
            ] as const
          ).map(({ label, list }) => (
            <div key={label} className="min-w-0">
              <h4 className="font-semibold">{label}</h4>
              <ul className="mt-2 space-y-2 text-sm">
                {list.map((b) => (
                  <li key={b.id}>
                    <strong>{b.name}</strong>
                    {b.positioning ? ` — ${b.positioning}` : ''}
                    <ul className="mt-0.5 space-y-0.5">
                      {b.models.map((m) => {
                        const entry = m.priceId ? byId.get(m.priceId) : undefined;
                        const priced =
                          entry && entry.price > 0 && entry.stock !== 'out' ? entry : undefined;
                        return (
                          <li key={m.name} className="flex justify-between gap-2">
                            <span className="min-w-0">
                              {m.name}
                              {m.note && (
                                <span className="block text-xs text-stone-500 dark:text-stone-400">
                                  {m.note}
                                </span>
                              )}
                            </span>
                            <span className="font-mono whitespace-nowrap">
                              {priced ? (
                                <>
                                  {naira100(priced.price)}
                                  <span className="block text-right text-xs whitespace-normal text-stone-500 dark:text-stone-400">
                                    {priced.source} · {checked}
                                  </span>
                                </>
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
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Solar generator levels</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Every solar generator level from the 4 Dec 2026 check, smallest to
          largest by capacity. A generator is a setup in its own right — pick
          one on the Planner tab to see what it carries. “Not found at
          Fouani/CDCare” means the model was not found at those two stores, not
          that it is unavailable in Nigeria.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase dark:border-stone-800 dark:text-stone-400">
                <th className="py-2 pr-2 font-medium">Generator</th>
                <th className="py-2 pr-2 font-medium">Capacity</th>
                <th className="py-2 pr-2 font-medium">Output</th>
                <th className="py-2 pr-2 font-medium">Price</th>
                <th className="py-2 pr-2 font-medium">Stock</th>
                <th className="py-2 font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {generators.map((g) => (
                <GeneratorRow key={g.id} g={g} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-xs text-stone-500 dark:text-stone-400">
        Prices are a reference, not a quote. They come from public online
        listings in Nigeria and may not match what the market charges today.
        Do your own checks on price and availability before you budget, and if
        a part is out of stock, ask the store for an equivalent. Installation
        and delivery figures are ArchibongHQ estimates — get a written quote.
      </p>
    </div>
  );
}

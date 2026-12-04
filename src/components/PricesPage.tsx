import type { PriceEntry } from '../engine/optimizer';
import { GENERATORS, type GeneratorLevel } from '../engine/generator';
import { naira100 } from '../lib/format';
import HelpButton from './HelpButton';

interface Props {
  prices: PriceEntry[];
  lastChecked: string;
  note: string;
}

function stockBadge(stock: string | undefined): { label: string; cls: string } {
  switch (stock) {
    case 'in':
      return { label: 'In stock', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' };
    case 'out':
      return { label: 'Out of stock', cls: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' };
    case 'preorder':
      return { label: 'Pre-order', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' };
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
                  <a href={s.url} target="_blank" rel="noreferrer" className="text-amber-700 hover:underline dark:text-amber-400">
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
          <a href={g.url} target="_blank" rel="noreferrer" className="text-amber-700 hover:underline dark:text-amber-400">
            {g.source ?? 'Listing'}
          </a>
        ) : (
          (g.source ?? '—')
        )}
      </td>
    </tr>
  );
}

export default function PricesPage({ prices, lastChecked, note }: Props) {
  const generators = [...GENERATORS].sort((a, b) => {
    if (a.capacityWh == null && b.capacityWh == null) return 0;
    if (a.capacityWh == null) return 1;
    if (b.capacityWh == null) return -1;
    return a.capacityWh - b.capacityWh;
  });
  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-bold">Reference prices</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Checked {lastChecked}. {note}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase dark:border-stone-800 dark:text-stone-400">
              <th className="py-2 pr-2 font-medium">Part</th>
              <th className="py-2 pr-2 font-medium">Price</th>
              <th className="py-2 pr-2 font-medium">Range seen</th>
              <th className="py-2 pr-2 font-medium">Stock</th>
              <th className="py-2 font-medium">Source</th>
            </tr>
          </thead>
          <tbody>
            {prices.map((p) => {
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
                  <td className="py-2">
                    {p.url ? (
                      <a href={p.url} target="_blank" rel="noreferrer" className="text-amber-700 hover:underline dark:text-amber-400">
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
        </table>
      </div>

      <section>
        <h2 className="text-lg font-bold">Solar generator levels</h2>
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

import type { PriceEntry } from '../engine/optimizer';
import { naira } from '../lib/format';
import HelpButton from './HelpButton';

interface Props {
  prices: PriceEntry[];
  lastChecked: string;
  note: string;
}

export default function PricesPage({ prices, lastChecked, note }: Props) {
  return (
    <div className="space-y-4">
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
              <th className="py-2 font-medium">Source</th>
            </tr>
          </thead>
          <tbody>
            {prices.map((p) => (
              <tr key={p.id} className="border-b border-stone-100 align-top dark:border-stone-800">
                <td className="py-2 pr-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    {p.name}
                    <HelpButton helpId={`part:${p.id}`} label={p.name} />
                  </span>
                  <span className="block text-xs text-stone-500 dark:text-stone-400">
                    {p.plain}
                    {p.note ? ` · ${p.note}` : ''}
                  </span>
                </td>
                <td className="py-2 pr-2 font-mono whitespace-nowrap">{naira(p.price)}</td>
                <td className="py-2 pr-2 whitespace-nowrap">{p.range || '—'}</td>
                <td className="py-2">{p.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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

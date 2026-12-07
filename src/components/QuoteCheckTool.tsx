/**
 * Solar Planner by ArchibongHQ — quote-check tool (C2/E8).
 *
 * Prices a user-entered spec from prices.json and returns how far
 * the quote they typed in sits above or below our priced estimate.
 * The default basis is the installer average (an installer quote
 * is an installer price — compared against branded retail it would
 * read overpriced even when fair), and the basis is shown on the
 * result. A spec with no matching prices returns the cannot-price
 * state, never a number.
 */
import { useState } from 'react';
import { quoteCheck, type QuoteSpec } from '../engine/quote';
import type { PriceBasis } from '../engine/brands';
import type { PriceMap } from '../engine/optimizer';
import { naira } from '../lib/format';

function num(value: string): number {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

export default function QuoteCheckTool({ prices }: { prices: PriceMap }) {
  const [inverterKva, setInverterKva] = useState('6');
  const [batteryKwh, setBatteryKwh] = useState('5.12');
  const [panelCount, setPanelCount] = useState('4');
  const [panelWatts, setPanelWatts] = useState('650');
  const [quoteNGN, setQuoteNGN] = useState('2500000');
  const [basis, setBasis] = useState<PriceBasis>('installer');
  const [result, setResult] = useState<ReturnType<typeof quoteCheck> | null>(null);

  const check = () => {
    const spec: QuoteSpec = {
      inverterKva: num(inverterKva),
      batteryKwh: num(batteryKwh),
      // Panels come in whole units: 4.5 panels prices linearly, so
      // round to an integer and clamp at zero (F9).
      panelCount: Math.max(0, Math.round(num(panelCount))),
      panelWatts: num(panelWatts),
    };
    setResult(quoteCheck(spec, num(quoteNGN), prices, basis));
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Inverter size (kVA)
          <input
            type="number"
            min={0}
            step={0.1}
            value={inverterKva}
            onChange={(e) => setInverterKva(e.target.value)}
            aria-label="Inverter size in kVA"
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Battery size (kWh)
          <input
            type="number"
            min={0}
            step={0.1}
            value={batteryKwh}
            onChange={(e) => setBatteryKwh(e.target.value)}
            aria-label="Battery size in kWh"
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Number of panels
          <input
            type="number"
            min={0}
            step={1}
            value={panelCount}
            onChange={(e) => setPanelCount(e.target.value)}
            aria-label="Number of panels"
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Watts per panel
          <input
            type="number"
            min={0}
            step={5}
            value={panelWatts}
            onChange={(e) => setPanelWatts(e.target.value)}
            aria-label="Watts per panel"
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          The quote you were given (₦)
          <input
            type="number"
            min={0}
            step={10000}
            value={quoteNGN}
            onChange={(e) => setQuoteNGN(e.target.value)}
            aria-label="The quote you were given in naira"
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
          />
        </label>
        <div className="flex flex-col gap-1 text-sm font-medium">
          Price basis
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Price basis">
            {(['installer', 'retail'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBasis(b)}
                aria-pressed={basis === b}
                className={`min-h-11 rounded-full border px-3 py-1.5 text-xs font-semibold sm:min-h-10 ${
                  basis === b
                    ? 'border-accent bg-accent text-on-accent'
                    : 'border-stone-300 hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800'
                }`}
              >
                {b === 'installer' ? 'Installer average' : 'Branded retail'}
              </button>
            ))}
          </div>
          <span className="text-xs font-normal text-stone-500 dark:text-stone-400">
            Installer average is the default — an installer quote is an installer price.
          </span>
        </div>
      </div>
      <p className="text-sm text-stone-600 dark:text-stone-400">
        A kVA figure on its own means nothing — the battery (kWh) is what
        carries the night. If a quote gives you only the inverter size,
        ask for the battery before you compare.
      </p>
      <p className="text-xs text-stone-500 dark:text-stone-400">
        Branded-retail estimates price the inverter as Deye and the battery as Pylontech — the
        recommended defaults. The installer-average basis uses the generic rates instead.
      </p>
      <button
        type="button"
        onClick={check}
        className="min-h-11 rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover sm:min-h-10"
      >
        Check this quote
      </button>

      {result && result.priced && (
        <div
          role="status"
          className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm dark:border-stone-800 dark:bg-stone-800"
        >
          <p>
            <strong>
              {Math.abs(result.pctAboveEstimate).toFixed(1)}%{' '}
              {result.pctAboveEstimate >= 0 ? 'above' : 'below'} our estimate
            </strong>{' '}
            — your quote {naira(result.quoteNGN)} against our estimate {naira(result.estimateNGN)}{' '}
            (basis: {result.basis === 'installer' ? 'installer average' : 'branded retail'}).
          </p>
          <ul className="mt-2 space-y-0.5 text-stone-600 dark:text-stone-400">
            <li>Inverter: {naira(result.breakdown.inverterNGN)}</li>
            <li>Battery: {naira(result.breakdown.batteryNGN)}</li>
            <li>Panels: {naira(result.breakdown.panelsNGN)}</li>
            <li>Install: {naira(result.breakdown.installNGN)}</li>
            <li>Delivery: {naira(result.breakdown.deliveryNGN)}</li>
            <li>VAT (7.5% on parts): {naira(result.breakdown.vatNGN)}</li>
          </ul>
          <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">{result.excludes}</p>
        </div>
      )}
      {result && !result.priced && (
        <p role="status" className="text-sm">
          {result.reason} (basis: {result.basis === 'installer' ? 'installer average' : 'branded retail'})
        </p>
      )}
    </div>
  );
}

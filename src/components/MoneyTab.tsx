import { useState } from 'react';
import type { CustomBuild, MoneyProjection } from '../engine/optimizer';
import { lineKwh, DC_ONLY_MESSAGE, type LoadSummary } from '../engine/sizing';
import { fmt, naira, up1 } from '../lib/format';
import { helpFor } from '../lib/help';
import HelpButton from './HelpButton';

interface Props {
  load: LoadSummary;
  price: number;
  money: MoneyProjection | null;
  nightShare: number;
  installedTotal: number | null;
  systemName: string | null;
  /** Median of the real builds (builds.json), computed from the
      loaded data (F6) — the benchmark this system's cost is
      compared with. Null until loaded; the benchmark hides then. */
  medianBuildNGN?: number | null;
  /** The right-sized DC build, when the load is DC-only. */
  dcBuild?: CustomBuild | null;
  isDcOnly?: boolean;
}

export default function MoneyTab(props: Props) {
  const { load, price, money, nightShare, installedTotal, systemName } = props;
  const { medianBuildNGN = null, dcBuild = null, isDcOnly = false } = props;

  // Generator-cost model: visible, editable assumptions — litres a
  // day, naira a litre, maintenance a year. The defaults are
  // starting assumptions, not prices on file: change them to match
  // the generator. No escalation is assumed; the arithmetic is
  // shown so it can be checked.
  const [litresPerDay, setLitresPerDay] = useState(4);
  const [pricePerLitre, setPricePerLitre] = useState(1000);
  const [maintenancePerYear, setMaintenancePerYear] = useState(60000);

  // The generator's 10-year cost at today's litre price, and the
  // ±30% fuel band (C1): petrol prices move, so the honest
  // comparison is a band, not a point. Maintenance does not scale
  // with the fuel price.
  const genYearly = litresPerDay * pricePerLitre * 365 + maintenancePerYear;
  const genTenYearLow =
    (litresPerDay * pricePerLitre * 0.7 * 365 + maintenancePerYear) * 10;
  const genTenYearHigh =
    (litresPerDay * pricePerLitre * 1.3 * 365 + maintenancePerYear) * 10;

  if (load.items.length === 0) {
    return (
      <p className="text-sm text-stone-600 dark:text-stone-400">
        Tick an appliance first — the money story appears once there is a load
        and a system to price.
      </p>
    );
  }
  if (!isDcOnly && (!money || installedTotal == null)) {
    return (
      <p className="text-sm text-stone-600 dark:text-stone-400">
        Tick an appliance first — the money story appears once there is a load
        and a system to price.
      </p>
    );
  }
  if (isDcOnly && !dcBuild) {
    return (
      <p className="text-sm text-stone-600 dark:text-stone-400">
        Tick an appliance first — the money story appears once there is a load
        and a system to price.
      </p>
    );
  }

  // Load-shifting: heavy items moved to daytime shrink the night battery.
  const shifts = load.items
    .filter((a) => a.watts >= 500 && (a.hoursPerDay ?? 0) > 0)
    .map((a) => {
      const kwh = lineKwh(a);
      const batterySaving = (kwh * nightShare) / 0.8;
      return { id: a.id, name: a.name ?? a.id, kwh, batterySaving };
    })
    .filter((s) => s.batterySaving >= 0.3)
    .sort((a, b) => b.batterySaving - a.batterySaving);

  return (
    <div className="space-y-8">
      {isDcOnly && dcBuild && (
        <section>
          <h2 className="text-lg font-semibold">A DC-only build — no inverter</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {DC_ONLY_MESSAGE}. The build is panels plus a controller plus installation — there
            is no inverter line here, because there is no inverter in the build.
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {dcBuild.parts.map((p) => (
              <li key={p.priceId} className="flex justify-between gap-2">
                <span>
                  {p.qty} × {p.name}
                </span>
                <span className="font-mono whitespace-nowrap">{naira(p.cost)}</span>
              </li>
            ))}
            <li className="flex justify-between gap-2">
              <span>Installation</span>
              <span className="font-mono whitespace-nowrap">{naira(dcBuild.installCost)}</span>
            </li>
            <li className="flex justify-between gap-2 font-semibold">
              <span>Total</span>
              <span className="font-mono whitespace-nowrap">{naira(dcBuild.totalCost)}</span>
            </li>
          </ul>
        </section>
      )}

      {money && installedTotal != null && (
      <section>
        <h2 className="text-lg font-semibold">What it saves</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          {systemName} at ₦{price.toFixed(2)} per kWh. Solar covers{' '}
          {Math.round(money.solarCoverage * 100)}% of the bill — a little grid
          stays for long cloudy stretches.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
            <div className="font-mono text-lg font-medium">{naira(money.gridMonthly)}</div>
            <div className="text-xs text-stone-500 dark:text-stone-400">Grid cost / month now</div>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
            <div className="font-mono text-lg font-medium">{naira(money.solarMonthlySaving)}</div>
            <div className="text-xs text-stone-500 dark:text-stone-400">Saved / month with solar</div>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
            <div className="font-mono text-lg font-medium">{naira(installedTotal)}</div>
            <div className="text-xs text-stone-500 dark:text-stone-400">Installed cost</div>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
            <div className="font-mono text-lg font-medium">
              {money.paybackYears == null ? '—' : `${money.paybackYears.toFixed(1)} yrs`}
            </div>
            <div className="text-xs text-stone-500 dark:text-stone-400">Payback</div>
          </div>
        </div>
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
          Over 10 years: about <strong>{naira(money.tenYearGridCost)}</strong> on
          the grid (tariffs rising 10% a year) versus{' '}
          <strong>{naira(money.tenYearSolarCost)}</strong> with solar — a saving
          of about <strong>{naira(money.tenYearSaving)}</strong>. The solar figure
          includes a battery replacement in year {money.batteryReplacementYear} (
          {naira(money.batteryReplacementCost)}) and panels losing 0.5% of output
          a year.
        </p>
        {medianBuildNGN != null && (
          <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
            The typical real build costs <strong>{naira(medianBuildNGN)}</strong> (the median
            of 13 real builds) — this system is{' '}
            <strong>
              {Math.abs(((installedTotal - medianBuildNGN) / medianBuildNGN) * 100).toFixed(0)}%{' '}
              {installedTotal >= medianBuildNGN ? 'above' : 'below'}
            </strong>{' '}
            it.
          </p>
        )}
        {/* Don't-buy-yet verdict (C3): when payback is null (solar
            never pays for itself at this load and tariff) or longer
            than the panels' 25-year life, say so plainly instead of
            letting a 30-year payback pass as a good deal. */}
        {(money.paybackYears == null || money.paybackYears > 25) && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950/40">
            <p className="font-semibold">Don&apos;t buy yet</p>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
              {money.paybackYears == null
                ? 'At this load and tariff, solar costs more than the grid it replaces, so it never pays for itself. Buy it for the power — light when the grid is down — not for the saving.'
                : `Payback is ${money.paybackYears.toFixed(1)} years — longer than the panels' 25-year life, so the system wears out before it pays for itself. Wait for a bigger load, a cheaper system, or a higher tariff — any of the three shortens the payback.`}
            </p>
          </div>
        )}
      </section>
      )}

      {shifts.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">Use the sun, shrink the battery</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Power used in the daytime comes straight from the panels. Power used
            at night has to be stored first — and storage is the expensive part.
          </p>
          <ul className="mt-2 space-y-2">
            {shifts.map((s) => (
              <li
                key={s.name}
                className="rounded-xl border border-stone-200 bg-white p-3 text-sm dark:border-stone-800 dark:bg-stone-900"
              >
                <span className="inline-flex items-center gap-1.5">
                  <strong>{s.name}</strong>
                  <HelpButton
                    helpId={
                      helpFor(`appliance:${s.id}`) ? `appliance:${s.id}` : 'comp:custom'
                    }
                    label={s.name}
                  />
                </span>{' '}
                uses {s.kwh.toFixed(2)} kWh a day. Run it
                while the sun shines and the battery can be{' '}
                <strong>{up1(s.batterySaving)} kWh smaller</strong>.
              </li>
            ))}
          </ul>
        </section>
      )}

      {money && (
      <section>
        <h2 className="text-lg font-semibold">Year by year</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase dark:border-stone-800 dark:text-stone-400">
                <th className="py-2 pr-2 font-medium">Year</th>
                <th className="py-2 pr-2 font-medium">Grid only</th>
                <th className="py-2 pr-2 font-medium">With solar</th>
                <th className="py-2 font-medium">Running total: grid vs solar</th>
              </tr>
            </thead>
            <tbody>
              {money.yearly.map((y) => (
                <tr key={y.year} className="border-b border-stone-100 dark:border-stone-800">
                  <td className="py-1.5 pr-2 font-mono">{y.year}</td>
                  <td className="py-1.5 pr-2 font-mono">{naira(y.gridCost)}</td>
                  <td className="py-1.5 pr-2 font-mono">
                    {naira(y.solarCost)}
                    {y.year === money.batteryReplacementYear && (
                      <span className="ml-1 text-xs text-accent-ink dark:text-accent">
                        · new battery
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 font-mono">
                    {naira(y.cumulativeGrid)} vs {naira(y.cumulativeSolar)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
          Assumptions: tariffs rise 10% a year, panels lose 0.5% of output a
          year, battery replaced in year {money.batteryReplacementYear} at today's
          price. {fmt(load.dailyKwh * 30, 1)} kWh a month at ₦{price.toFixed(2)} per
          kWh. These are estimates — check your own bill and get a written
          installer quote before you budget.
        </p>
      </section>
      )}

      <section>
        <h2 className="text-lg font-semibold">What a generator costs instead</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          The honest version of a headline generator figure: the assumptions are visible and
          editable, and the arithmetic is shown. The defaults below are starting assumptions —
          change them to match your generator, not prices on file.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Petrol (litres a day)
            <input
              type="number"
              min={0}
              step={0.5}
              value={litresPerDay}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v) && v >= 0) setLitresPerDay(v);
              }}
              aria-label="Petrol litres a day"
              className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Petrol price (₦ a litre)
            <input
              type="number"
              min={0}
              step={10}
              value={pricePerLitre}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v) && v >= 0) setPricePerLitre(v);
              }}
              aria-label="Petrol price in naira a litre"
              className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Maintenance (₦ a year)
            <input
              type="number"
              min={0}
              step={5000}
              value={maintenancePerYear}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v) && v >= 0) setMaintenancePerYear(v);
              }}
              aria-label="Maintenance in naira a year"
              className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
            />
          </label>
        </div>
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
          {litresPerDay} litres a day × ₦{pricePerLitre.toLocaleString()} a litre ={' '}
          {naira(litresPerDay * pricePerLitre)} a day on fuel, plus {naira(maintenancePerYear)} a
          year on maintenance — <strong>{naira(litresPerDay * pricePerLitre * 365 + maintenancePerYear)} a year</strong>{' '}
          ({naira((litresPerDay * pricePerLitre * 365 + maintenancePerYear) / 12)} a month),{' '}
          <strong>{naira((litresPerDay * pricePerLitre * 365 + maintenancePerYear) * 10)}</strong>{' '}
          over 10 years, with no price rises assumed. A generator also needs replacing eventually;
          that cost is not in this figure.
          {money && (
            <>
              {' '}Over the same 10 years, solar costs about {naira(money.tenYearSolarCost)} — a
              saving of about {naira((litresPerDay * pricePerLitre * 365 + maintenancePerYear) * 10 - money.tenYearSolarCost)} against the generator.
            </>
          )}
        </p>
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
          Petrol prices move. If a litre costs 30% less or 30% more than
          today, the 10-year generator cost is{' '}
          <strong>{naira(genTenYearLow)}</strong> to{' '}
          <strong>{naira(genTenYearHigh)}</strong> (today:{' '}
          <strong>{naira(genYearly * 10)}</strong>). Solar&apos;s cost is fixed
          the day you buy it — that is the real comparison, not
          today&apos;s litre price.
        </p>
      </section>
    </div>
  );
}

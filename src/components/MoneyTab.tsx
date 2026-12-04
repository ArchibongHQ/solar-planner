import type { MoneyProjection } from '../engine/optimizer';
import { lineKwh, type LoadSummary } from '../engine/sizing';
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
}

export default function MoneyTab(props: Props) {
  const { load, price, money, nightShare, installedTotal, systemName } = props;

  if (load.items.length === 0 || !money || installedTotal == null) {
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
      </section>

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
    </div>
  );
}

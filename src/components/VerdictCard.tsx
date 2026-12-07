import type { EnergyNeed, LoadSummary, SystemSpec } from '../engine/sizing';
import { needForSystem, peakForSystem, whyNotSmaller } from '../engine/sizing';
import { fmt, naira, nairaShort, up1 } from '../lib/format';
import HelpButton from './HelpButton';

interface Props {
  load: LoadSummary;
  verdictIdx: number;
  systems: SystemSpec[];
  sunHours: number;
  stateName: string;
  nightShare: number;
  price: number;
  budget: number;
  gridMonthly: number;
  gridAnnual: number;
  equipmentTotal: number | null;
  installedTotal: number | null;
  suggestions: string[];
  onOpenSystem: (id: string) => void;
}

export default function VerdictCard(props: Props) {
  const {
    load,
    verdictIdx,
    systems,
    sunHours,
    stateName,
    nightShare,
    budget,
    equipmentTotal,
    installedTotal,
    suggestions,
    onOpenSystem,
  } = props;

  const hasLoad = load.items.length > 0;
  const outOfScope = verdictIdx < 0;
  const verdict = outOfScope ? null : systems[verdictIdx];
  // Largest design that is actually sold (the last entry is the
  // out-of-scope placeholder, not a system).
  const largest = systems.filter((s) => s.kind !== 'scope').at(-1);
  const need: EnergyNeed | null = verdict
    ? needForSystem(load, verdict, sunHours, nightShare)
    : null;
  const whySmaller =
    verdict && verdictIdx > 0
      ? whyNotSmaller(load, systems[verdictIdx - 1], sunHours, nightShare, systems)
      : '';

  const overBudget =
    verdict && equipmentTotal != null ? equipmentTotal > budget : false;
  const maxBar = Math.max(equipmentTotal ?? 0, budget) * 1.1 || 1;

  return (
    <section
      aria-label="Verdict"
      className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      {!hasLoad && (
        <div>
          <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">
            Your system
          </p>
          <h2 className="mt-1 text-2xl font-semibold">Tick an appliance to begin</h2>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Pick what you want to power and the planner will find the smallest
            system that covers it — and what it costs.
          </p>
        </div>
      )}

      {hasLoad && outOfScope && (
        <div>
          <p className="text-xs font-semibold tracking-wide text-red-600 uppercase dark:text-red-400">
            Bigger than this guide covers
          </p>
          <h2 className="mt-1 text-2xl font-semibold">Out of scope</h2>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            The largest design here is {largest ? `${largest.name} (${largest.inverterKw} kW, ${largest.batteryKwh} kWh, ${largest.pvKwp} kWp)` : 'the largest design'}. Your load needs more than
            that. Above 16 kW, or for three-phase, ask an installer for a custom
            design.
          </p>
          {suggestions.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm">
              {suggestions.map((s, i) => (
                <li key={i} className="flex gap-2">
                  <span aria-hidden className="text-accent-ink dark:text-accent">→</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {hasLoad && verdict && need && (
        <div>
          <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">
            Smallest system that covers it
          </p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <h2 className="text-2xl font-semibold">{verdict.name}</h2>
            <span className="text-sm text-stone-500 dark:text-stone-400">{verdict.tag}</span>
            <HelpButton helpId={`system:${verdict.id}`} label={verdict.name} />
          </div>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            {verdict.inverterKw} kW · {verdict.batteryKwh} kWh battery ·{' '}
            {verdict.pvKwp} kWp panels · {verdict.panels} panels, about{' '}
            {Math.round(verdict.roofM2)} m² of roof
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-stone-100 p-2 dark:bg-stone-800">
              <div className="font-mono text-lg font-medium">{fmt(load.peakW)}</div>
              <div className="text-xs text-stone-500 dark:text-stone-400">W peak</div>
            </div>
            <div className="rounded-lg bg-stone-100 p-2 dark:bg-stone-800">
              <div className="font-mono text-lg font-medium">{fmt(load.surgeW)}</div>
              <div className="text-xs text-stone-500 dark:text-stone-400">W surge</div>
            </div>
            <div className="rounded-lg bg-stone-100 p-2 dark:bg-stone-800">
              <div className="font-mono text-lg font-medium">{load.dailyKwh.toFixed(1)}</div>
              <div className="text-xs text-stone-500 dark:text-stone-400">kWh / day</div>
            </div>
          </div>

          {/* Cost vs budget */}
          <div className="mt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-stone-600 dark:text-stone-400">
                Equipment about{' '}
                <strong className="text-stone-900 dark:text-stone-100">
                  {naira(equipmentTotal ?? 0)}
                </strong>
                {installedTotal != null && (
                  <span>
                    {' '}· installed about {naira(installedTotal)}
                  </span>
                )}
              </span>
              <span className="text-sm text-stone-500 dark:text-stone-400">
                Budget {nairaShort(budget)}
              </span>
            </div>
            <div className="relative mt-1 h-3 overflow-visible rounded-full bg-stone-200 dark:bg-stone-700">
              <div
                className={`h-full rounded-full ${overBudget ? 'bg-red-500' : 'bg-accent'}`}
                style={{ width: `${Math.min(100, ((equipmentTotal ?? 0) / maxBar) * 100)}%` }}
              />
              <div
                className="absolute top-[-3px] h-[18px] w-[3px] rounded bg-stone-900 dark:bg-white"
                style={{ left: `calc(${(budget / maxBar) * 100}% - 1.5px)` }}
                title="Your budget"
              />
            </div>
            <p
              className={`mt-1.5 text-sm font-semibold ${
                overBudget ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {overBudget
                ? `Over budget by ${naira((equipmentTotal ?? 0) - budget)}`
                : `Within budget · ${nairaShort(budget - (equipmentTotal ?? 0))} to spare`}
            </p>
          </div>

          {/* You need vs it has — one table for sm and up, stacked rows
              below sm (S3: the three-column table ran cramped on
              mobile, values running together with no breathing room). */}
          <div className="mt-4 space-y-2 sm:hidden">
            {[
              {
                label: 'Inverter',
                helpId: 'comp:inverter',
                need: `${up1(peakForSystem(load, verdict.acAtOnce) / 800)} kW`,
                has: `${verdict.inverterKw} kW`,
              },
              {
                label: 'Lithium battery',
                helpId: 'comp:battery',
                need: `${up1(need.batteryKwh)} kWh`,
                has: `${verdict.batteryKwh} kWh`,
              },
              {
                label: 'Solar panels',
                helpId: 'comp:panels',
                need: `${up1(need.pvKwp)} kWp`,
                has: `${verdict.pvKwp} kWp`,
              },
            ].map((r) => (
              <div
                key={r.label}
                className="border-t border-stone-200 pt-2 text-sm first:border-t-0 first:pt-0 dark:border-stone-800"
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {r.label}
                  <HelpButton helpId={r.helpId} label={r.label} />
                </span>
                <p className="mt-0.5 font-mono">
                  You need {r.need} · {verdict.name} has {r.has}
                </p>
              </div>
            ))}
          </div>
          <table className="mt-4 hidden w-full text-sm sm:table">
            <thead>
              <tr className="text-left text-xs text-stone-500 uppercase dark:text-stone-400">
                <th className="py-1 font-medium">Part</th>
                <th className="py-1 font-medium">You need</th>
                <th className="py-1 font-medium">{verdict.name} has</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-stone-200 dark:border-stone-800">
                <td className="py-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    Inverter
                    <HelpButton helpId="comp:inverter" label="Inverter" />
                  </span>
                </td>
                <td className="py-1.5 font-mono">{up1(peakForSystem(load, verdict.acAtOnce) / 800)} kW</td>
                <td className="py-1.5 font-mono">{verdict.inverterKw} kW</td>
              </tr>
              <tr className="border-t border-stone-200 dark:border-stone-800">
                <td className="py-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    Lithium battery
                    <HelpButton helpId="comp:battery" label="Lithium battery" />
                  </span>
                </td>
                <td className="py-1.5 font-mono">{up1(need.batteryKwh)} kWh</td>
                <td className="py-1.5 font-mono">{verdict.batteryKwh} kWh</td>
              </tr>
              <tr className="border-t border-stone-200 dark:border-stone-800">
                <td className="py-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    Solar panels
                    <HelpButton helpId="comp:panels" label="Solar panels" />
                  </span>
                </td>
                <td className="py-1.5 font-mono">{up1(need.pvKwp)} kWp</td>
                <td className="py-1.5 font-mono">{verdict.pvKwp} kWp</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            Sized for {sunHours.toFixed(1)} good sun hours in {stateName}, with{' '}
            {Math.round(nightShare * 100)}% of your power used after sunset
            {verdict.idleW > 0
              ? `, plus ${(verdict.idleW * 24) / 1000} kWh a day for the inverter itself`
              : ''}
            .
          </p>

          {whySmaller && (
            <p className="mt-3 rounded-lg bg-accent/10 px-3 py-2 text-sm dark:bg-accent/10">
              <strong>Why not {systems[verdictIdx - 1].name}?</strong> {whySmaller}
            </p>
          )}
          {verdict.acMax > 0 && load.acCount > verdict.acAtOnce && (
            <p className="mt-2 text-sm">
              Run no more than <strong>{verdict.acAtOnce} air conditioner{verdict.acAtOnce > 1 ? 's' : ''} at once</strong> on {verdict.name}.
            </p>
          )}
          {suggestions.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm">
              {suggestions.map((s, i) => (
                <li key={i} className="flex gap-2">
                  <span aria-hidden className="text-accent-ink dark:text-accent">→</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={() => onOpenSystem(verdict.id)}
            className="mt-4 min-h-11 w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent hover:bg-accent-hover"
          >
            Open the {verdict.name} dashboard →
          </button>
        </div>
      )}

      {hasLoad && (
        <p className="mt-4 border-t border-stone-200 pt-3 text-sm text-stone-600 dark:border-stone-800 dark:text-stone-400">
          On the grid this load costs about{' '}
          <strong className="text-stone-900 dark:text-stone-100">
            {naira(props.gridMonthly)} a month
          </strong>{' '}
          ({fmt(load.dailyKwh * 30, 1)} kWh at ₦{props.price.toFixed(2)} per kWh) —{' '}
          {naira(props.gridAnnual)} a year.
        </p>
      )}
    </section>
  );
}

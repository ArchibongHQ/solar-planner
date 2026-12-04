/**
 * Solar generators as a setup category: a first-class setup choice
 * for a user who cannot afford a standard built setup. The user picks
 * a generator, then picks their loads, and this shows what it CAN
 * carry, what it WON'T power, and the items required to set it up
 * (panels, cables) — plus the standard built setup to graduate to
 * as the loads grow.
 *
 * Not a backup, not a buffer, not an add-on — and not the removed
 * buffered-system idea. The generator stands alone as the setup.
 */

import { useMemo } from 'react';
import type { LoadSummary, SystemSpec } from '../engine/sizing';
import {
  GENERATORS,
  generatorFits,
  generatorSetupItems,
  graduateTo,
  pickableGenerators,
  type GeneratorLevel,
} from '../engine/generator';
import { equipmentCost } from '../engine/sizing';
import { fmt, naira, naira100 } from '../lib/format';
import HelpButton from './HelpButton';

interface Props {
  load: LoadSummary;
  generatorId: string | null;
  onGeneratorChange: (id: string) => void;
  systems: SystemSpec[];
  sunHours: number;
  nightShare: number;
  /** The right-sized Balanced build, for when no named system fits. */
  balancedTotal: number | null;
  prices: Record<string, number>;
}

function stockLabel(stock: string): string {
  switch (stock) {
    case 'in':
      return 'In stock';
    case 'out':
      return 'Out of stock';
    case 'preorder':
      return 'Pre-order';
    case 'not-found':
      return 'Not found at Fouani/CDCare';
    default:
      return 'Price unverified';
  }
}

export default function GeneratorSetup(props: Props) {
  const { load, systems, sunHours, nightShare } = props;
  const options = useMemo(() => pickableGenerators(), []);
  const generator: GeneratorLevel | null =
    GENERATORS.find((g) => g.id === props.generatorId) ?? options[0] ?? null;
  const setup = useMemo(
    () => (generator ? generatorSetupItems(generator, props.prices) : null),
    [generator, props.prices],
  );
  const fit = useMemo(
    () =>
      generator && setup
        ? generatorFits(load, generator, sunHours, setup.panelsW)
        : null,
    [generator, setup, load, sunHours],
  );
  const graduate = useMemo(
    () => graduateTo(load, systems, sunHours, nightShare),
    [load, systems, sunHours, nightShare],
  );
  const graduateCost = graduate ? equipmentCost(graduate, props.prices).total : null;

  return (
    <section aria-label="Start with a solar generator" className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
      <div>
        <h2 className="flex items-center gap-1.5 text-lg font-semibold">
          Start with a solar generator
          <HelpButton helpId="comp:generator-setup" label="Start with a solar generator" />
        </h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          A generator is the starting point when a standard built setup is out of
          reach: pick a unit, pick your loads, and see what it carries — and what
          it will not. As your appliances grow, the planner shows the standard
          setup to graduate to.
        </p>
      </div>

      <label className="flex flex-col gap-1 text-sm font-medium">
        Your generator
        <select
          value={generator?.id ?? ''}
          onChange={(e) => props.onGeneratorChange(e.target.value)}
          className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
        >
          {options.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} — {g.capacityLabel}, {fmt(g.outputW ?? 0)} W,{' '}
              {g.price != null ? naira100(g.price) : 'Not priced'} ({stockLabel(g.stock)})
            </option>
          ))}
        </select>
      </label>

      {generator && (
        <p className="flex items-start gap-1.5 text-sm text-stone-600 dark:text-stone-400">
          <HelpButton helpId={`gen:${generator.id}`} label={generator.name} />
          <span>
            {generator.name} — {generator.capacityLabel} battery, {fmt(generator.outputW ?? 0)} W
            continuous output,{' '}
            {generator.price != null ? naira100(generator.price) : 'Not priced'}
            {generator.source ? ` at ${generator.source}` : ''} ({stockLabel(generator.stock)}).
            {generator.bundleOnly ? ' Only sold as a bundle with 4 × Jinko 650 W panels.' : ''}
          </span>
        </p>
      )}

      {fit && generator && (
        <>
          <div
            className={`rounded-lg p-3 text-sm ${
              fit.fits
                ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
                : 'bg-accent/10 text-accent-ink dark:bg-accent/10 dark:text-accent'
            }`}
          >
            {fit.fits ? (
              <p className="font-semibold">
                This generator carries your load: {fmt(fit.peakW)} W at once against{' '}
                {fmt(fit.outputW)} W output, and {fmt(fit.dailyKwh, 2)} kWh a day against a{' '}
                {fmt(fit.dailyBudgetKwh, 2)} kWh daily budget.
              </p>
            ) : (
              <p className="font-semibold">
                This generator does not cover your load — see what it will not power below,
                and the standard setup to graduate to.
              </p>
            )}
          </div>

          {fit.canCarry.length > 0 && (
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                What it CAN carry
                <HelpButton helpId="comp:generator-can" label="What it can carry" />
              </h3>
              <ul className="mt-1 space-y-0.5 text-sm">
                {fit.canCarry.map((c) => (
                  <li key={c.id}>
                    {c.name} — {fmt(c.watts)} W
                  </li>
                ))}
              </ul>
            </div>
          )}

          {fit.tooBig.length > 0 && (
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-red-700 dark:text-red-400">
                What it WON'T power
                <HelpButton helpId="comp:generator-wont" label="What it will not power" />
              </h3>
              <ul className="mt-1 space-y-0.5 text-sm">
                {fit.tooBig.map((t) => (
                  <li key={t.id}>
                    {t.name} — {fmt(t.watts)} W, more than this unit's {fmt(fit.outputW)} W
                    output. It can never run on this generator.
                  </li>
                ))}
              </ul>
            </div>
          )}

          {fit.energyShortfallKwh > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-red-700 dark:text-red-400">
                Too energy-hungry for its capacity
              </h3>
              <p className="mt-1 text-sm">
                Your load needs {fmt(fit.dailyKwh, 2)} kWh a day; this generator serves{' '}
                {fmt(fit.dailyBudgetKwh, 2)} kWh (usable battery + what the setup panels
                recharge) — short by {fmt(fit.energyShortfallKwh, 2)} kWh. The biggest
                energy users are{' '}
                {fit.biggestEnergyUsers.map((u) => `${u.name} (${fmt(u.kwh, 2)} kWh)`).join(', ')}.
              </p>
            </div>
          )}

          {setup && (
            <div>
              <h3 className="text-sm font-semibold">What you need to set it up</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {setup.items.map((item) => (
                  <li key={item.name} className="flex flex-wrap items-baseline justify-between gap-2">
                    <span>
                      {item.name} × {item.qty} {item.unit}
                      <span className="block text-xs text-stone-500 dark:text-stone-400">{item.note}</span>
                    </span>
                    <span className="font-semibold">
                      {item.cost == null ? 'Unpriced' : naira100(item.cost)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 border-t border-stone-200 pt-2 text-sm font-semibold dark:border-stone-800">
                {generator.price == null ? (
                  <>
                    Generator + setup: Not priced — this unit has no stocked
                    price, so no total is shown. The setup items above are
                    priced on their own.
                  </>
                ) : (
                  <>
                    Generator + setup: {naira100(generator.price + setup.total)}
                    {setup.unpricedCount > 0 && ` (${setup.unpricedCount} item${setup.unpricedCount === 1 ? '' : 's'} unpriced)`}
                  </>
                )}
              </p>
            </div>
          )}

          <div className="rounded-lg bg-accent/10 p-3 text-sm dark:bg-accent/10">
            <h3 className="flex items-center gap-1.5 font-semibold">
              Your scale-up path
              <HelpButton helpId="comp:generator-scaleup" label="Your scale-up path" />
            </h3>
            {graduate && graduateCost != null ? (
              <p className="mt-1">
                When you outgrow this generator, graduate to the {graduate.name} standard
                setup — {graduate.inverterKw} kW inverter, {graduate.batteryKwh} kWh battery,{' '}
                {graduate.pvKwp} kWp panels, about {naira(graduateCost)} for the equipment.
              </p>
            ) : props.balancedTotal != null ? (
              <p className="mt-1">
                No named standard system covers this load yet — the upgrade is the
                right-sized Balanced build, about {naira(props.balancedTotal)} for the
                equipment.
              </p>
            ) : (
              <p className="mt-1">
                No named standard system covers this load yet — the upgrade is a
                right-sized build, sized on the Compare tab.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

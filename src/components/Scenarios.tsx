/**
 * Solar Planner by ArchibongHQ — Scenarios (Phase 3).
 *
 * All 19 personas from src/data/scenarios.json. One click
 * pre-fills the planner (appliances + state + budget). The data is
 * lazy-loaded behind this tab (dynamic import, loading state).
 *
 * Honesty rules on this page:
 * - budgetNGN is the persona's STATED total, shown as a starting
 *   budget — never presented as our priced quote. Next to it, our
 *   engine's repriced Balanced total for the same load, on the
 *   recommended brands.
 * - The methodology note on each card explains OUR sizing basis
 *   (worst-month sun hours, duty factor), so the conservative
 *   sizing is understood, not mistaken for an error.
 * - Kano is sized on our states.json sun hours (yearly 6.0 h,
 *   worst month 5.5 h) — the 6.5 h figure on the persona page the
 *   personas were adapted from was not imported.
 * - The borehole pre-fill uses the 1 HP surface pump: no 0.5 HP
 *   pump entry exists in the catalogue yet, so none is invented.
 * - No payback figure is shown here.
 */
import { useEffect, useMemo, useState } from 'react';
import { createLazyLoader } from '../lib/lazyData';
import { calcLoad, idleKwhPerDay, sizeNeed } from '../engine/sizing';
import { optimizeBuilds, type PriceMap } from '../engine/optimizer';
import { DEFAULT_BRAND_SELECTION } from '../engine/brands';
import { APPLIANCES, stateInfo } from '../lib/planner';
import { naira } from '../lib/format';
import Reveal from './Reveal';

export interface ScenarioAppliance {
  id: string;
  qty: number;
  /** Hours per day this scenario runs the item (F2) — when present it
      overrides the catalogue hours for this scenario only. */
  hours?: number;
}

export interface Scenario {
  id: string;
  title: string;
  whoFor: string;
  state: string;
  budgetNGN: number;
  appliances: ScenarioAppliance[];
  methodology: string;
  kind: string;
}

interface ScenariosFile {
  scenarios: Scenario[];
}

const scenariosLoader = createLazyLoader<ScenariosFile>(() =>
  import('../data/scenarios.json'),
);

/** Our engine's Balanced total for a scenario's load, on the
    recommended brands — the repricing that replaces the persona's
    stated total as the price. Null when the load cannot be sized. */
function repricedTotal(scenario: Scenario, prices: PriceMap): number | null {
  const selections = scenario.appliances.flatMap((a) => {
    const lib = APPLIANCES.find((x) => x.id === a.id);
    if (!lib) return [];
    return [
      {
        id: lib.id,
        name: lib.name,
        watts: lib.watts,
        qty: a.qty,
        hoursPerDay: lib.kwhPerDay != null ? null : (a.hours ?? lib.hours),
        kwhPerDay: lib.kwhPerDay,
        surgeWatts: lib.surgeWatts,
        isAC: lib.isAC,
        isBigAC: lib.isBigAC,
        acKind: lib.acKind,
        dcOnly: lib.dcOnly,
        minTier: lib.minTier,
      },
    ];
  });
  if (selections.length === 0) return null;
  const load = calcLoad(selections);
  if (load.dailyKwh <= 0) return null;
  const info = stateInfo(scenario.state);
  const night = 0.5;
  const need = sizeNeed(
    load.dailyKwh,
    idleKwhPerDay(50),
    night,
    info.worst,
    undefined,
    load.nightKwh == null ? undefined : load.nightKwh + idleKwhPerDay(50) * night,
  );
  const builds = optimizeBuilds(load, need, prices, undefined, {
    brands: { ...DEFAULT_BRAND_SELECTION },
  });
  const balanced = builds.find((b) => b.variant === 'balanced');
  return balanced ? balanced.totalCost : null;
}

function ScenarioCard({
  scenario,
  prices,
  onApply,
  index,
}: {
  scenario: Scenario;
  prices: PriceMap;
  onApply: (scenario: Scenario) => void;
  index: number;
}) {
  const info = stateInfo(scenario.state);
  const total = useMemo(() => repricedTotal(scenario, prices), [scenario, prices]);
  const applianceNames = scenario.appliances.map((a) => {
    const lib = APPLIANCES.find((x) => x.id === a.id);
    return `${a.qty} × ${lib?.name ?? a.id}`;
  });

  return (
    <Reveal stagger={index % 6}>
      <article className="flex h-full flex-col gap-2 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
        <h3 className="font-semibold">{scenario.title}</h3>
        <p className="text-sm text-stone-600 dark:text-stone-400">{scenario.whoFor}</p>
        <p className="text-sm">
          {scenario.state} — sized for the worst month ({info.worstMonth},{' '}
          {info.worst.toFixed(1)} good sun hours a day; yearly average {info.yearly.toFixed(1)} h).
        </p>
        <ul className="space-y-0.5 text-sm text-stone-700 dark:text-stone-300">
          {applianceNames.map((n) => (
            <li key={n}>· {n}</li>
          ))}
        </ul>
        <p className="text-sm">
          <strong>Stated budget:</strong> {naira(scenario.budgetNGN)} — the persona&apos;s stated
          total, carried as a starting budget, not our priced quote.
        </p>
        {total != null && (
          <p className="text-sm">
            <strong>Our price for this load:</strong> {naira(total)} for the Balanced build on
            the recommended brands (Deye / Pylontech / Jinko).
          </p>
        )}
        {scenario.id === 'borehole-pump-abuja' && (
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Pre-filled with the 1 HP surface pump. There is no 0.5 HP pump entry in the
            catalogue yet, so a smaller pump is not modelled here.
          </p>
        )}
        <p className="text-xs text-stone-500 dark:text-stone-400">{scenario.methodology}</p>
        <button
          type="button"
          onClick={() => onApply(scenario)}
          className="mt-auto min-h-11 self-start rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover sm:min-h-10"
        >
          Use this scenario
        </button>
      </article>
    </Reveal>
  );
}

interface Props {
  prices: PriceMap;
  onApply: (scenario: Scenario) => void;
}

export default function Scenarios({ prices, onApply }: Props) {
  const [scenarios, setScenarios] = useState<Scenario[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    scenariosLoader
      .load()
      .then((file) => {
        if (!cancelled) setScenarios(file.scenarios);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) {
    return (
      <p className="text-sm text-stone-600 dark:text-stone-400">
        The scenarios could not be loaded. Try the tab again — nothing else on the page is affected.
      </p>
    );
  }
  if (scenarios == null) {
    return <p className="text-sm text-stone-600 dark:text-stone-400">Loading scenarios…</p>;
  }

  const guides = scenarios.filter((s) => s.kind === 'kva-envelope');
  const rivers = stateInfo('Rivers');
  const bayelsa = stateInfo('Bayelsa');

  return (
    <div className="space-y-8">
      <Reveal>
        <div>
          <h2 className="text-lg font-semibold">Scenarios</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {scenarios.length} typical homes and businesses. One click pre-fills the planner with
            that home&apos;s load, state and starting budget — then change any item to match the
            real home and the sizing follows.
          </p>
        </div>
      </Reveal>

      <Reveal>
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <h3 className="font-semibold">Why the planner sizes for the worst month</h3>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Panels are sized on the lowest sun month, not the yearly average, so the system still
            covers the load in the cloudiest month. In the South-South rainy season that matters
            most: Rivers gets {rivers.worst.toFixed(1)} good sun hours a day in{' '}
            {rivers.worstMonth} (yearly average {rivers.yearly.toFixed(1)} h) and Bayelsa{' '}
            gets {bayelsa.worst.toFixed(1)} h in {bayelsa.worstMonth} (yearly average{' '}
            {bayelsa.yearly.toFixed(1)} h). A system sized on the yearly average would fall
            short for weeks every rainy season.
          </p>
        </section>
      </Reveal>

      {guides.length > 0 && (
        <section>
          <h3 className="font-semibold">What can X kVA power — the envelopes</h3>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            The loads below are what a 3, 5 and 7.5 kVA system can carry in this planner. Pick
            one to load it into the planner and see the system it sizes.
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-3">
            {guides.map((g, i) => (
              <ScenarioCard key={g.id} scenario={g} prices={prices} onApply={onApply} index={i} />
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className="font-semibold">All scenarios</h3>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          The three kVA guides above are part of the {scenarios.length}; the rest are below.
        </p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {scenarios
            .filter((s) => s.kind !== 'kva-envelope')
            .map((s, i) => (
              <ScenarioCard key={s.id} scenario={s} prices={prices} onApply={onApply} index={i} />
            ))}
        </div>
      </section>
    </div>
  );
}

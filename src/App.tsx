import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  calcLoad,
  equipmentCost,
  gridCost,
  idleKwhPerDay,
  needForSystem,
  sizeNeed,
  smallestFitting,
  type LoadSummary,
  type SystemSpec,
} from './engine/sizing';
import {
  installedCost,
  moneyProjection,
  optimizeBuilds,
  type PriceEntry,
  type PriceMap,
} from './engine/optimizer';
import { runtimeHours } from './engine/runtime';
import type { PriceBasis } from './engine/brands';
import { applySchedule, removeItemFromSchedule, type Schedule, type WhenChoice } from './engine/schedule';
import { pickableGenerators } from './engine/generator';
import {
  recommendBosMode,
  type BosChoice,
  type BosInput,
} from './engine/bos';
import AppliancePicker from './components/AppliancePicker';
import ScheduleBuilder from './components/ScheduleBuilder';
import GeneratorSetup from './components/GeneratorSetup';
import VerdictCard from './components/VerdictCard';
import Comparison from './components/Comparison';
import MoneyTab from './components/MoneyTab';
import SystemDashboard from './components/SystemDashboard';
import Dashboard from './components/Dashboard';
import PricesPage from './components/PricesPage';
import BrandPicker from './components/BrandPicker';
import RealBuilds from './components/RealBuilds';
import Scenarios, { type Scenario } from './components/Scenarios';
import HowItWorks from './components/HowItWorks';
import ScamWatch from './components/ScamWatch';
import SubmitBuild from './components/SubmitBuild';
import Privacy from './components/Privacy';
import {
  APPLIANCES,
  BANDS,
  STATES,
  WHEN_OPTIONS,
  applyPresetSchedule,
  defaultState,
  nextOwnId,
  nightShare,
  selectionsOf,
  shareQuery,
  stateFromQuery,
  stateInfo,
  stateToQuery,
  type CustomAppliance,
  type PlannerState,
  type WhenId,
} from './lib/planner';
import { storageGet, storageSet } from './lib/storage';
import { buildsLoader, medianBuildTotal, type RealBuild } from './lib/builds';
import { naira } from './lib/format';
import { buildReportHtml } from './lib/report';
import systemsData from './data/systems.json';
import pricesData from './data/prices.json';

const SYSTEMS = systemsData.systems as unknown as SystemSpec[];
const PRICE_MAP: PriceMap = Object.fromEntries(
  pricesData.prices.map((p) => [
    p.id,
    { id: p.id, name: p.name, plain: p.plain, price: p.price, note: p.note, range: p.range, source: p.source, stock: (p as unknown as PriceEntry).stock },
  ]),
);
const PRICE_NUMBERS: Record<string, number> = Object.fromEntries(
  pricesData.prices.map((p) => [p.id, p.price]),
);
// The JSON import widens `stock` to string; the values are the
// PriceEntry stock union, so the cast is exact, not a loose one.
const PRICES: PriceEntry[] = pricesData.prices as unknown as PriceEntry[];

type Tab = 'planner' | 'compare' | 'money' | 'system' | 'dashboard' | 'prices' | 'real-builds' | 'scenarios' | 'how-it-works' | 'scam-watch' | 'submit' | 'privacy';

/** "Drop the X" suggestions when the load is out of scope or over budget. */
function dropSuggestions(
  load: LoadSummary,
  systems: SystemSpec[],
  sunHours: number,
  night: number,
  budget: number,
): string[] {
  const out: string[] = [];
  const verdictIdx = smallestFitting(load, systems, sunHours, night);
  const verdictCost =
    verdictIdx >= 0 ? equipmentCost(systems[verdictIdx], PRICE_NUMBERS).total : Infinity;
  const overScope = verdictIdx < 0;
  const overBudget = verdictCost > budget;

  for (const item of load.items) {
    if (out.length >= 3) break;
    // Try one fewer, then none at all.
    for (const qty of [item.qty - 1, 0]) {
      if (qty < 0 || qty === item.qty) continue;
      const trial = load.items.map((a) =>
        a.id === item.id ? { ...a, qty } : a,
      );
      const trialLoad = calcLoad(trial.filter((a) => a.qty > 0));
      if (trialLoad.items.length === 0) continue;
      const idx = smallestFitting(trialLoad, systems, sunHours, night);
      if (idx < 0) continue;
      const cost = equipmentCost(systems[idx], PRICE_NUMBERS).total;
      if (overScope) {
        out.push(
          `${qty === 0 ? 'Drop' : 'Cut'} the ${item.name ?? item.id}${qty > 0 ? ` from ${item.qty} to ${qty}` : ''} and ${systems[idx].name} covers the rest for about ${naira(cost)}.`,
        );
        break;
      }
      if (overBudget && idx < verdictIdx && cost <= budget) {
        out.push(
          `${qty === 0 ? 'Drop' : 'Cut'} the ${item.name ?? item.id}${qty > 0 ? ` from ${item.qty} to ${qty}` : ''} and ${systems[idx].name} covers the rest for about ${naira(cost)} — inside your budget.`,
        );
        break;
      }
    }
  }
  return [...new Set(out)];
}

export default function App() {
  const [planner, setPlanner] = useState<PlannerState>(() => {
    if (typeof window === 'undefined') return defaultState();
    // A malformed share link must never stop the app mounting.
    try {
      return stateFromQuery(window.location.search);
    } catch {
      return defaultState();
    }
  });
  const [tab, setTab] = useState<Tab>('planner');
  const [systemId, setSystemId] = useState<string | null>(null);
  /** The user's protection choice per system/build, keyed
      `system:<id>` or `build:<variant>`. Absent = the recommended
      mode for that build, with no lines excluded. */
  const [bosChoices, setBosChoices] = useState<Record<string, BosChoice>>({});
  const bosChoiceFor = useCallback(
    (key: string, input: BosInput): BosChoice =>
      bosChoices[key] ?? { mode: recommendBosMode(input, PRICE_NUMBERS).mode, selection: {} },
    [bosChoices],
  );
  const setBosChoice = (key: string, c: BosChoice) =>
    setBosChoices((prev) => ({ ...prev, [key]: c }));
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = storageGet('solar-planner-theme');
    if (saved) return saved === 'dark';
    if (typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [copied, setCopied] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  /** Median of the real builds, computed from builds.json (F6) —
      loaded when the Money tab opens, so the first bundle stays
      lean. Null until loaded; MoneyTab hides the benchmark then. */
  const [medianBuild, setMedianBuild] = useState<number | null>(null);
  useEffect(() => {
    if (tab !== 'money' || medianBuild != null) return;
    let cancelled = false;
    buildsLoader
      .load()
      .then((file) => {
        if (!cancelled) setMedianBuild(medianBuildTotal(file.builds));
      })
      .catch(() => {
        // Median stays null; the benchmark stays hidden, not wrong.
      });
    return () => {
      cancelled = true;
    };
  }, [tab, medianBuild]);
  /** A real build loaded from the Real Builds page: its total becomes
      the planner budget and its spec is shown as a banner until
      dismissed. */
  const [loadedBuild, setLoadedBuild] = useState<{
    id: string;
    total: number;
    inverterKva: number;
    batteryKwh: number;
  } | null>(null);

  // Theme
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    storageSet('solar-planner-theme', dark ? 'dark' : 'light');
  }, [dark]);

  // Keep the shareable URL in step with the planner. A sandboxed
  // iframe can refuse replaceState, and an over-long serialisation
  // is not worth storing — either way the sync is skipped and the
  // in-memory plan is unaffected.
  useEffect(() => {
    const query = shareQuery(planner);
    if (query == null) return;
    try {
      window.history.replaceState(null, '', `${window.location.pathname}?${query}`);
    } catch {
      // The URL cannot be updated here — the plan itself is fine.
    }
  }, [planner]);

  const selections = useMemo(() => selectionsOf(planner), [planner]);
  const night = nightShare(planner.when);
  // The schedule (and the per-item WHEN choices) change the peak and
  // the night energy the sizing is done against — everything downstream
  // (verdict, builds, money) follows this one load.
  const load = useMemo(
    () => applySchedule(calcLoad(selections), planner.schedule, planner.whenMap, night),
    [selections, planner.schedule, planner.whenMap, night],
  );
  const verdictIdx = useMemo(
    () => smallestFitting(load, SYSTEMS, planner.sunHours, night),
    [load, planner.sunHours, night],
  );
  const verdict = verdictIdx >= 0 ? SYSTEMS[verdictIdx] : null;
  const verdictNeed = useMemo(
    () => (verdict ? needForSystem(load, verdict, planner.sunHours, night) : null),
    [verdict, load, planner.sunHours, night],
  );
  const grid = useMemo(() => gridCost(load.dailyKwh, planner.price), [load, planner.price]);
  const optimizerNeed = useMemo(
    () =>
      sizeNeed(
        load.dailyKwh,
        idleKwhPerDay(50),
        night,
        planner.sunHours,
        undefined,
        load.nightKwh == null ? undefined : load.nightKwh + idleKwhPerDay(50) * night,
      ),
    [load, night, planner.sunHours],
  );
  const builds = useMemo(
    () =>
      optimizeBuilds(load, optimizerNeed, PRICE_MAP, undefined, {
        brands: planner.brands,
        basis: planner.basis,
      }),
    [load, optimizerNeed, planner.brands, planner.basis],
  );
  /** The right-sized DC build, when the load is DC-only (no inverter). */
  const dcBalanced = load.dcOnly
    ? (builds.find((b) => b.variant === 'balanced') ?? null)
    : null;
  const equipmentTotals = useMemo(
    () =>
      Object.fromEntries(
        SYSTEMS.map((s) => {
          const input: BosInput = {
            kind: s.kind === 'built' ? 'built' : 'kit',
            panels: s.panels,
            batteryKwh: s.batteryKwh,
            batteryVoltageV: s.batteryVoltageV ?? null,
            inverterKw: s.inverterKw,
            continuousW: s.continuousW,
          };
          const choice = bosChoiceFor(`system:${s.id}`, input);
          return [
            s.id,
            equipmentCost(s, PRICE_NUMBERS, choice.selection, choice.mode).total,
          ];
        }),
      ),
    [bosChoiceFor],
  );
  const installedTotals = useMemo(
    () =>
      Object.fromEntries(
        SYSTEMS.map((s) => {
          const input: BosInput = {
            kind: s.kind === 'built' ? 'built' : 'kit',
            panels: s.panels,
            batteryKwh: s.batteryKwh,
            batteryVoltageV: s.batteryVoltageV ?? null,
            inverterKw: s.inverterKw,
            continuousW: s.continuousW,
          };
          const choice = bosChoiceFor(`system:${s.id}`, input);
          return [
            s.id,
            installedCost(s, PRICE_MAP, choice.selection, choice.mode).total,
          ];
        }),
      ),
    [bosChoiceFor],
  );
  const verdictBosInput: BosInput | null = verdict
    ? {
        kind: verdict.kind === 'built' ? 'built' : 'kit',
        panels: verdict.panels,
        batteryKwh: verdict.batteryKwh,
        batteryVoltageV: verdict.batteryVoltageV ?? null,
        inverterKw: verdict.inverterKw,
        continuousW: verdict.continuousW,
      }
    : null;
  const verdictChoice =
    verdict && verdictBosInput
      ? bosChoiceFor(`system:${verdict.id}`, verdictBosInput)
      : null;
  const verdictInstalled = verdict
    ? installedCost(verdict, PRICE_MAP, verdictChoice?.selection, verdictChoice?.mode)
    : null;
  const verdictBatteryCost = useMemo(() => {
    if (!verdict) return 0;
    return verdict.parts.reduce((sum, p) => {
      const entry = PRICE_MAP[p.priceId];
      if (!entry) return sum;
      return entry.plain === 'Lithium battery' || entry.plain === 'Power station'
        ? sum + entry.price * p.qty
        : sum;
    }, 0);
  }, [verdict]);
  const money = useMemo(
    () =>
      verdict && verdictInstalled
        ? moneyProjection(load.dailyKwh, planner.price, verdictInstalled.total, verdictBatteryCost)
        : null,
    [verdict, verdictInstalled, load, planner.price, verdictBatteryCost],
  );
  const suggestions = useMemo(
    () => dropSuggestions(load, SYSTEMS, planner.sunHours, night, planner.budget),
    [load, planner.sunHours, night, planner.budget],
  );
  // The dashboard shows the system the planner picked; when nothing
  // fits, the largest design, with the shortfall shown honestly.
  const liveSystems = SYSTEMS.filter((s) => s.kind !== 'scope');
  const largestLive = liveSystems[liveSystems.length - 1];
  const dashboardSystem =
    SYSTEMS.find((s) => s.id === systemId) ?? verdict ?? largestLive;
  const dashboardBosInput: BosInput = {
    kind: dashboardSystem.kind === 'built' ? 'built' : 'kit',
    panels: dashboardSystem.panels,
    batteryKwh: dashboardSystem.batteryKwh,
    batteryVoltageV: dashboardSystem.batteryVoltageV ?? null,
    inverterKw: dashboardSystem.inverterKw,
    continuousW: dashboardSystem.continuousW,
  };
  const dashboardChoice = bosChoiceFor(`system:${dashboardSystem.id}`, dashboardBosInput);
  const dashboardInstalled = installedCost(
    dashboardSystem,
    PRICE_MAP,
    dashboardChoice.selection,
    dashboardChoice.mode,
  );
  const pickedSystem = verdict ?? largestLive;

  const patch = (p: Partial<PlannerState>) => setPlanner((s) => ({ ...s, ...p }));
  const patchSel = (id: string, p: Partial<{ on: boolean; qty: number; hours: number | null }>) =>
    setPlanner((s) => ({ ...s, sel: { ...s.sel, [id]: { ...s.sel[id], ...p } } }));
  const onHours = (id: string, d: number) => {
    const cur = planner.sel[id]?.hours ?? 0;
    const next = Math.max(0.5, Math.min(24, Math.round((cur + d) * 2) / 2));
    patchSel(id, { hours: next });
  };
  const onWhen = (id: string, when: WhenChoice) =>
    setPlanner((s) => ({ ...s, whenMap: { ...s.whenMap, [id]: when } }));
  const onScheduleChange = (schedule: Schedule) => patch({ schedule });
  const onApplyPreset = () => setPlanner((s) => applyPresetSchedule(s));
  /** Switching an appliance off also unschedules it — a step that
      loses its last item disappears. */
  const onToggle = (id: string) =>
    setPlanner((s) => {
      const on = !s.sel[id]?.on;
      if (on) return { ...s, sel: { ...s.sel, [id]: { ...s.sel[id], on: true } } };
      return {
        ...s,
        sel: { ...s.sel, [id]: { ...s.sel[id], on: false } },
        schedule: removeItemFromSchedule(s.schedule, id),
      };
    });

  const shareUrl = `${window.location.origin}${window.location.pathname}?${stateToQuery(planner)}`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      window.prompt('Copy this link:', shareUrl);
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  const downloadReport = () => {
    setReportError(null);
    try {
      const html = buildReportHtml(
        planner,
        load,
        verdict,
        verdict ? equipmentTotals[verdict.id] : null,
        grid.monthlyCost,
        verdict && verdictBosInput && verdictChoice
          ? { choice: verdictChoice, input: verdictBosInput }
          : null,
        {
          build: builds.find((b) => b.variant === 'balanced') ?? null,
          brands: planner.brands,
          basis: planner.basis,
        },
      );
      const blob = new Blob([html], { type: 'text/html' });
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = 'solar-plan.html';
      // The anchor must be in the document for the download to start
      // in Firefox and Safari, and the object URL must outlive the
      // click — revoking it synchronously aborts the download there.
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setReportError(
        'The report could not be downloaded in this browser — try the Copy link button instead.',
      );
    }
  };
  const whatsappText = verdict
    ? `My solar plan (${planner.state}): ${verdict.name} — ${verdict.inverterKw} kW, ${verdict.batteryKwh} kWh battery, ${verdict.pvKwp} kWp panels, about ${naira(equipmentTotals[verdict.id])} for ${load.dailyKwh.toFixed(1)} kWh/day. ${shareUrl}`
    : `My solar plan (${planner.state}): ${load.dailyKwh.toFixed(1)} kWh/day. ${shareUrl}`;

  const openSystem = (id: string) => {
    setSystemId(id);
    setTab('system');
    window.scrollTo({ top: 0 });
  };

  /** One click pre-fills the planner from a scenario: its appliances
      (with the scenario's hours where it states them, else the
      library's hours), its state (worst-month sun) and its stated
      budget as the starting budget. */
  const applyScenario = (scenario: Scenario) => {
    setPlanner((s) => {
      const sel = { ...s.sel };
      for (const a of APPLIANCES) sel[a.id] = { ...sel[a.id], on: false };
      for (const item of scenario.appliances) {
        const lib = APPLIANCES.find((a) => a.id === item.id);
        if (!lib) continue;
        sel[item.id] = { on: true, qty: item.qty, hours: item.hours ?? lib.hours };
      }
      const info = stateInfo(scenario.state);
      return {
        ...s,
        sel,
        custom: [],
        whenMap: {},
        schedule: { enabled: false, steps: [] },
        state: scenario.state,
        sunHours: info.worst,
        sunEdited: false,
        budget: scenario.budgetNGN,
      };
    });
    setLoadedBuild(null);
    setTab('planner');
    window.scrollTo({ top: 0 });
  };

  /** "See how long it lasts for my home": the build's total becomes
      the budget and its spec is shown as a banner on the Planner tab,
      where the user picks their own appliances to see what it takes
      to run them. */
  const loadRealBuild = (build: RealBuild) => {
    setLoadedBuild({
      id: build.id,
      total: build.totalPaidNGN,
      inverterKva: build.inverterKva,
      batteryKwh: build.batteryKwh,
    });
    setPlanner((s) => ({ ...s, budget: build.totalPaidNGN }));
    setTab('planner');
    window.scrollTo({ top: 0 });
  };

  const setBasis = (basis: PriceBasis) => patch({ basis });

  const info = stateInfo(planner.state);
  // Navigation, grouped (C1): Plan tools / Learn / Data. The
  // Design Taste pass owns the nav design; the grouping is the
  // structure, so the twelfth tab does not land as an accident.
  const tabGroups: { label: string; tabs: { id: Tab; label: string }[] }[] = [
    {
      label: 'Plan tools',
      tabs: [
        { id: 'planner', label: 'Planner' },
        { id: 'compare', label: 'Compare' },
        { id: 'money', label: 'Money' },
        { id: 'system', label: 'System' },
        { id: 'dashboard', label: 'Dashboard' },
      ],
    },
    {
      label: 'Learn',
      tabs: [
        { id: 'real-builds', label: 'Real Builds' },
        { id: 'scenarios', label: 'Scenarios' },
        { id: 'how-it-works', label: 'How it works' },
        { id: 'scam-watch', label: 'Scam watch' },
        { id: 'submit', label: 'Submit a build' },
        { id: 'privacy', label: 'Privacy' },
      ],
    },
    { label: 'Data', tabs: [{ id: 'prices', label: 'Prices' }] },
  ];

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <header className="border-b border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <span className="sun-disc" aria-hidden="true" />
              Solar Planner
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400">
              by ArchibongHQ — pick your appliances and budget, and find the
              solar design that fits your Nigerian home.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
            >
              {copied ? (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 12.5l5 5L20 6.5" />
                  </svg>
                  Link copied
                </>
              ) : (
                'Copy link'
              )}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
            >
              Share on WhatsApp
            </a>
            <button
              type="button"
              onClick={downloadReport}
              className="min-h-11 rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover sm:min-h-10"
            >
              Download report
            </button>
            {reportError && (
              <p role="alert" className="w-full text-sm text-red-600 dark:text-red-400">
                {reportError}
              </p>
            )}
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
            >
              {dark ? (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                  </svg>
                  Light
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />
                  </svg>
                  Dark
                </>
              )}
            </button>
          </div>
        </div>
        {/* One scrollable tab row (shared token pattern): all 11 tabs in
            group order, no wrapping, no group-label stack. Group labels
            survive as screen-reader group names only; the right-edge
            fade is the scroll affordance. */}
        <nav className="relative mx-auto max-w-5xl px-4 pb-3" aria-label="Sections">
          <div className="planner-tabs">
            {tabGroups.map((g) => (
              <div
                key={g.label}
                role="group"
                aria-label={g.label}
                className="flex flex-none gap-1.5"
              >
                {g.tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    aria-current={tab === t.id ? 'page' : undefined}
                    className={`min-h-11 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap ${
                      tab === t.id
                        ? 'bg-accent text-on-accent'
                        : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <span aria-hidden="true" className="planner-tabs-fade absolute inset-y-0 right-4 w-4" />
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {tab === 'planner' && loadedBuild && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-white p-4 text-sm dark:border-stone-800 dark:bg-stone-900">
            <p>
              <strong>Loaded a real build as your budget:</strong>{' '}
              {naira(loadedBuild.total)} · {loadedBuild.inverterKva} kVA inverter ·{' '}
              {loadedBuild.batteryKwh} kWh battery. Its battery lasts{' '}
              {runtimeHours(loadedBuild.batteryKwh, 'lithium').at200W} h at 200 W,{' '}
              {runtimeHours(loadedBuild.batteryKwh, 'lithium').at500W} h at 500 W and{' '}
              {runtimeHours(loadedBuild.batteryKwh, 'lithium').at1000W} h at 1000 W (usable energy
              only). Pick your appliances below and the planner sizes what it would take to run
              them.
            </p>
            <button
              type="button"
              onClick={() => setLoadedBuild(null)}
              className="ml-auto min-h-11 rounded-full border border-stone-300 px-3 py-1 text-xs font-semibold hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
            >
              Dismiss
            </button>
          </div>
        )}
        {tab === 'planner' && (
          <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
            <div className="space-y-6">
              {/* Setup type: a standard built system, or a solar generator
                  as the starting point. */}
              <section
                aria-label="Your setup"
                className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
              >
                <h2 className="text-lg font-semibold">Your setup</h2>
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Setup type">
                  <button
                    type="button"
                    onClick={() => patch({ setup: 'standard' })}
                    aria-pressed={planner.setup === 'standard'}
                    className={`min-h-11 rounded-full border px-3 py-1.5 text-sm font-semibold sm:min-h-10 ${
                      planner.setup === 'standard'
                        ? 'border-accent bg-accent text-on-accent'
                        : 'border-stone-300 hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800'
                    }`}
                  >
                    Standard built setup
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patch({
                        setup: 'generator',
                        generatorId:
                          planner.generatorId ?? pickableGenerators()[0]?.id ?? null,
                      })
                    }
                    aria-pressed={planner.setup === 'generator'}
                    className={`min-h-11 rounded-full border px-3 py-1.5 text-sm font-semibold sm:min-h-10 ${
                      planner.setup === 'generator'
                        ? 'border-accent bg-accent text-on-accent'
                        : 'border-stone-300 hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800'
                    }`}
                  >
                    Start with a solar generator
                  </button>
                </div>
                <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
                  {planner.setup === 'generator'
                    ? 'A generator is the starting point when a standard setup is out of reach — pick a unit, pick your loads, and the planner shows what it carries and what it will not, plus the standard setup to graduate to.'
                    : 'A built system: panels, inverter, battery and protection, sized to your load and installed on the roof.'}
                </p>
              </section>

              {/* Settings */}
              <section
                aria-label="Your situation"
                className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
              >
                <h2 className="text-lg font-semibold">Your situation</h2>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Your state
                    <select
                      value={planner.state}
                      onChange={(e) => {
                        const name = e.target.value;
                        patch({ state: name, sunHours: stateInfo(name).worst, sunEdited: false });
                      }}
                      className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                    >
                      {STATES.map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs font-normal text-stone-500 dark:text-stone-400">
                      {planner.sunEdited
                        ? 'Your own figure — the lowest month here is ' +
                          `${info.worst.toFixed(1)} h (${info.worstMonth}), yearly average ${info.yearly.toFixed(1)} h.`
                        : `Sized for ${info.worstMonth}, the lowest month (${info.worst.toFixed(1)} good sun hours a day). Yearly average ${info.yearly.toFixed(1)} h.`}
                    </span>
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Good sun hours a day
                    <input
                      type="number"
                      min={2}
                      max={8}
                      step={0.1}
                      value={planner.sunHours}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v))
                          patch({ sunHours: Math.min(8, Math.max(2, v)), sunEdited: true });
                      }}
                      className="w-32 rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                    />
                    <span className="text-xs font-normal text-stone-500 dark:text-stone-400">
                      Change it if you know yours.
                    </span>
                  </label>
                  <div className="flex flex-col gap-1 text-sm font-medium">
                    What you pay per kWh
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tariff band">
                      {BANDS.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => patch({ price: b.price, band: b.id })}
                          aria-pressed={planner.band === b.id}
                          className={`min-h-11 rounded-full border px-2.5 py-1 text-xs font-semibold sm:min-h-10 ${
                            planner.band === b.id
                              ? 'border-accent bg-accent text-on-accent'
                              : 'border-stone-300 hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800'
                          }`}
                        >
                          Band {b.id} · ₦{b.price}
                        </button>
                      ))}
                    </div>
                    <label className="mt-1 flex items-center gap-1 text-xs font-normal text-stone-500 dark:text-stone-400">
                      Or type yours: ₦
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={planner.price}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isNaN(v) && v >= 0) patch({ price: v, band: 'custom' });
                        }}
                        className="w-24 rounded-md border border-stone-300 bg-white px-2 py-1 text-sm dark:border-stone-700 dark:bg-stone-900"
                      />
                      / kWh
                    </label>
                  </div>
                  <div className="flex flex-col gap-1 text-sm font-medium">
                    When you use most of your power
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Usage pattern">
                      {WHEN_OPTIONS.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => patch({ when: w.id as WhenId })}
                          aria-pressed={planner.when === w.id}
                          className={`min-h-11 rounded-full border px-2.5 py-1 text-xs font-semibold sm:min-h-10 ${
                            planner.when === w.id
                              ? 'border-accent bg-accent text-on-accent'
                              : 'border-stone-300 hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800'
                          }`}
                        >
                          {w.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Your budget
                    <span className="flex items-center gap-1">
                      ₦
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={planner.budget}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10);
                          if (!Number.isNaN(v) && v > 0) patch({ budget: v });
                        }}
                        className="w-40 rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                      />
                    </span>
                    <span className="flex gap-1.5">
                      {[1000000, 3000000, 5000000, 10000000].map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => patch({ budget: b })}
                          className={`min-h-11 min-w-11 rounded-full border px-2 py-0.5 text-xs font-semibold sm:min-h-10 ${
                            planner.budget === b
                              ? 'border-accent bg-accent text-on-accent'
                              : 'border-stone-300 hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800'
                          }`}
                        >
                          ₦{b / 1000000}m
                        </button>
                      ))}
                    </span>
                  </label>
                </div>
              </section>

              <AppliancePicker
                state={planner}
                systems={SYSTEMS}
                onToggle={onToggle}
                onQty={(id, d) =>
                  patchSel(id, { qty: Math.max(1, (planner.sel[id]?.qty ?? 1) + d) })
                }
                onHours={onHours}
                onWhen={onWhen}
                onRemoveCustom={(id) =>
                  setPlanner((s) => ({
                    ...s,
                    custom: s.custom.filter((c) => c.id !== id),
                    // Removing an appliance unschedules it, like
                    // switching a built-in one off.
                    schedule: removeItemFromSchedule(s.schedule, id),
                  }))
                }
                onToggleCustom={(id) =>
                  setPlanner((s) => {
                    const turningOff = s.custom.find((c) => c.id === id)?.on ?? false;
                    return {
                      ...s,
                      custom: s.custom.map((c) => (c.id === id ? { ...c, on: !c.on } : c)),
                      schedule: turningOff
                        ? removeItemFromSchedule(s.schedule, id)
                        : s.schedule,
                    };
                  })
                }
                onQtyCustom={(id, d) =>
                  setPlanner((s) => ({
                    ...s,
                    custom: s.custom.map((c) =>
                      c.id === id ? { ...c, qty: Math.max(1, c.qty + d) } : c,
                    ),
                  }))
                }
                onHoursCustom={(id, d) =>
                  setPlanner((s) => ({
                    ...s,
                    custom: s.custom.map((c) =>
                      c.id === id
                        ? { ...c, hours: Math.max(0.5, Math.min(24, Math.round((c.hours + d) * 2) / 2)) }
                        : c,
                    ),
                  }))
                }
                onAddCustom={(c: Omit<CustomAppliance, 'id' | 'on'>) => {
                  // The id comes from the state at the moment of
                  // adding, never from a counter — a share link
                  // restores customs as own1…ownN, and a bare counter
                  // would hand the next add an id already taken.
                  setPlanner((s) => ({
                    ...s,
                    custom: [...s.custom, { ...c, id: nextOwnId(s.custom), on: true }],
                  }));
                }}
              />

              <ScheduleBuilder
                state={planner}
                selections={selections}
                nightShare={night}
                onScheduleChange={onScheduleChange}
                onApplyPreset={onApplyPreset}
                onHours={onHours}
              />

              <BrandPicker
                selection={planner.brands}
                onChange={(brands) => patch({ brands })}
                prices={PRICE_MAP}
                basis={planner.basis}
              />
            </div>

            <div className="lg:sticky lg:top-4">
              {planner.setup === 'generator' ? (
                <GeneratorSetup
                  load={load}
                  generatorId={planner.generatorId}
                  onGeneratorChange={(id) => patch({ generatorId: id })}
                  systems={SYSTEMS}
                  sunHours={planner.sunHours}
                  nightShare={night}
                  balancedTotal={
                    builds.find((b) => b.variant === 'balanced')?.totalCost ?? null
                  }
                  prices={PRICE_NUMBERS}
                />
              ) : (
                <VerdictCard
                  load={load}
                  verdictIdx={verdictIdx}
                  systems={SYSTEMS}
                  sunHours={planner.sunHours}
                  stateName={planner.state}
                  nightShare={night}
                  price={planner.price}
                  budget={planner.budget}
                  gridMonthly={grid.monthlyCost}
                  gridAnnual={grid.annualCost}
                  equipmentTotal={verdict ? equipmentTotals[verdict.id] : null}
                  installedTotal={verdictInstalled ? verdictInstalled.total : null}
                  suggestions={suggestions}
                  onOpenSystem={openSystem}
                />
              )}
              {verdictNeed && verdict && planner.setup === 'standard' && (
                <p className="mt-2 text-center text-xs text-stone-500 dark:text-stone-400">
                  An efficient load is cheaper than generating more power — the
                  limits here are conservative on purpose.
                </p>
              )}
            </div>
          </div>
        )}

        {tab === 'compare' && (
          <Comparison
            load={load}
            systems={SYSTEMS}
            sunHours={planner.sunHours}
            nightShare={night}
            builds={builds}
            equipmentTotals={equipmentTotals}
            installedTotals={installedTotals}
            prices={PRICE_NUMBERS}
            bosChoices={bosChoices}
            onBosChange={setBosChoice}
            onOpenSystem={openSystem}
          />
        )}

        {tab === 'money' && (
          <MoneyTab
            load={load}
            price={planner.price}
            money={money}
            nightShare={night}
            installedTotal={verdictInstalled ? verdictInstalled.total : null}
            systemName={verdict ? verdict.name : null}
            // Median of the real builds, computed from builds.json
            // (F6) — loaded when the Money tab opens.
            medianBuildNGN={medianBuild}
            dcBuild={dcBalanced}
            isDcOnly={load.dcOnly}
          />
        )}

        {tab === 'system' && (
          <div className="space-y-6">
            <BrandPicker
              selection={planner.brands}
              onChange={(brands) => patch({ brands })}
              prices={PRICE_MAP}
              basis={planner.basis}
            />
            <SystemDashboard
              system={dashboardSystem}
              systems={SYSTEMS}
              load={load}
              sunHours={planner.sunHours}
              nightShare={night}
              prices={PRICE_MAP}
              installed={dashboardInstalled}
              bosChoice={dashboardChoice}
              onBosChange={(c) => setBosChoice(`system:${dashboardSystem.id}`, c)}
              onSelectSystem={setSystemId}
              stateName={planner.state}
            />
          </div>
        )}

        {tab === 'dashboard' && (
          <Dashboard
            load={load}
            system={pickedSystem}
            sunHours={planner.sunHours}
            nightShare={night}
            price={planner.price}
            prices={PRICE_MAP}
            outOfScope={verdict === null}
          />
        )}

        {tab === 'prices' && (
          <PricesPage
            prices={PRICES}
            lastChecked={pricesData.lastChecked}
            note={pricesData.note}
            basis={planner.basis}
            onBasisChange={setBasis}
          />
        )}

        {tab === 'real-builds' && <RealBuilds prices={PRICE_MAP} onLoadBuild={loadRealBuild} />}

        {tab === 'scenarios' && <Scenarios prices={PRICE_MAP} onApply={applyScenario} />}

        {tab === 'how-it-works' && <HowItWorks />}

        {tab === 'scam-watch' && (
          <ScamWatch prices={PRICE_MAP} onOpenSubmit={() => setTab('submit')} />
        )}

        {tab === 'submit' && <SubmitBuild />}

        {tab === 'privacy' && <Privacy />}
      </main>

      <footer className="border-t border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <div className="planner-footer mx-auto max-w-5xl px-4 pt-5 text-sm text-stone-600 dark:text-stone-400">
          <p>
            <strong className="inline-flex items-center gap-1.5 text-stone-900 dark:text-stone-100">
              <span className="sun-disc" aria-hidden="true" />
              Solar Planner by ArchibongHQ
            </strong>{' '}
            — built by ArchibongHQ. The sums run on your own device.
          </p>
          <p className="mt-1">
            <button
              type="button"
              onClick={() => {
                setTab('privacy');
                window.scrollTo({ top: 0 });
              }}
              className="min-h-11 rounded-md px-1 underline decoration-stone-400 underline-offset-2 hover:text-stone-900 dark:hover:text-stone-100"
            >
              Privacy — nothing you enter here is collected, stored or tracked.
            </button>
          </p>
          <p className="mt-1">
            Sizing is conservative on purpose and sized for the worst sun month, so the system
            keeps up all year. Prices are a reference checked {pricesData.lastChecked}, not a
            quote — confirm price, stock and a written installer quote before you buy.
          </p>
        </div>
      </footer>
    </div>
  );
}

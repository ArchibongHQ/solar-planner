import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { applySchedule, type Schedule, type WhenChoice } from './engine/schedule';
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
import {
  BANDS,
  STATES,
  WHEN_OPTIONS,
  applyPresetSchedule,
  defaultState,
  nightShare,
  selectionsOf,
  stateFromQuery,
  stateInfo,
  stateToQuery,
  type CustomAppliance,
  type PlannerState,
  type WhenId,
} from './lib/planner';
import { naira } from './lib/format';
import { buildReportHtml } from './lib/report';
import systemsData from './data/systems.json';
import pricesData from './data/prices.json';

const SYSTEMS = systemsData.systems as unknown as SystemSpec[];
const PRICE_MAP: PriceMap = Object.fromEntries(
  pricesData.prices.map((p) => [
    p.id,
    { id: p.id, name: p.name, plain: p.plain, price: p.price, note: p.note, range: p.range, source: p.source },
  ]),
);
const PRICE_NUMBERS: Record<string, number> = Object.fromEntries(
  pricesData.prices.map((p) => [p.id, p.price]),
);
// The JSON import widens `stock` to string; the values are the
// PriceEntry stock union, so the cast is exact, not a loose one.
const PRICES: PriceEntry[] = pricesData.prices as unknown as PriceEntry[];

type Tab = 'planner' | 'compare' | 'money' | 'system' | 'dashboard' | 'prices';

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
    const saved = window.localStorage.getItem('solar-planner-theme');
    if (saved) return saved === 'dark';
    if (typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [copied, setCopied] = useState(false);
  const ownCounter = useRef(1);

  // Theme
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    window.localStorage.setItem('solar-planner-theme', dark ? 'dark' : 'light');
  }, [dark]);

  // Keep the shareable URL in step with the planner.
  useEffect(() => {
    const url = `${window.location.pathname}?${stateToQuery(planner)}`;
    window.history.replaceState(null, '', url);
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
    () => optimizeBuilds(load, optimizerNeed, PRICE_MAP),
    [load, optimizerNeed],
  );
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
      const steps = s.schedule.steps
        .map((step) => ({ ...step, items: step.items.filter((x) => x !== id) }))
        .filter((step) => step.items.length > 0)
        .map((step, i) => ({ ...step, id: `step-${i + 1}` }));
      return {
        ...s,
        sel: { ...s.sel, [id]: { ...s.sel[id], on: false } },
        schedule: { ...s.schedule, steps },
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
    const html = buildReportHtml(
      planner,
      load,
      verdict,
      verdict ? equipmentTotals[verdict.id] : null,
      grid.monthlyCost,
      verdict && verdictBosInput && verdictChoice
        ? { choice: verdictChoice, input: verdictBosInput }
        : null,
    );
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'solar-plan.html';
    a.click();
    URL.revokeObjectURL(url);
  };
  const whatsappText = verdict
    ? `My solar plan (${planner.state}): ${verdict.name} — ${verdict.inverterKw} kW, ${verdict.batteryKwh} kWh battery, ${verdict.pvKwp} kWp panels, about ${naira(equipmentTotals[verdict.id])} for ${load.dailyKwh.toFixed(1)} kWh/day. ${shareUrl}`
    : `My solar plan (${planner.state}): ${load.dailyKwh.toFixed(1)} kWh/day. ${shareUrl}`;

  const openSystem = (id: string) => {
    setSystemId(id);
    setTab('system');
    window.scrollTo({ top: 0 });
  };

  const info = stateInfo(planner.state);
  const tabs: { id: Tab; label: string }[] = [
    { id: 'planner', label: 'Planner' },
    { id: 'compare', label: 'Compare' },
    { id: 'money', label: 'Money' },
    { id: 'system', label: 'System' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'prices', label: 'Prices' },
  ];

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <header className="border-b border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Solar Planner <span className="text-amber-600">by ArchibongHQ</span>
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400">
              Pick your appliances and budget, and find the solar design that fits your Nigerian home.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyLink}
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
            >
              {copied ? '✓ Link copied' : 'Copy link'}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
            >
              Share on WhatsApp
            </a>
            <button
              type="button"
              onClick={downloadReport}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-700"
            >
              Download report
            </button>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
            >
              {dark ? '☀ Light' : '☾ Dark'}
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2" aria-label="Sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap ${
                tab === t.id
                  ? 'bg-amber-600 text-white'
                  : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {tab === 'planner' && (
          <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
            <div className="space-y-6">
              {/* Setup type: a standard built system, or a solar generator
                  as the starting point. */}
              <section
                aria-label="Your setup"
                className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
              >
                <h2 className="text-lg font-bold">Your setup</h2>
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Setup type">
                  <button
                    type="button"
                    onClick={() => patch({ setup: 'standard' })}
                    aria-pressed={planner.setup === 'standard'}
                    className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${
                      planner.setup === 'standard'
                        ? 'border-amber-600 bg-amber-600 text-white'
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
                    className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${
                      planner.setup === 'generator'
                        ? 'border-amber-600 bg-amber-600 text-white'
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
                <h2 className="text-lg font-bold">Your situation</h2>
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
                          className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                            planner.band === b.id
                              ? 'border-amber-600 bg-amber-600 text-white'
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
                          className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                            planner.when === w.id
                              ? 'border-amber-600 bg-amber-600 text-white'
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
                          className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                            planner.budget === b
                              ? 'border-amber-600 bg-amber-600 text-white'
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
                  setPlanner((s) => ({ ...s, custom: s.custom.filter((c) => c.id !== id) }))
                }
                onToggleCustom={(id) =>
                  setPlanner((s) => ({
                    ...s,
                    custom: s.custom.map((c) => (c.id === id ? { ...c, on: !c.on } : c)),
                  }))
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
                  const id = `own${ownCounter.current++}`;
                  setPlanner((s) => ({ ...s, custom: [...s.custom, { ...c, id, on: true }] }));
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
          />
        )}

        {tab === 'system' && (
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
          />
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
          />
        )}
      </main>

      <footer className="border-t border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <div className="mx-auto max-w-5xl px-4 py-5 text-sm text-stone-600 dark:text-stone-400">
          <p>
            <strong className="text-stone-900 dark:text-stone-100">Solar Planner by ArchibongHQ</strong>{' '}
            — built by Peter Archibong, Defter Technologies. Nothing you enter here is collected,
            stored or tracked. The sums run on your own device.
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

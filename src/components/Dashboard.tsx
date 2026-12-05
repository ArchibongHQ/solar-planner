/**
 * Dashboard — a simulated live day on the system the planner picked.
 *
 * No hardware is connected: every number comes from `simulateDay()` in
 * `src/engine/simulation.ts`, which models the same load, panels,
 * battery and inverter the planner sizes from. The honest label at the
 * top says so. 1 real second of play is 10 simulated minutes.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  applianceKwAt,
  clockLabel,
  findEvCharger,
  simulateDay,
  STEP_MINUTES,
} from '../engine/simulation';
import type { LoadSummary, SystemSpec } from '../engine/sizing';
import type { PriceMap } from '../engine/optimizer';
import { fmt, naira } from '../lib/format';
import HelpButton from './HelpButton';

interface Props {
  load: LoadSummary;
  system: SystemSpec;
  sunHours: number;
  nightShare: number;
  price: number;
  prices: PriceMap;
  /** True when no named system fits this load (dashboard shows the largest). */
  outOfScope: boolean;
}

type SubView = 'summary' | 'power' | 'energy';

const CHART_W = 640;
const CHART_H = 240;
const CHART_PAD_TOP = 12;
const CHART_PAD_BOTTOM = 28;

function Card({
  title,
  accent,
  helpId,
  children,
}: {
  title: string;
  accent: string;
  helpId?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-500 uppercase dark:text-stone-400">
        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: accent }} />
        {title}
        {helpId && <HelpButton helpId={helpId} label={title} />}
      </h3>
      <div className="mt-2 space-y-1">{children}</div>
    </section>
  );
}

function Big({ value, unit }: { value: string; unit: string }) {
  return (
    <p className="font-mono text-2xl font-medium">
      {value} <span className="text-sm font-medium text-stone-500 dark:text-stone-400">{unit}</span>
    </p>
  );
}

function Small({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-stone-600 dark:text-stone-400">{children}</p>;
}

/** Live flow strip: panels → inverter → home, with the battery on the side. */
function FlowStrip({
  solarKw,
  batteryKw,
  loadKw,
}: {
  solarKw: number;
  batteryKw: number;
  loadKw: number;
}) {
  const solarOn = solarKw > 0.01;
  const battOn = Math.abs(batteryKw) > 0.01;
  const loadOn = loadKw > 0.01;
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
      <svg viewBox="0 0 640 120" role="img" aria-label="Energy flow right now" className="w-full">
        {[
          { x: 30, label: 'Solar panels', sub: `${solarKw.toFixed(2)} kW`, color: 'var(--chart-solar, #b45309)' },
          { x: 190, label: 'Inverter', sub: 'hybrid', color: 'var(--chart-ac, #2563eb)' },
          { x: 350, label: 'Battery', sub: batteryKw > 0.01 ? 'charging' : batteryKw < -0.01 ? 'discharging' : 'idle', color: 'var(--chart-battery, #059669)' },
          { x: 510, label: 'Home', sub: `${loadKw.toFixed(2)} kW`, color: 'var(--chart-load, #111827)' },
        ].map((n, i, arr) => (
          <g key={n.label}>
            {i < arr.length - 1 && (
              <line
                x1={n.x + 82}
                y1="55"
                x2={arr[i + 1].x - 6}
                y2="55"
                stroke={n.color}
                strokeWidth="2"
                opacity={
                  (i === 0 && solarOn) || (i === 1 && battOn) || (i === 2 && loadOn) ? 1 : 0.25
                }
                className={
                  (i === 0 && solarOn) || (i === 1 && battOn) || (i === 2 && loadOn)
                    ? 'flow-line'
                    : undefined
                }
              />
            )}
            <rect x={n.x} y="25" width="82" height="60" rx="10" fill="var(--flow-node-bg, #ffffff)" stroke={n.color} strokeWidth="2" />
            <text x={n.x + 41} y="52" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--flow-node-text, #111827)">
              {n.label}
            </text>
            <text x={n.x + 41} y="70" textAnchor="middle" fontSize="11" fill="var(--flow-node-sub, #4b5565)">
              {n.sub}
            </text>
          </g>
        ))}
        <text x="320" y="110" textAnchor="middle" fontSize="12" fill="var(--chart-muted, #6b7487)">
          Amber is DC from the panels, blue is AC from the inverter, green is the battery.
        </text>
      </svg>
    </div>
  );
}

/** Day chart: solar, load and battery power through the day. */
function PowerChart({
  sim,
  minute,
}: {
  sim: ReturnType<typeof simulateDay>;
  minute: number;
}) {
  const maxAbs = Math.max(
    0.5,
    ...sim.steps.map((s) => Math.max(s.solarKw, s.loadKw, Math.abs(s.batteryKw))),
  );
  const x = (m: number) => 52 + (m / 1440) * (CHART_W - 52);
  const y = (kw: number) =>
    CHART_PAD_TOP + ((maxAbs - kw) / (2 * maxAbs)) * (CHART_H - CHART_PAD_TOP - CHART_PAD_BOTTOM);
  const line = (pick: (s: (typeof sim.steps)[number]) => number) =>
    sim.steps.map((s) => `${x(s.minute).toFixed(1)},${y(pick(s)).toFixed(1)}`).join(' ');
  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      role="img"
      aria-label="Solar, load and battery power through the day"
      className="w-full"
    >
      <line x1="52" y1={y(0)} x2={CHART_W} y2={y(0)} stroke="var(--chart-muted, #6b7487)" strokeWidth="1" />
      <text x="2" y={y(maxAbs) + 12} fontSize="11" fill="var(--chart-muted, #6b7487)">
        {maxAbs.toFixed(1)} kW
      </text>
      <text x="2" y={y(0) - 4} fontSize="11" fill="var(--chart-muted, #6b7487)">
        0
      </text>
      <text x="2" y={y(-maxAbs) + 12} fontSize="11" fill="var(--chart-muted, #6b7487)">
        −{maxAbs.toFixed(1)} kW
      </text>
      <polyline points={line((s) => s.solarKw)} fill="none" stroke="var(--chart-solar, #b45309)" strokeWidth="2" />
      <polyline points={line((s) => s.loadKw)} fill="none" stroke="var(--chart-load, #111827)" strokeWidth="2" />
      <polyline points={line((s) => s.batteryKw)} fill="none" stroke="var(--chart-battery, #059669)" strokeWidth="2" />
      <line x1={x(minute)} y1={CHART_PAD_TOP} x2={x(minute)} y2={CHART_H - CHART_PAD_BOTTOM} stroke="var(--chart-now, #111827)" strokeWidth="1" strokeDasharray="4 3" />
      {[0, 360, 720, 1080, 1440].map((m) => (
        <text
          key={m}
          x={m === 1440 ? x(m) - 2 : x(m)}
          y={CHART_H - 8}
          textAnchor={m === 1440 ? 'end' : 'middle'}
          fontSize="11"
          fill="var(--chart-muted, #6b7487)"
        >
          {clockLabel(m)}
        </text>
      ))}
    </svg>
  );
}

export default function Dashboard(props: Props) {
  const { load, system, sunHours, nightShare, price, prices, outOfScope } = props;
  const [minute, setMinute] = useState(720); // Midday: the sun is up on first paint.
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState<SubView>('summary');

  // 1 real second ≈ 10 simulated minutes.
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setMinute((m) => (m + 10) % 1440);
    }, 1000);
    return () => window.clearInterval(id);
  }, [playing]);

  const sim = useMemo(
    () => simulateDay(load, system, sunHours, nightShare),
    [load, system, sunHours, nightShare],
  );
  const stepIdx = Math.min(sim.steps.length - 1, Math.floor(minute / STEP_MINUTES));
  const step = sim.steps[stepIdx];

  const inverterPart = system.parts
    .map((p) => prices[p.priceId])
    .find((e) => e?.plain === 'Inverter' || e?.plain === 'Power station');
  const inverterName = inverterPart?.name ?? `${system.inverterKw} kW inverter`;
  const inverterKwNow = Math.max(0, step.loadKw - step.shortfallKw);

  const volts = system.batteryVoltageV ?? null;
  const batteryAmps =
    volts != null && Math.abs(step.batteryKw) > 0.005
      ? Math.abs(step.batteryKw) * 1000 / volts
      : null;
  const batteryState =
    step.batteryKw > 0.005 ? 'Charging' : step.batteryKw < -0.005 ? 'Discharging' : 'Idle';

  const ev = findEvCharger(load);
  const evKwNow = ev ? applianceKwAt(ev, minute, nightShare) : 0;

  const leftTodayKwh = Math.max(0, sim.solarKwh - step.solarKwhSoFar);
  const firstShortfall = sim.steps.find((s) => s.shortfallKw > 0.005);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">
          Dashboard — a simulated day on {system.name}
        </h2>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
          Simulated day — modelled from your plan, not measured from hardware.
          Solar, load and battery follow the same figures the planner sizes
          from, for {system.pvKwp} kWp of panels in {sunHours.toFixed(1)} good
          sun hours.
        </p>
        {outOfScope && (
          <p className="mt-2 rounded-lg bg-accent/10 px-3 py-2 text-sm dark:bg-accent/10">
            No named system fits this load, so the dashboard shows the largest
            design. Expect shortfalls below — pick a smaller load on the
            Planner tab, or ask an installer for a custom design.
          </p>
        )}
        {sim.shortfallKwh > 0.005 && (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
            <strong>Shortfall:</strong> about {sim.shortfallKwh.toFixed(2)} kWh
            of the load goes unserved today
            {firstShortfall ? `, first at ${clockLabel(firstShortfall.minute)}` : ''} — the
            battery runs out overnight. This system is too small for this load.
          </p>
        )}
      </div>

      {/* Time scrubber */}
      <section
        aria-label="Simulated time"
        className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
      >
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover sm:min-h-10"
          >
            {playing ? (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
                Pause
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
                Play the day
              </>
            )}
          </button>
          <p className="font-mono text-2xl font-medium" aria-live="polite">
            <span key={minute} className="flash">
              {clockLabel(minute)}
            </span>
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            1 second ≈ 10 simulated minutes
          </p>
        </div>
        <input
          type="range"
          min={0}
          max={1439}
          step={15}
          value={minute}
          onChange={(e) => setMinute(parseInt(e.target.value, 10))}
          aria-label="Time of day"
          className="mt-3 w-full"
        />
        <div className="flex justify-between text-xs text-stone-500 dark:text-stone-400">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>24:00</span>
        </div>
      </section>

      {/* Forecast strip */}
      <section
        aria-label="Solar forecast"
        className="grid gap-3 sm:grid-cols-3"
      >
        <div className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-semibold text-stone-500 uppercase dark:text-stone-400">Left today</p>
          <p className="font-mono text-lg font-medium">{leftTodayKwh.toFixed(2)} kWh of sun left</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-semibold text-stone-500 uppercase dark:text-stone-400">Tomorrow</p>
          <p className="font-mono text-lg font-medium">{sim.solarKwh.toFixed(2)} kWh expected</p>
          <p className="text-xs text-stone-500 dark:text-stone-400">Same sun hours as today.</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-semibold text-stone-500 uppercase dark:text-stone-400">Grid limit</p>
          <p className="font-mono text-lg font-medium">0 kW — off-grid</p>
          <p className="text-xs text-stone-500 dark:text-stone-400">No grid import in this plan.</p>
        </div>
      </section>

      {/* Sub-views */}
      <div className="flex gap-1" role="tablist" aria-label="Dashboard views">
        {(
          [
            { id: 'summary', label: 'Summary' },
            { id: 'power', label: 'Power' },
            { id: 'energy', label: 'Energy' },
          ] as { id: SubView; label: string }[]
        ).map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={view === v.id}
            onClick={() => setView(v.id)}
            className={`min-h-11 rounded-lg px-3 py-1.5 text-sm font-medium sm:min-h-10 ${
              view === v.id
                ? 'bg-accent text-on-accent'
                : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {view === 'summary' && (
        <>
          <FlowStrip solarKw={step.solarKw} batteryKw={step.batteryKw} loadKw={step.loadKw} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card title="Solar panels" accent="var(--chart-solar)" helpId="comp:panels">
              <Big value={step.solarKw.toFixed(2)} unit="kW now" />
              <Small>
                {step.solarKwhSoFar.toFixed(2)} kWh so far · {system.pvKwp} kWp · {system.panels} panels
              </Small>
              <Small>Day total {sim.solarKwh.toFixed(2)} kWh at {sunHours.toFixed(1)} sun hours.</Small>
            </Card>

            <Card title="Battery" accent="var(--chart-battery)" helpId="comp:battery">
              <Big value={`${Math.round(step.socPct)}`} unit="% charge" />
              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800"
                role="progressbar"
                aria-valuenow={Math.round(step.socPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Battery charge"
              >
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${step.socPct}%` }}
                />
              </div>
              <Small>
                {volts != null ? `${volts} V nominal · ` : 'Power station — voltage is internal · '}
                {system.batteryKwh} kWh · {batteryState}{' '}
                {Math.abs(step.batteryKw) > 0.005
                  ? `${Math.abs(step.batteryKw).toFixed(2)} kW${
                      batteryAmps != null ? ` (${batteryAmps.toFixed(1)} A)` : ''
                    }`
                  : ''}
              </Small>
              <Small>
                Usable down to {Math.round(sim.minSocPct)}% — 80% depth of discharge.
              </Small>
            </Card>

            <Card title="Inverters" accent="var(--chart-ac)" helpId="comp:inverter">
              <Big value={inverterKwNow.toFixed(2)} unit="kW output" />
              <Small>{inverterName}</Small>
              <Small>
                One hybrid inverter carries this design — there are no
                micro-inverters here, so there is no micro-inverter card.
              </Small>
            </Card>

            <Card title="Loads" accent="var(--chart-load)" helpId="comp:loads">
              <Big value={step.loadKw.toFixed(2)} unit="kW now" />
              <Small>{step.loadKwhSoFar.toFixed(2)} kWh so far today.</Small>
              <Small>
                Whole house · {load.dailyKwh.toFixed(2)} kWh a day, {fmt(load.peakW)} W peak.
              </Small>
            </Card>

            <Card title="Grid" accent="var(--chart-muted)" helpId="comp:grid">
              <Big value="Off" unit="" />
              <Small>Planned as off-grid — no grid connection in this design.</Small>
              <Small>Grid limit: 0 kW. Nothing is imported, nothing exported.</Small>
            </Card>

            <Card title="EV charger" accent="var(--chart-ac)" helpId="comp:ev">
              {ev ? (
                <>
                  <Big
                    value={evKwNow > 0.005 ? evKwNow.toFixed(2) : '0.00'}
                    unit={evKwNow > 0.005 ? 'kW — charging' : 'kW — off'}
                  />
                  <Small>
                    {ev.name ?? 'EV charger'} · {fmt(ev.watts * ev.qty)} W when its scheduled
                    hours run.
                  </Small>
                </>
              ) : (
                <>
                  <Big value="Off" unit="" />
                  <Small>Not installed — no EV charger in your load.</Small>
                  <Small>Add one on the Planner tab to see it here.</Small>
                </>
              )}
            </Card>
          </div>
        </>
      )}

      {view === 'power' && (
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <h3 className="font-semibold">Power through the day</h3>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Solar (amber) and load (ink) above the line; battery (green)
            above the line while charging, below it while discharging. The
            dashed line is {clockLabel(minute)}.
          </p>
          <div className="mt-3">
            <PowerChart sim={sim} minute={minute} />
          </div>
          <p className="mt-2 flex flex-wrap gap-4 text-sm">
            <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: 'var(--chart-solar)' }} />Solar {step.solarKw.toFixed(2)} kW</span>
            <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: 'var(--chart-load)' }} />Load {step.loadKw.toFixed(2)} kW</span>
            <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: 'var(--chart-battery)' }} />Battery {step.batteryKw >= 0 ? '+' : ''}{step.batteryKw.toFixed(2)} kW</span>
          </p>
        </section>
      )}

      {view === 'energy' && (
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <h3 className="font-semibold">Energy — today and the month</h3>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase dark:border-stone-800 dark:text-stone-400">
                <th className="py-1.5 pr-2 font-medium">Flow</th>
                <th className="py-1.5 pr-2 font-medium">Today</th>
                <th className="py-1.5 font-medium">Month (× 30 days)</th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: 'Solar — what the panels could make', day: sim.solarKwh },
                { label: 'Solar — actually taken', day: sim.solarProducedKwh },
                { label: 'Load — what the home uses', day: sim.loadKwh },
                { label: 'Load — actually served', day: sim.loadServedKwh },
                { label: 'Into the battery', day: sim.batteryChargedKwh },
                { label: 'Out of the battery', day: sim.batteryDischargedKwh },
                { label: 'Charging losses', day: sim.lossesKwh },
                { label: 'Spare solar (battery full)', day: sim.spareKwh },
                { label: 'Unserved load (battery empty)', day: sim.shortfallKwh },
              ].map((r) => (
                <tr key={r.label} className="border-b border-stone-100 dark:border-stone-800">
                  <td className="py-1.5 pr-2">{r.label}</td>
                  <td className="py-1.5 pr-2 font-mono">{r.day.toFixed(2)} kWh</td>
                  <td className="py-1.5 font-mono">{(r.day * 30).toFixed(1)} kWh</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-sm text-stone-600 dark:text-stone-400">
            This day on the grid would cost about {naira(sim.loadKwh * price)} at ₦
            {price.toFixed(2)} per kWh — about {naira(sim.loadKwh * price * 30)} a
            month. Solar covers it instead, while the sun shines.
          </p>
        </section>
      )}
    </div>
  );
}

import { useState } from 'react';
import type { EnergyNeed, LoadSummary, SystemSpec } from '../engine/sizing';
import { bankVoltageGuidance, equipmentCost, needForSystem, peakForSystem, systemFits } from '../engine/sizing';
import type { InstalledCost, PriceMap } from '../engine/optimizer';
import { installedCost } from '../engine/optimizer';
import type { BosChoice, BosInput } from '../engine/bos';
import { stateInfo } from '../lib/planner';
import { fmt, naira, up1 } from '../lib/format';
import HelpButton from './HelpButton';
import BosEditor from './BosEditor';

interface Props {
  system: SystemSpec;
  systems: SystemSpec[];
  load: LoadSummary;
  sunHours: number;
  nightShare: number;
  prices: PriceMap;
  installed: InstalledCost;
  bosChoice: BosChoice;
  onBosChange: (c: BosChoice) => void;
  onSelectSystem: (id: string) => void;
  /** The planner's state, for the rainy-season note. */
  stateName?: string;
}

/** Energy-flow diagram: sun → panels → inverter → battery → home.
 * Each node is a button: selecting one opens the detail panel below
 * the diagram (A4 — the reference's live per-system flow dashboards
 * are only partly reproduced here, and the static SVG was the gap).
 * Nothing moves: the live state is the line opacity on the
 * Dashboard tab, not this diagram. */
function FlowDiagram({
  system,
  selected,
  onSelect,
}: {
  system: SystemSpec;
  selected: string | null;
  onSelect: (label: string) => void;
}) {
  const isKit = system.kind === 'kit';
  return (
    <svg
      viewBox="0 0 640 170"
      role="group"
      aria-label={`Energy flow for ${system.name}: sun to panels to inverter to battery to home. Select a part to see what it does in this system.`}
      className="w-full"
    >
      <defs>
        <marker id="arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--flow-line, #6b7487)" />
        </marker>
      </defs>
      {[
        { x: 20, label: 'Sun', sub: `${system.panels} panel${system.panels === 1 ? '' : 's'}`, color: 'var(--chart-solar, #b45309)' },
        { x: 150, label: 'Panels', sub: `${system.pvKwp} kWp`, color: 'var(--chart-solar, #b45309)' },
        { x: 280, label: 'Inverter', sub: `${system.inverterKw} kW`, color: 'var(--chart-ac, #2563eb)' },
        { x: 410, label: 'Battery', sub: `${system.batteryKwh} kWh`, color: 'var(--chart-battery, #059669)' },
        { x: 540, label: 'Home', sub: 'your loads', color: 'var(--chart-load, #111827)' },
      ].map((n, i, arr) => (
        <g
          key={n.label}
          role="button"
          tabIndex={0}
          aria-pressed={selected === n.label}
          aria-label={`${n.label}: ${n.sub}. Select for detail.`}
          className="flow-node"
          style={{ cursor: 'pointer' }}
          onClick={() => onSelect(n.label)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect(n.label);
            }
          }}
        >
          {i < arr.length - 1 && (
            <line
              x1={n.x + 78}
              y1="85"
              x2={arr[i + 1].x - 8}
              y2="85"
              stroke="var(--flow-line, #6b7487)"
              strokeWidth="2"
              markerEnd="url(#arr)"
            />
          )}
          <rect
            x={n.x}
            y="55"
            width="78"
            height="60"
            rx="10"
            fill="var(--flow-node-bg, #ffffff)"
            stroke={n.color}
            strokeWidth={selected === n.label ? 3 : 2}
          />
          <text x={n.x + 39} y="82" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--flow-node-text, #111827)">
            {n.label}
          </text>
          <text x={n.x + 39} y="100" textAnchor="middle" fontSize="11" fill="var(--flow-node-sub, #4b5565)">
            {n.sub}
          </text>
        </g>
      ))}
      <text x="320" y="150" textAnchor="middle" fontSize="12" fill="var(--chart-muted, #6b7487)">
        {isKit
          ? 'Plug-in kit: the panel plugs straight into the power station. Nothing else to wire.'
          : 'Panels charge the battery by day; the battery carries the home after sunset.'}
      </text>
    </svg>
  );
}

export default function SystemDashboard(props: Props) {
  const { system, systems, load, sunHours, nightShare, prices, installed, bosChoice, onBosChange, onSelectSystem, stateName } = props;

  const voltage = bankVoltageGuidance(system.batteryVoltageV ?? null, {
    // Only Medium small carries the documented 24 V exception.
    documentedException: system.id === 'msmall',
  });
  const state = stateName ? stateInfo(stateName) : null;

  const priceNumbers: Record<string, number> = Object.fromEntries(
    Object.entries(prices).map(([k, v]) => [k, v.price]),
  );
  const equip = equipmentCost(system, priceNumbers, bosChoice.selection, bosChoice.mode);
  const bosInput: BosInput = {
    kind: system.kind === 'built' ? 'built' : 'kit',
    panels: system.panels,
    batteryKwh: system.batteryKwh,
    batteryVoltageV: system.batteryVoltageV ?? null,
    inverterKw: system.inverterKw,
    continuousW: system.continuousW,
  };
  const need: EnergyNeed | null =
    system.kind === 'scope' ? null : needForSystem(load, system, sunHours, nightShare);
  const fit =
    system.kind === 'scope' || load.items.length === 0
      ? null
      : systemFits(load, system, sunHours, nightShare);

  const hasLoad = load.items.length > 0;
  // The peak the system actually has to carry: with AC diversity, only
  // its largest N air conditioners count at once — the same peak
  // systemFits uses, so this table can never contradict the verdict.
  const diversityPeak = peakForSystem(load, system.acAtOnce);
  const diversitySurge = diversityPeak + load.extraSurgeW;

  /** Selected flow-diagram node (A4); the detail panel below the
      diagram shows what that part does in this system. The selection
      is tagged with the system it belongs to, so switching systems
      drops it during render — the detail can never describe the old
      system, with no effect and no extra render. */
  const [flowSel, setFlowSel] = useState<{ systemId: string; node: string } | null>(null);
  const flowNode = flowSel?.systemId === system.id ? flowSel.node : null;

  /** The system's named part of a kind, from its documented parts
      list (the price entry's plain kind: Inverter, Lithium battery,
      Solar panel, Power station). */
  const partByPlain = (plain: string) => {
    const part = system.parts.find((p) => prices[p.priceId]?.plain === plain);
    return part ? prices[part.priceId] : null;
  };
  const usableKwh = Math.round(system.batteryKwh * 0.8 * 10) / 10;
  const flowDetails: Record<string, { title: string; body: string }> = {
    Sun: {
      title: 'Sun',
      body: `The sun over ${stateName ?? 'Nigeria'} — ${sunHours} good sun hours a day in the worst month. Everything on this page is sized from that number, not the dry-season average.`,
    },
    Panels: {
      title: 'Panels',
      body: `${system.panels} × ${partByPlain('Solar panel')?.name ?? 'solar panels'} — ${system.pvKwp} kWp on the roof, about ${Math.round(system.roofM2)} m². The panels make the power; the battery only stores it.`,
    },
    Inverter: {
      title: 'Inverter',
      body:
        partByPlain('Inverter') != null
          ? `${partByPlain('Inverter')?.name} — ${system.inverterKw} kW continuous, ${fmt(system.surgeW)} W surge. It turns the battery's DC into the AC your appliances use, and charges the battery from the panels.`
          : `${partByPlain('Power station')?.name ?? 'The power station'} — the inverter lives inside the power station: ${system.inverterKw} kW continuous, ${fmt(system.surgeW)} W surge.`,
    },
    Battery: {
      title: 'Battery',
      body:
        partByPlain('Lithium battery') != null
          ? `${partByPlain('Lithium battery')?.name} — ${system.batteryKwh} kWh, about ${usableKwh} kWh usable at 80% depth of discharge. It carries the home after sunset.`
          : `${partByPlain('Power station')?.name ?? 'The power station'} — ${system.batteryKwh} kWh built in, about ${usableKwh} kWh usable. It carries the home after sunset.`,
    },
    Home: {
      title: 'Home — your load',
      body: hasLoad
        ? `Your load: ${fmt(load.dailyKwh, 1)} kWh a day, ${fmt(diversityPeak)} W at the busiest moment. About ${Math.round(nightShare * 100)}% of it runs after sunset, so it comes from the battery.`
        : 'Tick an appliance on the Planner tab and this node shows your load — how much power a day, and the busiest moment.',
    },
  };
  const flowDetail = flowNode ? flowDetails[flowNode] : null;
  const checks: { label: string; helpId: string; need: string; has: string; ok: boolean }[] = need
    ? [
        {
          label: 'Inverter',
          helpId: 'comp:inverter',
          need: `${up1(diversityPeak / 800)} kW`,
          has: `${system.inverterKw} kW`,
          ok: diversityPeak / 1000 / 0.8 <= system.inverterKw + 1e-9,
        },
        {
          label: 'Battery',
          helpId: 'comp:battery',
          need: `${up1(need.batteryKwh)} kWh`,
          has: `${system.batteryKwh} kWh`,
          ok: need.batteryKwh <= system.batteryKwh + 1e-9,
        },
        {
          label: 'Panels',
          helpId: 'comp:panels',
          need: `${up1(need.pvKwp)} kWp`,
          has: `${system.pvKwp} kWp`,
          ok: need.pvKwp <= system.pvKwp + 1e-9,
        },
        {
          label: 'Surge',
          helpId: 'comp:surge',
          need: `${fmt(diversitySurge)} W`,
          has: `${fmt(system.surgeW)} W`,
          ok: diversitySurge <= system.surgeW + 1e-9,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="system-select" className="text-sm font-medium">
          System:
        </label>
        <select
          id="system-select"
          value={system.id}
          onChange={(e) => onSelectSystem(e.target.value)}
          className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-900"
        >
          {systems.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} — {s.tag}
            </option>
          ))}
        </select>
      </div>

      {system.kind === 'scope' ? (
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            Larger — above 16 kW
            <HelpButton helpId="system:xl" label="Larger" />
          </h2>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Big homes, estates and businesses. Above 16 kW, or for three-phase,
            ask an installer for a custom design — this guide stops at Large.
          </p>
        </div>
      ) : (
        <>
          <div>
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              {system.name}{' '}
              <span className="text-sm font-normal text-stone-500 dark:text-stone-400">· {system.tag}</span>
              <HelpButton helpId={`system:${system.id}`} label={system.name} />
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-400">{system.blurb}</p>
            <p className="mt-1 font-mono text-sm">
              {system.inverterKw} kW · {system.batteryKwh} kWh · {system.pvKwp} kWp ·{' '}
              {system.panels} panels · about {Math.round(system.roofM2)} m² of roof
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50 p-2 dark:border-stone-800 dark:bg-stone-900">
            <FlowDiagram
              system={system}
              selected={flowNode}
              onSelect={(node) => setFlowSel({ systemId: system.id, node })}
            />
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Tap a part of the flow to see what it does in this system.
          </p>
          {flowDetail && (
            <div className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{flowDetail.title}</h3>
                <button
                  type="button"
                  onClick={() => setFlowSel(null)}
                  className="min-h-11 min-w-11 shrink-0 rounded-md border border-stone-300 px-3 text-sm hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
                >
                  Close
                </button>
              </div>
              <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{flowDetail.body}</p>
            </div>
          )}

          {system.kind === 'kit' && (
            <p className="rounded-lg bg-accent/10 px-3 py-2 text-sm dark:bg-accent/10">
              <strong>Clipping, stated plainly:</strong> the panel is 650 W but
              this unit only accepts 500 W of solar, so about 150 W is left on
              the table in strong sun. That is the trade for a plug-in kit.
            </p>
          )}

          {voltage && (
            <section>
              <h3 className="mb-2 font-semibold">
                Bank voltage — {voltage.voltageV} V: {voltage.headline}
              </h3>
              <p className="text-sm text-stone-600 dark:text-stone-400">{voltage.note}</p>
            </section>
          )}

          {state && (
            <section>
              <h3 className="mb-2 font-semibold">Rainy season in {stateName}</h3>
              <p className="text-sm text-stone-600 dark:text-stone-400">
                This system is sized for {state.worstMonth}, the lowest sun month in {stateName} (
                {state.worst.toFixed(1)} good sun hours a day; yearly average {state.yearly.toFixed(1)} h) —
                so it still covers the load in the cloudiest month, not just the dry season.
              </p>
            </section>
          )}

          {hasLoad && fit && (
            <section>
              <h3 className="mb-2 font-semibold">
                Sizing checks for your load{' '}
                <span className={fit.fits ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                  ({fit.fits ? 'fits' : 'does not fit'})
                </span>
              </h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase dark:border-stone-800 dark:text-stone-400">
                    <th className="py-1.5 pr-2 font-medium">Check</th>
                    <th className="py-1.5 pr-2 font-medium">You need</th>
                    <th className="py-1.5 pr-2 font-medium">{system.name} has</th>
                    <th className="py-1.5 font-medium">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {checks.map((c) => (
                    <tr key={c.label} className="border-b border-stone-100 dark:border-stone-800">
                      <td className="py-1.5 pr-2">
                        <span className="inline-flex items-center gap-1.5">
                          {c.label}
                          <HelpButton helpId={c.helpId} label={c.label} />
                        </span>
                      </td>
                      <td className="py-1.5 pr-2 font-mono">{c.need}</td>
                      <td className="py-1.5 pr-2 font-mono">{c.has}</td>
                      <td className={`py-1.5 font-semibold ${c.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {c.ok ? '✓ Pass' : '✗ Short'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!fit.fits && (
                <ul className="mt-2 space-y-1 text-sm">
                  {fit.failures.map((f, i) => (
                    <li key={i} className="text-red-700 dark:text-red-400">· {f}</li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section>
            <h3 className="mb-2 font-semibold">Parts &amp; cost</h3>
            <table className="w-full text-sm">
              <tbody>
                {system.parts.map((p) => {
                  const entry = prices[p.priceId];
                  return (
                    <tr key={p.priceId} className="border-b border-stone-100 dark:border-stone-800">
                      <td className="py-1.5 pr-2">
                        <span className="inline-flex items-center gap-1.5">
                          {p.qty} × {entry?.name ?? p.priceId}
                          <HelpButton helpId={`part:${p.priceId}`} label={entry?.name ?? p.priceId} />
                        </span>
                        <span className="block text-xs text-stone-500 dark:text-stone-400">
                          {entry ? `${entry.plain} · ${naira(entry.price)} each` : 'Not priced'}
                        </span>
                      </td>
                      <td className="py-1.5 text-right font-mono">
                        {entry ? naira(entry.price * p.qty) : 'Not priced'}
                      </td>
                    </tr>
                  );
                })}
                <tr className="border-b border-stone-100 font-semibold dark:border-stone-800">
                  <td className="py-1.5 pr-2">Equipment total</td>
                  <td className="py-1.5 text-right font-mono">{naira(equip.total)}</td>
                </tr>
                <tr className="border-b border-stone-100 dark:border-stone-800">
                  <td className="py-1.5 pr-2">
                    <span className="inline-flex items-center gap-1.5">
                      Installation
                      <HelpButton helpId="part:install-tiers" label="Installation labour" />
                    </span>
                  </td>
                  <td className="py-1.5 text-right font-mono">
                    {installed.install === 0 ? '— (plug-in kit)' : naira(installed.install)}
                  </td>
                </tr>
                <tr className="border-b border-stone-100 dark:border-stone-800">
                  <td className="py-1.5 pr-2">
                    <span className="inline-flex items-center gap-1.5">
                      Delivery
                      <HelpButton helpId="part:delivery" label="Delivery" />
                    </span>
                  </td>
                  <td className="py-1.5 text-right font-mono">{naira(installed.delivery)}</td>
                </tr>
                <tr className="border-b border-stone-100 dark:border-stone-800">
                  <td className="py-1.5 pr-2">VAT (7.5%)</td>
                  <td className="py-1.5 text-right font-mono">
                    {installed.vat === 0 ? '— (included in shelf price)' : naira(installed.vat)}
                  </td>
                </tr>
                <tr className="font-semibold">
                  <td className="py-1.5 pr-2">Installed total</td>
                  <td className="py-1.5 text-right font-mono">{naira(installed.total)}</td>
                </tr>
              </tbody>
            </table>
          </section>

          {system.kind === 'built' && (
            <section>
              <BosEditor
                input={bosInput}
                prices={priceNumbers}
                choice={bosChoice}
                onChange={onBosChange}
              />
            </section>
          )}

          <section>
            <h3 className="mb-2 font-semibold">Settings &amp; notes</h3>
            <ul className="space-y-1.5 text-sm text-stone-700 dark:text-stone-300">
              {system.notes.map((n, i) => (
                <li key={i}>· {n}</li>
              ))}
              <li>
                · Battery: about {Math.round(system.batteryKwh * 0.8 * 10) / 10} kWh usable at
                80% depth of discharge. Lithium (LiFePO₄) lasts roughly 6,000
                cycles — about 9–10 years of daily use — versus 1,000–1,500 for
                lead-acid. Budget a replacement around year 9.
              </li>
              <li>
                · Face the panels south (in Nigeria) tilted about 10–15°, clear
                of shade from 9am to 4pm. Shade on one panel drags a whole
                string down — keep the roof clear.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="mb-2 font-semibold">Before you buy — install checklist</h3>
            <ul className="space-y-1.5 text-sm text-stone-700 dark:text-stone-300">
              <li>☐ Roof measured: {Math.round(system.roofM2)} m² clear, structure checked for the panel weight.</li>
              <li>☐ Written installer quote — parts, labour, warranty, and who handles faults.</li>
              <li>☐ Battery and inverter warranties in writing (ask for 5+ years on the inverter, 5–10 on the battery).</li>
              <li>☐ Earthing, surge protection and a changeover switch in the quote.</li>
              <li>☐ Confirm every part is in stock before paying a deposit — prices here are a reference, not a quote.</li>
            </ul>
          </section>

          {/* Documented packages (A1): every named system, with its
              documented parts and its installed cost — the same
              figures as the Parts & cost table above, computed with
              the default protection set. Pick one to open it. */}
          <section>
            <h3 className="mb-2 font-semibold">Packages at a glance</h3>
            <p className="mb-3 text-sm text-stone-600 dark:text-stone-400">
              Every named system, with its documented parts and installed
              cost. The figures are the same as the Parts &amp; cost table
              above, with the default protection set.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {systems
                .filter((s) => s.kind !== 'scope')
                .map((s) => {
                  const cost = installedCost(s, prices);
                  const isCurrent = s.id === system.id;
                  const partsLine = s.parts
                    .map((p) => {
                      const entry = prices[p.priceId];
                      return entry ? `${p.qty} × ${entry.name}` : null;
                    })
                    .filter((x): x is string => x != null)
                    .join(' · ');
                  return (
                    <article
                      key={s.id}
                      className={`rounded-xl border bg-white p-3 dark:bg-stone-900 ${
                        isCurrent
                          ? 'border-accent-ink dark:border-accent'
                          : 'border-stone-200 dark:border-stone-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-semibold">
                          {s.name}{' '}
                          <span className="text-sm font-normal text-stone-500 dark:text-stone-400">
                            · {s.tag}
                          </span>
                        </h4>
                        {isCurrent && (
                          <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-on-accent">
                            Viewing
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-mono text-sm">
                        {s.inverterKw} kW · {s.batteryKwh} kWh · {s.pvKwp} kWp · {s.panels} panels
                      </p>
                      <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{partsLine}</p>
                      <p className="mt-2 text-sm">
                        Equipment <strong className="font-mono">{naira(cost.equipment)}</strong> ·
                        installed <strong className="font-mono">{naira(cost.total)}</strong>
                      </p>
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => onSelectSystem(s.id)}
                          className="mt-2 min-h-11 rounded-md border border-stone-300 px-3 text-sm font-medium hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
                        >
                          View {s.name}
                        </button>
                      )}
                    </article>
                  );
                })}
            </div>
            <p className="mt-3 text-sm text-stone-600 dark:text-stone-400">
              Larger — above 16 kW, or three-phase: ask an installer for a
              custom design. This guide stops at Large.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

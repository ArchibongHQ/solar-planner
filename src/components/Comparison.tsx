import type { CustomBuild } from '../engine/optimizer';
import { buildBosInput, buildCostWithBos } from '../engine/optimizer';
import type { BosChoice } from '../engine/bos';
import { recommendBosMode } from '../engine/bos';
import type { LoadSummary, SystemSpec } from '../engine/sizing';
import { systemFits } from '../engine/sizing';
import { naira } from '../lib/format';
import { mergedVariantHelpId } from '../lib/help';
import HelpButton from './HelpButton';
import BosEditor from './BosEditor';

interface Props {
  load: LoadSummary;
  systems: SystemSpec[];
  sunHours: number;
  nightShare: number;
  builds: CustomBuild[];
  equipmentTotals: Record<string, number>;
  installedTotals: Record<string, number>;
  prices: Record<string, number>;
  bosChoices: Record<string, BosChoice>;
  onBosChange: (key: string, c: BosChoice) => void;
  onOpenSystem: (id: string) => void;
}

export default function Comparison(props: Props) {
  const { load, systems, sunHours, nightShare, builds, equipmentTotals, installedTotals, prices, bosChoices, onBosChange, onOpenSystem } = props;

  const bosChoiceFor = (key: string, build: CustomBuild): BosChoice =>
    bosChoices[key] ?? { mode: recommendBosMode(buildBosInput(build), prices).mode, selection: {} };

  if (load.items.length === 0) {
    return (
      <p className="text-sm text-stone-600 dark:text-stone-400">
        Tick an appliance first — the comparison appears once there is a load to size.
      </p>
    );
  }

  const fitting = systems.filter(
    (s) => s.kind !== 'scope' && systemFits(load, s, sunHours, nightShare).fits,
  );

  // Dedupe optimizer builds that snap to identical parts and cost.
  // The key is the full distinguishing spec: two builds that differ
  // in autonomy, panel area, roof or any cost line are different
  // builds, even when their panels, battery and inverter match — the
  // old panels|battery|inverter|cost key collapsed those into one
  // card showing only the first variant's numbers.
  const deduped: { builds: CustomBuild[]; key: string }[] = [];
  for (const b of builds) {
    const partsKey = b.parts.map((p) => `${p.priceId}:${p.qty}`).join(',');
    const key = `${b.panels}|${b.batteryKwh}|${b.inverterKw}|${b.autonomyDays}|${b.pvKwp}|${b.roofM2}|${partsKey}|${b.partsCost}|${b.bosCost}|${b.installCost}|${b.deliveryCost}|${b.vatCost}|${b.totalCost}`;
    const existing = deduped.find((d) => d.key === key);
    if (existing) existing.builds.push(b);
    else deduped.push({ builds: [b], key });
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-semibold">Right-sized builds</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Sized exactly to your load, then snapped to real parts you can buy.
          The fixed tiers leave a gap — these fill it. Prices include
          installation, delivery and VAT.
          {builds.length > 0 && (
            <>
              {' '}Priced on the{' '}
              {builds[0].basis === 'installer' ? 'installer-average' : 'branded retail'} basis,
              with the brands you picked — one basis per total, never mixed.
            </>
          )}
        </p>
        {builds.length === 0 ? (
          <p className="mt-3 text-sm">
            This load needs more than 16 kW of inverter — above what a
            right-sized build covers. Ask an installer for a custom design.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-3">
          {deduped.map(({ builds: group }) => {
            const b = group[0];
            const labels = group.map((g) => g.label.split(' — ')[0]).join(' + ');
            const recommended = group.some((g) => g.variant === 'balanced');
            // Builds in a group share the whole distinguishing spec,
            // so one protection choice covers the group — and the
            // BoS input (panels, battery, inverter) is identical for
            // every build in it. The notes are merged, not just the
            // first variant's: each variant can add its own.
            const notes = [...new Set(group.flatMap((g) => g.notes))];
            // The protection choice is per build variant; a dedup group
            // shares the first build's card, so its choice leads.
            const bosKey = `build:${b.variant}`;
            const bosChoice = bosChoiceFor(bosKey, b);
            const bosCost = buildCostWithBos(b, bosChoice.selection, bosChoice.mode);
            const cardTotal = bosCost.total;
            return (
              <article
                key={b.variant}
                className={`rounded-xl border p-4 ${
                  recommended
                    ? 'border-accent/50 bg-accent/10 dark:border-accent/50 dark:bg-accent/10'
                    : 'border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900'
                }`}
              >
                <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                  {labels}
                  <HelpButton
                    helpId={mergedVariantHelpId(group.map((g) => g.variant))}
                    label={`${labels} build`}
                  />
                  {recommended && (
                    <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-on-accent">
                      Recommended
                    </span>
                  )}
                </h3>
                <p className="mt-1 font-mono text-2xl font-medium">{naira(cardTotal)}</p>
                {b.excludesUnpriced && (
                  <p className="mt-1 text-xs font-semibold text-stone-500 dark:text-stone-400">
                    Excludes unpriced items
                    {b.unpricedParts.length > 0 ? `: ${b.unpricedParts.join(', ')}` : ''} — the
                    total is honest about what it does not cover.
                  </p>
                )}
                <ul className="mt-2 space-y-1 text-sm text-stone-700 dark:text-stone-300">
                  <li>
                    {b.inverterKw} kW inverter · {b.panels} ×{' '}
                    {b.panels > 0 ? Math.round((b.pvKwp * 1000) / b.panels) : 0} W panels (
                    {b.pvKwp} kWp)
                  </li>
                  <li>
                    {b.batteryKwh} kWh {b.batteryClass === 'tubular' ? 'tubular' : 'lithium'}{' '}
                    battery
                  </li>
                  <li>About {b.roofM2} m² of roof</li>
                  <li>
                    {b.autonomyDays === 1 ? 'One night' : `${b.autonomyDays} nights`} of battery
                    cover
                  </li>
                </ul>
                <ul className="mt-2 space-y-1 text-xs text-stone-500 dark:text-stone-400">
                  {notes.map((n, i) => (
                    <li key={i}>· {n}</li>
                  ))}
                </ul>
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer font-medium">Parts &amp; cost</summary>
                  <ul className="mt-2 space-y-1">
                    {b.parts.map((p) => (
                      <li key={p.priceId} className="flex justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5">
                          {p.qty} × {p.name}
                          <HelpButton helpId={`part:${p.priceId}`} label={p.name} />
                        </span>
                        <span className="font-mono whitespace-nowrap">{naira(p.cost)}</span>
                      </li>
                    ))}
                    <li className="flex justify-between gap-2 border-t border-stone-200 pt-1 dark:border-stone-700">
                      <span className="inline-flex items-center gap-1.5">
                        Protection, cabling &amp; earthing
                        <HelpButton helpId="comp:bos" label="Protection, cabling and earthing" />
                      </span>
                      <span className="font-mono">{naira(bosCost.bosCost)}</span>
                    </li>
                    <li className="flex justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        Installation
                        <HelpButton helpId="part:install-tiers" label="Installation labour" />
                      </span>
                      <span className="font-mono">{naira(b.installCost)}</span>
                    </li>
                    <li className="flex justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        Delivery
                        <HelpButton helpId="part:delivery" label="Delivery" />
                      </span>
                      <span className="font-mono">{naira(b.deliveryCost)}</span>
                    </li>
                    <li className="flex justify-between gap-2">
                      <span>VAT (7.5%)</span>
                      <span className="font-mono">{naira(bosCost.vat)}</span>
                    </li>
                  </ul>
                </details>
                <div className="mt-3">
                  <BosEditor
                    input={buildBosInput(b)}
                    prices={prices}
                    choice={bosChoice}
                    onChange={(c) => onBosChange(bosKey, c)}
                  />
                </div>
              </article>
            );
          })}
          </div>
        )}
        {builds.length > 0 && deduped.length < builds.length && (
          <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
            Lean and Balanced snap to the same parts for this load — the 15%
            headroom fits inside the same whole panels and battery. Comfort is
            the step up.
          </p>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold">Named systems that fit</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          The fixed tiers, cheapest first. Equipment cost only — installation,
          delivery and VAT are extra, shown on each dashboard.
        </p>
        {fitting.length === 0 ? (
          <p className="mt-2 text-sm">
            No named system fits this load.{' '}
            {builds.length > 0
              ? 'The right-sized builds above are your starting point — or ask an installer for a custom design.'
              : 'Ask an installer for a custom design.'}
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-left text-xs text-stone-500 uppercase dark:border-stone-800 dark:text-stone-400">
                  <th className="py-2 pr-2 font-medium">System</th>
                  <th className="py-2 pr-2 font-medium">Inverter</th>
                  <th className="py-2 pr-2 font-medium">Battery</th>
                  <th className="py-2 pr-2 font-medium">Panels</th>
                  <th className="py-2 pr-2 font-medium">Roof</th>
                  <th className="py-2 pr-2 font-medium">Equipment</th>
                  <th className="py-2 font-medium">Installed</th>
                </tr>
              </thead>
              <tbody>
                {fitting.map((s) => (
                  <tr
                    key={s.id}
                    className="border-b border-stone-100 dark:border-stone-800"
                  >
                    <td className="py-2 pr-2">
                      <span className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenSystem(s.id)}
                          className="font-semibold text-accent-ink hover:underline dark:text-accent"
                        >
                          {s.name}
                        </button>
                        <HelpButton helpId={`system:${s.id}`} label={s.name} />
                      </span>
                      <span className="block text-xs text-stone-500 dark:text-stone-400">
                        {s.tag}
                      </span>
                    </td>
                    <td className="py-2 pr-2 font-mono">{s.inverterKw} kW</td>
                    <td className="py-2 pr-2 font-mono">{s.batteryKwh} kWh</td>
                    <td className="py-2 pr-2 font-mono">
                      {s.pvKwp} kWp · {s.panels}×
                    </td>
                    <td className="py-2 pr-2 font-mono">{Math.round(s.roofM2)} m²</td>
                    <td className="py-2 pr-2 font-mono">
                      {equipmentTotals[s.id] != null ? naira(equipmentTotals[s.id]) : '—'}
                    </td>
                    <td className="py-2 font-mono">
                      {installedTotals[s.id] != null ? naira(installedTotals[s.id]) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

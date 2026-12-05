/**
 * Solar Planner by ArchibongHQ — Real Builds (Phase 3).
 *
 * All the real builds from src/data/builds.json, as record cards:
 * cost, size, components, owner + the ORIGINAL source link only
 * (X / YouTube / TikTok — never a citation of another planner),
 * a locally hosted photo, runtime, bank-voltage guidance, and a
 * quote-check % computed by our own engine from prices.json.
 *
 * The data is lazy-loaded behind this tab (dynamic import, loading
 * state) — the builds file is not in the first bundle. Photos are
 * lazy-loaded too, and a photo that fails to load hides itself
 * (onerror → hide, keep the card); one build has no photo at all
 * and ships without one.
 *
 * The 4 builds with no source link ship owner-only, with no link
 * invented. Builds with no panels carry a "backup / not solar"
 * label. The bank-voltage conflict on one build is shown as
 * recorded, never silently corrected.
 */
import { useEffect, useState } from 'react';
import { buildsLoader, medianBuildTotal, type RealBuild } from '../lib/builds';
import { quoteCheck } from '../engine/quote';
import { runtimeHours } from '../engine/runtime';
import { bankVoltageGuidance } from '../engine/sizing';
import type { PriceMap } from '../engine/optimizer';
import { naira } from '../lib/format';
import Reveal from './Reveal';

function sourceLabel(link: string): string {
  if (link.includes('x.com') || link.includes('twitter.com')) return 'Original post on X';
  if (link.includes('youtube.com') || link.includes('youtu.be')) return 'Original video on YouTube';
  if (link.includes('tiktok.com')) return 'Original video on TikTok';
  return 'Original source';
}

function BuildPhoto({ src, alt }: { src: string; alt: string }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setHidden(true)}
      className="aspect-[4/3] w-full rounded-lg object-cover"
    />
  );
}

function BuildCard({
  build,
  prices,
  onLoadBuild,
  index,
}: {
  build: RealBuild;
  prices: PriceMap;
  onLoadBuild: (build: RealBuild) => void;
  index: number;
}) {
  const noPanels = build.panels.count === 0;
  const runtime = runtimeHours(
    build.batteryKwh,
    build.batteryType === 'tubular' ? 'tubular' : 'lithium',
  );
  const voltageV = parseInt(build.bankVoltage, 10);
  const voltage = Number.isFinite(voltageV) ? bankVoltageGuidance(voltageV, {}) : null;
  const quote = quoteCheck(
    {
      inverterKva: build.inverterKva,
      batteryKwh: build.batteryKwh,
      panelCount: build.panels.count,
      panelWatts: build.panels.wattsEach ?? 0,
    },
    build.totalPaidNGN,
    prices,
  );
  const ownerName = build.owner.name ?? build.owner.handle ?? 'Owner not named';
  const photo = build.photoPaths[0];

  return (
    <Reveal stagger={index % 6}>
      <article className="flex h-full flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
        {photo && <BuildPhoto src={photo} alt={`Solar build — ${ownerName}`} />}
        <div>
          <h3 className="font-semibold">
            {naira(build.totalPaidNGN)} · {build.inverterKva} kVA · {build.batteryKwh} kWh battery
          </h3>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {build.panels.count > 0
              ? `${build.panels.count} × ${build.panels.wattsEach ?? '?'} W panels${build.panels.totalKwp ? ` (${build.panels.totalKwp} kWp)` : ''}${build.panels.brand ? ` · ${build.panels.brand}` : ''}`
              : 'No solar panels recorded'}
            {build.dateBought ? ` · bought ${build.dateBought}` : ''}
            {build.city ? ` · ${build.city}` : ''}
          </p>
          {noPanels && (
            <p className="mt-1 inline-block rounded-full bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent-ink dark:bg-accent/15 dark:text-accent">
              Backup / not solar — no panels, so this is a backup system, not a solar system
            </p>
          )}
        </div>

        <ul className="space-y-1 text-sm">
          {build.components.map((c, i) => (
            <li key={i} className="flex justify-between gap-2">
              <span>
                {c.brand ? `${c.brand} ` : ''}
                {c.model ?? c.part}
                {c.note ? ` — ${c.note}` : ''}
              </span>
              <span className="font-mono whitespace-nowrap">
                {c.priceNGN != null ? naira(c.priceNGN) : '—'}
              </span>
            </li>
          ))}
        </ul>

        <div className="text-sm">
          <p>
            <strong>How long the battery lasts (usable energy only):</strong> {runtime.at200W} h at
            200 W · {runtime.at500W} h at 500 W · {runtime.at1000W} h at 1000 W
          </p>
          {voltage && (
            <p>
              <strong>Bank voltage {build.bankVoltage}:</strong> {voltage.headline}.{' '}
              {voltage.note}
            </p>
          )}
          <p>
            <strong>Protection:</strong>{' '}
            {build.protection === 'not recorded' ? 'not recorded' : build.protection}
          </p>
        </div>

        {quote.priced ? (
          <p className="text-sm">
            <strong>Quote check ({quote.basis === 'installer' ? 'installer-average' : 'branded retail'} basis):</strong>{' '}
            our estimate is {naira(quote.estimateNGN)} — this build sits{' '}
            {Math.abs(quote.pctAboveEstimate).toFixed(1)}%{' '}
            {quote.pctAboveEstimate >= 0 ? 'above' : 'below'} it. {quote.excludes}
          </p>
        ) : (
          <p className="text-sm">{quote.reason}</p>
        )}

        {build.safetyNote && (
          <p className="text-sm">
            <strong>Safety note:</strong> {build.safetyNote}
          </p>
        )}
        {build.notes && <p className="text-sm text-stone-600 dark:text-stone-400">{build.notes}</p>}
        <p className="text-xs text-stone-500 dark:text-stone-400">{build.verification}</p>
        {build.photoAttribution && (
          <p className="text-xs text-stone-500 dark:text-stone-400">{build.photoAttribution}</p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 text-sm dark:border-stone-800">
          <span>
            {ownerName}
            {build.owner.role ? ` — ${build.owner.role}` : ''}
          </span>
          {build.sourceLink ? (
            <a
              href={build.sourceLink}
              target="_blank"
              rel="noreferrer"
              className="text-accent-ink hover:underline dark:text-accent"
            >
              {sourceLabel(build.sourceLink)}
            </a>
          ) : (
            <span className="text-xs text-stone-500 dark:text-stone-400">
              No public source link — owner only
            </span>
          )}
          <button
            type="button"
            onClick={() => onLoadBuild(build)}
            className="ml-auto min-h-11 rounded-full border border-stone-300 px-3 py-1 text-xs font-semibold hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
          >
            See how long it lasts for my home
          </button>
        </div>
      </article>
    </Reveal>
  );
}

interface Props {
  prices: PriceMap;
  onLoadBuild: (build: RealBuild) => void;
}

export default function RealBuilds({ prices, onLoadBuild }: Props) {
  const [builds, setBuilds] = useState<RealBuild[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [sizeFilter, setSizeFilter] = useState('all');
  const [budgetFilter, setBudgetFilter] = useState('all');
  const [voltageFilter, setVoltageFilter] = useState('all');

  useEffect(() => {
    let cancelled = false;
    buildsLoader
      .load()
      .then((file) => {
        if (!cancelled) setBuilds(file.builds);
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
        The real builds could not be loaded. Try the tab again — nothing else on the page is affected.
      </p>
    );
  }
  if (builds == null) {
    return <p className="text-sm text-stone-600 dark:text-stone-400">Loading real builds…</p>;
  }

  const filtered = builds.filter((b) => {
    if (sizeFilter === 'small' && b.inverterKva > 3.5) return false;
    if (sizeFilter === 'medium' && (b.inverterKva <= 3.5 || b.inverterKva > 7.5)) return false;
    if (sizeFilter === 'large' && b.inverterKva <= 7.5) return false;
    if (budgetFilter === 'under1m' && b.totalPaidNGN >= 1_000_000) return false;
    if (budgetFilter === '1to3m' && (b.totalPaidNGN < 1_000_000 || b.totalPaidNGN >= 3_000_000)) return false;
    if (budgetFilter === '3to6m' && (b.totalPaidNGN < 3_000_000 || b.totalPaidNGN >= 6_000_000)) return false;
    if (budgetFilter === 'over6m' && b.totalPaidNGN < 6_000_000) return false;
    if (voltageFilter !== 'all' && b.bankVoltage !== voltageFilter) return false;
    return true;
  });

  // The median is computed from the loaded builds (F6), never hardcoded.
  const median = medianBuildTotal(builds);

  return (
    <div className="space-y-6">
      <Reveal>
        <div>
          <h2 className="text-lg font-semibold">Real builds</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {builds.length} real Nigerian builds, as reported by their owners — what they paid,
            what they bought, and how long the battery lasts. Self-reported figures; not
            independently verified. Photos are hosted here with each owner&apos;s original source
            cited; a photo is removed on the owner&apos;s objection. The typical real build
            costs {median != null ? naira(median) : '—'} (the median of these {builds.length}).
          </p>
        </div>
      </Reveal>

      <div className="flex flex-wrap gap-3 text-sm">
        <label className="flex flex-col gap-1 font-medium">
          Size
          <select
            aria-label="Filter by size"
            value={sizeFilter}
            onChange={(e) => setSizeFilter(e.target.value)}
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
          >
            <option value="all">All sizes</option>
            <option value="small">Up to 3.5 kVA</option>
            <option value="medium">3.5–7.5 kVA</option>
            <option value="large">Over 7.5 kVA</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 font-medium">
          Budget
          <select
            aria-label="Filter by budget"
            value={budgetFilter}
            onChange={(e) => setBudgetFilter(e.target.value)}
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
          >
            <option value="all">Any budget</option>
            <option value="under1m">Under ₦1M</option>
            <option value="1to3m">₦1M–₦3M</option>
            <option value="3to6m">₦3M–₦6M</option>
            <option value="over6m">Over ₦6M</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 font-medium">
          Bank voltage
          <select
            aria-label="Filter by bank voltage"
            value={voltageFilter}
            onChange={(e) => setVoltageFilter(e.target.value)}
            className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
          >
            <option value="all">Any voltage</option>
            <option value="24V">24 V</option>
            <option value="48V">48 V</option>
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-stone-600 dark:text-stone-400">
          No builds match those filters — widen one of them.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((b, i) => (
            <BuildCard key={b.id} build={b} prices={prices} onLoadBuild={onLoadBuild} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

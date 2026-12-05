#!/usr/bin/env node
/**
 * refresh-prices.mjs — re-check the planner's prices against their sources.
 *
 * What it does
 *   1. Reads src/data/prices.json (76 entries, lastChecked 2026-12-04, v3).
 *   2. For every entry with a listing `url`, scrapes that listing through the
 *      local firecrawl-local HTTP API (127.0.0.1:3002) and extracts the naira
 *      figures on the page.
 *   3. Re-crawls the installer scenario list, scrapes each scenario page,
 *      and re-derives the installer-average figures (panel ₦/each, LiFePO4
 *      ₦/kWh, hybrid ₦/kVA, tubular ₦/kWh, install tiers) from what the
 *      pages actually say — the tier boundaries are derived, never asserted.
 *   4. Emits a dated report + a proposed prices.json diff under the staging
 *      area (solarpal-rea/phase4/price-refresh-<date>/).
 *
 * What it NEVER does
 *   - It never writes src/data/prices.json, in any mode. A conflict is
 *     reported with BOTH figures (ours and the store's) and a human picks
 *     the resolution; the script never silently picks one side.
 *   - It never invents a price: a page with no parseable naira figure is
 *     reported `unparseable`, not filled in.
 *   - It never imports src/ TypeScript; it operates on JSON files only.
 *
 * Modes: `--dry-run` is the default and the only mode. There is no flag
 * that writes prices.json — applying a proposed diff is a reviewed, manual
 * edit (see the runbook in README.md).
 *
 * Server down: if firecrawl-local is not running on 127.0.0.1:3002 the
 * script fails with the named FirecrawlDownError and writes nothing.
 *
 * Usage:
 *   node scripts/refresh-prices.mjs [--dry-run] [--out <dir>] [--date YYYY-MM-DD]
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFirecrawlClient, FirecrawlDownError } from './firecrawl.mjs';

/** The scenario list page (maintainer-side crawl target; never shipped). */
export const SCENARIO_LIST_URL = 'https://solarpal.taiwo.dev/scenarios';

/** Prices checked 4 Dec 2026, by live browser — see price-refresh-2026-12-04.md. */
export const PRICE_SOURCES = {
  fouani: 'Fouani Store Nigeria (fouanistore.com)',
  cdcare: 'CDCare shop app (www.cdcare.app — www.cdcare-ng.com has NO product store)',
  betapawa: 'Betapawa (betapawa.com)',
  jumia: 'Jumia (jumia.com.ng)',
};

/**
 * Extract every naira amount from text. Handles ₦1,234,567.89, ₦200K and
 * ₦2.3M forms. Returns deduplicated amounts in naira, ascending.
 */
export function extractNairaAmounts(text) {
  if (typeof text !== 'string') return [];
  const found = new Set();
  // One pass: the K/M suffix must be attached to the number (no space),
  // so "₦500 Monthly" never reads as millions.
  const re = /₦\s*([\d,]+(?:\.\d{1,2})?)([KM])?\b/g;
  for (const m of text.matchAll(re)) {
    let value = Number(m[1].replace(/,/g, ''));
    if (m[2] === 'K') value *= 1000;
    else if (m[2] === 'M') value *= 1000000;
    if (Number.isFinite(value) && value > 0) found.add(Math.round(value * 100) / 100);
  }
  return [...found].sort((a, b) => a - b);
}

/**
 * Compare one stored price against the amounts found on its listing page.
 * A match is any found amount that rounds to the same nearest ₦100 as the
 * stored price (CDCare lists to the kobo; the app rounds to the nearest
 * ₦100 on screen). Anything else is a conflict — both figures are kept.
 */
export function comparePrice(entry, amounts) {
  const current = entry.price;
  if (!Array.isArray(amounts) || amounts.length === 0) {
    return { id: entry.id, status: 'unparseable', current, found: [], source: entry.source ?? null, url: entry.url ?? null };
  }
  const round100 = (n) => Math.round(n / 100) * 100;
  const match = amounts.find((a) => round100(a) === round100(current));
  if (match !== undefined) {
    return { id: entry.id, status: 'match', current, found: [match], source: entry.source ?? null, url: entry.url ?? null };
  }
  const nearest = [...amounts].sort((a, b) => Math.abs(a - current) - Math.abs(b - current)).slice(0, 5);
  return { id: entry.id, status: 'conflict', current, found: nearest, source: entry.source ?? null, url: entry.url ?? null };
}

/**
 * Pull the installer-average figures out of one scenario page's Markdown.
 * The amount sits on the label line or on one of the next few lines (the
 * pages render "Solar panels · 2 × 615W / 1.2 kW array / ₦270K"), so each
 * label searches a 6-line window — and the amount is a LINE total, divided
 * by the count / capacity stated on the label line to give the unit figure
 * (2 × 615W at ₦270K is ₦135,000 a panel; 1.5 kWh at ₦195K is ₦130,000/kWh;
 * 1 kVA at ₦95K is ₦95,000/kVA). Null when the page does not state it.
 * Nothing is defaulted — an unstated figure stays null. A per-unit figure
 * needs its divisor on the label line, or a per-unit marker ("per kWh",
 * "per kVA", "each") on the amount line: a bare line total is never
 * divided by 1 (F7 — that returned a ₦2,260,000 line total as a ₦/kWh
 * rate, 28× the real ₦80,000/kWh).
 */
export function extractScenarioFigures(markdown) {
  const lines = String(markdown ?? '').split('\n');
  const pick = (labelRe, divisorRe) => {
    for (let i = 0; i < lines.length; i += 1) {
      if (!labelRe.test(lines[i])) continue;
      const divisorMatch = divisorRe ? lines[i].match(divisorRe) : null;
      for (let j = i; j < Math.min(i + 6, lines.length); j += 1) {
        const amounts = extractNairaAmounts(lines[j]);
        if (amounts.length === 0) continue;
        if (!divisorRe) return amounts[0];
        if (divisorMatch) {
          const divisor = Number(divisorMatch[1]);
          return divisor > 0 ? Math.round((amounts[0] / divisor) * 100) / 100 : null;
        }
        // No per-unit divisor on the label line: the amount is a line
        // total of unknown size — unless the amount line itself states
        // the rate, in which case the amount IS the unit figure.
        if (/per\s*(kWh|kVA)\b|each/i.test(lines[j])) return amounts[0];
        break; // try the next line carrying this label
      }
    }
    return null;
  };
  return {
    installNGN: pick(/wiring\s*(?:&|and)\s*install|install(?:ation)?\s*(?:\+|&)?\s*wiring/i, null),
    panelNGN: pick(/panel/i, /(\d+)\s*×/),
    batteryPerKwhNGN: pick(/lifepo4|lithium\s+battery|battery/i, /([\d.]+)\s*kWh/i),
    inverterPerKvaNGN: pick(/inverter|hybrid/i, /([\d.]+)\s*kVA/i),
    tubularPerKwhNGN: pick(/tubular/i, /([\d.]+)\s*kWh/i),
  };
}

/** Summarise the install figures seen across all scenario pages. */
export function summariseInstallTiers(figures) {
  const seen = figures.map((f) => f.installNGN).filter((n) => typeof n === 'number');
  const counts = {};
  for (const n of seen) counts[n] = (counts[n] ?? 0) + 1;
  return { pagesChecked: figures.length, installFiguresObserved: counts };
}

export function buildProposedDiff(report) {
  return {
    generatedAt: report.generatedAt,
    baseLastChecked: report.baseLastChecked,
    note: 'PROPOSED diff only — a human reviews each conflict (both figures are shown) before any edit to prices.json. This file never writes prices.json.',
    changes: report.entries
      .filter((e) => e.status === 'conflict')
      .map((e) => ({ id: e.id, currentNGN: e.current, foundNGN: e.found, source: e.source, url: e.url })),
  };
}

/**
 * Run a refresh. `prices` is the parsed prices.json. `client` is a
 * firecrawl client (real or mocked). Writes the dated report + proposed
 * diff to `outDir` when `writeFiles` is true. Never writes prices.json.
 */
export async function runRefreshPrices({
  client,
  prices,
  date = new Date().toISOString().slice(0, 10),
  outDir,
  writeFiles = true,
  log = () => {},
}) {
  if (!(await client.health())) {
    throw new FirecrawlDownError(
      'firecrawl-local server at http://127.0.0.1:3002 is not reachable — ' +
        'start it with `firecrawl-local serve` and retry; nothing was written.',
    );
  }
  const generatedAt = new Date().toISOString();
  const entries = [];
  const checkable = prices.prices.filter((p) => typeof p.url === 'string' && p.url.length > 0);
  const skipped = prices.prices.filter((p) => !(typeof p.url === 'string' && p.url.length > 0));

  for (const entry of checkable) {
    log(`checking ${entry.id} — ${entry.url}`);
    try {
      const page = await client.scrape(entry.url);
      if (!page) {
        entries.push({ id: entry.id, status: 'failed', current: entry.price, found: [], source: entry.source ?? null, url: entry.url, error: 'scrape returned success:false' });
        continue;
      }
      entries.push(comparePrice(entry, extractNairaAmounts(page.markdown)));
    } catch (err) {
      entries.push({ id: entry.id, status: 'failed', current: entry.price, found: [], source: entry.source ?? null, url: entry.url, error: err.message });
    }
  }

  // Installer-average basis: re-derive from the scenario pages.
  const scenarioFigures = [];
  const scenarioErrors = [];
  try {
    const scenarioUrls = await client.map(SCENARIO_LIST_URL);
    for (const url of scenarioUrls) {
      try {
        const page = await client.scrape(url);
        if (page) scenarioFigures.push({ url, ...extractScenarioFigures(page.markdown) });
      } catch (err) {
        scenarioErrors.push({ url, error: err.message });
      }
    }
  } catch (err) {
    scenarioErrors.push({ url: SCENARIO_LIST_URL, error: err.message });
  }

  const report = {
    generatedAt,
    date,
    tool: 'scripts/refresh-prices.mjs',
    baseLastChecked: prices.lastChecked ?? null,
    baseEntries: prices.prices.length,
    summary: {
      checked: entries.length,
      match: entries.filter((e) => e.status === 'match').length,
      conflict: entries.filter((e) => e.status === 'conflict').length,
      unparseable: entries.filter((e) => e.status === 'unparseable').length,
      failed: entries.filter((e) => e.status === 'failed').length,
      skippedNoListingUrl: skipped.length,
      scenarioPagesChecked: scenarioFigures.length,
      scenarioErrors: scenarioErrors.length,
    },
    entries,
    skipped: skipped.map((p) => ({
      id: p.id,
      reason: 'no listing URL — derived or marketplace entry; re-check by hand against its recorded source',
      source: p.source ?? null,
    })),
    scenarioSummary: summariseInstallTiers(scenarioFigures),
    scenarioFigures,
    scenarioErrors,
    conflicts: entries.filter((e) => e.status === 'conflict'),
  };
  const diff = buildProposedDiff(report);

  if (writeFiles) {
    if (!outDir) throw new Error('runRefreshPrices: outDir is required when writeFiles is true');
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, `price-refresh-report-${date}.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    await writeFile(path.join(outDir, `proposed-prices-diff-${date}.json`), `${JSON.stringify(diff, null, 2)}\n`, 'utf8');
  }
  return { report, diff };
}

function parseArgs(argv) {
  const args = { dryRun: true, out: null, date: new Date().toISOString().slice(0, 10) };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dry-run') args.dryRun = true;
    else if (argv[i] === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (argv[i] === '--date' && argv[i + 1]) args.date = argv[++i];
    else if (argv[i] === '--help' || argv[i] === '-h') args.help = true;
    else throw new Error(`refresh-prices: unknown argument ${argv[i]}`);
  }
  return args;
}

async function main(argv) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log(
      'Usage: node scripts/refresh-prices.mjs [--dry-run] [--out <dir>] [--date YYYY-MM-DD]\n' +
        'Re-checks prices.json entries against their listing pages via the local\n' +
        'firecrawl-local API and writes a dated report + proposed diff to the\n' +
        'staging area. NEVER writes prices.json — a human reviews the diff first.',
    );
    return 0;
  }
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, '..');
  const pricesPath = path.join(repoRoot, 'src', 'data', 'prices.json');
  const prices = JSON.parse(await readFile(pricesPath, 'utf8'));
  const outDir = args.out ?? path.join(repoRoot, '..', 'solarpal-rea', 'phase4', `price-refresh-${args.date}`);
  const client = createFirecrawlClient();
  const { report } = await runRefreshPrices({
    client,
    prices,
    date: args.date,
    outDir,
    log: (m) => console.log(m),
  });
  const s = report.summary;
  console.log(
    `price refresh ${args.date}: checked ${s.checked} (match ${s.match}, conflict ${s.conflict}, ` +
      `unparseable ${s.unparseable}, failed ${s.failed}), skipped ${s.skippedNoListingUrl} with no listing URL, ` +
      `${s.scenarioPagesChecked} scenario pages. Report + proposed diff in ${outDir}. ` +
      `prices.json was NOT modified.`,
  );
  if (s.conflict > 0) {
    console.log('Conflicts (both figures — resolve by hand, never silently):');
    for (const c of report.conflicts) {
      console.log(`  ${c.id}: ours ₦${c.current.toLocaleString('en-NG')} vs found ${c.found.map((n) => `₦${n.toLocaleString('en-NG')}`).join(', ')} (${c.source ?? 'no source'})`);
    }
  }
  return 0;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      if (err instanceof FirecrawlDownError) {
        console.error(`refresh-prices: ${err.name}: ${err.message}`);
      } else {
        console.error(`refresh-prices: ${err.message}`);
      }
      process.exit(1);
    },
  );
}

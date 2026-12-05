/**
 * Tests for scripts/refresh-prices.mjs.
 *
 * The crawler is always mocked — these tests never touch the live
 * firecrawl-local server or any live store. `vitest run` from the tree root
 * picks this file up (scripts/*.test.mjs).
 */
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createFirecrawlClient, FirecrawlDownError } from './firecrawl.mjs';
import {
  buildProposedDiff,
  comparePrice,
  extractNairaAmounts,
  extractScenarioFigures,
  runRefreshPrices,
} from './refresh-prices.mjs';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

/** Fake fetch answering only the firecrawl-local API, from canned pages. */
function mockCrawlFetch(pages = {}) {
  return async (url, init = {}) => {
    const { pathname } = new URL(url);
    if (pathname === '/health') return jsonResponse({ status: 'ok', engine: 'firecrawl-local', version: '0.1.1' });
    if (pathname === '/v2/scrape') {
      const { url: target } = JSON.parse(init.body);
      const markdown = pages[target];
      if (markdown === undefined) return jsonResponse({ success: false, error: 'not found' });
      return jsonResponse({ success: true, data: { markdown, links: [] } });
    }
    if (pathname === '/v2/map') return jsonResponse({ success: true, links: [] });
    return jsonResponse({ success: false, error: `unexpected ${pathname}` }, 404);
  };
}

describe('extractNairaAmounts', () => {
  it('parses plain, kobo, K and M forms', () => {
    expect(extractNairaAmounts('Jinko 650W ₦156,800 in stock')).toEqual([156800]);
    expect(extractNairaAmounts('Felicity ₦1,228,089.89, in stock')).toEqual([1228089.89]);
    expect(extractNairaAmounts('Wiring & install ₦200K small / ₦300K large')).toEqual([200000, 300000]);
    expect(extractNairaAmounts('5-year savings ₦19.92M')).toEqual([19920000]);
    expect(extractNairaAmounts('no prices here')).toEqual([]);
  });
});

describe('comparePrice', () => {
  it('matches a CDCare to-the-kobo figure against the stored price', () => {
    const entry = { id: 'felicity-5k', price: 1228089.89, source: 'CDCare', url: 'https://www.cdcare.app/Products/x' };
    const result = comparePrice(entry, extractNairaAmounts('Felicity 51.2V 5KWH ₦1,228,089.89 in stock'));
    expect(result.status).toBe('match');
  });

  it('flags a conflict with BOTH figures and never picks a side', () => {
    const entry = { id: 'jinko-650', price: 156800, source: 'Fouani', url: 'https://fouanistore.com/x' };
    const result = comparePrice(entry, extractNairaAmounts('Jinko 650W Tiger Neo ₦160,919.55 in stock'));
    expect(result.status).toBe('conflict');
    expect(result.current).toBe(156800);
    expect(result.found).toContain(160919.55);
  });

  it('reports unparseable when the page carries no naira figure', () => {
    const entry = { id: 'jinko-650', price: 156800, source: 'Fouani', url: 'https://fouanistore.com/x' };
    expect(comparePrice(entry, []).status).toBe('unparseable');
  });
});

describe('extractScenarioFigures', () => {
  it('pulls the installer-average figures off a scenario page', () => {
    const md = [
      '# 3-bed flat, Lagos',
      '- Solar panel, 615 W: ₦135,000 each',
      '- LiFePO4 battery: ₦130,000 per kWh',
      '- Hybrid inverter: ₦95,000 per kVA',
      '- Tubular battery: ₦80,000 per kWh',
      '- Wiring & install: ₦200,000',
    ].join('\n');
    expect(extractScenarioFigures(md)).toEqual({
      installNGN: 200000,
      panelNGN: 135000,
      batteryPerKwhNGN: 130000,
      inverterPerKvaNGN: 95000,
      tubularPerKwhNGN: 80000,
    });
  });

  it('reads the real live page layout — amount on the lines below the label', () => {
    // Excerpt of a real scenario page fetched live 4 Dec 2026: the amount
    // sits two lines below its label, and each amount is a line total.
    const md = [
      'Solar panels · 2 × 615W',
      '',
      '1.2 kW array',
      '',
      '₦270K',
      '',
      'Lithium battery · 1.5 kWh capacity',
      '',
      'LiFePO4 · 6,000 cycle warranty class',
      '',
      '₦195K',
      '',
      'Hybrid inverter · 1 kVA / 0.8 kW pure-sine',
      '',
      'Peak: 346W + compressor start surge',
      '',
      '₦95K',
      '',
      'Wiring & install · BOS + labour',
      '',
      'Cables, MCBs, mounts, IP-rated DC enclosure',
      '',
      '₦200K',
    ].join('\n');
    expect(extractScenarioFigures(md)).toEqual({
      installNGN: 200000,
      panelNGN: 135000,
      batteryPerKwhNGN: 130000,
      inverterPerKvaNGN: 95000,
      tubularPerKwhNGN: null,
    });
  });

  it('leaves unstated figures null instead of inventing them', () => {
    expect(extractScenarioFigures('# bare page\n\nNothing priced here.')).toEqual({
      installNGN: null,
      panelNGN: null,
      batteryPerKwhNGN: null,
      inverterPerKvaNGN: null,
      tubularPerKwhNGN: null,
    });
  });

  it('never returns a line total as a per-kWh rate when the label carries no capacity (F7)', () => {
    const md = ['# 7.5 kVA build', 'Tubular battery', '', '₦2,260,000'].join('\n');
    expect(extractScenarioFigures(md).tubularPerKwhNGN).toBeNull();
  });

  it('still divides by the capacity when the label line states it (F7)', () => {
    const md = ['Tubular battery · 28 kWh', '', '₦2,260,000'].join('\n');
    expect(extractScenarioFigures(md).tubularPerKwhNGN).toBeCloseTo(80714.29, 2);
  });
});

describe('createFirecrawlClient.map', () => {
  it('normalises { url } object links to plain strings (live API shape)', async () => {
    const fetchImpl = async (url) => {
      const { pathname } = new URL(url);
      if (pathname === '/v2/map') {
        return jsonResponse({
          success: true,
          links: [{ url: 'https://example.com/a' }, 'https://example.com/b', { url: '' }, null],
        });
      }
      return jsonResponse({ success: false }, 404);
    };
    const client = createFirecrawlClient({ fetchImpl });
    expect(await client.map('https://example.com')).toEqual([
      'https://example.com/a',
      'https://example.com/b',
    ]);
  });
});

describe('runRefreshPrices', () => {
  it('fails with the named server-down error and writes nothing', async () => {
    const downFetch = async () => {
      throw new Error('connect ECONNREFUSED 127.0.0.1:3002');
    };
    const client = createFirecrawlClient({ fetchImpl: downFetch });
    const outDir = await mkdtemp(path.join(tmpdir(), 'refresh-down-'));
    const prices = JSON.parse(await readFile(path.join(REPO_ROOT, 'src', 'data', 'prices.json'), 'utf8'));
    await expect(runRefreshPrices({ client, prices, outDir })).rejects.toBeInstanceOf(FirecrawlDownError);
    // Nothing was written: the dated report file must not exist.
    await expect(stat(path.join(outDir, 'price-refresh-report-2026-12-04.json'))).rejects.toThrow();
  });

  it('never writes prices.json — in either mode — and reports conflicts with both figures', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'refresh-keep-'));
    const pricesPath = path.join(dir, 'prices.json');
    const prices = {
      lastChecked: '2026-12-04',
      prices: [
        { id: 'jinko-650', price: 156800, source: 'Fouani', url: 'https://fouanistore.com/p/1158' },
        { id: 'felicity-5k', price: 1228089.89, source: 'CDCare', url: 'https://www.cdcare.app/Products/abc' },
        { id: 'lifepo4-installer-avg', price: 130000, source: 'Derived: installer-average basis' },
      ],
    };
    await writeFile(pricesPath, JSON.stringify(prices), 'utf8');
    const before = await readFile(pricesPath, 'utf8');
    const pages = {
      'https://fouanistore.com/p/1158': 'Jinko 650W Tiger Neo ₦156,800 in stock',
      'https://www.cdcare.app/Products/abc': 'Felicity 51.2V 5KWH ₦1,250,000.00 in stock',
    };
    const client = createFirecrawlClient({ fetchImpl: mockCrawlFetch(pages) });
    const outDir = path.join(dir, 'out');
    const { report, diff } = await runRefreshPrices({ client, prices, date: '2026-12-04', outDir });
    expect(await readFile(pricesPath, 'utf8')).toBe(before);
    expect(report.summary).toMatchObject({ checked: 2, match: 1, conflict: 1, skippedNoListingUrl: 1 });
    expect(report.conflicts).toHaveLength(1);
    expect(report.conflicts[0]).toMatchObject({ id: 'felicity-5k', current: 1228089.89 });
    expect(report.conflicts[0].found).toContain(1250000);
    expect(diff.changes).toHaveLength(1);
    expect(diff.changes[0]).toMatchObject({ id: 'felicity-5k', currentNGN: 1228089.89, foundNGN: [1250000] });
    // The report + diff landed in the staging dir, not in src/data.
    await expect(stat(path.join(outDir, 'price-refresh-report-2026-12-04.json'))).resolves.toBeDefined();
    await expect(stat(path.join(outDir, 'proposed-prices-diff-2026-12-04.json'))).resolves.toBeDefined();
  });

  it('buildProposedDiff lists conflicts only, never matches', () => {
    const report = {
      generatedAt: '2026-12-04T00:00:00.000Z',
      baseLastChecked: '2026-12-04',
      entries: [
        { id: 'a', status: 'match', current: 100, found: [100], source: 'Fouani', url: 'https://x' },
        { id: 'b', status: 'conflict', current: 100, found: [120], source: 'CDCare', url: 'https://y' },
      ],
    };
    const diff = buildProposedDiff(report);
    expect(diff.changes.map((c) => c.id)).toEqual(['b']);
  });
});

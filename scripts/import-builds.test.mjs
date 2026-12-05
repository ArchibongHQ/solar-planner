/**
 * Tests for scripts/import-builds.mjs.
 *
 * The crawler, link checks and photo downloads are always mocked — these
 * tests never touch the live firecrawl-local server, any live store, or
 * the real builds list. `vitest run` from the tree root picks this file up
 * (scripts/*.test.mjs).
 */
import { copyFile, mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createFirecrawlClient, FirecrawlDownError } from './firecrawl.mjs';
import {
  assertNoSourceCitation,
  bankVoltageFlag,
  downloadPhoto,
  parseBuildPage,
  rewordVerification,
  rewritePhotoAttribution,
  runImportBuilds,
  toShippedBuild,
  validateBuild,
} from './import-builds.mjs';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SHIPPED_BUILDS = JSON.parse(await readFile(path.join(REPO_ROOT, 'src', 'data', 'builds.json'), 'utf8'));

/** Minimal valid shipped build; tests override fields from here. */
function validBuild(overrides = {}) {
  return {
    id: 'd27245f5-1c35-4c9f-865b-e4741d7508d8',
    totalPaidNGN: 1980000,
    inverterKva: 3.5,
    inverterKw: 2.8,
    batteryKwh: 7.4,
    batteryType: 'lithium',
    bankVoltage: '48V',
    bankVoltageNote: 'Easy to expand later.',
    city: null,
    dateBought: '2024-11',
    components: [{ brand: 'SRNE', model: '3.5 kVA', note: 'about ₦450k', part: 'inverter', priceNGN: 450000 }],
    panels: { brand: null, count: 12, totalKwp: 3.6, wattsEach: 300 },
    owner: { handle: null, name: null, role: 'family system, figures from memory' },
    sourceKind: 'self-reported',
    sourceLink: null,
    notes: 'Bought about two years ago (Nov 2024); city not recorded.',
    safetyNote: null,
    protection: 'not recorded',
    photoAttribution: 'Photo submitted by the owner; no public source link.',
    verification: 'Self-reported by the owner; not independently verified by us.',
    photoPaths: ['/builds/d27245f5-1c35-4c9f-865b-e4741d7508d8/photo-1.jpg'],
    ...overrides,
  };
}

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(2000).fill(0x00)]);

describe('validateBuild — real nullability (E5)', () => {
  it('accepts all 13 shipped builds as they stand', () => {
    expect(SHIPPED_BUILDS.builds).toHaveLength(13);
    for (const b of SHIPPED_BUILDS.builds) {
      expect(validateBuild(b), b.id).toEqual([]);
    }
  });

  it('accepts the real nullability shapes: null owner, null sourceLink, empty photoPaths', () => {
    expect(validateBuild(validBuild())).toEqual([]);
    expect(validateBuild(validBuild({ photoPaths: [] }))).toEqual([]);
    expect(
      validateBuild(
        validBuild({
          owner: { handle: '@someone', name: 'Ada', role: 'buyer' },
          sourceKind: 'X post by buyer',
          sourceLink: 'https://x.com/someone/status/123',
          photoAttribution: 'Photo by @someone, via the original X post: https://x.com/someone/status/123',
        }),
      ),
    ).toEqual([]);
  });

  it('rejects a bad build: missing total, bad voltage, owner null without self-report', () => {
    expect(validateBuild(validBuild({ totalPaidNGN: 0 }))).not.toEqual([]);
    expect(validateBuild(validBuild({ totalPaidNGN: 'cheap' }))).not.toEqual([]);
    expect(validateBuild(validBuild({ bankVoltage: 'high' }))).not.toEqual([]);
    expect(
      validateBuild(
        validBuild({ sourceKind: 'X post by buyer', sourceLink: 'https://x.com/a/status/1' }),
      ),
    ).toContain('owner: name and handle are both null but sourceKind is not self-reported');
    expect(validateBuild(validBuild({ photoPaths: ['https://example.com/p.jpg'] }))).not.toEqual([]);
    expect(validateBuild(validBuild({ components: [{ part: 'inverter', priceNGN: -5 }] }))).not.toEqual([]);
  });
});

describe('rewordVerification / rewritePhotoAttribution', () => {
  it('rewords the staging verification text and drops the source-site name', () => {
    const out = rewordVerification('Self-reported, reviewed by SolarPal. We have not verified it.');
    expect(out).toBe('Self-reported by the owner; not independently verified by us.');
    expect(out.toLowerCase()).not.toContain('solarpal');
  });

  it('keeps factual trailing sentences after the rewording', () => {
    const out = rewordVerification('Self-reported, reviewed by SolarPal. Price ₦1.6M stated in comments.');
    expect(out).toBe('Self-reported by the owner; not independently verified by us. Price ₦1.6M stated in comments.');
  });

  it('cites the original source for attribution, owner-only when there is none, and none when there is no photo', () => {
    expect(
      rewritePhotoAttribution({
        photoUrls: ['https://example.com/p.jpg'],
        sourceLink: 'https://x.com/ada/status/9',
        owner: { handle: '@ada', name: null },
      }),
    ).toContain('via the original X post: https://x.com/ada/status/9');
    expect(
      rewritePhotoAttribution({ photoUrls: ['https://example.com/p.jpg'], sourceLink: null, owner: {} }),
    ).toBe('Photo submitted by the owner; no public source link.');
    expect(rewritePhotoAttribution({ photoUrls: [], sourceLink: null, owner: {} })).toBe(
      'No photo on file for this build.',
    );
  });
});

describe('bankVoltageFlag', () => {
  it('flags the three best-practice breaks and leaves 48 V alone', () => {
    expect(bankVoltageFlag({ bankVoltage: '12V', inverterKva: 2 })).toMatch(/48 V/);
    expect(bankVoltageFlag({ bankVoltage: '24V', inverterKva: 4.2 })).toMatch(/about 175 A/);
    expect(bankVoltageFlag({ bankVoltage: '25.6V', inverterKva: 4.2 })).toMatch(/about 164 A/);
    expect(bankVoltageFlag({ bankVoltage: '48V', inverterKva: 6 })).toBeNull();
    expect(bankVoltageFlag({ bankVoltage: '48V', inverterKva: 12 })).toBeNull();
  });

  it('does not "fix" 8a38635a — it ships bankVoltage 48V with the conflict flagged', () => {
    const build = SHIPPED_BUILDS.builds.find((b) => b.id.startsWith('8a38635a'));
    expect(build.bankVoltage).toBe('48V');
    expect(build.notes).toMatch(/DATA INCONSISTENCY/);
    expect(validateBuild(build)).toEqual([]);
  });
});

describe('toShippedBuild — no source-site URL ever reaches shipped data', () => {
  it('drops maintainer provenance and rewords everything that names the source', () => {
    const raw = {
      id: 'd27245f5-1c35-4c9f-865b-e4741d7508d8',
      totalPaidNGN: 1980000,
      inverterKva: 3.5,
      inverterKw: 2.8,
      batteryKwh: 7.4,
      batteryType: 'lithium',
      bankVoltage: '48V',
      bankVoltageNote: 'Easy to expand later.',
      city: null,
      dateBought: '2024-11',
      components: [],
      panels: { brand: null, count: 12, totalKwp: 3.6, wattsEach: 300 },
      owner: { handle: null, name: null, role: 'family system' },
      sourceKind: 'self-reported',
      sourceLink: null,
      notes: 'Cheapest per-kWh build on the list.',
      safetyNote: null,
      protection: 'not recorded',
      photoAttribution: 'Photo as published on solarpal.taiwo.dev (user-submitted to SolarPal).',
      verification: 'Self-reported, reviewed by SolarPal. We have not verified it.',
      photoUrls: ['https://solarpal.taiwo.dev/api/builds/photo/5ca25e28-09a4-4606-8c9f-81879909c486'],
      url: 'https://solarpal.taiwo.dev/builds/d27245f5-1c35-4c9f-865b-e4741d7508d8',
      vsSolarPalEstimate: '-36%',
      batteryLasts: { at200W: '30 h' },
    };
    const shipped = toShippedBuild(raw, ['/builds/d27245f5-1c35-4c9f-865b-e4741d7508d8/photo-1.jpg']);
    expect(shipped).not.toHaveProperty('url');
    expect(shipped).not.toHaveProperty('vsSolarPalEstimate');
    expect(shipped).not.toHaveProperty('batteryLasts');
    expect(shipped).not.toHaveProperty('photoUrls');
    expect(assertNoSourceCitation(shipped)).toBe(true);
    expect(JSON.stringify(shipped).toLowerCase()).not.toContain('solarpal');
    expect(validateBuild(shipped)).toEqual([]);
  });
});

describe('parseBuildPage', () => {
  it('extracts total, sizes, owner, source link and photos from page Markdown', () => {
    const md = [
      '# 3.5 kVA build',
      'Total paid: ₦1,980,000',
      'Inverter: 3.5 kVA hybrid. Battery: 7.4 kWh lithium. Bank voltage: 48V.',
      'Panels: 12 x 300W, bought used.',
      'Posted by @adaeze — [original post](https://x.com/adaeze/status/123)',
      '![install photo](https://example.com/photo-1.jpg)',
    ].join('\n');
    const { raw, missing } = parseBuildPage(md, 'https://solarpal.taiwo.dev/builds/d27245f5-1c35-4c9f-865b-e4741d7508d8');
    expect(raw.totalPaidNGN).toBe(1980000);
    expect(raw.inverterKva).toBe(3.5);
    expect(raw.batteryKwh).toBe(7.4);
    expect(raw.bankVoltage).toBe('48V');
    expect(raw.owner.handle).toBe('@adaeze');
    expect(raw.sourceLink).toBe('https://x.com/adaeze/status/123');
    expect(raw.photoUrls).toEqual(['https://example.com/photo-1.jpg']);
    expect(raw.panels.count).toBe(12);
    expect(missing).not.toContain('totalPaidNGN');
  });

  it('returns no raw build when the page states no total', () => {
    const { raw, missing } = parseBuildPage('# build\n\nNo figures here.', 'https://example.com/builds/x');
    expect(raw).toBeNull();
    expect(missing).toContain('totalPaidNGN');
  });

  it('prefers a labeled "Total paid" figure and flags a second total on the page (F5)', () => {
    const md = [
      '# 3.5 kVA build',
      'Total paid: ₦3,185,000',
      'Total (installer quote): ₦5,000,000',
      'Inverter: 3.5 kVA hybrid. Battery: 7.4 kWh lithium. Bank voltage: 48V.',
      'Panels: 12 x 300W.',
      'Posted by @kelz_realist — [original post](https://x.com/kelz_realist/status/123)',
    ].join('\n');
    const { raw, missing, flags } = parseBuildPage(md, 'https://solarpal.taiwo.dev/builds/906b7ad3-1c35-4c9f-865b-e4741d7508d8');
    expect(raw.totalPaidNGN).toBe(3185000);
    expect(missing).not.toContain('totalPaidNGN');
    expect(flags).toHaveLength(1);
    expect(flags[0]).toContain('₦5,000,000');
  });

  it('does not take the max when the page states two totals with no "Total paid" label (F5)', () => {
    const md = [
      '# 3.5 kVA build',
      'Total cost: ₦3,185,000',
      'Total (installer quote): ₦5,000,000',
      'Inverter: 3.5 kVA hybrid. Battery: 7.4 kWh lithium. Bank voltage: 48V.',
    ].join('\n');
    const { raw, missing, flags } = parseBuildPage(md, 'https://example.com/builds/x');
    expect(raw).toBeNull();
    expect(missing).toContain('totalPaidNGN');
    expect(flags[0]).toContain('ambiguous total');
  });

  it('flags several owner handles instead of silently taking the first (F5)', () => {
    const md = [
      '# 3.5 kVA build',
      'Total paid: ₦1,980,000',
      'Posted by @dr_afo, build by @kelz_realist — [original post](https://x.com/kelz_realist/status/123)',
      'Inverter: 3.5 kVA hybrid. Battery: 7.4 kWh lithium. Bank voltage: 48V.',
    ].join('\n');
    const { raw, flags } = parseBuildPage(md, 'https://example.com/builds/x');
    expect(raw.owner.handle).toBe('@dr_afo');
    expect(flags.some((f) => f.includes('@dr_afo') && f.includes('@kelz_realist'))).toBe(true);
  });
});

describe('downloadPhoto', () => {
  it('writes a verified JPEG and refuses a non-JPEG or tiny file', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'photo-'));
    const okFetch = async () => ({ ok: true, status: 200, arrayBuffer: async () => JPEG });
    const { bytes } = await downloadPhoto({ fetchImpl: okFetch, url: 'https://example.com/p.jpg', destPath: path.join(dir, 'p.jpg') });
    expect(bytes).toBe(JPEG.length);
    await expect(stat(path.join(dir, 'p.jpg'))).resolves.toBeDefined();

    const notJpeg = async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => Buffer.from([0x89, 0x50, 0x4e, 0x47, ...new Array(2000).fill(0)]),
    });
    await expect(
      downloadPhoto({ fetchImpl: notJpeg, url: 'https://example.com/p.png', destPath: path.join(dir, 'p.png') }),
    ).rejects.toThrow(/not a JPEG/);
    const tiny = async () => ({ ok: true, status: 200, arrayBuffer: async () => Buffer.from([0xff, 0xd8, 0xff]) });
    await expect(
      downloadPhoto({ fetchImpl: tiny, url: 'https://example.com/t.jpg', destPath: path.join(dir, 't.jpg') }),
    ).rejects.toThrow(/minimum 1 KB/);
  });
});

/** Build a mock fetch for a full runImportBuilds pass over two builds. */
function twoBuildFixture({ photoAStatus = 200, linkAStatus = 200 } = {}) {
  const idA = 'd27245f5-1c35-4c9f-865b-e4741d7508d8';
  const idB = '4ac94280-0000-4000-8000-000000000000';
  const mdA = [
    '# build A',
    'Total paid: ₦1,980,000',
    'Inverter: 3.5 kVA hybrid. Battery: 7.4 kWh lithium. Bank voltage: 48V.',
    'Panels: 12 x 300W.',
    'Posted by @adaeze — [original post](https://x.com/adaeze/status/123)',
    '![photo](https://example.com/photo-a.jpg)',
  ].join('\n');
  const mdB = [
    '# build B',
    'Total paid: ₦1,850,000',
    'Inverter: 5 kVA hybrid. Battery: 10 kWh lithium. Bank voltage: 48V.',
    'Panels: 8 x 550W.',
    'Self-reported, no public post.',
    '![photo](https://example.com/photo-b.jpg)',
  ].join('\n');
  const currentBuilds = {
    builds: [
      validBuild({ id: idA }),
      validBuild({ id: idB, totalPaidNGN: 1850000, inverterKva: 5, inverterKw: 4, batteryKwh: 10 }),
    ],
  };
  const fetchImpl = async (url, init = {}) => {
    const parsed = new URL(url);
    if (parsed.hostname === '127.0.0.1') {
      if (parsed.pathname === '/health') return jsonResponse({ status: 'ok' });
      if (parsed.pathname === '/v2/map') {
        return jsonResponse({ success: true, links: [`https://solarpal.taiwo.dev/builds/${idA}`, `https://solarpal.taiwo.dev/builds/${idB}`] });
      }
      if (parsed.pathname === '/v2/scrape') {
        const { url: target } = JSON.parse(init.body);
        const md = target.includes(idA) ? mdA : target.includes(idB) ? mdB : null;
        if (!md) return jsonResponse({ success: false });
        return jsonResponse({ success: true, data: { markdown: md, links: [] } });
      }
    }
    if (init.method === 'HEAD') {
      if (url.includes('x.com')) return { ok: linkAStatus >= 200 && linkAStatus < 300, status: linkAStatus };
      return { ok: true, status: 200 };
    }
    if (url === 'https://example.com/photo-a.jpg') {
      return { ok: photoAStatus === 200, status: photoAStatus, arrayBuffer: async () => JPEG };
    }
    if (url === 'https://example.com/photo-b.jpg') {
      return { ok: true, status: 200, arrayBuffer: async () => JPEG };
    }
    return { ok: false, status: 404, arrayBuffer: async () => Buffer.alloc(0) };
  };
  return { fetchImpl, currentBuilds, idA, idB };
}

async function makeTempRepo() {
  const dir = await mkdtemp(path.join(tmpdir(), 'import-repo-'));
  await mkdir(path.join(dir, 'src', 'data'), { recursive: true });
  await mkdir(path.join(dir, 'public', 'builds'), { recursive: true });
  await copyFile(path.join(REPO_ROOT, 'src', 'data', 'builds.json'), path.join(dir, 'src', 'data', 'builds.json'));
  return dir;
}

describe('runImportBuilds', () => {
  it('fails with the named server-down error and writes nothing', async () => {
    const downFetch = async () => {
      throw new Error('connect ECONNREFUSED 127.0.0.1:3002');
    };
    const client = createFirecrawlClient({ fetchImpl: downFetch });
    const outDir = await mkdtemp(path.join(tmpdir(), 'import-down-'));
    await expect(runImportBuilds({ client, currentBuilds: SHIPPED_BUILDS, outDir })).rejects.toBeInstanceOf(
      FirecrawlDownError,
    );
    await expect(stat(path.join(outDir, 'builds-import-report-2026-12-04.json'))).rejects.toThrow();
  });

  it('dry-run writes report + candidate to staging and never touches builds.json', async () => {
    const { fetchImpl, currentBuilds } = twoBuildFixture();
    const client = createFirecrawlClient({ fetchImpl });
    const repoRoot = await makeTempRepo();
    const before = await readFile(path.join(repoRoot, 'src', 'data', 'builds.json'), 'utf8');
    const outDir = path.join(repoRoot, 'staging');
    const { report, runFailed } = await runImportBuilds({
      client,
      fetchImpl,
      currentBuilds,
      date: '2026-12-04',
      outDir,
      write: false,
      repoRoot,
    });
    expect(runFailed).toBe(false);
    expect(report.summary).toMatchObject({ pagesFound: 2, valid: 2, failures: 0, promoted: false });
    expect(await readFile(path.join(repoRoot, 'src', 'data', 'builds.json'), 'utf8')).toBe(before);
    const candidate = JSON.parse(await readFile(path.join(outDir, 'builds.candidate-2026-12-04.json'), 'utf8'));
    expect(candidate.builds).toHaveLength(2);
    expect(JSON.stringify(candidate).toLowerCase()).not.toContain('solarpal');
    // F6: the candidate note is generated from the candidate itself.
    // Two builds (₦1,980,000 + ₦1,850,000) → median ₦1,915,000.
    expect(candidate.note).toContain('2 real builds');
    expect(candidate.note).toContain('Median of the 2 builds: ₦1.9M');
    expect(report.parseFlags).toEqual([]);
    expect(report.summary.parseFlags).toBe(0);
  });

  it('a photo download failure is recorded, not fatal to the other build', async () => {
    const { fetchImpl, currentBuilds } = twoBuildFixture({ photoAStatus: 404 });
    const client = createFirecrawlClient({ fetchImpl });
    const repoRoot = await makeTempRepo();
    const outDir = path.join(repoRoot, 'staging');
    const { report, runFailed } = await runImportBuilds({
      client,
      fetchImpl,
      currentBuilds,
      date: '2026-12-04',
      outDir,
      write: true,
      repoRoot,
    });
    expect(runFailed).toBe(false);
    expect(report.summary.promoted).toBe(true);
    expect(report.summary.photosDownloaded).toBe(1);
    expect(report.photoFailures).toHaveLength(1);
    expect(report.photoFailures[0].url).toBe('https://example.com/photo-a.jpg');
    // The good build's photo landed; the failed one is recorded, not fatal.
    await expect(stat(path.join(repoRoot, 'public', 'builds', '4ac94280-0000-4000-8000-000000000000', 'photo-1.jpg'))).resolves.toBeDefined();
    const promoted = JSON.parse(await readFile(path.join(repoRoot, 'src', 'data', 'builds.json'), 'utf8'));
    expect(promoted.builds).toHaveLength(2);
    expect(promoted.builds.find((b) => b.id.startsWith('4ac94280')).photoPaths).toHaveLength(1);
    expect(promoted.builds.find((b) => b.id.startsWith('d27245f5')).photoPaths).toHaveLength(0);
    // A dated backup of the previous file was kept in staging.
    await expect(stat(path.join(outDir, 'builds.2026-12-04.bak.json'))).resolves.toBeDefined();
  });

  it('a dead original-source link ships owner-only and fails the run loudly (nothing promoted)', async () => {
    const { fetchImpl, currentBuilds } = twoBuildFixture({ linkAStatus: 404 });
    const client = createFirecrawlClient({ fetchImpl });
    const repoRoot = await makeTempRepo();
    const before = await readFile(path.join(repoRoot, 'src', 'data', 'builds.json'), 'utf8');
    const outDir = path.join(repoRoot, 'staging');
    const { report, candidate, runFailed } = await runImportBuilds({
      client,
      fetchImpl,
      currentBuilds,
      date: '2026-12-04',
      outDir,
      write: true,
      repoRoot,
    });
    expect(runFailed).toBe(true);
    expect(report.deadLinks).toHaveLength(1);
    expect(report.deadLinks[0]).toMatchObject({ httpStatus: 404 });
    expect(report.summary.promoted).toBe(false);
    expect(candidate.builds.find((b) => b.id.startsWith('d27245f5')).sourceLink).toBeNull();
    expect(await readFile(path.join(repoRoot, 'src', 'data', 'builds.json'), 'utf8')).toBe(before);
  });
});

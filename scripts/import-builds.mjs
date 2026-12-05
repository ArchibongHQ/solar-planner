#!/usr/bin/env node
/**
 * import-builds.mjs — re-crawl the real-builds list and rebuild builds.json.
 *
 * What it does
 *   1. Lists the build pages from the builds list (firecrawl-local map),
 *      scrapes each page (firecrawl-local scrape), and parses a build
 *      candidate from the Markdown.
 *   2. Validates every candidate against the builds.json schema with the
 *      REAL nullability (owner name/handle may both be null when the build
 *      is self-reported; sourceLink may be null; photoPaths may be empty).
 *   3. Rewords verification to "Self-reported by the owner; not
 *      independently verified by us." and rewrites photo attribution to
 *      cite the ORIGINAL source (X / YouTube / TikTok / web link) only.
 *      No source-site URL ever reaches the shipped data — the list-page
 *      `url` field stays maintainer-side provenance in the staging file.
 *   4. Flags bank-voltage best-practice breaks (12 V at 2 kVA, 24 V at
 *      4.2 kVA, 25.6 V at 4.2 kVA should be 48 V) as safety notes.
 *   5. Downloads photos to public/builds/<build-id>/ (HTTP 200, JPEG
 *      magic bytes, > 1 KB) and records the total photo weight.
 *
 * What it NEVER does
 *   - Dry-run (default) writes nothing into the tree: only a dated report,
 *     the raw crawl, and a candidate builds.json under the staging area.
 *   - With `--write` it still writes the candidate to staging FIRST,
 *     re-reads and validates it, backs the current builds.json up to the
 *     staging dir, and only then copies the candidate over
 *     src/data/builds.json — and only when validation passed, every
 *     crawled build parsed, and no source link was dead.
 *   - It never silently drops a build: a parse failure, a schema break, a
 *     build missing from the crawl, or a dead source link fails the run
 *     loudly (exit 1, staging copy kept for review). A dead original-source
 *     link ships owner-only, without that link (the build stays).
 *   - It never "fixes" 8a38635a: that build ships bankVoltage 48V with its
 *     DATA INCONSISTENCY note, as recorded.
 *   - It never imports src/ TypeScript; it operates on JSON files only.
 *
 * Server down: if firecrawl-local is not running on 127.0.0.1:3002 the
 * script fails with the named FirecrawlDownError and writes nothing.
 *
 * Usage:
 *   node scripts/import-builds.mjs [--dry-run] [--write] [--out <dir>] [--date YYYY-MM-DD]
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFirecrawlClient, FirecrawlDownError } from './firecrawl.mjs';
import { extractNairaAmounts } from './refresh-prices.mjs';

/** The builds list page (maintainer-side crawl target; never shipped). */
export const BUILDS_LIST_URL = 'https://solarpal.taiwo.dev/builds';
/** Host of the crawl source — must never appear in shipped data. */
export const SOURCE_HOST = 'solarpal.taiwo.dev';

export const VERIFICATION_TEXT = 'Self-reported by the owner; not independently verified by us.';

/** Current drawn above ~150 A at the bank voltage is a best-practice break. */
export const BANK_CURRENT_FLAG_AMPS = 150;

export class PhotoDownloadError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PhotoDownloadError';
  }
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.length > 0;
}
function isNullableString(v) {
  return v === null || typeof v === 'string';
}
function isNonNegativeNumber(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

/**
 * Validate one shipped build against the builds.json schema, with the real
 * nullability: owner name/handle may both be null (self-reported builds
 * only), sourceLink may be null, photoPaths may be empty, safetyNote may
 * be null. Returns an array of error strings (empty = valid).
 */
export function validateBuild(b) {
  const errors = [];
  if (!b || typeof b !== 'object') return ['build is not an object'];
  if (!isNonEmptyString(b.id)) errors.push('id: missing or empty');
  if (!(typeof b.totalPaidNGN === 'number' && b.totalPaidNGN > 0)) errors.push('totalPaidNGN: must be a number > 0');
  if (!isNonNegativeNumber(b.inverterKva)) errors.push('inverterKva: must be a number >= 0');
  if (!(b.inverterKw === null || isNonNegativeNumber(b.inverterKw))) errors.push('inverterKw: must be a number >= 0 or null');
  if (!isNonNegativeNumber(b.batteryKwh)) errors.push('batteryKwh: must be a number >= 0');
  if (!isNonEmptyString(b.batteryType)) errors.push('batteryType: missing');
  if (!isNonEmptyString(b.bankVoltage) || !/^\d+(\.\d+)?V$/.test(b.bankVoltage)) errors.push('bankVoltage: must be like "48V"');
  if (!isNonEmptyString(b.bankVoltageNote)) errors.push('bankVoltageNote: missing');
  if (!Array.isArray(b.components)) errors.push('components: must be an array');
  else {
    b.components.forEach((c, i) => {
      if (!c || !isNonEmptyString(c.part)) errors.push(`components[${i}].part: missing`);
      if (!c || !(c.priceNGN === null || isNonNegativeNumber(c.priceNGN))) errors.push(`components[${i}].priceNGN: must be a number >= 0 or null`);
      if (!c || !(c.brand === null || typeof c.brand === 'string')) errors.push(`components[${i}].brand: must be a string or null`);
      if (!c || !(c.model === null || typeof c.model === 'string')) errors.push(`components[${i}].model: must be a string or null`);
    });
  }
  if (!b.panels || typeof b.panels !== 'object') errors.push('panels: missing');
  else {
    if (!isNonNegativeNumber(b.panels.count)) errors.push('panels.count: must be a number >= 0');
    if (!isNonNegativeNumber(b.panels.totalKwp)) errors.push('panels.totalKwp: must be a number >= 0');
  }
  if (!b.owner || typeof b.owner !== 'object') errors.push('owner: missing');
  else {
    if (!isNullableString(b.owner.name)) errors.push('owner.name: must be a string or null');
    if (!isNullableString(b.owner.handle)) errors.push('owner.handle: must be a string or null');
    if (!isNonEmptyString(b.owner.role)) errors.push('owner.role: missing');
    if (b.owner.name === null && b.owner.handle === null && b.sourceKind !== 'self-reported') {
      errors.push('owner: name and handle are both null but sourceKind is not self-reported');
    }
  }
  if (!isNonEmptyString(b.sourceKind)) errors.push('sourceKind: missing');
  if (!(b.sourceLink === null || (typeof b.sourceLink === 'string' && /^https?:\/\//.test(b.sourceLink)))) {
    errors.push('sourceLink: must be null or an http(s) URL');
  }
  if (!isNonEmptyString(b.verification)) errors.push('verification: missing');
  if (!isNonEmptyString(b.photoAttribution)) errors.push('photoAttribution: missing');
  if (!Array.isArray(b.photoPaths)) errors.push('photoPaths: must be an array (may be empty)');
  else if (b.photoPaths.some((p) => typeof p !== 'string' || !p.startsWith('/builds/'))) {
    errors.push('photoPaths: every entry must start with /builds/');
  }
  if (!(b.safetyNote === null || typeof b.safetyNote === 'string')) errors.push('safetyNote: must be a string or null');
  if (!isNonEmptyString(b.protection)) errors.push('protection: missing');
  if (typeof b.notes !== 'string') errors.push('notes: must be a string');
  if (b.city !== null && typeof b.city !== 'string') errors.push('city: must be a string or null');
  if (b.dateBought !== null && typeof b.dateBought !== 'string') errors.push('dateBought: must be a string or null');
  return errors;
}

/** True when the shipped object contains no reference to the crawl source. */
export function assertNoSourceCitation(obj) {
  const raw = JSON.stringify(obj);
  if (raw.toLowerCase().includes('solarpal') || raw.toLowerCase().includes('taiwo.dev')) {
    throw new Error('shipped data would cite the crawl source — refusing to write');
  }
  return true;
}

/**
 * Reword a verification string to the canonical text, keeping any factual
 * trailing sentences that do not name the crawl source.
 */
export function rewordVerification(text) {
  const sentences = String(text ?? '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => !/solarpal/i.test(s))
    .filter((s) => !/^we have not verified/i.test(s)); // duplicates the canonical sentence
  const rest = sentences.filter((s) => !/^self-reported/i.test(s));
  return [VERIFICATION_TEXT, ...rest].join(' ');
}

/** Which platform an original source link is on (X / YouTube / TikTok / web). */
export function platformOfSourceLink(link) {
  if (!link) return null;
  if (/(^|\.)(x\.com|twitter\.com)/i.test(new URL(link).hostname)) return 'X';
  if (/(^|\.)(youtube\.com|youtu\.be)/i.test(new URL(link).hostname)) return 'YouTube';
  if (/(^|\.)tiktok\.com/i.test(new URL(link).hostname)) return 'TikTok';
  return 'web';
}

/**
 * Rewrite a build's photo attribution to cite the ORIGINAL source only.
 * No photo → "No photo on file for this build." No source link → owner-only.
 */
export function rewritePhotoAttribution(build) {
  const photos = build.photoUrls ?? build.photoPaths ?? [];
  if (!Array.isArray(photos) || photos.length === 0) return 'No photo on file for this build.';
  if (!build.sourceLink) return 'Photo submitted by the owner; no public source link.';
  const owner = build.owner?.handle ?? build.owner?.name ?? 'the owner';
  const platform = platformOfSourceLink(build.sourceLink) ?? 'web';
  return `Photo by ${owner}, via the original ${platform} post: ${build.sourceLink}`;
}

/**
 * Bank-voltage best-practice flag. A bank below 48 V drawing more than
 * ~150 A (12 V at 2 kVA ≈ 167 A, 24 V at 4.2 kVA ≈ 175 A, 25.6 V at
 * 4.2 kVA ≈ 164 A) should be 48 V. Returns a safety-note string or null.
 * The 48 V field of a build is never rewritten — a conflict is flagged in
 * notes instead (see 8a38635a, which ships bankVoltage 48V as recorded).
 */
export function bankVoltageFlag(build) {
  const volts = Number.parseFloat(String(build.bankVoltage ?? ''));
  const kva = Number(build.inverterKva ?? 0);
  if (!Number.isFinite(volts) || volts <= 0 || volts >= 48 || !(kva > 0)) return null;
  const amps = Math.round((kva * 1000) / volts);
  if (amps <= BANK_CURRENT_FLAG_AMPS) return null;
  return `Bank is ${volts} V at ${kva} kVA (about ${amps} A) — best practice is 48 V at this size.`;
}

/** Drop sentences that name the crawl source from a notes string. */
export function denameNotes(notes) {
  return String(notes ?? '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => !/solarpal/i.test(s))
    .join(' ');
}

/**
 * Best-effort parse of one crawled build page's Markdown into a raw build.
 * Returns { raw, missing, flags } — `missing` lists the fields the page
 * did not state, `flags` lists the guesses the maintainer must confirm
 * by hand (an ambiguous total, several owner handles). A page with no
 * parseable total is unusable: raw is null and missing explains why.
 *
 * Totals (F5): a labeled "Total paid" figure wins. A page that states
 * the total two ways with no "Total paid" label (the amount paid vs an
 * installer quote) is NOT resolved by taking the largest — the total
 * is left null so the run fails loudly instead of shipping a guess.
 * The crawled page carries no author field, so the owner handle is
 * still the first @mention — but when the page carries several
 * handles it is flagged, not silently trusted (906b7ad3: the thread
 * author vs the buyer).
 */
export function parseBuildPage(markdown, pageUrl) {
  const text = String(markdown ?? '');
  const missing = [];
  const flags = [];
  const totalLines = text.split('\n').filter((l) => /total/i.test(l));
  const totalAmounts = totalLines.flatMap((l) => extractNairaAmounts(l));
  const paidLines = totalLines.filter((l) => /total\s*paid|paid\s*(?:in\s*full|total)/i.test(l));
  const paidAmounts = paidLines.flatMap((l) => extractNairaAmounts(l));
  const distinctTotals = [...new Set(totalAmounts)];
  const nairaList = (ns) => ns.map((n) => `₦${n.toLocaleString('en-NG')}`).join(' and ');
  let totalPaidNGN = null;
  if (paidAmounts.length > 0) {
    totalPaidNGN = paidAmounts[0];
    const others = distinctTotals.filter((n) => n !== totalPaidNGN);
    if (others.length > 0) {
      flags.push(
        `ambiguous total: page also states ${nairaList(others)} on a total line — "Total paid" figure ${nairaList([totalPaidNGN])} used`,
      );
    }
  } else if (distinctTotals.length === 1) {
    totalPaidNGN = distinctTotals[0];
  } else if (distinctTotals.length > 1) {
    flags.push(
      `ambiguous total: page states ${nairaList(distinctTotals)} with no "Total paid" label — total not taken`,
    );
  } else {
    // No "total" line at all: fall back to the wider paid/cost lines,
    // as before — a single figure there is still a total.
    const wideLines = text.split('\n').filter((l) => /paid|cost/i.test(l));
    const wideAmounts = [...new Set(wideLines.flatMap((l) => extractNairaAmounts(l)))];
    if (wideAmounts.length === 1) {
      totalPaidNGN = wideAmounts[0];
    } else if (wideAmounts.length > 1) {
      flags.push(
        `ambiguous total: page states ${nairaList(wideAmounts)} with no "Total paid" label — total not taken`,
      );
    }
  }
  if (totalPaidNGN === null) missing.push('totalPaidNGN');

  const handles = [
    ...new Set([...text.matchAll(/@([A-Za-z0-9_]{2,})/g)].map((m) => `@${m[1]}`)),
  ];
  if (handles.length > 1) {
    flags.push(
      `multiple owner handles on page: ${handles.join(', ')} — first used; confirm the buyer by hand`,
    );
  }
  const handleMatch = handles[0] ?? null;
  const linkMatches = [...text.matchAll(/\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => m[1]);
  const isOriginalSource = (u) => {
    try {
      return /(^|\.)(x\.com|twitter\.com|youtube\.com|youtu\.be|tiktok\.com)$/i.test(new URL(u).hostname);
    } catch {
      return false;
    }
  };
  const sourceLink = linkMatches.find(isOriginalSource) ?? null;
  if (!sourceLink) missing.push('sourceLink (owner-only if genuinely self-reported)');

  const photoUrls = [...text.matchAll(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => m[1]);
  const voltageMatch = text.match(/bank[^0-9\n]{0,40}?(\d+(?:\.\d+)?)\s*V/i) ?? text.match(/(\d+(?:\.\d+)?)\s*V\b/);
  const bankVoltage = voltageMatch ? `${voltageMatch[1]}V` : null;
  if (!bankVoltage) missing.push('bankVoltage');
  const kvaMatch = text.match(/(\d+(?:\.\d+)?)\s*kVA/i);
  const kwhMatch = text.match(/(\d+(?:\.\d+)?)\s*kWh/i);
  const panelMatch = text.match(/(\d+)\s*x\s*(\d+)\s*W/i);
  const idMatch = String(pageUrl ?? '').match(/\/builds\/([0-9a-f-]{8,})/i);

  if (totalPaidNGN === null) return { raw: null, missing, flags };
  return {
    raw: {
      id: idMatch ? idMatch[1] : null,
      totalPaidNGN,
      inverterKva: kvaMatch ? Number(kvaMatch[1]) : null,
      inverterKw: null,
      batteryKwh: kwhMatch ? Number(kwhMatch[1]) : null,
      batteryType: 'lithium',
      bankVoltage,
      bankVoltageNote: bankVoltage === '48V' ? 'Easy to expand later.' : 'Limited room to grow.',
      city: null,
      dateBought: null,
      components: [],
      panels: {
        brand: null,
        count: panelMatch ? Number(panelMatch[1]) : 0,
        totalKwp: panelMatch ? (Number(panelMatch[1]) * Number(panelMatch[2])) / 1000 : 0,
        wattsEach: panelMatch ? Number(panelMatch[2]) : null,
      },
      owner: { handle: handleMatch, name: null, role: 'self-reported' },
      sourceKind: sourceLink ? 'original post' : 'self-reported',
      sourceLink,
      notes: '',
      safetyNote: null,
      protection: 'not recorded',
      photoAttribution: '',
      verification: '',
      photoUrls,
      url: pageUrl ?? null,
    },
    missing: [
      ...missing,
      ...(kvaMatch ? [] : ['inverterKva']),
      ...(kwhMatch ? [] : ['batteryKwh']),
      ...(idMatch ? [] : ['id (could not read from page URL)']),
    ],
    flags,
  };
}

/**
 * Convert a raw crawled build into the shipped shape: drop maintainer-only
 * provenance (`url`, `vsSolarPalEstimate`, `batteryLasts`, `photoUrls`),
 * reword verification + attribution, keep the 48 V field as recorded.
 */
export function toShippedBuild(raw, photoPaths) {
  const shipped = {
    id: raw.id,
    totalPaidNGN: raw.totalPaidNGN,
    inverterKva: raw.inverterKva,
    inverterKw: raw.inverterKw ?? null,
    batteryKwh: raw.batteryKwh,
    batteryType: raw.batteryType ?? 'lithium',
    bankVoltage: raw.bankVoltage,
    bankVoltageNote: raw.bankVoltageNote ?? (raw.bankVoltage === '48V' ? 'Easy to expand later.' : 'Limited room to grow.'),
    city: raw.city ?? null,
    dateBought: raw.dateBought ?? null,
    components: Array.isArray(raw.components) ? raw.components : [],
    panels: raw.panels ?? { brand: null, count: 0, totalKwp: 0, wattsEach: null },
    owner: raw.owner ?? { handle: null, name: null, role: 'self-reported' },
    sourceKind: raw.sourceKind ?? 'self-reported',
    sourceLink: raw.sourceLink ?? null,
    notes: denameNotes(raw.notes ?? ''),
    safetyNote: raw.safetyNote ?? bankVoltageFlag(raw),
    protection: raw.protection ?? 'not recorded',
    photoAttribution: rewritePhotoAttribution(raw),
    verification: rewordVerification(raw.verification ?? ''),
    photoPaths: Array.isArray(photoPaths) ? photoPaths : [],
  };
  return shipped;
}

/**
 * Download one photo. Verifies HTTP 200, size > 1 KB and JPEG magic bytes
 * before writing anything. Returns { bytes }.
 */
export async function downloadPhoto({ fetchImpl = globalThis.fetch, url, destPath }) {
  let res;
  try {
    res = await fetchImpl(url);
  } catch (err) {
    throw new PhotoDownloadError(`photo ${url}: fetch failed (${err.message})`);
  }
  if (!res.ok) throw new PhotoDownloadError(`photo ${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length <= 1024) throw new PhotoDownloadError(`photo ${url}: only ${buf.length} bytes (minimum 1 KB)`);
  if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) {
    throw new PhotoDownloadError(`photo ${url}: not a JPEG (magic bytes mismatch)`);
  }
  await mkdir(path.dirname(destPath), { recursive: true });
  await writeFile(destPath, buf);
  return { bytes: buf.length };
}

/** Check one original-source link is live (HEAD; any 2xx/3xx counts).
 * Returns { live, status } — the status matters: social platforms often
 * refuse HEAD (403) without the link being dead in a browser, so a
 * "dead" link is a flag for the /qa browser check, not proof of death. */
export async function checkLinkLive(fetchImpl, url) {
  try {
    const res = await fetchImpl(url, { method: 'HEAD' });
    return { live: res.ok || (res.status >= 300 && res.status < 400), status: res.status ?? null };
  } catch (err) {
    return { live: false, status: null, error: err.message };
  }
}

/** Compact median for the candidate note: ₦2.2M (same form as the shipped note). */
function formatMedianNGN(n) {
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `₦${Math.round(n / 1_000)}K`;
  return `₦${n.toLocaleString('en-NG')}`;
}

/** Median of a sorted totals array (mean of the middle two when even). */
function medianOfTotals(sorted) {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export async function runImportBuilds({
  client,
  fetchImpl = globalThis.fetch,
  currentBuilds,
  date = new Date().toISOString().slice(0, 10),
  outDir,
  write = false,
  repoRoot,
  log = () => {},
}) {
  if (!(await client.health())) {
    throw new FirecrawlDownError(
      'firecrawl-local server at http://127.0.0.1:3002 is not reachable — ' +
        'start it with `firecrawl-local serve` and retry; nothing was written.',
    );
  }
  const generatedAt = new Date().toISOString();
  const failures = [];
  const deadLinks = [];
  const photoFailures = [];
  const rawBuilds = [];

  const pageUrls = (await client.map(BUILDS_LIST_URL)).filter((u) => /\/builds\/[0-9a-f-]{8,}/i.test(u));
  for (const pageUrl of pageUrls) {
    log(`crawling ${pageUrl}`);
    try {
      const page = await client.scrape(pageUrl);
      if (!page) {
        failures.push({ url: pageUrl, error: 'scrape returned success:false' });
        continue;
      }
      const { raw, missing, flags } = parseBuildPage(page.markdown, pageUrl);
      if (!raw) {
        failures.push({ url: pageUrl, error: `unparseable build page — missing: ${missing.join(', ')}`, flags });
        continue;
      }
      rawBuilds.push({ ...raw, _parseMissing: missing, _parseFlags: flags });
    } catch (err) {
      failures.push({ url: pageUrl, error: err.message });
    }
  }

  const currentIds = new Set((currentBuilds?.builds ?? []).map((b) => b.id));
  const crawledIds = new Set(rawBuilds.map((b) => b.id).filter(Boolean));
  const missingFromCrawl = [...currentIds].filter((id) => !crawledIds.has(id));
  if (missingFromCrawl.length > 0) {
    failures.push({ error: `builds in builds.json but missing from the crawl (NOT dropped silently): ${missingFromCrawl.join(', ')}` });
  }
  const newBuilds = rawBuilds.filter((b) => b.id && !currentIds.has(b.id)).map((b) => b.id);

  // Validate + clean each candidate; check original-source links live.
  const shippedBuilds = [];
  for (const raw of rawBuilds) {
    if (!raw.id) {
      failures.push({ url: raw.url, error: 'could not read a build id from the page URL' });
      continue;
    }
    const wouldBePaths = (raw.photoUrls ?? []).map((_, i) => `/builds/${raw.id}/photo-${i + 1}.jpg`);
    const shipped = toShippedBuild(raw, wouldBePaths);
    if (shipped.sourceLink) {
      const { live, status } = await checkLinkLive(fetchImpl, shipped.sourceLink);
      if (!live) {
        // Dead original-source link ships owner-only, without that link —
        // and the run still fails loudly so a human reviews it. The HTTP
        // status is recorded: a 403 from a social platform is a refused
        // HEAD, not proof the link is dead in a browser (D7 /qa decides).
        deadLinks.push({ id: shipped.id, sourceLink: shipped.sourceLink, httpStatus: status });
        shipped.sourceLink = null;
        shipped.photoAttribution = rewritePhotoAttribution({ ...raw, sourceLink: null });
      }
    }
    const errors = validateBuild(shipped);
    if (errors.length > 0) {
      failures.push({ id: shipped.id, url: raw.url, error: `schema validation failed: ${errors.join('; ')}`, parseMissing: raw._parseMissing });
      continue;
    }
    try {
      assertNoSourceCitation(shipped);
    } catch (err) {
      failures.push({ id: shipped.id, url: raw.url, error: err.message });
      continue;
    }
    shippedBuilds.push(shipped);
  }

  // F6: the note is generated from the candidate itself — count and
  // median computed, never hardcoded — so a re-import that changes
  // either cannot silently desynchronise the note from the data.
  const candidateTotals = shippedBuilds.map((b) => b.totalPaidNGN).sort((a, b) => a - b);
  const candidateMedian = medianOfTotals(candidateTotals);
  const candidate = {
    builds: shippedBuilds,
    note:
      `${shippedBuilds.length} real builds, as reported by their owners. Self-reported figures; not independently verified. Photos hosted locally with each owner's original source cited.` +
      (candidateMedian == null
        ? ''
        : ` Median of the ${shippedBuilds.length} builds: ${formatMedianNGN(candidateMedian)}.`),
    captured: date,
  };
  const runFailed = failures.length > 0 || deadLinks.length > 0;
  let totalPhotoBytes = 0;
  let photosDownloaded = 0;

  if (write && !runFailed) {
    if (!repoRoot) throw new Error('runImportBuilds: repoRoot is required for --write');
    // Photos first, so photoPaths in the shipped file reflect reality.
    for (const shipped of shippedBuilds) {
      const raw = rawBuilds.find((r) => r.id === shipped.id);
      const downloaded = [];
      for (let i = 0; i < (raw?.photoUrls ?? []).length; i += 1) {
        const dest = path.join(repoRoot, 'public', 'builds', shipped.id, `photo-${i + 1}.jpg`);
        try {
          const { bytes } = await downloadPhoto({ fetchImpl, url: raw.photoUrls[i], destPath: dest });
          downloaded.push(`/builds/${shipped.id}/photo-${i + 1}.jpg`);
          totalPhotoBytes += bytes;
          photosDownloaded += 1;
        } catch (err) {
          photoFailures.push({ id: shipped.id, url: raw.photoUrls[i], error: err.message });
        }
      }
      shipped.photoPaths = downloaded;
    }
    // Stage, re-validate, back up, then promote.
    await mkdir(outDir, { recursive: true });
    const stagedPath = path.join(outDir, `builds.candidate-${date}.json`);
    await writeFile(stagedPath, `${JSON.stringify(candidate, null, 2)}\n`, 'utf8');
    const staged = JSON.parse(await readFile(stagedPath, 'utf8'));
    for (const b of staged.builds) {
      const errors = validateBuild(b);
      if (errors.length > 0) throw new Error(`staged candidate failed validation (${b.id}): ${errors.join('; ')}`);
      assertNoSourceCitation(b);
    }
    const buildsPath = path.join(repoRoot, 'src', 'data', 'builds.json');
    await copyFile(buildsPath, path.join(outDir, `builds.${date}.bak.json`));
    await copyFile(stagedPath, buildsPath);
  }

  const parseFlags = rawBuilds
    .filter((b) => (b._parseFlags ?? []).length > 0)
    .map((b) => ({ id: b.id, url: b.url, flags: b._parseFlags }));

  const report = {
    generatedAt,
    date,
    tool: 'scripts/import-builds.mjs',
    summary: {
      pagesFound: pageUrls.length,
      parsed: rawBuilds.length,
      valid: shippedBuilds.length,
      failures: failures.length,
      deadLinks: deadLinks.length,
      parseFlags: parseFlags.length,
      newBuilds: newBuilds.length,
      missingFromCrawl: missingFromCrawl.length,
      photosDownloaded,
      photoFailures: photoFailures.length,
      totalPhotoBytes,
      promoted: write && !runFailed,
    },
    failures,
    deadLinks,
    parseFlags,
    newBuilds,
    missingFromCrawl,
    photoFailures,
    backupNotSolar: shippedBuilds.filter((b) => b.panels.count === 0).map((b) => b.id),
    builds: shippedBuilds.map((b) => ({ id: b.id, totalPaidNGN: b.totalPaidNGN, sourceLink: b.sourceLink, photos: b.photoPaths.length })),
  };

  if (!outDir) throw new Error('runImportBuilds: outDir is required');
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, `builds-import-report-${date}.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  await writeFile(path.join(outDir, `builds.candidate-${date}.json`), `${JSON.stringify(candidate, null, 2)}\n`, 'utf8');
  await writeFile(path.join(outDir, `builds.raw-crawl-${date}.json`), `${JSON.stringify(rawBuilds, null, 2)}\n`, 'utf8');
  return { report, candidate, runFailed };
}

function parseArgs(argv) {
  const args = { dryRun: true, write: false, out: null, date: new Date().toISOString().slice(0, 10) };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dry-run') args.dryRun = true;
    else if (argv[i] === '--write') { args.write = true; args.dryRun = false; }
    else if (argv[i] === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (argv[i] === '--date' && argv[i + 1]) args.date = argv[++i];
    else if (argv[i] === '--help' || argv[i] === '-h') args.help = true;
    else throw new Error(`import-builds: unknown argument ${argv[i]}`);
  }
  return args;
}

async function main(argv) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log(
      'Usage: node scripts/import-builds.mjs [--dry-run] [--write] [--out <dir>] [--date YYYY-MM-DD]\n' +
        'Re-crawls the builds list via the local firecrawl-local API, validates\n' +
        'each build, and writes a dated report + candidate builds.json to the\n' +
        'staging area. Dry-run (default) writes nothing into the tree. --write\n' +
        'stages the candidate, validates it, backs up the current builds.json,\n' +
        'and only then promotes it — and only when nothing failed.',
    );
    return 0;
  }
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, '..');
  const buildsPath = path.join(repoRoot, 'src', 'data', 'builds.json');
  const currentBuilds = JSON.parse(await readFile(buildsPath, 'utf8'));
  const outDir = args.out ?? path.join(repoRoot, '..', 'solarpal-rea', 'phase4', `builds-import-${args.date}`);
  const client = createFirecrawlClient();
  const { report, runFailed } = await runImportBuilds({
    client,
    currentBuilds,
    date: args.date,
    outDir,
    write: args.write && !args.dryRun,
    repoRoot,
    log: (m) => console.log(m),
  });
  const s = report.summary;
  console.log(
    `builds import ${args.date}: ${s.pagesFound} pages, ${s.valid} valid, ${s.failures} failures, ` +
      `${s.deadLinks} dead links, ${s.newBuilds} new, ${s.missingFromCrawl} missing from crawl, ` +
      `${s.photosDownloaded} photos (${s.totalPhotoBytes} bytes). Promoted: ${s.promoted}. Report in ${outDir}.`,
  );
  if (runFailed) {
    console.log('Run FAILED loudly — review the report in the staging area; nothing was promoted.');
    return 1;
  }
  return 0;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      if (err instanceof FirecrawlDownError) {
        console.error(`import-builds: ${err.name}: ${err.message}`);
      } else {
        console.error(`import-builds: ${err.message}`);
      }
      process.exit(1);
    },
  );
}

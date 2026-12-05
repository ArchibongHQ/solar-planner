/**
 * Downloadable HTML report. Every user-influenced string is escaped
 * before it is interpolated — a share link can carry a hostile custom
 * appliance name, and the report is opened as a file with no CSP, so
 * raw interpolation would be stored XSS in the victim's browser.
 */

import type { LoadSummary, SystemSpec } from '../engine/sizing';
import { calcLoad } from '../engine/sizing';
import type { CustomBuild } from '../engine/optimizer';
import type { BrandSelection, PriceBasis } from '../engine/brands';
import type { PlannerState } from './planner';
import { selectionsOf } from './planner';
import { bosLinesFor, bosTotalFor, type BosChoice, type BosInput } from '../engine/bos';
import { fmt, naira } from './format';
import pricesData from '../data/prices.json';
import brandsData from '../data/brands.json';

const BRAND_NAMES = new Map<string, string>(
  (['inverters', 'batteries', 'panels'] as const).flatMap((cls) =>
    (brandsData[cls] as { id: string; name: string }[]).map(
      (b) => [b.id, b.name] as [string, string],
    ),
  ),
);

/** The right-sized build the report carries, with the brands and
    basis that priced it. Named systems keep their fixed parts and
    do not reprice by brand, so the report shows the brands on the
    right-sized build, not on the named verdict. */
export interface ReportBuild {
  build: CustomBuild | null;
  brands: Required<BrandSelection>;
  basis: PriceBasis;
}

/** Escape the five characters that can break out of HTML text/attributes. */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildReportHtml(
  state: PlannerState,
  load: LoadSummary,
  verdict: SystemSpec | null,
  verdictCost: number | null,
  gridMonthly: number,
  bos?: { choice: BosChoice; input: BosInput } | null,
  reportBuild?: ReportBuild | null,
): string {
  const rows = load.items
    .map(
      (a) =>
        `<tr><td>${escapeHtml(a.name ?? a.id)}</td><td>${a.qty} × ${a.watts} W</td><td>${a.hoursPerDay != null ? `${a.hoursPerDay} h/day` : 'runs all day'}</td></tr>`,
    )
    .join('');
  const stateName = escapeHtml(state.state);
  // The schedule, when it is on: the ordered steps and what they do
  // to the peak.
  let scheduleHtml = '';
  if (state.schedule.enabled && state.schedule.steps.length > 0) {
    const simultaneous = calcLoad(selectionsOf(state));
    const steps = state.schedule.steps
      .map((s, i) => {
        const names = s.items
          .map((id) => {
            const a = load.items.find((x) => x.id === id);
            return escapeHtml(a?.name ?? id);
          })
          .join(' + ');
        return `${i + 1}. ${names} (${s.window})`;
      })
      .join('; ');
    // The names are escaped one by one above; the assembled string
    // is interpolated raw — escaping it again would double-escape
    // every `&` in a name (`A & B` → `A &amp;amp; B`).
    scheduleHtml = `<h2>Run one after the other</h2><p>${steps}.</p><p>Peak with the schedule: ${fmt(load.peakW)} W (was ${fmt(simultaneous.peakW)} W running everything at once). Energy is unchanged unless a duration is shortened.</p>`;
  }
  // Protection, cabling and earthing, following the user's choice.
  let bosHtml = '';
  if (verdict && bos) {
    const priceNumbers: Record<string, number> = Object.fromEntries(
      pricesData.prices.map((p) => [p.id, p.price]),
    );
    const summary = bosTotalFor(bos.choice.mode, bos.input, priceNumbers, bos.choice.selection);
    if (bos.choice.mode === 'premade' && summary.premade) {
      const option =
        summary.premade.options.find(
          (o) => o.id === (bos.choice.selection['premade-box']?.optionId ?? summary.premade?.defaultOptionId),
        ) ?? summary.premade.options[0];
      const contents = summary.premade.contents
        .map((c) => `<li>${escapeHtml(c.component)} — ${escapeHtml(c.spec)}</li>`)
        .join('');
      bosHtml = `<h2>Protection, cabling &amp; earthing — pre-made box</h2><p>${escapeHtml(option.label)} — ${option.cost == null ? 'price pending' : naira(option.cost)}.</p><p>What is inside it:</p><ul>${contents}</ul>`;
    } else {
      const lines = bosLinesFor(bos.input, priceNumbers)
        .map((line) => {
          const sel = bos.choice.selection[line.id];
          if (sel === null) {
            return `<li>${escapeHtml(line.name)} — excluded by you.</li>`;
          }
          const option =
            line.options.find((o) => o.id === (sel?.optionId ?? line.defaultOptionId)) ??
            line.options[0];
          return `<li>${escapeHtml(line.name)} (${escapeHtml(line.spec)}) — ${escapeHtml(option.label)} — ${option.cost == null ? 'not priced; ask your installer' : naira(option.cost)}.</li>`;
        })
        .join('');
      bosHtml = `<h2>Protection, cabling &amp; earthing — individual components</h2><ul>${lines}</ul><p><strong>Protection total: ${naira(summary.cost)}</strong>${summary.unpricedCount > 0 ? ` — ${summary.unpricedCount} line${summary.unpricedCount === 1 ? '' : 's'} ${summary.unpricedCount === 1 ? 'has' : 'have'} no stocked price and ${summary.unpricedCount === 1 ? 'is' : 'are'} not in this total; ask your installer.` : ''}</p>`;
    }
  }
  let buildHtml = '';
  if (reportBuild?.build) {
    const b = reportBuild.build;
    const brandLine = `Brands: ${escapeHtml(BRAND_NAMES.get(reportBuild.brands.inverter) ?? reportBuild.brands.inverter)} inverter · ${escapeHtml(BRAND_NAMES.get(reportBuild.brands.battery) ?? reportBuild.brands.battery)} battery · ${escapeHtml(BRAND_NAMES.get(reportBuild.brands.panel) ?? reportBuild.brands.panel)} panels. Basis: ${reportBuild.basis === 'installer' ? 'installer average' : 'branded retail'}.`;
    const parts = b.parts
      .map((p) => `<li>${p.qty} × ${escapeHtml(p.name)} — ${naira(p.cost)}</li>`)
      .join('');
    buildHtml = `<h2>Right-sized build — ${escapeHtml(b.label)}</h2><p>${brandLine}</p><ul>${parts}</ul><p><strong>Total: ${naira(b.totalCost)}</strong>${b.excludesUnpriced ? ` — excludes unpriced items${b.unpricedParts.length > 0 ? `: ${escapeHtml(b.unpricedParts.join(', '))}` : ''}.` : '.'}</p>`;
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Solar plan — ${stateName}</title><style>body{font-family:system-ui,sans-serif;max-width:640px;margin:24px auto;padding:0 16px;color:#111827}h1{font-size:24px;border-bottom:3px solid #FFB800;padding-bottom:8px}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #D9DEE8;padding:6px 4px;text-align:left}small{color:#4B5565}</style></head><body><h1>Solar plan — ${stateName}</h1><p><small>Solar Planner by ArchibongHQ · ${new Date().toLocaleDateString('en-NG')}</small></p><h2>Your load</h2><table><tr><th>Appliance</th><th>Size</th><th>Use</th></tr>${rows}</table><p><strong>${load.dailyKwh.toFixed(2)} kWh a day · ${fmt(load.peakW)} W peak · ${fmt(load.surgeW)} W surge.</strong></p><p>On the grid: about ${naira(gridMonthly)} a month at ₦${state.price.toFixed(2)} per kWh.</p>${scheduleHtml}<h2>Recommended system</h2>${verdict ? `<p><strong>${escapeHtml(verdict.name)}</strong> — ${verdict.inverterKw} kW · ${verdict.batteryKwh} kWh · ${verdict.pvKwp} kWp · ${verdictCost != null ? naira(verdictCost) + ' equipment' : ''}.</p><p>${escapeHtml(verdict.blurb)}</p>` : '<p>No named system fits this load — ask an installer for a custom design.</p>'}${bosHtml}${buildHtml}<p><small>Prices checked ${pricesData.lastChecked}. A reference, not a quote — confirm price and stock before you buy.</small></p></body></html>`;
}

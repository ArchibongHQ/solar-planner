/**
 * Solar Planner by ArchibongHQ — real-builds helpers (F6).
 *
 * The median of the real builds is computed from the loaded data,
 * never hardcoded: the count and the figure change with the next
 * re-import, so the UI must derive them, not repeat them. The build
 * types and the shared lazy loader live here too, so the Real Builds
 * tab and the Money tab's median load the same file through one
 * loader (exporting the loader from the component file trips the
 * fast-refresh lint rule).
 */
import { createLazyLoader } from './lazyData';

export interface RealBuildOwner {
  handle: string | null;
  name: string | null;
  role: string;
}

export interface RealBuildComponent {
  part: string;
  brand: string | null;
  model: string | null;
  note: string | null;
  priceNGN: number | null;
}

export interface RealBuild {
  id: string;
  totalPaidNGN: number;
  inverterKva: number;
  inverterKw: number;
  batteryKwh: number;
  batteryType: string;
  panels: {
    brand: string | null;
    count: number;
    totalKwp: number | null;
    wattsEach: number | null;
    note?: string;
  };
  bankVoltage: string;
  bankVoltageNote?: string;
  city: string | null;
  dateBought: string | null;
  owner: RealBuildOwner;
  sourceKind: string;
  sourceLink: string | null;
  verification: string;
  photoAttribution: string;
  photoPaths: string[];
  components: RealBuildComponent[];
  notes?: string;
  safetyNote?: string | null;
  protection: string;
}

export interface BuildsFile {
  builds: RealBuild[];
  note?: string;
  captured?: string;
}

/** Shared lazy loader for builds.json. */
export const buildsLoader = createLazyLoader<BuildsFile>(() => import('../data/builds.json'));

/** Median totalPaidNGN of the builds (mean of the middle two when even). Null when empty. */
export function medianBuildTotal(builds: Array<{ totalPaidNGN: number }>): number | null {
  if (builds.length === 0) return null;
  const totals = builds.map((b) => b.totalPaidNGN).sort((a, b) => a - b);
  const mid = Math.floor(totals.length / 2);
  return totals.length % 2 === 1 ? totals[mid] : Math.round((totals[mid - 1] + totals[mid]) / 2);
}

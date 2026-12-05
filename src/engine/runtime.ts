/**
 * Solar Planner by ArchibongHQ — battery runtime table.
 *
 * Hours a battery lasts at a steady load, from usable energy only
 * (see usableKwh in sizing.ts — the class's own usable fraction, so
 * a tubular bank lasts fewer hours than the same nameplate in
 * lithium). These are recomputed figures, never copied from a
 * captured table.
 */

import { usableKwh, type BatteryClass } from './sizing';

export interface RuntimeHours {
  /** Hours at a steady 200 W draw. */
  at200W: number;
  /** Hours at a steady 500 W draw. */
  at500W: number;
  /** Hours at a steady 1000 W draw. */
  at1000W: number;
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

/**
 * Hours a battery of the given nameplate capacity and class lasts
 * at 200 / 500 / 1000 W, from usable energy only. One decimal.
 * A battery with no capacity lasts zero hours at every load.
 */
export function runtimeHours(
  batteryKwh: number,
  batteryClass: BatteryClass = 'lithium',
): RuntimeHours {
  const usable = usableKwh(Math.max(0, batteryKwh), batteryClass);
  return {
    at200W: round1(usable / 0.2),
    at500W: round1(usable / 0.5),
    at1000W: round1(usable / 1),
  };
}

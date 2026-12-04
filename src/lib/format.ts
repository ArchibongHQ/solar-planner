/** Small formatting helpers — no dependencies. */

export function naira(n: number): string {
  return '₦' + Math.round(n).toLocaleString('en-NG');
}

/**
 * Prices from the 4 Dec 2026 check are exact to the kobo in the data
 * (CDCare prices are quoted to the kobo); the UI rounds to the nearest
 * ₦100 so the display never pretends to that precision.
 */
export function naira100(n: number): string {
  return naira(Math.round(n / 100) * 100);
}

/** Short form for budget bars: ₦2.88m, ₦700k. */
export function nairaShort(n: number): string {
  if (Math.abs(n) >= 1_000_000) {
    const m = n / 1_000_000;
    return '₦' + (Number.isInteger(m) ? m : m.toFixed(2).replace(/0$/, '')) + 'm';
  }
  if (Math.abs(n) >= 1_000) {
    return '₦' + Math.round(n / 1_000) + 'k';
  }
  return naira(n);
}

export function fmt(n: number, digits = 0): string {
  return n.toLocaleString('en-NG', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** One decimal, rounded up — for "you need" figures. */
export function up1(n: number): string {
  return (Math.ceil(n * 10 - 1e-9) / 10).toFixed(1);
}

export function plural(n: number, one: string, many?: string): string {
  return n === 1 ? one : (many ?? one + 's');
}

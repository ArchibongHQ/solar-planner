/**
 * Tests for the one token system in src/tokens.css
 * (Phase 5 Design Taste pass; moved from index.css in the round-2
 * rebuild, when the token file became the shared Solar / EV /
 * Homelab system — index.css now only imports it).
 *
 * These lock the parts a restyle can silently break:
 * - the muted text token passes WCAG AA (4.5:1) on every light
 *   surface it sits on — page, card and raised — not just on white
 *   (the first pass measured white only; #6B7487 was 4.37:1 on the
 *   page background and 4.07:1 on raised, both below AA);
 * - the accent fill carries dark text at AA, and the accent-ink
 *   text token passes on white;
 * - no second colour system creeps back into the components
 *   (amber/teal/violet/blue and the other hues are not the house
 *   accent; red and emerald are semantic — status + label — and
 *   are allowed);
 * - type weights stay 400/500/600 (no bold/extrabold/black) and
 *   no transition-all / hover:scale.
 *
 * Plain .mjs like the other script tests: it reads files from disk
 * with node:fs, and tsc never type-checks scripts/ (tsconfig.app
 * covers src/ only, tsconfig.node covers vite.config.ts only).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const CSS = readFileSync(join(SRC, 'tokens.css'), 'utf8');

function token(name) {
  const m = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`).exec(CSS);
  if (!m) throw new Error(`token --color-${name} not found in tokens.css`);
  return m[1].toLowerCase();
}

function luminance(hex) {
  const channel = (i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a, b) {
  const hi = Math.max(luminance(a), luminance(b));
  const lo = Math.min(luminance(a), luminance(b));
  return (hi + 0.05) / (lo + 0.05);
}

function componentSources() {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx')) {
        out.push({ path: p, text: readFileSync(p, 'utf8') });
      }
    }
  };
  walk(join(SRC, 'components'));
  out.push({ path: join(SRC, 'App.tsx'), text: readFileSync(join(SRC, 'App.tsx'), 'utf8') });
  return out;
}

describe('token system (tokens.css)', () => {
  it('muted text passes WCAG AA on page, card and raised surfaces', () => {
    const muted = token('stone-500');
    const page = token('stone-50');
    const card = '#ffffff';
    const raised = token('stone-100');
    expect(contrast(muted, page)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(muted, card)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(muted, raised)).toBeGreaterThanOrEqual(4.5);
  });

  it('secondary text passes WCAG AA on page and card', () => {
    const secondary = token('stone-600');
    expect(contrast(secondary, token('stone-50'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(secondary, '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });

  it('dark text on the accent fill passes WCAG AA', () => {
    expect(contrast(token('on-accent'), token('accent'))).toBeGreaterThanOrEqual(4.5);
  });

  it('accent-ink text passes WCAG AA on white', () => {
    expect(contrast(token('accent-ink'), '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });

  it('the ramp stays ordered: muted sits between stone-400 and stone-600', () => {
    const l400 = luminance(token('stone-400'));
    const l500 = luminance(token('stone-500'));
    const l600 = luminance(token('stone-600'));
    expect(l500).toBeLessThan(l400);
    expect(l500).toBeGreaterThan(l600);
  });
});

describe('one colour system in components', () => {
  const forbidden = [
    'amber-',
    'teal-',
    'violet-',
    'blue-',
    'yellow-',
    'orange-',
    'pink-',
    'purple-',
    'sky-',
    'cyan-',
    'lime-',
    'fuchsia-',
    'rose-',
    'indigo-',
    'green-',
  ];
  it('no off-token hue utilities in components or App', () => {
    for (const { path, text } of componentSources()) {
      for (const hue of forbidden) {
        expect(text, `${path} uses ${hue}`).not.toContain(hue);
      }
    }
  });

  it('no heavy type weights and no transition-all / hover:scale', () => {
    for (const { path, text } of componentSources()) {
      expect(text, path).not.toMatch(/font-(bold|extrabold|black)/);
      expect(text, path).not.toContain('transition-all');
      expect(text, path).not.toContain('hover:scale');
    }
  });
});

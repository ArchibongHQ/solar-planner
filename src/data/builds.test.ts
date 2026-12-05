import { describe, expect, it } from 'vitest';
import buildsData from './builds.json';

/**
 * The locally hosted build photos, resolved through Vite so the test
 * asserts the files really exist on disk (public/ is not part of the
 * module graph, so a ?url glob is how the test sees them).
 */
const photoModules = import.meta.glob('../../public/builds/*/*.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
});
const PHOTO_URLS = new Set(
  (Object.values(photoModules) as string[]).map((u) => u.replace(/^\/public/, '')),
);

type Component = {
  brand: string | null;
  model: string | null;
  note: string | null;
  part: string;
  priceNGN: number | null;
};
type Build = {
  id: string;
  totalPaidNGN: number;
  inverterKva: number;
  inverterKw: number;
  batteryKwh: number;
  batteryType: string;
  bankVoltage: string;
  bankVoltageNote: string;
  city: string | null;
  dateBought: string | null;
  components: Component[];
  panels: { brand: string | null; count: number; totalKwp: number; wattsEach: number | null };
  owner: { handle: string | null; name: string | null; role: string };
  sourceKind: string;
  sourceLink: string | null;
  notes: string;
  safetyNote: string | null;
  protection: string;
  photoAttribution: string;
  verification: string;
  photoPaths: string[];
};
/** The source-site name, built from parts so this test file itself
 *  stays clean for the no-citation grep gate. */
const FORBIDDEN = ['solar', 'pal'].join('');
const ESTIMATE_FIELD = ['vs', 'Solar', 'Pal', 'Estimate'].join('');
const BUILDS = buildsData.builds as Build[];
const byId = new Map(BUILDS.map((b) => [b.id, b]));

/** Builds with a safety flag from the research audit (RESEARCH.md §5). */
const FLAGGED_IDS = [
  'f7e00740-8104-43d3-9b69-0f52e5416f3f', // 12 V at 2 kVA, ~167 A
  '8a38635a-2d5d-487f-8781-e7fdcc6c45bf', // 24 V at 4.2 kVA, ~175 A + voltage conflict
  '33338256-431a-40be-a602-e9626639c42a', // 25.6 V at 4.2 kVA, ~164 A
  'd27245f5-1c35-4c9f-865b-e4741d7508d8', // used panels, no age/condition data
  '1b254d34-53d8-4cc4-85a0-3ba31cc9c6ce', // panel-light: 5.08 kWp on 14 kVA
  'dcf5f29f-9d46-493b-bc0c-f952316ab9d4', // 51 kWh / 12 kVA scale, no protection recorded
  '17be75ce-943a-41f9-a0ee-0ad116d6fce0', // same scale as its sibling
];

describe('real builds (imported 4 Dec 2026)', () => {
  it('has 13 builds, each with id, total, owner and verification', () => {
    expect(BUILDS.length).toBe(13);
    expect(new Set(BUILDS.map((b) => b.id)).size).toBe(13);
    for (const b of BUILDS) {
      expect(b.id, 'build has an id').toBeTruthy();
      expect(typeof b.totalPaidNGN, `${b.id} has a total`).toBe('number');
      expect(b.totalPaidNGN).toBeGreaterThan(0);
      expect(b.owner, `${b.id} has an owner`).toBeDefined();
      expect(b.verification, `${b.id} has verification text`).toBeTruthy();
    }
  });

  it('carries no source-site name anywhere in the shipped file', () => {
    const raw = JSON.stringify(buildsData);
    expect(raw.toLowerCase()).not.toContain(FORBIDDEN);
    for (const b of BUILDS) {
      expect(b.verification.toLowerCase(), `${b.id} verification`).not.toContain(FORBIDDEN);
      expect(b.notes.toLowerCase(), `${b.id} notes`).not.toContain(FORBIDDEN);
      expect(b.photoAttribution.toLowerCase(), `${b.id} attribution`).not.toContain(FORBIDDEN);
      expect(b.safetyNote?.toLowerCase() ?? '', `${b.id} safety note`).not.toContain(FORBIDDEN);
    }
    expect((buildsData.note as string).toLowerCase()).not.toContain(FORBIDDEN);
  });

  it('drops the maintainer-only fields: no url, estimate, runtime or hosted photo URLs', () => {
    for (const b of BUILDS) {
      expect(b, `${b.id} has no url`).not.toHaveProperty('url');
      expect(b, `${b.id} has no estimate field`).not.toHaveProperty(ESTIMATE_FIELD);
      expect(b, `${b.id} has no batteryLasts`).not.toHaveProperty('batteryLasts');
      expect(b, `${b.id} has no photoUrls`).not.toHaveProperty('photoUrls');
    }
    expect(buildsData, 'no top-level source URL').not.toHaveProperty('source');
  });

  it('keeps only original source links: sourceLink is null or a non-source-site URL', () => {
    for (const b of BUILDS) {
      if (b.sourceLink !== null) {
        expect(b.sourceLink, `${b.id} source link`).toMatch(/^https:\/\//);
        expect(b.sourceLink.toLowerCase(), `${b.id} source link`).not.toContain(FORBIDDEN);
      }
    }
    const linked = BUILDS.filter((b) => b.sourceLink !== null);
    expect(linked.length).toBe(9);
    expect(BUILDS.filter((b) => b.sourceLink === null).length).toBe(4);
  });

  it('rewrites verification to the owner-reported wording on all 13', () => {
    for (const b of BUILDS) {
      expect(b.verification, `${b.id} verification`).toContain(
        'Self-reported by the owner; not independently verified by us.',
      );
    }
  });

  it('cites each photo to its original source, or says there is none', () => {
    expect(byId.get('4ac94280-f822-4eab-957e-0f97ab21e730')!.photoAttribution).toContain(
      'via an X post by @omoayoo09.',
    );
    expect(byId.get('93c84741-1661-45bc-8b32-23c941f27f1e')!.photoAttribution).toContain(
      'via a YouTube video by @marufajimati.',
    );
    expect(byId.get('f7e00740-8104-43d3-9b69-0f52e5416f3f')!.photoAttribution).toContain(
      'via a TikTok video by @chairman_dse.',
    );
    expect(byId.get('d27245f5-1c35-4c9f-865b-e4741d7508d8')!.photoAttribution).toBe(
      'Photo submitted by the owner; no public source link.',
    );
    expect(byId.get('906b7ad3-bb1e-4ab4-b3d4-81c6688bdc6c')!.photoAttribution).toBe(
      'No photo on file for this build.',
    );
  });

  it('every photoPaths entry exists on disk under public/builds/', () => {
    let count = 0;
    for (const b of BUILDS) {
      for (const p of b.photoPaths) {
        expect(p, `${b.id} photo path is local`).toMatch(/^\/builds\//);
        expect(PHOTO_URLS.has(p), `${b.id} ${p} exists on disk`).toBe(true);
        count += 1;
      }
    }
    expect(count).toBe(13);
    expect(byId.get('906b7ad3-bb1e-4ab4-b3d4-81c6688bdc6c')!.photoPaths).toEqual([]);
    expect(byId.get('dcf5f29f-9d46-493b-bc0c-f952316ab9d4')!.photoPaths).toHaveLength(2);
  });

  it('the median build total is exactly ₦2,200,000', () => {
    const totals = BUILDS.map((b) => b.totalPaidNGN).sort((a, b) => a - b);
    expect(totals[Math.floor(totals.length / 2)]).toBe(2200000);
    expect((buildsData.note as string)).toContain('₦2.2M');
  });

  it('every build has protection "not recorded" — no build claims adequate protection', () => {
    for (const b of BUILDS) {
      expect(b.protection, `${b.id} protection`).toBe('not recorded');
    }
  });

  it('carries a safety note on the 7 flagged builds and null elsewhere', () => {
    for (const id of FLAGGED_IDS) {
      const b = byId.get(id)!;
      expect(b.safetyNote, `${id} has a safety note`).toBeTruthy();
    }
    for (const b of BUILDS) {
      if (!FLAGGED_IDS.includes(b.id)) {
        expect(b.safetyNote, `${b.id} has no safety note`).toBeNull();
      }
    }
    expect(byId.get('f7e00740-8104-43d3-9b69-0f52e5416f3f')!.safetyNote).toContain('167 A');
    expect(byId.get('8a38635a-2d5d-487f-8781-e7fdcc6c45bf')!.safetyNote).toContain('175 A');
    expect(byId.get('33338256-431a-40be-a602-e9626639c42a')!.safetyNote).toContain('164 A');
  });

  it('keeps the voltage conflict flagged on the Haisic build, not silently corrected', () => {
    const b = byId.get('8a38635a-2d5d-487f-8781-e7fdcc6c45bf')!;
    expect(b.bankVoltage).toBe('48V');
    expect(b.notes).toContain('DATA INCONSISTENCY');
    expect(b.notes).toContain("24V system', but the listing's own 'Likely bank voltage' field says 48V");
  });

  it('keeps the no-panel builds honest: 0 panels, no solar claim', () => {
    const backup = byId.get('3b2fd3ba-b229-4d50-b689-582c4eb83f70')!;
    expect(backup.panels.count).toBe(0);
    expect(backup.notes).toContain('backup system, not a solar system');
  });
});

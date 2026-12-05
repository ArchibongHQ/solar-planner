/**
 * Solar Planner by ArchibongHQ — submit-build adapter (P-B).
 *
 * The ONE module that owns the handoff of a user-submitted real
 * build. There is no backend: the form hands the submission to
 * ArchibongHQ over WhatsApp (pre-filled message), a copyable payload, or
 * a mailto link. When the user picks a backend (a form service or a
 * small API), only this module changes — the form never talks to a
 * backend directly.
 *
 * Review before listing: a submission goes to ArchibongHQ; nothing
 * auto-lists. The maintainer adds an approved build to builds.json
 * via the import-builds script.
 *
 * Photos: a wa.me link cannot carry attachments, so photos are
 * held in the local draft and the handoff tells the user to attach
 * them in the WhatsApp chat. The payload lists each photo's
 * filename + size so nothing is silently lost.
 */

export interface SubmitPhotoMeta {
  name: string;
  size: number;
}

export interface SubmitDraft {
  /** Step 1 — basics. The total is the only required field. */
  totalNGN: string;
  dateBought: string;
  city: string;
  /** Step 2 — part sizes. */
  inverterKva: string;
  batteryKwh: string;
  panelCount: string;
  panelWatts: string;
  /** Step 3 — part costs. */
  inverterCostNGN: string;
  batteryCostNGN: string;
  panelsCostNGN: string;
  installCostNGN: string;
  /** Step 4 — brands. */
  inverterBrand: string;
  batteryBrand: string;
  panelBrand: string;
  /** Step 5 — pictures (up to 6). Only filename + size are stored
      in the draft; the files themselves stay with the user until
      they attach them in the WhatsApp chat. */
  photos: SubmitPhotoMeta[];
  /** Step 6 — proof + contact. Anonymous is allowed; an email is
      never shown publicly. */
  sourceLink: string;
  contact: string;
  anonymous: boolean;
  notes: string;
}

export function emptyDraft(): SubmitDraft {
  return {
    totalNGN: '',
    dateBought: '',
    city: '',
    inverterKva: '',
    batteryKwh: '',
    panelCount: '',
    panelWatts: '',
    inverterCostNGN: '',
    batteryCostNGN: '',
    panelsCostNGN: '',
    installCostNGN: '',
    inverterBrand: '',
    batteryBrand: '',
    panelBrand: '',
    photos: [],
    sourceLink: '',
    contact: '',
    anonymous: false,
    notes: '',
  };
}

export const MAX_SUBMIT_PHOTOS = 6;

/** A positive number, or null when the text is not one. */
export function parsePositive(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** A YYYY-MM date (or YYYY-MM-DD), or null when it is not one. The
    month must be 01–12 and the day, when given, 01–31 (F9: 2026-13
    used to pass). */
export function parseDate(value: string): string | null {
  const v = value.trim();
  if (v === '') return null;
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(v);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  if (m[3] !== undefined) {
    const day = Number(m[3]);
    if (day < 1 || day > 31) return null;
  }
  return v;
}

export interface SubmitErrors {
  [field: string]: string;
}

/**
 * Inline validation, per step. Only the total is required; every
 * other field, when filled in, must be a valid number or date.
 * Returns the errors keyed by field — empty means the step passes.
 */
export function validateStep(draft: SubmitDraft, step: number): SubmitErrors {
  const errors: SubmitErrors = {};
  const num = (field: keyof SubmitDraft, label: string) => {
    const v = draft[field];
    if (typeof v === 'string' && v.trim() !== '' && parsePositive(v) == null)
      errors[field as string] = `${label} must be a number greater than 0.`;
  };
  if (step === 1) {
    if (parsePositive(draft.totalNGN) == null)
      errors.totalNGN = 'The total you paid is required — enter the amount in naira.';
    if (draft.dateBought.trim() !== '' && parseDate(draft.dateBought) == null)
      errors.dateBought = 'Use a date like 2026-11 (year and month).';
  }
  if (step === 2) {
    num('inverterKva', 'Inverter size');
    num('batteryKwh', 'Battery size');
    num('panelCount', 'Panel count');
    num('panelWatts', 'Panel watts');
  }
  if (step === 3) {
    num('inverterCostNGN', 'Inverter cost');
    num('batteryCostNGN', 'Battery cost');
    num('panelsCostNGN', 'Panels cost');
    num('installCostNGN', 'Install cost');
  }
  if (step === 6) {
    if (draft.sourceLink.trim() !== '' && !/^https?:\/\//i.test(draft.sourceLink.trim()))
      errors.sourceLink = 'A source link must start with http:// or https://.';
  }
  return errors;
}

/** The whole form is submittable when step 1 (the total) passes. */
export function validateDraft(draft: SubmitDraft): SubmitErrors {
  return { ...validateStep(draft, 1), ...validateStep(draft, 2), ...validateStep(draft, 3), ...validateStep(draft, 6) };
}

/** The copyable submission payload: readable text, one line per fact. */
export function buildPayload(draft: SubmitDraft): string {
  const lines: string[] = ['Solar build submission'];
  const show = (label: string, value: string) => {
    if (value.trim() !== '') lines.push(`${label}: ${value.trim()}`);
  };
  lines.push(`Total paid: ₦${parsePositive(draft.totalNGN)?.toLocaleString() ?? draft.totalNGN.trim()}`);
  show('Date bought', draft.dateBought);
  show('City', draft.city);
  const invParts: string[] = [];
  if (draft.inverterKva.trim() !== '') invParts.push(`${draft.inverterKva.trim()} kVA`);
  if (draft.inverterBrand.trim() !== '') invParts.push(draft.inverterBrand.trim());
  if (invParts.length > 0) lines.push(`Inverter: ${invParts.join(' — ')}`);
  const batParts: string[] = [];
  if (draft.batteryKwh.trim() !== '') batParts.push(`${draft.batteryKwh.trim()} kWh`);
  if (draft.batteryBrand.trim() !== '') batParts.push(draft.batteryBrand.trim());
  if (batParts.length > 0) lines.push(`Battery: ${batParts.join(' — ')}`);
  const panelParts: string[] = [];
  if (draft.panelCount.trim() !== '') panelParts.push(`${draft.panelCount.trim()} panels`);
  if (draft.panelWatts.trim() !== '') panelParts.push(`${draft.panelWatts.trim()} W each`);
  if (panelParts.length > 0) lines.push(`Panels: ${panelParts.join(', ')}`);
  show('Panel brand', draft.panelBrand);
  show('Inverter cost', draft.inverterCostNGN);
  show('Battery cost', draft.batteryCostNGN);
  show('Panels cost', draft.panelsCostNGN);
  show('Install cost', draft.installCostNGN);
  if (draft.photos.length > 0) {
    lines.push('Photos (attach these in the WhatsApp chat — links cannot carry them):');
    for (const p of draft.photos) lines.push(`- ${p.name} (${Math.round(p.size / 1024)} KB)`);
  }
  show('Source link', draft.sourceLink);
  show('Notes', draft.notes);
  lines.push(draft.anonymous ? 'Contact: anonymous — no contact given.' : 'Contact: see the message sender (not published).');
  if (!draft.anonymous && draft.contact.trim() !== '') lines.push(`Contact detail (not for publication): ${draft.contact.trim()}`);
  return lines.join('\n');
}

/**
 * The WhatsApp handoff: the same pre-filled share link the app
 * already uses for plans (wa.me with text, no number on file — the
 * user picks the chat), carrying the payload plus the instruction
 * to attach the photos in the chat.
 */
export function whatsappLink(draft: SubmitDraft): string {
  const photoNote =
    draft.photos.length > 0
      ? `\n\nI have ${draft.photos.length} photo${draft.photos.length === 1 ? '' : 's'} to attach here — the filenames are in the submission below.`
      : '';
  const text = `Hello — here is a solar build I would like to share for the Real Builds page.${photoNote}\n\n${buildPayload(draft)}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** The mailto handoff, carrying the same payload. */
export function mailtoLink(draft: SubmitDraft): string {
  return `mailto:?subject=${encodeURIComponent('Solar build submission')}&body=${encodeURIComponent(buildPayload(draft))}`;
}

export interface SubmitHandoff {
  payload: string;
  whatsappUrl: string;
  mailtoUrl: string;
}

/**
 * The backend point. Today it builds the three handoffs and returns
 * them; when a backend exists, this is the function that posts the
 * draft to it instead. The form calls this and nothing else.
 */
export function submitBuild(draft: SubmitDraft): SubmitHandoff {
  return {
    payload: buildPayload(draft),
    whatsappUrl: whatsappLink(draft),
    mailtoUrl: mailtoLink(draft),
  };
}

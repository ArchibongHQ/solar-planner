/**
 * Solar Planner by ArchibongHQ — submit flow (P-B, backend-free).
 *
 * A 6-step form mirroring the shape in the plan: basics → part
 * sizes → part costs → brands → up to 6 pictures → proof +
 * contact. The total is the only required field; the rest is
 * optional, anonymous is allowed, and an email is never shown.
 *
 * Validation is inline, as the form collects: numbers must be
 * numbers, dates must be dates, a build with no total cannot be
 * submitted. The in-progress submission is saved to local storage
 * (the storage.ts try/catch + memory-fallback pattern) and
 * restored on return; a submitted draft is cleared.
 *
 * Handoff without a backend: on submit, the form offers a
 * pre-filled WhatsApp message, a copyable submission payload, and
 * a mailto link — all built by the one submitBuild() adapter in
 * src/lib/submit.ts. Photos are held in the local draft and the
 * user attaches them in the WhatsApp chat (a wa.me link cannot
 * carry attachments); the payload lists each photo's filename +
 * size so nothing is silently lost.
 *
 * Review before listing: submissions go to ArchibongHQ; nothing
 * auto-lists.
 */
import { useEffect, useState } from 'react';
import {
  emptyDraft,
  MAX_SUBMIT_PHOTOS,
  submitBuild,
  validateDraft,
  validateStep,
  type SubmitDraft,
  type SubmitErrors,
  type SubmitHandoff,
} from '../lib/submit';
import { storageGet, storageSet } from '../lib/storage';

const DRAFT_KEY = 'solar-planner-submit-draft';

const STEPS = [
  'Basics',
  'Part sizes',
  'Part costs',
  'Brands',
  'Pictures',
  'Proof + contact',
];

function loadDraft(): SubmitDraft {
  try {
    const raw = storageGet(DRAFT_KEY);
    if (!raw) return emptyDraft();
    const parsed = JSON.parse(raw) as Partial<SubmitDraft>;
    return { ...emptyDraft(), ...parsed, photos: Array.isArray(parsed.photos) ? parsed.photos : [] };
  } catch {
    return emptyDraft();
  }
}

function Field({
  label,
  value,
  onChange,
  error,
  inputMode,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  inputMode?: 'decimal' | 'numeric' | 'url' | 'text';
  placeholder?: string;
  type?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      <input
        type={type}
        inputMode={inputMode}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
      />
      {error && (
        <span role="alert" className="text-xs font-normal text-red-600 dark:text-red-400">
          {error}
        </span>
      )}
    </label>
  );
}

export default function SubmitBuild() {
  const [draft, setDraft] = useState<SubmitDraft>(() => loadDraft());
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<SubmitErrors>({});
  const [handoff, setHandoff] = useState<SubmitHandoff | null>(null);
  const [copied, setCopied] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    if (handoff) return;
    try {
      storageSet(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // The storage helper already falls back to memory; a throw
      // here must never break the form.
    }
  }, [draft, handoff]);

  const set = (field: keyof SubmitDraft, value: string | boolean) =>
    setDraft((d) => ({ ...d, [field]: value }));

  const next = () => {
    const errs = validateStep(draft, step + 1);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const submit = () => {
    const errs = validateDraft(draft);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setHandoff(submitBuild(draft));
    try {
      storageSet(DRAFT_KEY, '');
    } catch {
      // Draft clearing is best-effort; the handoff is already built.
    }
  };

  const addPhotos = (files: FileList | null) => {
    if (!files) return;
    const incoming = [...files].slice(0, MAX_SUBMIT_PHOTOS - draft.photos.length);
    if (incoming.length < files.length) {
      setPhotoError(`Up to ${MAX_SUBMIT_PHOTOS} pictures — the extra ${files.length - incoming.length} were not added.`);
    } else {
      setPhotoError(null);
    }
    if (incoming.length > 0) {
      setDraft((d) => ({
        ...d,
        photos: [...d.photos, ...incoming.map((f) => ({ name: f.name, size: f.size }))],
      }));
    }
  };

  const copyPayload = async () => {
    if (!handoff) return;
    try {
      await navigator.clipboard.writeText(handoff.payload);
    } catch {
      window.prompt('Copy this submission:', handoff.payload);
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (handoff) {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Thank you — here is how to send it</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          There is no account and no server here, so the submission goes to ArchibongHQ over WhatsApp or
          email. Nothing is listed until it has been reviewed. Your saved draft has been cleared.
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href={handoff.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover sm:min-h-10"
          >
            Send on WhatsApp
          </a>
          <button
            type="button"
            onClick={copyPayload}
            className="min-h-11 rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
          >
            {copied ? 'Payload copied' : 'Copy submission payload'}
          </button>
          <a
            href={handoff.mailtoUrl}
            className="inline-flex min-h-11 items-center rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
          >
            Send by email
          </a>
        </div>
        {draft.photos.length > 0 && (
          <p className="text-sm font-medium" role="note">
            Attach your {draft.photos.length} photo{draft.photos.length === 1 ? '' : 's'} in the
            WhatsApp chat — a link cannot carry attachments, and the payload lists each
            photo&apos;s filename and size so nothing is lost.
          </p>
        )}
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">See the submission payload</summary>
          <pre className="mt-2 overflow-x-auto rounded-xl border border-stone-200 bg-white p-3 whitespace-pre-wrap dark:border-stone-800 dark:bg-stone-900">
            {handoff.payload}
          </pre>
        </details>
        <button
          type="button"
          onClick={() => {
            setDraft(emptyDraft());
            setHandoff(null);
            setStep(0);
            setErrors({});
          }}
          className="min-h-11 rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
        >
          Share another build
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Share your build</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Add your real build to the Real Builds page. The total you paid is the only required
          field — everything else is optional, you can stay anonymous, and an email is never
          shown. Your progress is saved on this device as you go.
        </p>
      </div>

      <ol className="flex flex-wrap gap-1.5" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li
            key={label}
            aria-current={step === i ? 'step' : undefined}
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              step === i
                ? 'bg-accent text-on-accent'
                : i < step
                  ? 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200'
                  : 'bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400'
            }`}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Total you paid (₦) — required"
            value={draft.totalNGN}
            onChange={(v) => set('totalNGN', v)}
            error={errors.totalNGN}
            inputMode="numeric"
            placeholder="1950000"
          />
          <Field
            label="Date bought (year-month, e.g. 2026-11)"
            value={draft.dateBought}
            onChange={(v) => set('dateBought', v)}
            error={errors.dateBought}
            placeholder="2026-11"
          />
          <Field
            label="City"
            value={draft.city}
            onChange={(v) => set('city', v)}
            placeholder="Lagos"
          />
        </div>
      )}

      {step === 1 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Inverter size (kVA)" value={draft.inverterKva} onChange={(v) => set('inverterKva', v)} error={errors.inverterKva} inputMode="decimal" />
          <Field label="Battery size (kWh)" value={draft.batteryKwh} onChange={(v) => set('batteryKwh', v)} error={errors.batteryKwh} inputMode="decimal" />
          <Field label="Number of panels" value={draft.panelCount} onChange={(v) => set('panelCount', v)} error={errors.panelCount} inputMode="numeric" />
          <Field label="Watts per panel" value={draft.panelWatts} onChange={(v) => set('panelWatts', v)} error={errors.panelWatts} inputMode="numeric" />
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Inverter cost (₦)" value={draft.inverterCostNGN} onChange={(v) => set('inverterCostNGN', v)} error={errors.inverterCostNGN} inputMode="numeric" />
          <Field label="Battery cost (₦)" value={draft.batteryCostNGN} onChange={(v) => set('batteryCostNGN', v)} error={errors.batteryCostNGN} inputMode="numeric" />
          <Field label="Panels cost (₦)" value={draft.panelsCostNGN} onChange={(v) => set('panelsCostNGN', v)} error={errors.panelsCostNGN} inputMode="numeric" />
          <Field label="Install cost (₦)" value={draft.installCostNGN} onChange={(v) => set('installCostNGN', v)} error={errors.installCostNGN} inputMode="numeric" />
        </div>
      )}

      {step === 3 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Inverter brand" value={draft.inverterBrand} onChange={(v) => set('inverterBrand', v)} placeholder="Deye" />
          <Field label="Battery brand" value={draft.batteryBrand} onChange={(v) => set('batteryBrand', v)} placeholder="Pylontech" />
          <Field label="Panel brand" value={draft.panelBrand} onChange={(v) => set('panelBrand', v)} placeholder="Jinko" />
        </div>
      )}

      {step === 4 && (
        <div className="space-y-3">
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Up to {MAX_SUBMIT_PHOTOS} pictures of your install. They are held in this draft — a
            WhatsApp link cannot carry attachments, so you will attach them in the chat after
            sending, and the submission lists each photo&apos;s filename and size.
          </p>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Choose pictures
            <input
              type="file"
              accept="image/*"
              multiple
              aria-label="Choose pictures"
              onChange={(e) => addPhotos(e.target.files)}
              className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
            />
          </label>
          {photoError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {photoError}
            </p>
          )}
          {draft.photos.length > 0 && (
            <ul className="space-y-1 text-sm">
              {draft.photos.map((p, i) => (
                <li key={`${p.name}-${i}`} className="flex items-center gap-2">
                  <span>
                    {p.name} ({Math.round(p.size / 1024)} KB)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({ ...d, photos: d.photos.filter((_, j) => j !== i) }))
                    }
                    className="min-h-11 rounded-full border border-stone-300 px-3 py-1 text-xs font-semibold hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {step === 5 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Link to your post or video about the build (optional)"
            value={draft.sourceLink}
            onChange={(v) => set('sourceLink', v)}
            error={errors.sourceLink}
            inputMode="url"
            placeholder="https://x.com/…"
          />
          <Field
            label="How to reach you (optional — never shown publicly)"
            value={draft.contact}
            onChange={(v) => set('contact', v)}
            placeholder="WhatsApp number or email"
          />
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={draft.anonymous}
              onChange={(e) => set('anonymous', e.target.checked)}
            />
            Stay anonymous — list no name or contact at all
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
            Anything else about the build
            <textarea
              value={draft.notes}
              onChange={(e) => set('notes', e.target.value)}
              rows={3}
              className="rounded-md border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
            />
          </label>
        </div>
      )}

      <div className="flex gap-2">
        {step > 0 && (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            className="min-h-11 rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 sm:min-h-10 dark:border-stone-700 dark:hover:bg-stone-800"
          >
            Back
          </button>
        )}
        {step < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={next}
            className="min-h-11 rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover sm:min-h-10"
          >
            Continue
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            className="min-h-11 rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover sm:min-h-10"
          >
            Submit my build
          </button>
        )}
      </div>
    </div>
  );
}

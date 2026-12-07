/**
 * HelpButton — the shared "?" button and its pop-up.
 *
 * One component, used everywhere: next to appliance names, system names,
 * part rows, dashboard cards and sizing-check rows. Clicking it opens a
 * modal with three parts — what the product is, what it is used for, and
 * the rationale for it — from `src/lib/help.ts`.
 *
 * Accessibility: the button names the item in its aria-label; the modal
 * is role="dialog" + aria-modal, focus moves to the close button on open,
 * Escape closes, a visible close button is always present, and focus
 * returns to the "?" that opened it. On small screens the modal is a
 * bottom sheet; on larger screens it is centred.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { helpFor } from '../lib/help';

function HelpModal({
  title,
  what,
  usedFor,
  rationale,
  onClose,
}: {
  title: string;
  what: string;
  usedFor: string;
  rationale: string;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Focus the close button on open; lock body scroll while open.
  useEffect(() => {
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Escape closes; Tab cycles inside the dialog (focus trap).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => !el.hasAttribute('disabled'));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`About ${title}`}
        className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 text-stone-900 shadow-xl sm:w-[min(92vw,32rem)] sm:rounded-2xl dark:bg-stone-900 dark:text-stone-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-stone-300 text-base leading-none hover:bg-stone-100 sm:h-10 sm:w-10 dark:border-stone-700 dark:hover:bg-stone-800"
          >
            ✕
          </button>
        </div>
        <dl className="mt-3 space-y-3 text-sm">
          <div>
            <dt className="text-xs font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">
              What it is
            </dt>
            <dd className="mt-0.5 text-stone-700 dark:text-stone-300">{what}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">
              What it is used for
            </dt>
            <dd className="mt-0.5 text-stone-700 dark:text-stone-300">{usedFor}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">
              Why it is in the plan
            </dt>
            <dd className="mt-0.5 text-stone-700 dark:text-stone-300">{rationale}</dd>
          </div>
        </dl>
      </div>
    </div>,
    document.body,
  );
}

export default function HelpButton({
  helpId,
  label,
}: {
  /** Key into src/lib/help.ts, e.g. "appliance:fridge", "part:jinko-650". */
  helpId: string;
  /** The item's display name, used in the aria-label. */
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const content = helpFor(helpId);

  // Focus returns to the "?" that opened the modal.
  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  if (!content) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`About ${label}`}
        onClick={() => setOpen(true)}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-stone-300 text-sm font-semibold text-stone-500 hover:bg-stone-100 hover:text-stone-700 focus-visible:outline-2 focus-visible:outline-accent-ink dark:border-stone-600 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-200 dark:focus-visible:outline-accent"
      >
        ?
      </button>
      {open && (
        <HelpModal
          title={content.title}
          what={content.what}
          usedFor={content.usedFor}
          rationale={content.rationale}
          onClose={close}
        />
      )}
    </>
  );
}

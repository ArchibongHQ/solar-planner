/**
 * Solar Planner by ArchibongHQ — Scam watch (Phase 3, Read page).
 *
 * The overcharge stories come from the real builds: installers
 * quoted ₦3–5M for a build the buyer self-sourced for ₦1.79M, and
 * ₦5M and up for a build the buyer put together for ₦3.19M. The
 * fake-breaker and fake-panel checks, the photo-authenticity note,
 * and the quote-check tool sit next to them — and "share what you
 * paid" links to the in-app submit form, not a dead CTA.
 */
import type { PriceMap } from '../engine/optimizer';
import Reveal from './Reveal';
import QuoteCheckTool from './QuoteCheckTool';

export default function ScamWatch({
  prices,
  onOpenSubmit,
}: {
  prices: PriceMap;
  onOpenSubmit: () => void;
}) {
  return (
    <div className="space-y-8">
      <Reveal>
        <div>
          <h2 className="text-lg font-semibold">Scam watch</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            What overcharging and fakes actually look like in Nigeria — with the numbers from real
            builds, and a tool to check any quote before you pay.
          </p>
        </div>
      </Reveal>

      <Reveal>
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <h3 className="font-semibold">The overcharge gap, in real numbers</h3>
          <ul className="mt-2 space-y-2 text-sm text-stone-600 dark:text-stone-400">
            <li>
              · One buyer self-sourced a 4.2 kVA / 4.2 kWh build for{' '}
              <strong className="text-stone-900 dark:text-stone-100">₦1,790,000</strong> — after
              installers had quoted <strong className="text-stone-900 dark:text-stone-100">₦3–5M</strong>{' '}
              for the same job. The gap is the installer&apos;s margin on parts the buyer bought
              himself, not better equipment.
            </li>
            <li>
              · Another buyer bought all the equipment himself and hired an installer only to
              install it: total{' '}
              <strong className="text-stone-900 dark:text-stone-100">₦3,190,000</strong> — after
              installers had quoted{' '}
              <strong className="text-stone-900 dark:text-stone-100">₦5M and up</strong>.
            </li>
          </ul>
          <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
            The defence is the same in both cases: price the parts yourself first (the Prices tab
            lists them with sources), then check the quote below. A quote that is far above the
            parts plus tiered install is a margin, not a system.
          </p>
        </section>
      </Reveal>

      <Reveal>
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <h3 className="font-semibold">Is this quote fair?</h3>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Enter the spec and the quote. The tool prices it from the same price file as the
            planner and tells you how far above or below our estimate it sits.
          </p>
          <div className="mt-3">
            <QuoteCheckTool prices={prices} />
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <h3 className="font-semibold">Spotting a fake</h3>
          <ul className="mt-2 space-y-2 text-sm text-stone-600 dark:text-stone-400">
            <li>
              <strong className="text-stone-900 dark:text-stone-100">Fake breakers.</strong> A DC
              breaker sold as “Chint”, 32 A, at ₦6,000–6,500 — against ₦13,500 for a Chint NB1-63dc
              elsewhere — is the highest relabel risk in the price file. A fake DC breaker can weld
              shut instead of tripping. Buy breakers from a named store, keep the receipt, and
              check the brand&apos;s own markings against its datasheet.
            </li>
            <li>
              <strong className="text-stone-900 dark:text-stone-100">Fake panels.</strong> Check
              the serial number against the manufacturer&apos;s datasheet and warranty portal,
              match the stated wattage and cell count to the model&apos;s datasheet, and be
              suspicious of a Tier-1 panel priced far below every other listing for the same model.
              A used panel sold as new is the common version of the same trick — ask for a flash
              test and check for cracked cells or delamination.
            </li>
            <li>
              <strong className="text-stone-900 dark:text-stone-100">Fake photos.</strong>{' '}
              AI-generated install photos are a live concern: an installer whose portfolio shows
              perfect installs but cannot name the street, the inverter model, or the owner is
              selling pictures, not installs. Ask for a video walkthrough of a real install, or a
              reference you can call.
            </li>
          </ul>
        </section>
      </Reveal>

      <Reveal>
        <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <h3 className="font-semibold">Share what you paid</h3>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Every real build on the Real Builds page makes the next quote easier to check. If you
            have bought a system, share what you paid — the total is the only required field, you
            can stay anonymous, and nothing is listed until it has been reviewed.
          </p>
          <button
            type="button"
            onClick={onOpenSubmit}
            className="mt-3 min-h-11 rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover sm:min-h-10"
          >
            Share your build
          </button>
        </section>
      </Reveal>
    </div>
  );
}

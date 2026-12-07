import Reveal from './Reveal';

/**
 * Privacy — the page the footer promises. Plain words, no legalese:
 * what is collected (nothing), what leaves the device (only what
 * you choose to share), and what the share and submit buttons do.
 * (G5: the footer promised privacy but there was no page behind it.)
 */
export default function Privacy() {
  return (
    <div className="space-y-8">
      <Reveal>
        <div>
          <h2 className="text-lg font-semibold">Privacy</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Short version: nothing you enter here is collected, stored or
            tracked. The sums run on your own device.
          </p>
        </div>
      </Reveal>

      <Reveal>
        <section>
          <h3 className="font-semibold">What is collected</h3>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Nothing. There is no account, no sign-in, and no analytics on
            this page — no record of who visited, what you ticked, or what
            system you were sized for. Your appliances, budget, state and
            tariff band live in your browser while the page is open, and
            are forgotten when you close it.
          </p>
        </section>
      </Reveal>

      <Reveal>
        <section>
          <h3 className="font-semibold">What leaves your device</h3>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Only what you choose to share. The Share on WhatsApp, Copy link
            and Download report buttons send nothing by themselves — they
            open WhatsApp, copy a link, or save a file on your device, and
            you decide what happens next. The Submit a build form works the
            same way: it builds a message (and a mail link) from what you
            wrote, and nothing is sent until you send it yourself.
          </p>
        </section>
      </Reveal>

      <Reveal>
        <section>
          <h3 className="font-semibold">What is built into the page</h3>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            The appliance list, the named systems, the price reference and
            the 13 real builds ship with the page. Prices are a reference
            checked on the date shown in the footer, not a live feed — no
            request goes out to check them while you use the planner.
          </p>
        </section>
      </Reveal>
    </div>
  );
}

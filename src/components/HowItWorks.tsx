/**
 * Solar Planner by ArchibongHQ — How it works (Phase 3, Read page).
 *
 * Sizing step by step, with the assumptions visible — worst-month
 * sun, duty factors, depth of discharge, the surge model and its
 * known limit, and the price basis. The surge-model limit is the
 * SURGE_MODEL_LIMIT string from the engine, verbatim, one line.
 *
 * Positioning (C8): the differentiation rests on depth — itemised
 * protection, the schedule, the dashboard, the real builds — not
 * on the quote-check or tubular features being novel.
 *
 * Scroll treatment: Reveal stepped entrances + one pinned panel
 * (the assumptions card stays pinned beside the steps on desktop
 * while the steps scroll past). No scroll-linked animation: the
 * pin is plain CSS `position: sticky`, and all motion is
 * transform/opacity only under the shared motion budget.
 */
import { DC_ONLY_MESSAGE, SURGE_MODEL_LIMIT } from '../engine/sizing';
import Reveal from './Reveal';

const STEPS: { title: string; body: string }[] = [
  {
    title: '1. Your load, hour by hour',
    body: 'You pick your appliances, how many of each, and how long each runs. The planner adds up the energy (kWh a day), the running peak (W) and the start-up surge (W) — a motor starting draws several times its running watts for a second.',
  },
  {
    title: '2. Panels sized on the worst month',
    body: 'Panels are sized on the lowest sun month for your state, not the yearly average, so the system still covers the load in the cloudiest month. An inverter air conditioner is counted at about 55% of its rated watts on average over the hours it runs, because the compressor throttles once the room is cool; a non-inverter unit is counted at about 80%.',
  },
  {
    title: '3. Battery sized on the night',
    body: 'The battery must hold the night\'s energy — and only the usable part counts. A lithium battery gives about 80% of its nameplate as usable energy; a tubular battery gives about 50% and is refreshed at year 4, lithium at year 9.',
  },
  {
    title: '4. Inverter sized on peak + surge',
    body: 'The inverter must carry the running peak plus the largest single motor start-up. The usable continuous output is four-fifths of the inverter\'s nameplate rating.',
  },
  {
    title: '5. Protection, install, delivery, VAT',
    body: 'Every build is itemised: protection and cabling lines, tiered installation labour (₦200,000 up to 3.5 kVA, ₦300,000 for 3.5–7.5 kVA, ₦400,000 above 7.5 kVA), delivery and 7.5% VAT on the parts. The 7.5 kVA boundary is a chosen cut point, not an observed one — an installer may charge differently for a system near it, so treat the labour line as an estimate and confirm it in the written quote. Nothing is a lump sum you cannot see into.',
  },
  {
    title: '6. The verdict, then the money',
    body: 'The smallest named system that fits the load, energy, peak and surge is the verdict; the right-sized builds fill the gaps between the fixed tiers. The Money tab then compares the installed cost with the grid bill over 10 years, with the battery replacement in the year it falls due.',
  },
];

export default function HowItWorks() {
  return (
    <div className="space-y-8">
      <Reveal>
        <div>
          <h2 className="text-lg font-semibold">How it works</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            No black box: every number on the Planner tab comes from the steps below, and every
            assumption is written down next to the step that uses it.
          </p>
        </div>
      </Reveal>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="space-y-4">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} stagger={i % 6}>
              <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
                <h3 className="font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{s.body}</p>
              </section>
            </Reveal>
          ))}

          <Reveal>
            <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
              <h3 className="font-semibold">The surge model&apos;s known limit</h3>
              <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{SURGE_MODEL_LIMIT}</p>
              <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
                The model is not redesigned here — the fix (sizing surge on the two largest
                non-inverter air conditioners restarting together) is a decision for the user, and
                it would re-size multi-AC homes upward. Until then the limit is stated, not hidden.
              </p>
            </section>
          </Reveal>

          <Reveal>
            <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
              <h3 className="font-semibold">A load that needs no inverter at all</h3>
              <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
                A DC solar pump on its own: {DC_ONLY_MESSAGE}. The build is panels plus a
                controller plus installation — the Money tab shows no inverter line for it, because
                there is no inverter in the build.
              </p>
            </section>
          </Reveal>

          <Reveal>
            <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
              <h3 className="font-semibold">What makes this planner different</h3>
              <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
                The differentiation rests on depth: itemised protection and cabling, the
                sequential schedule builder, the live dashboard, and the real builds from Nigerian
                owners — not on the quote-check or the tubular-battery comparison being novel.
                Other Nigerian tools already ship a quote-check and a lithium-versus-tubular
                comparison; this planner&apos;s edge is that every number behind them is shown,
                item by item.
              </p>
            </section>
          </Reveal>
        </div>

        <aside className="lg:sticky lg:top-4">
          <Reveal variant="fade">
            <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
              <h3 className="font-semibold">Assumptions at a glance</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-stone-600 dark:text-stone-400">
                <li>· Sun: worst month for the state, not the yearly average.</li>
                <li>· Inverter AC duty factor: 55% of rated watts over the hours it runs.</li>
                <li>· Non-inverter AC duty factor: 80%.</li>
                <li>· Lithium usable energy: 80% of nameplate; tubular: 50%.</li>
                <li>· Inverter continuous output: 80% of nameplate.</li>
                <li>· Install labour: ₦200,000 (up to 3.5 kVA) / ₦300,000 (3.5–7.5 kVA) / ₦400,000 (over 7.5 kVA). The 3.5–7.5 kVA band is chosen, not observed — a 4.2 kVA build is charged ₦300,000, ₦90,000 above its one observed ₦210,000 figure.</li>
                <li>· VAT: 7.5% on parts. Delivery is a separate line.</li>
                <li>· Price basis: branded retail by default; installer average is the toggleable alternative. The two bases are never mixed in one total.</li>
                <li>· Tariffs rise 10% a year in the 10-year comparison; panels lose 0.5% of output a year.</li>
                <li>· Battery replacement: lithium year 9, tubular year 4.</li>
              </ul>
            </section>
          </Reveal>
        </aside>
      </div>
    </div>
  );
}

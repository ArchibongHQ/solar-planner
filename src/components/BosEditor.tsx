import { bosTotalFor, recommendBosMode, type BosChoice, type BosInput, type BosMode } from '../engine/bos';
import { naira, naira100 } from '../lib/format';
import HelpButton from './HelpButton';

interface Props {
  input: BosInput;
  prices: Record<string, number>;
  choice: BosChoice;
  onChange: (c: BosChoice) => void;
}

/**
 * Protection, cabling and earthing, in two modes: individual
 * components (each part its own line, sized from the build) or one
 * pre-made protection box. The choice is owned by the parent, so the
 * build total, the parts list and the downloadable report all follow
 * it. Prices are Fouani / CDCare / Jumia / Konga / Jiji, checked
 * 4 Dec 2026.
 */
export default function BosEditor({ input, prices, choice, onChange }: Props) {
  if (input.kind !== 'built' || input.panels <= 0) return null;

  const summary = bosTotalFor(choice.mode, input, prices, choice.selection);
  const rec = recommendBosMode(input, prices);
  const setMode = (mode: BosMode) => onChange({ mode, selection: choice.selection });
  const toggleLine = (id: string) => {
    // Excluded lines are marked null; re-including one removes the
    // entry (absent means included, same as bosCost treats it).
    const selection = { ...choice.selection };
    if (selection[id] === null) delete selection[id];
    else selection[id] = null;
    onChange({ mode: choice.mode, selection });
  };
  const setOption = (id: string, optionId: string) =>
    onChange({ mode: choice.mode, selection: { ...choice.selection, [id]: { optionId } } });

  return (
    <section aria-label="Protection, cabling and earthing">
      <h3 className="mb-1 flex items-center gap-2 font-semibold">
        Protection, cabling &amp; earthing
        <HelpButton helpId="comp:bos" label="Protection, cabling and earthing" />
      </h3>
      <p className="mb-2 rounded-lg bg-accent/10 px-3 py-2 text-sm dark:bg-accent/10">
        <strong>Recommended for this build: {rec.mode === 'premade' ? 'Pre-made box' : 'Individual components'}.</strong>{' '}
        {rec.reason}
      </p>

      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Protection setup">
        {(
          [
            { id: 'individual', label: 'Individual components' },
            { id: 'premade', label: 'Pre-made box' },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            aria-pressed={choice.mode === m.id}
            className={`min-h-11 rounded-full border px-2.5 py-1 text-xs font-semibold sm:min-h-10 ${
              choice.mode === m.id
                ? 'border-accent bg-accent text-on-accent'
                : 'border-stone-300 hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800'
            }`}
          >
            {m.label}
            {rec.mode === m.id ? ' · Recommended' : ''}
          </button>
        ))}
      </div>

      {choice.mode === 'premade' && summary.premade ? (
        <div className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
          <p className="font-semibold">{summary.premade.name}</p>
          {summary.premade.options.length > 1 && (
            <select
              value={
                choice.selection['premade-box']?.optionId ?? summary.premade.defaultOptionId
              }
              onChange={(e) => setOption('premade-box', e.target.value)}
              aria-label="Pre-made protection box"
              className="mt-2 w-full rounded-md border border-stone-300 bg-white px-2 py-1 text-xs dark:border-stone-700 dark:bg-stone-900"
            >
              {summary.premade.options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                  {o.cost == null ? ' — not priced' : ` — ${naira100(o.cost)}`}
                </option>
              ))}
            </select>
          )}
          <p className="mt-1 text-sm font-medium">What is inside it</p>
          <ul className="mt-1 space-y-0.5 text-sm text-stone-700 dark:text-stone-300">
            {summary.premade.contents.map((c) => (
              <li key={c.component}>
                · {c.component} — <span className="font-mono text-xs">{c.spec}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 font-mono text-sm">
            {summary.cost === 0 && summary.unpricedCount > 0
              ? 'Price pending — no pre-made protection box is listed. Ask your installer.'
              : naira100(summary.cost)}
          </p>
          {summary.premade.options.find(
            (o) => o.id === (choice.selection['premade-box']?.optionId ?? summary.premade?.defaultOptionId),
          )?.note && (
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              {
                summary.premade.options.find(
                  (o) => o.id === (choice.selection['premade-box']?.optionId ?? summary.premade?.defaultOptionId),
                )?.note
              }
            </p>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {summary.lines.map((line) => {
            const excluded = choice.selection[line.id] === null;
            const selectedId =
              choice.selection[line.id]?.optionId ?? line.defaultOptionId;
            const option =
              line.options.find((o) => o.id === selectedId) ?? line.options[0];
            return (
              <li
                key={line.id}
                className={`rounded-xl border p-3 text-sm ${
                  excluded
                    ? 'border-stone-200 bg-stone-50 opacity-60 dark:border-stone-800 dark:bg-stone-900'
                    : 'border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <label className="flex items-start gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={!excluded}
                      onChange={() => toggleLine(line.id)}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="inline-flex items-center gap-1.5">
                        {line.name}
                        <HelpButton helpId={line.helpId} label={line.name} />
                      </span>
                      <span className="block text-xs font-normal text-stone-500 dark:text-stone-400">
                        {line.spec} · {line.qty} {line.unit}
                      </span>
                    </span>
                  </label>
                  <span className="font-mono whitespace-nowrap">
                    {excluded
                      ? 'Excluded'
                      : option.cost == null
                        ? 'Not priced'
                        : naira100(option.cost)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{line.rationale}</p>
                {!excluded && line.options.length > 1 && (
                  <select
                    value={option.id}
                    onChange={(e) => setOption(line.id, e.target.value)}
                    aria-label={`Part for ${line.name}`}
                    className="mt-2 w-full rounded-md border border-stone-300 bg-white px-2 py-1 text-xs dark:border-stone-700 dark:bg-stone-900"
                  >
                    {line.options.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                        {o.cost == null ? ' — not priced' : ` — ${naira100(o.cost)}`}
                      </option>
                    ))}
                  </select>
                )}
                {!excluded && option.note && (
                  <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{option.note}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-2 text-sm">
        <strong>Protection total: {naira(summary.cost)}</strong>
        {summary.unpricedCount > 0 && (
          <span className="text-stone-500 dark:text-stone-400">
            {' '}
            · {summary.unpricedCount} line{summary.unpricedCount === 1 ? '' : 's'}{' '}
            {summary.unpricedCount === 1 ? 'has' : 'have'} no stocked price and{' '}
            {summary.unpricedCount === 1 ? 'is' : 'are'} not in this total — ask your
            installer.
          </span>
        )}
      </p>
      <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
        Protection prices are Fouani / CDCare / Jumia / Konga / Jiji, checked 4 Dec
        2026. Branded Tomzn / Joyeelec / Feeo / Schneider at ₦13,000–27,000 is the
        safe band — ultra-cheap “DC” breakers (₦5,000–11,055) are a relabel risk
        and are never the recommended price.
      </p>
    </section>
  );
}

import { useState } from 'react';
import type { SystemSpec } from '../engine/sizing';
import { lineKwh } from '../engine/sizing';
import {
  APPLIANCES,
  type CustomAppliance,
  type PlannerState,
} from '../lib/planner';
import {
  DEFAULT_WHEN,
  RUN_ALONE,
  SCHEDULABLE_GROUPS,
  WHEN_LABELS,
  WHEN_REASON,
  whenOptionsFor,
  type WhenChoice,
} from '../engine/schedule';
import { fmt } from '../lib/format';
import HelpButton from './HelpButton';

interface Props {
  state: PlannerState;
  systems: SystemSpec[];
  onToggle: (id: string) => void;
  onQty: (id: string, delta: number) => void;
  onHours: (id: string, delta: number) => void;
  onWhen: (id: string, when: WhenChoice) => void;
  onRemoveCustom: (id: string) => void;
  onToggleCustom: (id: string) => void;
  onQtyCustom: (id: string, delta: number) => void;
  onHoursCustom: (id: string, delta: number) => void;
  onAddCustom: (c: Omit<CustomAppliance, 'id' | 'on'>) => void;
}

function Stepper({
  label,
  value,
  unit,
  onDown,
  onUp,
  downDisabled,
}: {
  label: string;
  value: string;
  unit: string;
  onDown: () => void;
  onUp: () => void;
  downDisabled?: boolean;
}) {
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span className="text-[11px] font-medium tracking-wide text-stone-500 uppercase dark:text-stone-400">
        {label}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`Less ${label}`}
          onClick={onDown}
          disabled={downDisabled}
          className="flex h-11 w-11 items-center justify-center rounded-md border border-stone-300 text-base leading-none hover:bg-stone-100 disabled:opacity-30 sm:h-10 sm:w-10 dark:border-stone-700 dark:hover:bg-stone-800"
        >
          −
        </button>
        <output className="w-12 text-center font-mono text-sm font-semibold">
          {value}
          <span className="text-xs font-normal text-stone-500 dark:text-stone-400"> {unit}</span>
        </output>
        <button
          type="button"
          aria-label={`More ${label}`}
          onClick={onUp}
          className="flex h-11 w-11 items-center justify-center rounded-md border border-stone-300 text-base leading-none hover:bg-stone-100 sm:h-10 sm:w-10 dark:border-stone-700 dark:hover:bg-stone-800"
        >
          +
        </button>
      </div>
    </div>
  );
}

export default function AppliancePicker(props: Props) {
  const { state, systems } = props;
  const [name, setName] = useState('');
  const [watts, setWatts] = useState('');
  const [hours, setHours] = useState('2');
  const [motor, setMotor] = useState(false);
  const [formError, setFormError] = useState('');

  const groups = [...new Set(APPLIANCES.map((a) => a.group))];
  const selectedCount = APPLIANCES.filter((a) => state.sel[a.id]?.on).length;
  const customOn = state.custom.filter((c) => c.on).length;

  const addCustom = () => {
    const w = parseInt(watts, 10);
    const h = parseFloat(hours);
    if (!name.trim()) return setFormError('Give the appliance a name.');
    if (!w || w <= 0) return setFormError('Watts must be a number above 0.');
    if (Number.isNaN(h) || h < 0 || h > 24) return setFormError('Hours must be between 0 and 24.');
    setFormError('');
    props.onAddCustom({ name: name.trim(), watts: w, qty: 1, hours: h, motor });
    setName('');
    setWatts('');
    setHours('2');
    setMotor(false);
  };

  return (
    <section aria-label="Appliances" className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">What do you want to power?</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          {selectedCount + customOn} selected. Tap an appliance to switch it on or off,
          then set how many and how long they run.
        </p>
      </div>

      {groups.map((group) => (
        <div key={group}>
          <h3 className="mb-2 text-sm font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">
            {group}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {APPLIANCES.filter((a) => a.group === group).map((a) => {
              const s = state.sel[a.id];
              const on = !!s?.on;
              const kwh = on
                ? lineKwh({
                    id: a.id,
                    watts: a.watts,
                    qty: s.qty,
                    hoursPerDay: a.kwhPerDay != null ? null : s.hours,
                    kwhPerDay: a.kwhPerDay,
                    surgeWatts: a.surgeWatts,
                  })
                : 0;
              const minSystem = a.minTier > 0 ? systems[a.minTier] : null;
              return (
                <div
                  key={a.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    on
                      ? 'border-accent/50 bg-accent/10 dark:border-accent/50 dark:bg-accent/10'
                      : 'border-stone-200 bg-white hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-900 dark:hover:bg-stone-800'
                  }`}
                >
                  <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => props.onToggle(a.id)}
                    aria-pressed={on}
                    className="flex flex-1 items-start justify-between gap-2 text-left"
                  >
                    <span>
                      <span className="block font-semibold">{a.name}</span>
                      <span className="block text-sm text-stone-600 dark:text-stone-400">
                        {a.watts} W
                        {a.kwhPerDay != null
                          ? ` · about ${a.kwhPerDay} kWh a day`
                          : ` · ${fmt(kwh, 2)} kWh a day`}
                        {a.surgeWatts > 0 ? ` · starts at ${a.surgeWatts} W` : ''}
                      </span>
                    </span>
                    <span
                      aria-hidden
                      className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                        on ? 'bg-accent' : 'bg-stone-300 dark:bg-stone-700'
                      }`}
                    >
                      <span
                        className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${
                          on ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>
                  <span className="mt-0.5">
                    <HelpButton helpId={`appliance:${a.id}`} label={a.name} />
                  </span>
                </div>

                  {on && (
                    <div className="mt-3 flex flex-wrap gap-4 border-t border-stone-200 pt-3 dark:border-stone-800">
                      <Stepper
                        label="Qty"
                        value={String(s.qty)}
                        unit="×"
                        onDown={() => props.onQty(a.id, -1)}
                        onUp={() => props.onQty(a.id, 1)}
                        downDisabled={s.qty <= 1}
                      />
                      {a.kwhPerDay != null ? (
                        <div className="flex flex-col items-start gap-0.5">
                          <span className="text-[11px] font-medium tracking-wide text-stone-500 uppercase dark:text-stone-400">
                            Runs
                          </span>
                          <span className="pt-1 text-sm">All day</span>
                        </div>
                      ) : (
                        <Stepper
                          label="Hours / day"
                          value={String(s.hours ?? a.hours ?? 0)}
                          unit="h"
                          onDown={() => props.onHours(a.id, -1)}
                          onUp={() => props.onHours(a.id, 1)}
                          downDisabled={(s.hours ?? 0) <= 0.5}
                        />
                      )}
                    </div>
                  )}

                  {on && a.kwhPerDay == null && SCHEDULABLE_GROUPS.includes(a.group) && (
                    <div className="mt-3 border-t border-stone-200 pt-3 dark:border-stone-800">
                      <label className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-[11px] font-medium tracking-wide text-stone-500 uppercase dark:text-stone-400">
                          When
                        </span>
                        <select
                          value={state.whenMap[a.id] ?? DEFAULT_WHEN[a.id] ?? 'anytime'}
                          onChange={(e) => props.onWhen(a.id, e.target.value as WhenChoice)}
                          aria-label={`When the ${a.name} runs`}
                          className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                        >
                          {whenOptionsFor(a.id).map((w) => (
                            <option key={w} value={w}>
                              {WHEN_LABELS[w]}
                            </option>
                          ))}
                        </select>
                        <HelpButton
                          helpId={`comp:when-${state.whenMap[a.id] ?? DEFAULT_WHEN[a.id] ?? 'anytime'}`}
                          label={`When the ${a.name} runs`}
                        />
                      </label>
                      {WHEN_REASON[a.id] && (
                        <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                          Recommended: {WHEN_REASON[a.id]}
                        </p>
                      )}
                      {RUN_ALONE[a.id] && (
                        <p className="mt-1 flex items-start gap-1 text-xs font-medium text-accent-ink dark:text-accent">
                          {RUN_ALONE[a.id]}
                          <HelpButton helpId="comp:run-alone" label="Run alone" />
                        </p>
                      )}
                    </div>
                  )}

                  {minSystem && (
                    <p className="mt-2 text-xs font-medium text-accent-ink dark:text-accent">
                      Needs {minSystem.name} or bigger
                    </p>
                  )}
                  {a.note && (
                    <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{a.note}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {/* Custom appliances */}
      <div>
        <h3 className="mb-2 text-sm font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">
          Your own
        </h3>
        {state.custom.length > 0 && (
          <div className="mb-3 grid gap-3 sm:grid-cols-2">
            {state.custom.map((c) => (
              <div
                key={c.id}
                className={`rounded-xl border p-3 transition-colors ${
                  c.on
                    ? 'border-accent/50 bg-accent/10 dark:border-accent/50 dark:bg-accent/10'
                    : 'border-stone-200 bg-white hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-900 dark:hover:bg-stone-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => props.onToggleCustom(c.id)}
                    aria-pressed={c.on}
                    className="text-left"
                  >
                    <span className="block font-semibold">{c.name}</span>
                    <span className="block text-sm text-stone-600 dark:text-stone-400">
                      {c.watts} W{c.motor ? ` · motor, starts at ${c.watts * 3} W` : ''}
                    </span>
                  </button>
                  <span className="flex items-center gap-1">
                    <HelpButton helpId="comp:custom" label={c.name} />
                    <button
                      type="button"
                      onClick={() => props.onRemoveCustom(c.id)}
                      aria-label={`Remove ${c.name}`}
                      className="min-h-11 rounded-md px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 sm:min-h-10 dark:hover:bg-red-950"
                    >
                      Remove
                    </button>
                  </span>
                </div>
                {c.on && (
                  <div className="mt-3 flex flex-wrap gap-4 border-t border-stone-200 pt-3 dark:border-stone-800">
                    <Stepper
                      label="Qty"
                      value={String(c.qty)}
                      unit="×"
                      onDown={() => props.onQtyCustom(c.id, -1)}
                      onUp={() => props.onQtyCustom(c.id, 1)}
                      downDisabled={c.qty <= 1}
                    />
                    <Stepper
                      label="Hours / day"
                      value={String(c.hours)}
                      unit="h"
                      onDown={() => props.onHoursCustom(c.id, -1)}
                      onUp={() => props.onHoursCustom(c.id, 1)}
                      downDisabled={c.hours <= 0.5}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl border border-dashed border-stone-300 p-3 dark:border-stone-700">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            Add your own appliance
            <HelpButton helpId="comp:custom" label="Your own appliance" />
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-500 dark:text-stone-400">
              Name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Borehole pump"
                className="w-44 rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-500 dark:text-stone-400">
              Watts
              <input
                value={watts}
                onChange={(e) => setWatts(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="1100"
                inputMode="numeric"
                className="w-24 rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-500 dark:text-stone-400">
              Hours / day
              <input
                value={hours}
                onChange={(e) => setHours(e.target.value.replace(/[^0-9.]/g, ''))}
                placeholder="2"
                inputMode="decimal"
                className="w-20 rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
              />
            </label>
            <label className="flex items-center gap-1.5 pb-2 text-sm">
              <input
                type="checkbox"
                checked={motor}
                onChange={(e) => setMotor(e.target.checked)}
                className="h-4 w-4 accent-accent-ink dark:accent-accent"
              />
              Has a motor
            </label>
            <button
              type="button"
              onClick={addCustom}
              className="min-h-11 rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover sm:min-h-10"
            >
              Add
            </button>
          </div>
          <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
            A motor's start-up surge is counted at 3× its running watts. Check the
            rating plate on the appliance — the watts are usually printed there.
          </p>
          {formError && <p className="mt-1 text-xs font-medium text-red-600">{formError}</p>}
        </div>
      </div>
    </section>
  );
}

/**
 * The sequential day schedule builder: ordered steps, one appliance
 * (or a compatible pair) per step, each with a time window. Steps run
 * one after another; each switches off before the next starts. The
 * day hands over between dayparts — AC in peak sun, then the standing
 * fan for evening and night.
 *
 * the user's example is the recommended preset (iron → pump → washing →
 * induction burner + blender → AC 8 h in peak sun → standing fan
 * evening through night), editable: add, remove, reorder steps and
 * change durations. Durations are the picker's hours — one source of
 * truth, so a change here moves the picker too.
 */

import { useState } from 'react';
import { calcLoad, type ApplianceSelection } from '../engine/sizing';
import {
  allowedWindowsFor,
  canPair,
  scheduleHours,
  scheduleNightKwh,
  sequentialPeakW,
  stepHours,
  stepWatts,
  WINDOW_LABELS,
  type Schedule,
  type ScheduleStep,
  type ScheduleWindow,
} from '../engine/schedule';
import { APPLIANCES, type PlannerState } from '../lib/planner';
import { fmt } from '../lib/format';
import HelpButton from './HelpButton';

interface Props {
  state: PlannerState;
  selections: ApplianceSelection[];
  nightShare: number;
  onScheduleChange: (schedule: Schedule) => void;
  onApplyPreset: () => void;
  onHours: (id: string, delta: number) => void;
}

function nameOf(id: string): string {
  return APPLIANCES.find((a) => a.id === id)?.name ?? id;
}

function wattsOf(id: string, selections: ApplianceSelection[]): number {
  const a = selections.find((s) => s.id === id);
  return a ? a.watts * a.qty : 0;
}

export default function ScheduleBuilder(props: Props) {
  const { state, selections, nightShare } = props;
  const schedule = state.schedule;
  const [addFirst, setAddFirst] = useState('');
  const [addSecond, setAddSecond] = useState('');
  const [addWindow, setAddWindow] = useState<ScheduleWindow>('solar');

  const scheduled = new Set(schedule.steps.flatMap((s) => s.items));
  const onItems = selections.filter((a) => a.qty > 0 && a.hoursPerDay != null);
  const unscheduled = onItems.filter((a) => !scheduled.has(a.id));
  const pairCandidates = addFirst
    ? unscheduled.filter(
        (a) =>
          a.id !== addFirst &&
          canPair(addFirst, a.id) &&
          // The pair must share at least one window both items may run in.
          allowedWindowsFor(addFirst).some((w) =>
            allowedWindowsFor(a.id).includes(w),
          ),
      )
    : [];

  /** Windows every one of the given items may run in (intersection). */
  const allowedForItems = (items: string[]): ScheduleWindow[] =>
    (['solar', 'evening', 'night'] as ScheduleWindow[]).filter((w) =>
      items.every((id) => allowedWindowsFor(id).includes(w)),
    );

  /** Windows the step's items may all run in. */
  const allowedForStep = (step: ScheduleStep): ScheduleWindow[] =>
    allowedForItems(step.items);

  /** Windows the item(s) being added may run in. */
  const addAllowed: ScheduleWindow[] = !addFirst
    ? (['solar', 'evening', 'night'] as ScheduleWindow[])
    : allowedForItems(addSecond ? [addFirst, addSecond] : [addFirst]);

  const load = calcLoad(selections);
  const seqPeak = sequentialPeakW(selections, schedule);
  const hours = scheduleHours(selections, schedule);
  const nightKwh = scheduleNightKwh(selections, schedule, state.whenMap, nightShare);
  const simultaneousNight = load.dailyKwh * nightShare;

  const setSteps = (steps: ScheduleStep[]) => {
    props.onScheduleChange({ enabled: schedule.enabled, steps });
  };

  const move = (index: number, delta: number) => {
    const steps = [...schedule.steps];
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    [steps[index], steps[target]] = [steps[target], steps[index]];
    setSteps(steps.map((s, i) => ({ ...s, id: `step-${i + 1}` })));
  };

  const remove = (index: number) => {
    setSteps(schedule.steps.filter((_, i) => i !== index).map((s, i) => ({ ...s, id: `step-${i + 1}` })));
  };

  const setWindow = (index: number, window: ScheduleWindow) => {
    const step = schedule.steps[index];
    // A window the step's items may not run in (an AC at night, a
    // solar-only item at night) is refused, not stored.
    if (!step || !allowedForStep(step).includes(window)) return;
    setSteps(schedule.steps.map((s, i) => (i === index ? { ...s, window } : s)));
  };

  const add = () => {
    if (!addFirst || addAllowed.length === 0) return;
    const items = addSecond ? [addFirst, addSecond] : [addFirst];
    const window = addAllowed.includes(addWindow) ? addWindow : addAllowed[0];
    setSteps([
      ...schedule.steps,
      { id: `step-${schedule.steps.length + 1}`, items, window },
    ]);
    setAddFirst('');
    setAddSecond('');
  };

  return (
    <section aria-label="Run one after the other" className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-lg font-semibold">
            Run one after the other
            <HelpButton helpId="comp:schedule" label="Run one after the other" />
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Heavy items scheduled one at a time, instead of all at once. Each step
            switches off before the next starts — so the system only has to carry
            the biggest step, not the whole list.
          </p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={schedule.enabled}
            onChange={(e) =>
              props.onScheduleChange({ enabled: e.target.checked, steps: schedule.steps })
            }
            className="h-5 w-5 accent-accent-ink dark:accent-accent"
          />
          On
        </label>
      </div>

      {!schedule.enabled && (
        <p className="text-sm text-stone-500 dark:text-stone-400">
          Off — every heavy item is counted as running at the same time. Switch it
          on to schedule them, or use the recommended sequence below.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={props.onApplyPreset}
          className="min-h-11 rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover sm:min-h-10"
        >
          Use the recommended sequence
        </button>
        <span className="self-center text-xs text-stone-500 dark:text-stone-400">
          Iron → pump → washing → induction + blender → AC 8 h in peak sun → standing
          fan evening through night. Switches on anything missing.
        </span>
      </div>

      {schedule.steps.length > 0 && (
        <ol className="space-y-2">
          {schedule.steps.map((step, i) => (
            <li
              key={step.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 p-2.5 dark:border-stone-800"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-sm font-semibold text-accent-ink dark:bg-accent/15 dark:text-accent">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {step.items.map((id) => `${nameOf(id)} (${fmt(wattsOf(id, selections))} W)`).join(' + ')}
                </span>
                <span className="block text-xs text-stone-500 dark:text-stone-400">
                  {fmt(stepWatts(step, selections))} W running · {fmt(stepHours(step, selections), 1)} h
                  · {fmt(
                      step.items.reduce((s, id) => {
                        const a = selections.find((x) => x.id === id);
                        return s + (a ? (a.watts * a.qty * (a.hoursPerDay ?? 0)) / 1000 : 0);
                      }, 0),
                      2,
                    )}{' '}
                  kWh
                </span>
              </span>
              <label className="flex items-center gap-1 text-xs">
                <span className="text-stone-500 dark:text-stone-400">Window</span>
                <select
                  value={step.window}
                  onChange={(e) => setWindow(i, e.target.value as ScheduleWindow)}
                  aria-label={`Time window for step ${i + 1}`}
                  className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                >
                  {allowedForStep(step).map((w) => (
                    <option key={w} value={w}>
                      {WINDOW_LABELS[w]}
                    </option>
                  ))}
                </select>
              </label>
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={`Move step ${i + 1} up`}
                  className="min-h-11 min-w-11 rounded-md border border-stone-300 px-2 py-1 text-sm hover:bg-stone-100 disabled:opacity-30 dark:border-stone-700 dark:hover:bg-stone-800"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === schedule.steps.length - 1}
                  aria-label={`Move step ${i + 1} down`}
                  className="min-h-11 min-w-11 rounded-md border border-stone-300 px-2 py-1 text-sm hover:bg-stone-100 disabled:opacity-30 dark:border-stone-700 dark:hover:bg-stone-800"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  aria-label={`Remove step ${i + 1}`}
                  className="min-h-11 rounded-md px-2.5 py-1 text-sm font-medium text-red-600 hover:bg-red-50 sm:min-h-10 dark:hover:bg-red-950"
                >
                  Remove
                </button>
              </span>
              <span className="flex w-full flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                Duration (same hours as in the picker):
                {step.items.map((id) => {
                  const a = selections.find((x) => x.id === id);
                  const hoursNow = a?.hoursPerDay ?? 0;
                  return (
                    <span key={id} className="flex items-center gap-1">
                      <span className="font-medium text-stone-700 dark:text-stone-300">{nameOf(id)}</span>
                      <button
                        type="button"
                        aria-label={`One hour less for ${nameOf(id)}`}
                        onClick={() => props.onHours(id, -1)}
                        disabled={hoursNow <= 0.5}
                        className="flex h-11 w-11 items-center justify-center rounded border border-stone-300 hover:bg-stone-100 disabled:opacity-30 sm:h-10 sm:w-10 dark:border-stone-700 dark:hover:bg-stone-800"
                      >
                        −
                      </button>
                      <span className="font-mono font-semibold">{fmt(hoursNow, 1)} h</span>
                      <button
                        type="button"
                        aria-label={`One hour more for ${nameOf(id)}`}
                        onClick={() => props.onHours(id, 1)}
                        className="flex h-11 w-11 items-center justify-center rounded border border-stone-300 hover:bg-stone-100 sm:h-10 sm:w-10 dark:border-stone-700 dark:hover:bg-stone-800"
                      >
                        +
                      </button>
                    </span>
                  );
                })}
              </span>
            </li>
          ))}
        </ol>
      )}

      {schedule.enabled && unscheduled.length > 0 && (
        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-stone-300 p-3 dark:border-stone-700">
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-500 dark:text-stone-400">
            Add a step
            <select
              value={addFirst}
              onChange={(e) => {
                setAddFirst(e.target.value);
                setAddSecond('');
              }}
              className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
            >
              <option value="">Choose an appliance…</option>
              {unscheduled.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({fmt(a.watts * a.qty)} W)
                </option>
              ))}
            </select>
          </label>
          {addFirst && pairCandidates.length > 0 && (
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-500 dark:text-stone-400">
              Run together with (optional)
              <select
                value={addSecond}
                onChange={(e) => setAddSecond(e.target.value)}
                className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
              >
                <option value="">Alone</option>
                {pairCandidates.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({fmt(a.watts * a.qty)} W)
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-500 dark:text-stone-400">
            Window
            <select
              value={addAllowed.includes(addWindow) ? addWindow : (addAllowed[0] ?? 'solar')}
              onChange={(e) => setAddWindow(e.target.value as ScheduleWindow)}
              className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
            >
              {addAllowed.map((w) => (
                <option key={w} value={w}>
                  {WINDOW_LABELS[w]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={add}
            disabled={!addFirst || addAllowed.length === 0}
            className="min-h-11 rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-40"
          >
            Add step
          </button>
        </div>
      )}

      {schedule.enabled && schedule.steps.length > 0 && (
        <div className="rounded-lg bg-accent/10 p-3 text-sm dark:bg-accent/10">
          <p className="font-semibold">
            Peak with the schedule: {fmt(seqPeak)} W (was {fmt(load.peakW)} W running
            everything at once)
          </p>
          <p>
            Time to run them all: {fmt(hours, 1)} h, one after the other. Energy is
            unchanged — {fmt(load.dailyKwh, 2)} kWh a day — unless you shorten a duration.
          </p>
          <p>
            Night energy: {fmt(nightKwh, 2)} kWh (was {fmt(simultaneousNight, 2)} kWh) —
            the battery needed for the night is {fmt(nightKwh / 0.8, 2)} kWh (was{' '}
            {fmt(simultaneousNight / 0.8, 2)} kWh). Only the night-window steps draw
            from the battery; the solar-hours steps are paid for by the sun.
          </p>
        </div>
      )}
    </section>
  );
}

import { describe, expect, it } from 'vitest';
import {
  batteryClassForSelection,
  installerBatteryParts,
  installerInverterPick,
  installerPanelPick,
  panelModelByWatts,
  pickBattery,
  pickInverter,
  pickPanels,
} from './brands';

describe('pickInverter — brand-parameterized (E2)', () => {
  it('defaults to the recommended brand (Deye) when no selection is given', () => {
    const pick = pickInverter(0.83)!;
    expect(pick.priceId).toBe('deye-6k');
    expect(pick.kw).toBe(6);
    expect(pick.qty).toBe(1);
    expect(pick.cost).toBe(520800);
  });

  it('picks the selected brand', () => {
    expect(pickInverter(0.83, { inverter: 'growatt' })?.priceId).toBe('growatt-6k');
    expect(pickInverter(5, { inverter: 'sako' })?.priceId).toBe('sako-6k2');
    expect(pickInverter(0.83, { inverter: 'hisense' })?.priceId).toBe('hisense-6k');
  });

  it('returns null for an unpriced brand — never a naira-zero pick', () => {
    expect(pickInverter(0.83, { inverter: 'victron' })).toBeNull();
    expect(pickInverter(0.83, { inverter: 'felicity' })).toBeNull();
    expect(pickInverter(0.83, { inverter: 'no-such-brand' })).toBeNull();
  });

  it('never picks the 24 V SRNE for a 48 V build', () => {
    expect(pickInverter(0.83, { inverter: 'srne' })).toBeNull();
  });

  it('parallels the largest unit above a single unit', () => {
    const pick = pickInverter(13, { inverter: 'deye' })!;
    expect(pick.priceId).toBe('deye-8k');
    expect(pick.qty).toBe(2);
    expect(pick.cost).toBe(2 * 1392717);
  });
});

describe('pickBattery — brand-parameterized (E2/E3)', () => {
  it('defaults to the recommended brand (Pylontech)', () => {
    const parts = pickBattery(4.11);
    expect(parts).toHaveLength(1);
    expect(parts[0].priceId).toBe('pylontech-uf5000');
    expect(parts[0].qty).toBe(1);
    expect(parts[0].kwh).toBe(5.12);
  });

  it('picks the cheapest mix of a two-model brand', () => {
    // Felicity, need 8.3 kWh: 1x 10 kWh (₦2,417,241) beats 2x 5.12 kWh (₦2,456,180).
    const parts = pickBattery(8.3, { battery: 'felicity' });
    expect(parts).toHaveLength(1);
    expect(parts[0].priceId).toBe('felicity-10k');
  });

  it('prices tubular per kWh at the installer rate', () => {
    const parts = pickBattery(7.6, { battery: 'tubular' });
    expect(parts).toHaveLength(1);
    expect(parts[0].priceId).toBe('tubular-installer-avg');
    expect(parts[0].qty).toBe(7.6);
    expect(parts[0].cost).toBe(7.6 * 80000);
  });

  it('returns [] for an unpriced brand', () => {
    expect(pickBattery(4.11, { battery: 'dyness' })).toEqual([]);
    expect(pickBattery(4.11, { battery: 'no-such-brand' })).toEqual([]);
  });

  it('derives the battery class from the selection', () => {
    expect(batteryClassForSelection({ battery: 'tubular' })).toBe('tubular');
    expect(batteryClassForSelection({ battery: 'pylontech' })).toBe('lithium');
    expect(batteryClassForSelection()).toBe('lithium');
  });
});

describe('pickPanels — count follows the selected panel watts (E2)', () => {
  it('defaults to Jinko 650 W', () => {
    const pick = pickPanels(2.5)!;
    expect(pick.priceId).toBe('jinko-650');
    expect(pick.watts).toBe(650);
    expect(pick.count).toBe(4);
  });

  it('a 615 W pick needs more panels than a 650 W pick for the same kWp', () => {
    expect(pickPanels(2.5, { panel: 'jinko-615' })?.count).toBe(5);
    expect(pickPanels(2.5, { panel: 'jinko-650' })?.count).toBe(4);
  });

  it('returns null for an unpriced panel brand', () => {
    expect(pickPanels(2.5, { panel: 'trina' })).toBeNull();
    expect(pickPanels(2.5, { panel: 'felicity' })).toBeNull();
  });

  it('finds a panel model by watts for the quote engine', () => {
    expect(panelModelByWatts(650)?.priceId).toBe('jinko-650');
    expect(panelModelByWatts(615)?.priceId).toBe('jinko-615');
    expect(panelModelByWatts(999)).toBeNull();
  });
});

describe('installer-average leg', () => {
  it('snaps the generic inverter to 6 / 8 kVA at ₦95,000/kVA', () => {
    const pick = installerInverterPick(0.83)!;
    expect(pick.priceId).toBe('hybrid-installer-avg');
    expect(pick.kw).toBe(6);
    expect(pick.cost).toBe(570000);
  });

  it('snaps the generic battery to 5.12 kWh packs at ₦130,000/kWh', () => {
    const parts = installerBatteryParts(5.12);
    expect(parts).toHaveLength(1);
    expect(parts[0].kwh).toBe(5.12);
    expect(parts[0].cost).toBe(665600);
  });

  it('uses the 615 W installer panel', () => {
    const pick = installerPanelPick(2.5)!;
    expect(pick.priceId).toBe('jinko-615');
    expect(pick.watts).toBe(615);
    expect(pick.count).toBe(5);
  });
});

import { describe, expect, it } from 'vitest';
import { medianBuildTotal } from './builds';

describe('medianBuildTotal (F6)', () => {
  it('takes the middle total of an odd count', () => {
    expect(medianBuildTotal([{ totalPaidNGN: 1_000_000 }, { totalPaidNGN: 2_200_000 }, { totalPaidNGN: 3_000_000 }])).toBe(
      2_200_000,
    );
  });

  it('averages the middle two of an even count', () => {
    expect(medianBuildTotal([{ totalPaidNGN: 1_000_000 }, { totalPaidNGN: 2_000_000 }])).toBe(1_500_000);
  });

  it('sorts before taking the median', () => {
    expect(
      medianBuildTotal([
        { totalPaidNGN: 3_000_000 },
        { totalPaidNGN: 1_000_000 },
        { totalPaidNGN: 2_200_000 },
      ]),
    ).toBe(2_200_000);
  });

  it('returns null for no builds', () => {
    expect(medianBuildTotal([])).toBeNull();
  });
});

import { applyLevelUps, cumulativeXpForLevel, levelFromExperience } from '../leveling';

describe('leveling', () => {
  it('starts at level 1 with 0 xp', () => {
    expect(cumulativeXpForLevel(1)).toBe(0);
    expect(levelFromExperience(0)).toBe(1);
  });

  it('derives level from cumulative xp', () => {
    expect(levelFromExperience(49)).toBe(1);
    expect(levelFromExperience(50)).toBe(2);
    expect(levelFromExperience(cumulativeXpForLevel(10))).toBe(10);
  });

  it('awards stat points for every level gained', () => {
    const { level, statPointsGained } = applyLevelUps(1, cumulativeXpForLevel(4));
    expect(level).toBe(4);
    expect(statPointsGained).toBe(9); // 3 points x 3 levels
  });
});

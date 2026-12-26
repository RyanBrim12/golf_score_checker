import { describe, expect, it } from 'vitest';
import {
  countGolfersWithScores,
  countMatchedGolfers,
  filterGolfers,
  getInitialScoreboardDate,
  sortGolfers,
  updateGolferByName,
} from '@/lib/scoreboardView';
import type { GolferScore } from '@/lib/types';

const golfers: GolferScore[] = [
  {
    clubCaddieName: 'Zed Smith',
    firstName: 'Zed',
    lastName: 'Smith',
    status: 'unmatched',
  },
  {
    clubCaddieName: 'Amy Jones',
    firstName: 'Amy',
    lastName: 'Jones',
    status: 'matched',
    matchedFirstName: 'Amelia',
    matchedLastName: 'Jones',
    score: 82,
  },
  {
    clubCaddieName: 'Ben Adams',
    firstName: 'Ben',
    lastName: 'Adams',
    status: 'no-score',
  },
  {
    clubCaddieName: 'Cal Adams',
    firstName: 'Cal',
    lastName: 'Adams',
    status: 'error',
  },
];

describe('getInitialScoreboardDate', () => {
  it('returns the previous calendar date without mutating the input', () => {
    const now = new Date('2026-03-01T12:00:00.000Z');
    expect(getInitialScoreboardDate(now)).toBe('2026-02-28');
    expect(now.toISOString()).toBe('2026-03-01T12:00:00.000Z');
  });

  it.each([
    ['2026-01-01T00:30:00.000Z', '2025-12-31'],
    ['2026-01-01T23:30:00.000Z', '2025-12-31'],
  ])('uses UTC calendar date at boundary %s', (input, expected) => {
    expect(getInitialScoreboardDate(new Date(input))).toBe(expected);
  });
});

describe('filterGolfers', () => {
  it('matches trimmed, case-insensitive original and GHIN-matched names', () => {
    expect(filterGolfers(golfers, '  zEd ')).toEqual([golfers[0]]);
    expect(filterGolfers(golfers, 'amelia')).toEqual([golfers[1]]);
    expect(filterGolfers(golfers, 'JONES')).toEqual([golfers[1]]);
  });

  it('returns all golfers for a blank search and does not mutate input', () => {
    expect(filterGolfers(golfers, '  ')).toBe(golfers);
    expect(filterGolfers(golfers, 'smith')).toEqual([golfers[0]]);
    expect(golfers[0].clubCaddieName).toBe('Zed Smith');
  });
});

describe('sortGolfers', () => {
  it('sorts by status priority and then by last and first name', () => {
    expect(sortGolfers(golfers).map((golfer) => golfer.clubCaddieName)).toEqual([
      'Ben Adams',
      'Amy Jones',
      'Cal Adams',
      'Zed Smith',
    ]);
  });

  it('returns a sorted copy without changing the source order', () => {
    const sorted = sortGolfers(golfers);
    expect(sorted).not.toBe(golfers);
    expect(golfers.map((golfer) => golfer.clubCaddieName)).toEqual([
      'Zed Smith',
      'Amy Jones',
      'Ben Adams',
      'Cal Adams',
    ]);
  });
});

describe('score counts and updates', () => {
  it('counts matched golfers and golfers with scores according to status', () => {
    expect(countMatchedGolfers(golfers)).toBe(3);
    expect(countGolfersWithScores(golfers)).toBe(1);
  });

  it('updates only exact Club Caddie name matches', () => {
    const updated = updateGolferByName(golfers, 'Amy Jones', (golfer) => ({
      ...golfer,
      score: 79,
    }));

    expect(updated?.[1].score).toBe(79);
    expect(updated?.[0]).toBe(golfers[0]);
  });

  it('preserves null state and returns a fresh array when no names match', () => {
    expect(updateGolferByName(null, 'Amy Jones', (golfer) => golfer)).toBeNull();
    const unchanged = updateGolferByName(golfers, 'Missing', (golfer) => golfer);
    expect(unchanged).not.toBe(golfers);
    expect(unchanged).toEqual(golfers);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createMatch: vi.fn(),
  getAllMatches: vi.fn(),
  getOne: vi.fn(),
  getScores: vi.fn(),
  search: vi.fn(),
}));

vi.mock('@spicygolf/ghin', () => ({
  GhinClient: vi.fn(function () {
    return {
      golfers: {
        getOne: mocks.getOne,
        getScores: mocks.getScores,
        search: mocks.search,
      },
    };
  }),
}));
vi.mock('@/lib/database', () => ({
  createMatch: mocks.createMatch,
  getAllMatches: mocks.getAllMatches,
}));

import {
  fetchGolferScores,
  fetchScoreByGhin,
  parseGhinGolferError,
  parseGhinScoreError,
} from '@/lib/ghin';
import type { ClubCaddieGolfer } from '@/lib/types';

const golfer: ClubCaddieGolfer = {
  clubCaddieName: 'Ada Lovelace',
  name: 'Ada Lovelace',
  firstName: 'Ada',
  lastName: 'Lovelace',
  timeSlot: '8:10 AM',
};

describe('GHIN response error parsing', () => {
  it('recovers valid response bodies from validation errors and ignores malformed data', () => {
    expect(
      parseGhinGolferError({
        code: 'VALIDATION_ERROR',
        response: JSON.stringify([{ first_name: 'Ada' }]),
      }),
    ).toEqual([{ first_name: 'Ada' }]);
    expect(
      parseGhinScoreError({
        code: 'VALIDATION_ERROR',
        response: JSON.stringify({ scores: [{ adjusted_gross_score: 81 }] }),
      }),
    ).toEqual({ scores: [{ adjusted_gross_score: 81 }] });
    expect(parseGhinGolferError({ code: 'OTHER', response: '[]' })).toEqual([]);
    expect(parseGhinScoreError({ code: 'VALIDATION_ERROR', response: '{bad' })).toBeUndefined();
  });
});

describe('GHIN score retrieval', () => {
  beforeEach(() => {
    mocks.createMatch.mockReset().mockResolvedValue('created');
    mocks.getAllMatches.mockReset().mockResolvedValue([]);
    mocks.getOne.mockReset();
    mocks.search.mockReset();
    mocks.getScores.mockReset();
  });

  it('reuses a stored GHIN match and formats a score with a normalized used flag', async () => {
    mocks.getAllMatches.mockResolvedValue([{ name: golfer.name, ghin: 1234 }]);
    mocks.getOne.mockResolvedValue({
      first_name: 'Ada',
      last_name: 'Lovelace',
      ghin: 1234,
      club_name: null,
    });
    mocks.getScores.mockResolvedValue({
      scores: [
        {
          adjusted_gross_score: 81,
          course_id: 'course-1',
          posted_at: new Date('2026-01-01T12:00:00Z'),
          score_type_display_full: '18-hole',
          used: 'true',
        },
      ],
    });

    await expect(
      fetchGolferScores(
        '2026-01-01',
        [golfer],
        'user',
        'pass',
        undefined,
        undefined,
        undefined,
        'course-1',
      ),
    ).resolves.toEqual([
      {
        clubCaddieName: 'Ada Lovelace',
        firstName: 'Ada',
        lastName: 'Lovelace',
        timeSlot: '8:10 AM',
        matchedFirstName: 'Ada',
        matchedLastName: 'Lovelace',
        ghinNumber: 1234,
        score: 81,
        used: true,
        postedAt: '2026-01-01T12:00:00.000Z',
        scoreType: '18-hole',
        status: 'matched',
      },
    ]);
    expect(mocks.search).not.toHaveBeenCalled();
    expect(mocks.createMatch).toHaveBeenCalledWith({ ghin: 1234, name: 'Ada Lovelace' });
  });

  it('returns unmatched/no-score states and rejects scores from a different course', async () => {
    mocks.search.mockResolvedValue([]);
    const unmatched = await fetchGolferScores('2026-01-01', [golfer], 'user', 'pass');
    expect(unmatched[0]).toMatchObject({ status: 'unmatched' });

    mocks.getAllMatches.mockResolvedValue([{ name: golfer.name, ghin: 1234 }]);
    mocks.getOne.mockResolvedValue({
      first_name: 'Ada',
      last_name: 'Lovelace',
      ghin: 1234,
      club_name: null,
    });
    mocks.getScores.mockResolvedValue({
      scores: [{ adjusted_gross_score: 81, course_id: 'other-course' }],
    });
    const noScore = await fetchGolferScores(
      '2026-01-01',
      [golfer],
      'user',
      'pass',
      undefined,
      undefined,
      undefined,
      'course-1',
    );
    expect(noScore[0]).toMatchObject({ status: 'no-score', ghinNumber: 1234 });
    expect(mocks.getScores).toHaveBeenCalled();
  });

  it('returns null for unavailable scores or missing adjusted gross score', async () => {
    mocks.getScores.mockResolvedValueOnce({
      scores: [{ adjusted_gross_score: 81, course_id: 'x' }],
    });
    await expect(fetchScoreByGhin(1234, '2026-01-01', 'user', 'pass', 'y')).resolves.toBeNull();

    mocks.getScores.mockResolvedValueOnce({ scores: [{ course_id: 'x' }] });
    await expect(fetchScoreByGhin(1234, '2026-01-01', 'user', 'pass', 'x')).resolves.toBeNull();
  });

  it('normalizes false-like used flags and numeric course IDs', async () => {
    for (const [used, expected] of [
      [false, false],
      ['false', false],
      [null, null],
    ] as const) {
      mocks.getScores.mockResolvedValueOnce({
        scores: [
          {
            adjusted_gross_score: 80,
            course_id: 123,
            used,
          },
        ],
      });
      await expect(
        fetchScoreByGhin(1234, '2026-01-01', 'user', 'pass', '123'),
      ).resolves.toMatchObject({
        score: 80,
        used: expected,
      });
    }
  });
});

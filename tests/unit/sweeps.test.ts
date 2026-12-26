import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createSweepsMatch: vi.fn(),
  getSweepsMatchByName: vi.fn(),
}));

vi.mock('@/lib/database', () => mocks);

import { applySweepsScores, serializeSweepsRound } from '@/lib/sweeps';
import type { GolferScore } from '@/lib/types';
import type { SweepsRound } from '@/lib/sweepsApi';

const golfer: GolferScore = {
  clubCaddieName: 'Ada Lovelace',
  firstName: 'Ada',
  lastName: 'Lovelace',
  status: 'matched',
  matchedFirstName: 'Ada',
  matchedLastName: 'Lovelace',
};

describe('applySweepsScores', () => {
  beforeEach(() => {
    mocks.createSweepsMatch.mockReset().mockResolvedValue('created');
    mocks.getSweepsMatchByName.mockReset().mockResolvedValue(null);
  });

  it('applies exact or fuzzy name matches and persists the resulting mapping', async () => {
    const rounds: SweepsRound[] = [
      { playerId: 14, playerName: 'Ada M. Lovelace', grossTotal: 81 },
      { playerId: 15, playerName: 'Grace Hopper', grossTotal: 75 },
    ];

    await expect(applySweepsScores([golfer], rounds)).resolves.toEqual([
      {
        ...golfer,
        sweepsPlayerId: 14,
        sweepsPlayerName: 'Ada M. Lovelace',
        sweepsGrossTotal: 81,
      },
    ]);
    expect(mocks.createSweepsMatch).toHaveBeenCalledWith({
      name: 'Ada Lovelace',
      sweepsId: 14,
    });
  });

  it('honors manual null and player mappings without looking up persisted mappings', async () => {
    const manualMatches = new Map([
      ['Ada Lovelace', null],
      ['Grace Hopper', 15],
    ]);
    const rounds: SweepsRound[] = [{ playerId: 15, playerName: 'Grace Hopper', grossTotal: 75 }];
    const secondGolfer: GolferScore = {
      ...golfer,
      clubCaddieName: 'Grace Hopper',
      firstName: 'Grace',
      lastName: 'Hopper',
    };

    await expect(applySweepsScores([golfer, secondGolfer], rounds, manualMatches)).resolves.toEqual(
      [
        {
          ...golfer,
          sweepsPlayerId: null,
          sweepsPlayerName: null,
          sweepsGrossTotal: undefined,
        },
        {
          ...secondGolfer,
          sweepsPlayerId: 15,
          sweepsPlayerName: 'Grace Hopper',
          sweepsGrossTotal: 75,
        },
      ],
    );
    expect(mocks.getSweepsMatchByName).not.toHaveBeenCalled();
  });

  it('keeps unmatched golfers unchanged and serializes absent fields with API defaults', async () => {
    await expect(applySweepsScores([golfer], [])).resolves.toEqual([golfer]);
    expect(serializeSweepsRound({ playerId: 4 }, null, '2026-05-01')).toEqual({
      id: null,
      gameId: null,
      playerId: 4,
      playerName: null,
      grossTotal: null,
      netTotal: null,
      stablefordPoints: null,
      status: null,
      date: '2026-05-01',
    });
  });

  it('uses persisted Sweeps IDs and leaves golfers unchanged when an ID has no round', async () => {
    mocks.getSweepsMatchByName.mockResolvedValue({ name: 'Ada Lovelace', sweepsId: 14 });
    await expect(applySweepsScores([golfer], [])).resolves.toEqual([golfer]);

    mocks.getSweepsMatchByName.mockResolvedValue({ name: 'Ada Lovelace', sweepsId: null });
    await expect(applySweepsScores([golfer], [])).resolves.toEqual([
      {
        ...golfer,
        sweepsPlayerId: null,
        sweepsPlayerName: null,
        sweepsGrossTotal: undefined,
      },
    ]);
  });

  it('falls back to matched names and propagates persistence errors', async () => {
    const matchedGolfer: GolferScore = {
      ...golfer,
      matchedFirstName: 'Ada',
      matchedLastName: 'Lovelace',
    };
    const rounds: SweepsRound[] = [{ playerId: 22, playerName: 'Ada Lovelace', grossTotal: 79 }];
    await expect(applySweepsScores([matchedGolfer], rounds)).resolves.toEqual([
      {
        ...matchedGolfer,
        sweepsPlayerId: 22,
        sweepsPlayerName: 'Ada Lovelace',
        sweepsGrossTotal: 79,
      },
    ]);

    mocks.createSweepsMatch.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(applySweepsScores([golfer], rounds)).rejects.toThrow('database unavailable');
  });
});

// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchScoreboard: vi.fn(),
  refreshGhinScore: vi.fn(),
  saveGhinMatch: vi.fn(),
  saveSweepsMatch: vi.fn(),
  searchGhin: vi.fn(),
}));

vi.mock('@/lib/dashboardApi', () => ({
  fetchScoreboard: mocks.fetchScoreboard,
  refreshGhinScore: mocks.refreshGhinScore,
  saveGhinMatch: mocks.saveGhinMatch,
  saveSweepsMatch: mocks.saveSweepsMatch,
  searchGhin: mocks.searchGhin,
}));

import { useGhinSearch } from '@/app/components/hooks/useGhinSearch';
import { useMatchModal } from '@/app/components/hooks/useMatchModal';
import { useScoreboard } from '@/app/components/hooks/useScoreboard';
import type { GolferScore } from '@/lib/types';

const score: GolferScore = {
  clubCaddieName: 'Ada Lovelace',
  firstName: 'Ada',
  lastName: 'Lovelace',
  status: 'unmatched',
};

describe('dashboard hooks', () => {
  beforeEach(() => {
    mocks.fetchScoreboard.mockReset();
    mocks.refreshGhinScore.mockReset();
    mocks.saveGhinMatch.mockReset().mockResolvedValue(undefined);
    mocks.saveSweepsMatch.mockReset().mockResolvedValue(null);
    mocks.searchGhin.mockReset();
  });

  it('loads scoreboard state and applies GHIN and Sweeps match updates', async () => {
    mocks.fetchScoreboard.mockResolvedValue({
      scores: [score],
      state: 'CA',
      club: 'Example',
      sweepsGolfers: [{ playerId: 7, playerName: 'Ada Lovelace', handicap: 12 }],
    });
    mocks.refreshGhinScore.mockResolvedValue({
      score: 81,
      postedAt: '2026-01-01',
      scoreType: '18-hole',
      used: true,
    });
    mocks.saveSweepsMatch.mockResolvedValue({
      sweepsPlayerId: 7,
      sweepsPlayerName: 'Ada Lovelace',
      sweepsGrossTotal: 81,
    });
    const { result } = renderHook(() => useScoreboard());

    await act(async () => result.current.load('2026-01-01'));
    expect(result.current).toMatchObject({
      scores: [score],
      state: 'CA',
      club: 'Example',
      loading: false,
      sweepsGolfers: [{ playerId: 7, playerName: 'Ada Lovelace', handicap: 12 }],
    });

    await act(async () =>
      result.current.submitGhinMatch('Ada Lovelace', '2026-01-01', {
        firstName: 'Ada',
        lastName: 'Lovelace',
        ghinNumber: '1234',
        state: 'CA',
        club: 'Example',
      }),
    );
    expect(result.current.scores?.[0]).toMatchObject({
      status: 'matched',
      ghinNumber: 1234,
      score: 81,
      used: true,
    });

    await act(async () => result.current.submitSweepsMatch('Ada Lovelace', '2026-01-01', 7));
    expect(result.current.scores?.[0]).toMatchObject({
      sweepsPlayerId: 7,
      sweepsPlayerName: 'Ada Lovelace',
      sweepsGrossTotal: 81,
    });
  });

  it('clears a GHIN mapping locally without requesting a score refresh', async () => {
    mocks.fetchScoreboard.mockResolvedValue({
      scores: [{ ...score, status: 'matched', ghinNumber: 1234, score: 81 }],
      state: '',
      club: '',
      sweepsGolfers: [],
    });
    const { result } = renderHook(() => useScoreboard());
    await act(async () => result.current.load('2026-01-01'));
    await act(async () => result.current.submitGhinMatch('Ada Lovelace', '2026-01-01', null));

    expect(result.current.scores?.[0]).toMatchObject({ status: 'unmatched' });
    expect(result.current.scores?.[0].ghinNumber).toBeUndefined();
    expect(mocks.refreshGhinScore).not.toHaveBeenCalled();
  });

  it('handles no-score refresh results and clears a Sweeps match', async () => {
    mocks.fetchScoreboard.mockResolvedValue({
      scores: [{ ...score, status: 'matched', ghinNumber: 1234, score: 81 }],
      state: '',
      club: '',
      sweepsGolfers: [{ playerId: 7, playerName: 'Ada Lovelace', handicap: 12 }],
    });
    mocks.refreshGhinScore.mockResolvedValue({
      score: null,
      postedAt: null,
      scoreType: null,
      used: null,
    });
    mocks.saveSweepsMatch.mockResolvedValue(null);

    const { result } = renderHook(() => useScoreboard());
    await act(async () => result.current.load('2026-01-01'));
    await act(async () =>
      result.current.submitGhinMatch('Ada Lovelace', '2026-01-01', {
        firstName: 'Ada',
        lastName: 'Lovelace',
        ghinNumber: '1234',
        state: '',
        club: '',
      }),
    );
    expect(result.current.scores?.[0]).toMatchObject({
      status: 'no-score',
      score: null,
    });

    await act(async () => result.current.submitSweepsMatch('Ada Lovelace', '2026-01-01', null));
    expect(result.current.scores?.[0]).toMatchObject({
      sweepsPlayerId: null,
      sweepsPlayerName: null,
    });
  });

  it('exposes scoreboard load and mutation errors', async () => {
    mocks.fetchScoreboard.mockRejectedValue(new Error('scoreboard unavailable'));
    const { result } = renderHook(() => useScoreboard());
    await act(async () => result.current.load('2026-01-01'));
    expect(result.current.error).toBe('scoreboard unavailable');
    expect(result.current.loading).toBe(false);

    mocks.fetchScoreboard.mockResolvedValue({
      scores: [score],
      state: '',
      club: '',
      sweepsGolfers: [],
    });
    await act(async () => result.current.load('2026-01-01'));
    mocks.saveSweepsMatch.mockRejectedValue(new Error('save unavailable'));
    await act(async () => result.current.submitSweepsMatch('Ada Lovelace', '2026-01-01', 7));
    expect(result.current.error).toBe('save unavailable');
  });

  it('debounces GHIN lookup and resets the search when the modal closes', async () => {
    vi.useFakeTimers();
    mocks.searchGhin.mockResolvedValue([
      { first_name: 'Ada', last_name: 'Lovelace', ghin: 1234, club_name: null },
    ]);
    const { result, rerender } = renderHook(
      ({ open }) =>
        useGhinSearch({
          open,
          enabled: true,
          initialValues: { firstName: '', lastName: '', ghinNumber: '', state: '', club: '' },
        }),
      { initialProps: { open: true } },
    );

    act(() => result.current.setFirstName('Ada'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(result.current.results).toHaveLength(1);
    expect(mocks.searchGhin).toHaveBeenCalledOnce();
    expect(result.current.visibleResults[0].ghin).toBe(1234);

    rerender({ open: false });
    expect(result.current.firstName).toBe('');
    expect(result.current.results).toEqual([]);
    vi.useRealTimers();
  });

  it('fetches GHIN pagination and ignores stale requests', async () => {
    vi.useFakeTimers();
    const firstPage = Array.from({ length: 100 }, (_, index) => ({
      first_name: `Golfer${index}`,
      last_name: 'Test',
      ghin: 1000 + index,
      club_name: null,
    }));
    mocks.searchGhin
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce([
        { first_name: 'Lookahead', last_name: 'Result', ghin: 2000, club_name: null },
      ])
      .mockResolvedValueOnce([
        {
          first_name: 'Next',
          last_name: 'Page',
          ghin: 2000,
          club_name: null,
        },
      ])
      .mockResolvedValueOnce([]);

    const { result } = renderHook(() =>
      useGhinSearch({
        open: true,
        enabled: true,
        initialValues: { firstName: 'Ada', lastName: '', ghinNumber: '', state: '', club: '' },
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(result.current.results).toHaveLength(100);
    expect(result.current.hasMoreRemotePages).toBe(true);

    await act(async () => {
      await result.current.fetchNextRemotePage();
    });
    expect(result.current.results).toHaveLength(101);
    vi.useRealTimers();
  });

  it('does not search when GHIN search is disabled', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() =>
      useGhinSearch({
        open: true,
        enabled: false,
        initialValues: { firstName: 'Ada', lastName: '', ghinNumber: '', state: '', club: '' },
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(mocks.searchGhin).not.toHaveBeenCalled();
    expect(result.current.isSearching).toBe(false);
    vi.useRealTimers();
  });

  it('sets matched-golfer details and clears them when the modal closes', () => {
    const { result } = renderHook(() => useMatchModal(true, 'CA', 'Example Club'));

    act(() => result.current.openGolfer({ ...score, matchedFirstName: 'Ada M.' }));
    expect(result.current).toMatchObject({
      open: true,
      activeGolfer: { clubCaddieName: 'Ada Lovelace' },
      viewerMatchDetail: { clubCaddieName: 'Ada Lovelace' },
      initialValues: {
        firstName: 'Ada M.',
        lastName: 'Lovelace',
        ghinNumber: '',
        state: 'CA',
        club: 'Example Club',
      },
    });

    act(() => result.current.close());
    expect(result.current).toMatchObject({
      open: false,
      activeGolfer: null,
      viewerMatchDetail: null,
      initialValues: null,
    });
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchScoreboard,
  refreshGhinScore,
  saveGhinMatch,
  saveSweepsMatch,
  searchGhin,
} from '@/lib/dashboardApi';

describe('dashboard API client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends GHIN search parameters and parses a valid response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        golfers: [{ first_name: 'Ada', last_name: 'Lovelace', ghin: 1234 }],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();

    await expect(
      searchGhin(
        {
          firstName: 'Ada',
          lastName: 'Lovelace',
          ghinNumber: '',
          state: 'CA',
          club: 'Example',
          page: 2,
          perPage: 5,
        },
        controller.signal,
      ),
    ).resolves.toEqual([{ first_name: 'Ada', last_name: 'Lovelace', ghin: 1234, club_name: null }]);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/ghin',
      expect.objectContaining({
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({
          firstName: 'Ada',
          lastName: 'Lovelace',
          ghinNumber: '',
          state: 'CA',
          club: 'Example',
          page: 2,
          per_page: 5,
        }),
      }),
    );
  });

  it('rejects invalid provider payloads and exposes server error messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ golfers: [{ ghin: 'bad' }] })),
    );
    await expect(
      searchGhin(
        {
          firstName: 'Ada',
          lastName: '',
          ghinNumber: '',
          state: '',
          club: '',
          page: 1,
          perPage: 5,
        },
        new AbortController().signal,
      ),
    ).rejects.toThrow('The GHIN search response contains an invalid golfer.');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ message: 'Not authorized' }, { status: 401 })),
    );
    await expect(fetchScoreboard('2026-01-01')).rejects.toThrow('Not authorized');
  });

  it('parses scoreboard and score-refresh responses and encodes the date in URLs', async () => {
    const score = {
      clubCaddieName: 'Ada Lovelace',
      firstName: 'Ada',
      lastName: 'Lovelace',
      status: 'matched',
      score: 81,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          scores: [score],
          state: 'CA',
          club: 'Example',
          sweepsGolfers: [{ playerId: 2, playerName: 'Ada', handicap: 11 }],
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ score: 81, postedAt: '2026-01-01', scoreType: '18-hole', used: true }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchScoreboard('2026-01-01')).resolves.toEqual({
      scores: [score],
      state: 'CA',
      club: 'Example',
      sweepsGolfers: [{ playerId: 2, playerName: 'Ada', handicap: 11 }],
    });
    await expect(refreshGhinScore(1234, '2026-01-01')).resolves.toEqual({
      score: 81,
      postedAt: '2026-01-01',
      scoreType: '18-hole',
      used: true,
    });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/scoreboard?date=2026-01-01');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/scoreboard/1234?date=2026-01-01');
  });

  it('falls back from PATCH to POST only on a 404 and parses optional Sweeps data', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ message: 'Not found' }, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(
        Response.json({
          match: { sweepsPlayerId: 7, sweepsPlayerName: 'Ada Lovelace', sweepsGrossTotal: 81 },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(saveGhinMatch('Ada Lovelace', 1234)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PATCH' });
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST' });
    await expect(saveSweepsMatch('Ada Lovelace', 7, '2026-01-01')).resolves.toEqual({
      sweepsPlayerId: 7,
      sweepsPlayerName: 'Ada Lovelace',
      sweepsGrossTotal: 81,
    });
  });

  it('does not retry non-404 errors and returns null for an absent match', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ message: 'Unavailable' }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({}));
    vi.stubGlobal('fetch', fetchMock);

    await expect(saveGhinMatch('Ada Lovelace', null)).rejects.toThrow('Unavailable');
    expect(fetchMock).toHaveBeenCalledOnce();
    await expect(saveSweepsMatch('Ada Lovelace', null, '2026-01-01')).resolves.toBeNull();
  });
});

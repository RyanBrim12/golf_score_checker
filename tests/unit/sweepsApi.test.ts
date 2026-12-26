import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAllSweepsPlayers, fetchGameByDate, fetchRoundsByGameId } from '@/lib/sweepsApi';

function page(data: unknown[], hasMore = false) {
  return new Response(JSON.stringify({ data, pagination: { hasMore } }), { status: 200 });
}

describe('Sweeps API boundary', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('normalizes player fields and fetches subsequent pages with the configured bearer key', async () => {
    vi.stubEnv('SWEEPS_API_KEY', 'unit-api-key');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        page(
          [
            {
              membershipId: 42,
              playerId: 1,
              playerName: 'First Golfer',
              handicap: 12.4,
              isActive: true,
            },
            { playerId: 'invalid', playerName: 'Ignored' },
          ],
          true,
        ),
      )
      .mockResolvedValueOnce(page([{ playerId: 2, playerName: 'Second Golfer' }]));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchAllSweepsPlayers()).resolves.toEqual([
      {
        membershipId: 42,
        playerId: 1,
        playerName: 'First Golfer',
        handicap: 12.4,
        handicapCalculated: null,
        handicapStatus: null,
        role: null,
        isActive: true,
      },
      {
        membershipId: null,
        playerId: 2,
        playerName: 'Second Golfer',
        handicap: null,
        handicapCalculated: null,
        handicapStatus: null,
        role: null,
        isActive: null,
      },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      headers: { Authorization: 'Bearer unit-api-key' },
    });
    expect(String(fetchMock.mock.calls[1][0])).toContain('offset=200');
  });

  it('returns the requested game and converts invalid round fields to null', async () => {
    vi.stubEnv('SWEEPS_API_KEY', 'unit-api-key');
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(page([{ id: 8, date: '2026-05-01' }]))
        .mockResolvedValueOnce(
          page([
            {
              id: 10,
              gameId: 8,
              playerId: 7,
              playerName: 'Golfer',
              grossTotal: 81,
              netTotal: 'invalid',
              stablefordPoints: 34,
              status: 'complete',
              date: '2026-05-01',
            },
          ]),
        ),
    );

    await expect(fetchGameByDate('2026-05-01')).resolves.toEqual({ id: 8, date: '2026-05-01' });
    await expect(fetchRoundsByGameId(8)).resolves.toEqual([
      {
        id: 10,
        gameId: 8,
        playerId: 7,
        playerName: 'Golfer',
        grossTotal: 81,
        netTotal: null,
        stablefordPoints: 34,
        status: 'complete',
        date: '2026-05-01',
      },
    ]);
  });

  it('rejects malformed and failed page responses', async () => {
    vi.stubEnv('SWEEPS_API_KEY', 'unit-api-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
    await expect(fetchAllSweepsPlayers()).rejects.toThrow(
      'Sweeps /players response has an invalid page format.',
    );

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 503 })));
    await expect(fetchAllSweepsPlayers()).rejects.toThrow(
      'Sweeps /players request failed with status 503.',
    );
  });

  it('rejects pagination that never terminates', async () => {
    vi.stubEnv('SWEEPS_API_KEY', 'unit-api-key');
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            data: [],
            pagination: { hasMore: true },
          }),
          { status: 200 },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchAllSweepsPlayers()).rejects.toThrow(
      'Sweeps /players pagination exceeded the limit of 100 pages.',
    );
    expect(fetchMock).toHaveBeenCalledTimes(100);
  });
});

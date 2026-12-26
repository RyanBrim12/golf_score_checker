import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createSweepsMatch: vi.fn(),
  deleteSweepsMatch: vi.fn(),
  fetchGameByDate: vi.fn(),
  fetchRoundsByGameId: vi.fn(),
  getAllSweepsMatches: vi.fn(),
  serializeSweepsRound: vi.fn(),
  updateSweepsMatch: vi.fn(),
  authenticate: vi.fn(),
  requireSameOrigin: vi.fn(),
}));

vi.mock('@/lib/sweeps', () => ({
  fetchGameByDate: mocks.fetchGameByDate,
  fetchRoundsByGameId: mocks.fetchRoundsByGameId,
  serializeSweepsRound: mocks.serializeSweepsRound,
}));
vi.mock('@/lib/database', () => ({
  createSweepsMatch: mocks.createSweepsMatch,
  deleteSweepsMatch: mocks.deleteSweepsMatch,
  getAllSweepsMatches: mocks.getAllSweepsMatches,
  updateSweepsMatch: mocks.updateSweepsMatch,
}));
vi.mock('@/lib/auth', () => ({ authenticate: mocks.authenticate }));
vi.mock('@/lib/csrf', () => ({ requireSameOrigin: mocks.requireSameOrigin }));

import { DELETE, GET, PATCH, POST } from '@/app/api/sweeps/route';

function jsonRequest(method: string, value: unknown, date?: string) {
  return new Request(`https://golf.example/api/sweeps${date ? `?date=${date}` : ''}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
}

describe('/api/sweeps route', () => {
  beforeEach(() => {
    mocks.createSweepsMatch.mockReset().mockResolvedValue('created');
    mocks.deleteSweepsMatch.mockReset().mockResolvedValue('deleted');
    mocks.fetchGameByDate.mockReset().mockResolvedValue({ id: 8, date: '2026-05-01' });
    mocks.fetchRoundsByGameId
      .mockReset()
      .mockResolvedValue([{ playerId: 7, playerName: 'Ada Lovelace', grossTotal: 81 }]);
    mocks.getAllSweepsMatches.mockReset().mockResolvedValue([]);
    mocks.serializeSweepsRound.mockReset().mockImplementation((round) => round);
    mocks.updateSweepsMatch.mockReset().mockResolvedValue('updated');
    mocks.authenticate.mockReset().mockResolvedValue(null);
    mocks.requireSameOrigin.mockReset().mockReturnValue(null);
  });

  it('requires viewer access for reads and admin same-origin access for mutations', async () => {
    await GET(new Request('https://golf.example/api/sweeps?date=2026-05-01'));
    expect(mocks.authenticate).toHaveBeenCalledWith(expect.any(Request), 'viewer');

    mocks.authenticate.mockClear();
    await POST(jsonRequest('POST', { name: 'Ada Lovelace', sweepsId: 7 }));
    expect(mocks.authenticate).toHaveBeenCalledWith(expect.any(Request), 'admin');
    expect(mocks.requireSameOrigin).toHaveBeenCalled();

    mocks.authenticate.mockClear();
    await PATCH(jsonRequest('PATCH', { name: 'Ada Lovelace', sweepsId: null }));
    expect(mocks.authenticate).toHaveBeenCalledWith(expect.any(Request), 'admin');
    expect(mocks.requireSameOrigin).toHaveBeenCalled();

    mocks.authenticate.mockClear();
    await DELETE(jsonRequest('DELETE', { name: 'Ada Lovelace' }));
    expect(mocks.authenticate).toHaveBeenCalledWith(expect.any(Request), 'admin');
    expect(mocks.requireSameOrigin).toHaveBeenCalled();
  });

  it('validates the date and returns game rounds and saved mappings', async () => {
    expect((await GET(new Request('https://golf.example/api/sweeps'))).status).toBe(400);
    const response = await GET(new Request('https://golf.example/api/sweeps?date=2026-05-01'));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      gameId: 8,
      date: '2026-05-01',
      rounds: [{ playerId: 7, playerName: 'Ada Lovelace', grossTotal: 81 }],
      matches: [],
    });
    expect(mocks.fetchRoundsByGameId).toHaveBeenCalledWith(8);
  });

  it('creates and updates mappings, returning live match details when available', async () => {
    const created = await POST(
      jsonRequest('POST', { name: 'Ada Lovelace', sweepsId: 7, date: '2026-05-01' }),
    );
    expect(created.status).toBe(201);
    await expect(created.json()).resolves.toMatchObject({
      message: 'Sweeps match saved',
      match: {
        sweepsPlayerId: 7,
        sweepsPlayerName: 'Ada Lovelace',
        sweepsGrossTotal: 81,
      },
    });
    expect(mocks.createSweepsMatch).toHaveBeenCalledWith({
      name: 'Ada Lovelace',
      sweepsId: 7,
    });

    const updated = await PATCH(jsonRequest('PATCH', { name: 'Ada Lovelace', sweepsId: null }));
    expect(updated.status).toBe(200);
    expect(mocks.updateSweepsMatch).toHaveBeenCalledWith('Ada Lovelace', null);
  });

  it('validates and deletes mappings with a not-found response', async () => {
    expect((await DELETE(jsonRequest('DELETE', { name: '' }))).status).toBe(400);
    mocks.deleteSweepsMatch.mockResolvedValue('not-found');
    expect((await DELETE(jsonRequest('DELETE', { name: 'Missing' }))).status).toBe(404);
  });

  it('returns successful delete, conflict, and not-found mutation statuses', async () => {
    expect((await DELETE(jsonRequest('DELETE', { name: 'Ada Lovelace' }))).status).toBe(200);

    mocks.createSweepsMatch.mockResolvedValue('already-exists');
    expect((await POST(jsonRequest('POST', { name: 'Ada Lovelace', sweepsId: 7 }))).status).toBe(
      409,
    );

    mocks.updateSweepsMatch.mockResolvedValue('not-found');
    expect((await PATCH(jsonRequest('PATCH', { name: 'Missing', sweepsId: 7 }))).status).toBe(404);
  });

  it('returns empty rounds for a missing game and validates mutation payload fields', async () => {
    mocks.fetchGameByDate.mockResolvedValue(null);
    const response = await GET(new Request('https://golf.example/api/sweeps?date=2026-05-01'));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ gameId: null, rounds: [] });
    expect(mocks.fetchRoundsByGameId).not.toHaveBeenCalled();

    expect((await POST(jsonRequest('POST', { name: 'Ada Lovelace', sweepsId: '7' }))).status).toBe(
      400,
    );
    expect(
      (await POST(jsonRequest('POST', { name: 'Ada Lovelace', sweepsId: 7, date: 'bad' }))).status,
    ).toBe(400);
  });
});

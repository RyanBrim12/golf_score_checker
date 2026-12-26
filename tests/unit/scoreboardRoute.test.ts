import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  applySweepsScores: vi.fn(),
  createClubCaddieSession: vi.fn(),
  fetchAllSweepsPlayers: vi.fn(),
  fetchGameByDate: vi.fn(),
  fetchGolferScores: vi.fn(),
  fetchRoundsByGameId: vi.fn(),
  fetchTeeSheetHtml: vi.fn(),
  getAllSweepsMatches: vi.fn(),
  getScoreboardConfig: vi.fn(),
  parseGolfersFromTeeSheet: vi.fn(),
}));

vi.mock('@/lib/clubCaddie', () => ({
  createClubCaddieSession: mocks.createClubCaddieSession,
  fetchTeeSheetHtml: mocks.fetchTeeSheetHtml,
  parseGolfersFromTeeSheet: mocks.parseGolfersFromTeeSheet,
}));
vi.mock('@/lib/ghin', () => ({ fetchGolferScores: mocks.fetchGolferScores }));
vi.mock('@/lib/sweeps', () => ({
  applySweepsScores: mocks.applySweepsScores,
  fetchAllSweepsPlayers: mocks.fetchAllSweepsPlayers,
  fetchGameByDate: mocks.fetchGameByDate,
  fetchRoundsByGameId: mocks.fetchRoundsByGameId,
}));
vi.mock('@/lib/database', () => ({ getAllSweepsMatches: mocks.getAllSweepsMatches }));
vi.mock('@/lib/serverConfig', () => ({ getScoreboardConfig: mocks.getScoreboardConfig }));
vi.mock('@/lib/auth', () => ({ authenticate: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/csrf', () => ({ requireSameOrigin: vi.fn().mockReturnValue(null) }));

import { GET } from '@/app/api/scoreboard/route';

describe('/api/scoreboard route', () => {
  beforeEach(() => {
    mocks.applySweepsScores.mockReset().mockImplementation(async (scores) => scores);
    mocks.createClubCaddieSession.mockReset().mockResolvedValue({ cookie: 'session' });
    mocks.fetchAllSweepsPlayers.mockReset().mockResolvedValue([
      { playerId: 2, playerName: 'Zed', handicap: null, handicapCalculated: 14 },
      { playerId: 1, playerName: 'Ada', handicap: 8, handicapCalculated: null },
    ]);
    mocks.fetchGameByDate.mockReset().mockResolvedValue({ id: 8 });
    mocks.fetchGolferScores.mockReset().mockResolvedValue([{ clubCaddieName: 'Ada' }]);
    mocks.fetchRoundsByGameId.mockReset().mockResolvedValue([]);
    mocks.fetchTeeSheetHtml.mockReset().mockResolvedValue('<html />');
    mocks.getAllSweepsMatches.mockReset().mockResolvedValue([{ name: 'Ada', sweepsId: 1 }]);
    mocks.getScoreboardConfig.mockReset().mockReturnValue({
      clubCaddie: { clubId: 'club', username: 'cc-user', password: 'cc-pass', sheetId: 'sheet' },
      ghin: {
        username: 'ghin-user',
        password: 'ghin-pass',
        state: 'CA',
        country: 'USA',
        clubId: 'club-id',
        courseId: 'course',
        club: 'Example',
      },
    });
    mocks.parseGolfersFromTeeSheet
      .mockReset()
      .mockReturnValue([
        { name: 'Ada', firstName: 'Ada', lastName: 'Lovelace', clubCaddieName: 'Ada' },
      ]);
  });

  it('rejects invalid dates without calling provider services', async () => {
    const response = await GET(new Request('https://golf.example/api/scoreboard?date=bad'));
    expect(response.status).toBe(400);
    expect(mocks.createClubCaddieSession).not.toHaveBeenCalled();
  });

  it('orchestrates provider calls and returns sorted Sweeps player options', async () => {
    const date = new Date().toISOString().slice(0, 10);
    const response = await GET(new Request(`https://golf.example/api/scoreboard?date=${date}`));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      scores: [{ clubCaddieName: 'Ada' }],
      state: 'CA',
      club: 'Example',
      sweepsGolfers: [
        { playerId: 1, playerName: 'Ada', handicap: 8 },
        { playerId: 2, playerName: 'Zed', handicap: 14 },
      ],
    });
    expect(mocks.fetchGolferScores).toHaveBeenCalledWith(
      date,
      expect.any(Array),
      'ghin-user',
      'ghin-pass',
      'CA',
      'club-id',
      'USA',
      'course',
      expect.any(String),
    );
    expect(mocks.applySweepsScores).toHaveBeenCalledWith(
      [{ clubCaddieName: 'Ada' }],
      [],
      new Map([['Ada', 1]]),
    );
  });

  it('handles missing games and provider failures', async () => {
    const date = new Date().toISOString().slice(0, 10);
    mocks.fetchGameByDate.mockResolvedValue(null);
    const missing = await GET(new Request(`https://golf.example/api/scoreboard?date=${date}`));
    expect(missing.status).toBe(200);

    mocks.fetchTeeSheetHtml.mockRejectedValueOnce(new Error('provider unavailable'));
    const failed = await GET(new Request(`https://golf.example/api/scoreboard?date=${date}`));
    expect(failed.status).toBe(500);
  });
});

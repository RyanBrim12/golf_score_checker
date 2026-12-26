import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getScores: vi.fn(),
  getGhinConfig: vi.fn(),
  parseGhinScoreError: vi.fn(),
}));

vi.mock('@spicygolf/ghin', () => ({
  GhinClient: vi.fn(function () {
    return { golfers: { getScores: mocks.getScores } };
  }),
}));
vi.mock('@/lib/ghin', () => ({
  parseGhinScoreError: mocks.parseGhinScoreError,
}));
vi.mock('@/lib/serverConfig', () => ({ getGhinConfig: mocks.getGhinConfig }));
vi.mock('@/lib/auth', () => ({ authenticate: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/csrf', () => ({ requireSameOrigin: vi.fn().mockReturnValue(null) }));

import { GET } from '@/app/api/ghin/score/route';

describe('/api/ghin/score route', () => {
  beforeEach(() => {
    mocks.getScores.mockReset().mockResolvedValue({ scores: [] });
    mocks.getGhinConfig.mockReset().mockReturnValue({
      username: 'test-user',
      password: 'test-password',
      courseId: 'course-1',
    });
    mocks.parseGhinScoreError.mockReset().mockReturnValue(undefined);
  });

  it('rejects invalid query parameters before calling GHIN', async () => {
    const response = await GET(new Request('https://golf.example/api/ghin/score?ghin=0&date=bad'));
    expect(response.status).toBe(400);
    expect(mocks.getScores).not.toHaveBeenCalled();
  });

  it('returns a normalized score result and distinguishes missing scores', async () => {
    const date = new Date().toISOString().slice(0, 10);
    mocks.getScores.mockResolvedValueOnce({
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
    const matched = await GET(
      new Request(`https://golf.example/api/ghin/score?ghin=1234&date=${date}`),
    );
    await expect(matched.json()).resolves.toEqual({
      score: 81,
      postedAt: '2026-01-01T12:00:00.000Z',
      scoreType: '18-hole',
      used: true,
      status: 'matched',
    });

    const missing = await GET(
      new Request(`https://golf.example/api/ghin/score?ghin=1234&date=${date}`),
    );
    await expect(missing.json()).resolves.toEqual({ score: null, status: 'no-score' });
  });

  it('normalizes numeric course IDs and parses provider failures', async () => {
    const date = new Date().toISOString().slice(0, 10);
    mocks.getScores.mockResolvedValueOnce({
      scores: [{ adjusted_gross_score: 77, course_id: 123 }],
    });
    mocks.getGhinConfig.mockReturnValue({
      username: 'test-user',
      password: 'test-password',
      courseId: '123',
    });
    const matched = await GET(
      new Request(`https://golf.example/api/ghin/score?ghin=1234&date=${date}`),
    );
    await expect(matched.json()).resolves.toMatchObject({ score: 77, status: 'matched' });

    mocks.getScores.mockRejectedValueOnce(new Error('provider unavailable'));
    mocks.parseGhinScoreError.mockReturnValueOnce({ scores: [] });
    const parsedFailure = await GET(
      new Request(`https://golf.example/api/ghin/score?ghin=1234&date=${date}`),
    );
    expect(parsedFailure.status).toBe(200);
    await expect(parsedFailure.json()).resolves.toEqual({ score: null, status: 'no-score' });
  });
});

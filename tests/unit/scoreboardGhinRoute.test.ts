import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchScoreByGhin: vi.fn(),
  getGhinScoringConfig: vi.fn(),
}));

vi.mock('@/lib/ghin', () => ({ fetchScoreByGhin: mocks.fetchScoreByGhin }));
vi.mock('@/lib/serverConfig', () => ({ getGhinScoringConfig: mocks.getGhinScoringConfig }));
vi.mock('@/lib/auth', () => ({ authenticate: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/csrf', () => ({ requireSameOrigin: vi.fn().mockReturnValue(null) }));

import { NextRequest } from 'next/server';
import { GET } from '@/app/api/scoreboard/[ghin]/route';

describe('/api/scoreboard/[ghin] route', () => {
  beforeEach(() => {
    mocks.fetchScoreByGhin.mockReset().mockResolvedValue({
      score: 81,
      postedAt: '2026-01-01',
      scoreType: '18-hole',
      used: true,
    });
    mocks.getGhinScoringConfig.mockReset().mockReturnValue({
      username: 'test-user',
      password: 'test-password',
      courseId: 'course-1',
    });
  });

  it('rejects invalid GHIN/date values and returns a validated score payload', async () => {
    const bad = await GET(
      new NextRequest('https://golf.example/api/scoreboard/not-a-number?date=bad'),
      { params: Promise.resolve({ ghin: 'not-a-number' }) },
    );
    expect(bad.status).toBe(400);
    expect(mocks.fetchScoreByGhin).not.toHaveBeenCalled();

    const date = new Date().toISOString().slice(0, 10);
    const response = await GET(
      new NextRequest(`https://golf.example/api/scoreboard/1234?date=${date}`),
      { params: Promise.resolve({ ghin: '1234' }) },
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      score: 81,
      postedAt: '2026-01-01',
      scoreType: '18-hole',
      used: true,
    });
    expect(mocks.fetchScoreByGhin).toHaveBeenCalledWith(
      1234,
      date,
      'test-user',
      'test-password',
      'course-1',
    );
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getOne: vi.fn(),
  getGhinConfig: vi.fn(),
  search: vi.fn(),
}));

vi.mock('@spicygolf/ghin', () => ({
  GhinClient: vi.fn(function () {
    return { golfers: { getOne: mocks.getOne, search: mocks.search } };
  }),
}));
vi.mock('@/lib/serverConfig', () => ({ getGhinConfig: mocks.getGhinConfig }));
vi.mock('@/lib/database', () => ({
  createMatch: vi.fn(),
  getAllMatches: vi.fn(),
}));
vi.mock('@/lib/auth', () => ({ authenticate: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/csrf', () => ({ requireSameOrigin: vi.fn().mockReturnValue(null) }));

import { POST } from '@/app/api/ghin/route';

function request(body: unknown) {
  return new Request('https://golf.example/api/ghin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/ghin route', () => {
  beforeEach(() => {
    mocks.getOne.mockReset().mockResolvedValue(null);
    mocks.getGhinConfig.mockReset().mockReturnValue({
      username: 'test-user',
      password: 'test-password',
      country: 'USA',
    });
    mocks.search.mockReset().mockResolvedValue([
      { first_name: 'Ada', last_name: 'Lovelace', ghin: 1234, club_name: 'Example Club' },
      { first_name: 'Ada', last_name: 'Lovelace', ghin: 5678, club_name: 'Other Club' },
    ]);
  });

  it('rejects invalid search inputs before calling GHIN', async () => {
    expect((await POST(request({}))).status).toBe(400);
    expect((await POST(request({ firstName: 'Ada', page: 0 }))).status).toBe(400);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('builds a paginated search and applies case-insensitive club filtering', async () => {
    const response = await POST(
      request({
        firstName: ' Ada ',
        lastName: ' Lovelace ',
        state: ' CA ',
        club: 'example club',
        page: 2,
        per_page: 5,
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      golfers: [
        { first_name: 'Ada', last_name: 'Lovelace', ghin: 1234, club_name: 'Example Club' },
      ],
    });
    expect(mocks.search).toHaveBeenCalledWith({
      first_name: 'Ada',
      last_name: 'Lovelace',
      state: 'CA',
      country: 'USA',
      page: '2',
      per_page: '5',
    });
  });

  it('fetches a golfer directly by a positive GHIN number', async () => {
    mocks.getOne.mockResolvedValue({
      first_name: 'Ada',
      last_name: 'Lovelace',
      ghin: 1234,
      club_name: null,
    });
    const response = await POST(request({ ghinNumber: '1234' }));
    await expect(response.json()).resolves.toEqual({
      golfers: [{ first_name: 'Ada', last_name: 'Lovelace', ghin: 1234, club_name: null }],
    });
    expect(mocks.getOne).toHaveBeenCalledWith(1234);
    expect(mocks.search).not.toHaveBeenCalled();
  });
});

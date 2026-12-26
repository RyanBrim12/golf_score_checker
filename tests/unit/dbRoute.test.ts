import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createMatch: vi.fn(),
  getAllMatches: vi.fn(),
  updateMatch: vi.fn(),
  authenticate: vi.fn(),
  requireSameOrigin: vi.fn(),
}));

vi.mock('@/lib/database', () => mocks);
vi.mock('@/lib/auth', () => ({ authenticate: mocks.authenticate }));
vi.mock('@/lib/csrf', () => ({ requireSameOrigin: mocks.requireSameOrigin }));

import { GET, PATCH, POST } from '@/app/api/db/route';

function jsonRequest(method: string, value: unknown) {
  return new Request('https://golf.example/api/db', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
}

describe('/api/db route', () => {
  beforeEach(() => {
    mocks.createMatch.mockReset().mockResolvedValue('created');
    mocks.getAllMatches.mockReset().mockResolvedValue([{ name: 'Ada Lovelace', ghin: 1234 }]);
    mocks.updateMatch.mockReset().mockResolvedValue('updated');
    mocks.authenticate.mockReset().mockResolvedValue(null);
    mocks.requireSameOrigin.mockReset().mockReturnValue(null);
  });

  it('requires viewer access for reads and admin same-origin access for writes', async () => {
    await GET(new Request('https://golf.example/api/db'));
    expect(mocks.authenticate).toHaveBeenCalledWith(expect.any(Request), 'viewer');

    mocks.authenticate.mockClear();
    await POST(jsonRequest('POST', { name: 'Ada Lovelace', ghin: 1234 }));
    expect(mocks.authenticate).toHaveBeenCalledWith(expect.any(Request), 'admin');
    expect(mocks.requireSameOrigin).toHaveBeenCalled();

    mocks.authenticate.mockClear();
    await PATCH(jsonRequest('PATCH', { name: 'Ada Lovelace', ghin: 1234 }));
    expect(mocks.authenticate).toHaveBeenCalledWith(expect.any(Request), 'admin');
    expect(mocks.requireSameOrigin).toHaveBeenCalled();
  });

  it('returns the saved matches for reads', async () => {
    const response = await GET(new Request('https://golf.example/api/db'));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([{ name: 'Ada Lovelace', ghin: 1234 }]);
  });

  it('validates input and reports create conflicts', async () => {
    expect((await POST(jsonRequest('POST', { name: '', ghin: 1234 }))).status).toBe(400);
    expect(mocks.createMatch).not.toHaveBeenCalled();

    const created = await POST(jsonRequest('POST', { name: ' Ada Lovelace ', ghin: 1234 }));
    expect(created.status).toBe(201);
    expect(mocks.createMatch).toHaveBeenCalledWith({ name: 'Ada Lovelace', ghin: 1234 });

    mocks.createMatch.mockResolvedValue('already-exists');
    expect((await POST(jsonRequest('POST', { name: 'Ada Lovelace', ghin: null }))).status).toBe(
      409,
    );
  });

  it('handles updates and not-found results', async () => {
    expect((await PATCH(jsonRequest('PATCH', { name: 'Ada Lovelace', ghin: null }))).status).toBe(
      200,
    );
    expect(mocks.updateMatch).toHaveBeenCalledWith('Ada Lovelace', null);

    mocks.updateMatch.mockResolvedValue('not-found');
    expect((await PATCH(jsonRequest('PATCH', { name: 'Missing', ghin: 1234 }))).status).toBe(404);
  });
});

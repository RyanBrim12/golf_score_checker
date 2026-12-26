import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  authenticate: vi.fn(),
  requireSameOrigin: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ authenticate: mocks.authenticate }));
vi.mock('@/lib/csrf', () => ({ requireSameOrigin: mocks.requireSameOrigin }));

import { NextResponse } from 'next/server';
import { withApiHandler } from '@/lib/request';

describe('withApiHandler', () => {
  beforeEach(() => {
    mocks.authenticate.mockReset().mockResolvedValue(null);
    mocks.requireSameOrigin.mockReset().mockReturnValue(null);
  });

  it('runs same-origin and authentication checks before the handler', async () => {
    const request = new Request('https://golf.example/api/db', { method: 'POST' });
    const handler = vi.fn(async () => NextResponse.json({ ok: true }));

    const response = await withApiHandler(
      request,
      { auth: 'admin', requireSameOrigin: true },
      handler,
    );

    expect(mocks.requireSameOrigin).toHaveBeenCalledWith(request);
    expect(mocks.authenticate).toHaveBeenCalledWith(request, 'admin');
    expect(handler).toHaveBeenCalledOnce();
    expect(response.headers.get('X-Request-ID')).toBeTruthy();
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it('returns guard failures without running the handler and preserves the request ID header', async () => {
    const csrfError = NextResponse.json({ message: 'Bad origin' }, { status: 403 });
    mocks.requireSameOrigin.mockReturnValue(csrfError);
    const handler = vi.fn();

    const response = await withApiHandler(
      new Request('https://golf.example/api/db', { method: 'POST' }),
      { auth: 'admin', requireSameOrigin: true },
      handler,
    );

    expect(response.status).toBe(403);
    expect(response.headers.get('X-Request-ID')).toBeTruthy();
    expect(mocks.authenticate).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });

  it('converts unexpected handler errors to a request-correlated 500 response', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await withApiHandler(
      new Request('https://golf.example/api/db'),
      { auth: null },
      async () => {
        throw new Error('unexpected');
      },
    );

    expect(response.status).toBe(500);
    const requestId = response.headers.get('X-Request-ID');
    expect(requestId).toBeTruthy();
    await expect(response.json()).resolves.toEqual({
      message: 'An unexpected server error occurred.',
      requestId,
    });
    expect(log).toHaveBeenCalledOnce();
  });
});

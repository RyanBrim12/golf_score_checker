import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  consumeRateLimit: vi.fn(),
  getAuthenticatedRole: vi.fn(),
}));

vi.mock('@/lib/rateLimit', () => ({ consumeRateLimit: mocks.consumeRateLimit }));
vi.mock('@/lib/session', () => ({ getAuthenticatedRole: mocks.getAuthenticatedRole }));

import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

describe('middleware', () => {
  beforeEach(() => {
    mocks.consumeRateLimit.mockReset().mockReturnValue({
      allowed: true,
      remaining: 5,
      retryAfterSeconds: 0,
    });
    mocks.getAuthenticatedRole.mockReset().mockResolvedValue(null);
  });

  it('rate limits sign-in before continuing without requiring an existing session', async () => {
    const request = new NextRequest('https://golf.example/api/auth/signin', {
      headers: { 'x-forwarded-for': '203.0.113.5' },
    });

    await expect(middleware(request)).resolves.toMatchObject({ status: 200 });
    expect(mocks.getAuthenticatedRole).not.toHaveBeenCalled();
    expect(mocks.consumeRateLimit).toHaveBeenCalledWith('203.0.113.5:signin', 10, 15 * 60 * 1000);
  });

  it('returns API authentication errors and redirects unauthenticated pages', async () => {
    const apiResponse = await middleware(
      new NextRequest('https://golf.example/api/db', {
        headers: { 'x-real-ip': '203.0.113.6' },
      }),
    );
    expect(apiResponse.status).toBe(401);
    await expect(apiResponse.json()).resolves.toEqual({ message: 'Authentication required.' });

    const pageResponse = await middleware(new NextRequest('https://golf.example/'));
    expect(pageResponse.headers.get('location')).toBe('https://golf.example/signin');
  });

  it('bypasses authentication for sign-in and logout, then rate limits authenticated API traffic', async () => {
    await expect(middleware(new NextRequest('https://golf.example/signin'))).resolves.toMatchObject(
      { status: 200 },
    );
    await expect(
      middleware(new NextRequest('https://golf.example/api/auth/logout', { method: 'POST' })),
    ).resolves.toMatchObject({ status: 200 });

    mocks.getAuthenticatedRole.mockResolvedValue('viewer');
    mocks.consumeRateLimit.mockReturnValue({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 30,
    });
    const limited = await middleware(
      new NextRequest('https://golf.example/api/db', {
        headers: { 'cf-connecting-ip': '203.0.113.7' },
      }),
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBe('30');
    expect(limited.headers.get('X-RateLimit-Limit')).toBe('120');
  });

  it('fails closed in production when no client IP can be determined', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    mocks.getAuthenticatedRole.mockResolvedValue('viewer');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await middleware(new NextRequest('https://golf.example/api/db'));

    expect(response.status).toBe(503);
    expect(log).toHaveBeenCalledOnce();
    vi.unstubAllEnvs();
  });

  it('uses Vercel and first-hop forwarded addresses and allows authenticated root access', async () => {
    await middleware(
      new NextRequest('https://golf.example/api/auth/signin', {
        headers: { 'x-vercel-forwarded-for': '198.51.100.2, 10.0.0.1' },
      }),
    );
    expect(mocks.consumeRateLimit).toHaveBeenCalledWith('198.51.100.2:signin', 10, 15 * 60 * 1000);

    mocks.getAuthenticatedRole.mockResolvedValue('viewer');
    const root = await middleware(new NextRequest('https://golf.example/'));
    expect(root.status).toBe(200);

    await middleware(
      new NextRequest('https://golf.example/api/db', {
        headers: { 'x-forwarded-for': '203.0.113.20, 10.0.0.2' },
      }),
    );
    expect(mocks.consumeRateLimit).toHaveBeenCalledWith('203.0.113.20:api', 120, 60 * 1000);
  });
});

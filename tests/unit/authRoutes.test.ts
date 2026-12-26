import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  authenticateCredentials: vi.fn(),
  clearSessionCookie: vi.fn(),
  createSessionCookie: vi.fn(),
  requireSameOrigin: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  authenticateCredentials: mocks.authenticateCredentials,
  clearSessionCookie: mocks.clearSessionCookie,
  createSessionCookie: mocks.createSessionCookie,
}));
vi.mock('@/lib/csrf', () => ({ requireSameOrigin: mocks.requireSameOrigin }));

import { POST as signIn } from '@/app/api/auth/signin/route';
import { POST as logOut } from '@/app/api/auth/logout/route';

function request(path: string, value: unknown) {
  return new Request(`https://golf.example${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
}

describe('authentication routes', () => {
  beforeEach(() => {
    mocks.authenticateCredentials.mockReset().mockResolvedValue('viewer');
    mocks.clearSessionCookie.mockReset().mockReturnValue({
      name: 'golf-session',
      value: '',
      httpOnly: true,
      path: '/',
    });
    mocks.createSessionCookie.mockReset().mockReturnValue({
      name: 'golf-session',
      value: 'signed-cookie',
      httpOnly: true,
      path: '/',
    });
    mocks.requireSameOrigin.mockReset().mockReturnValue(null);
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('authenticates valid credentials and sets a session cookie', async () => {
    const response = await signIn(
      request('/api/auth/signin', {
        username: ' test-user ',
        password: 'secret',
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ authenticated: true });
    expect(mocks.authenticateCredentials).toHaveBeenCalledWith('test-user', 'secret');
    expect(mocks.createSessionCookie).toHaveBeenCalledWith('viewer');
    expect(response.headers.get('set-cookie')).toContain('golf-session=signed-cookie');
  });

  it('rejects invalid credentials and malformed payloads with the same message', async () => {
    mocks.authenticateCredentials.mockResolvedValue(null);
    const rejected = await signIn(
      request('/api/auth/signin', { username: 'user', password: 'bad' }),
    );
    expect(rejected.status).toBe(401);
    await expect(rejected.json()).resolves.toEqual({ message: 'Invalid username or password.' });

    const invalid = await signIn(
      new Request('https://golf.example/api/auth/signin', {
        method: 'POST',
        body: '{invalid',
      }),
    );
    expect(invalid.status).toBe(401);
    await expect(invalid.json()).resolves.toEqual({ message: 'Invalid username or password.' });
  });

  it('clears the session cookie on logout', async () => {
    const response = await logOut(
      new Request('https://golf.example/api/auth/logout', { method: 'POST' }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ authenticated: false });
    expect(mocks.clearSessionCookie).toHaveBeenCalledOnce();
    expect(response.headers.get('set-cookie')).toContain('golf-session=');
  });

  it('rejects signin and logout requests that fail CSRF validation', async () => {
    const csrfError = new Response(JSON.stringify({ message: 'Cross-origin request rejected.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
    mocks.requireSameOrigin.mockReturnValue(csrfError);

    expect(
      (await signIn(request('/api/auth/signin', { username: 'test', password: 'secret' }))).status,
    ).toBe(403);
    expect(mocks.authenticateCredentials).not.toHaveBeenCalled();

    expect(
      (await logOut(new Request('https://golf.example/api/auth/logout', { method: 'POST' })))
        .status,
    ).toBe(403);
    expect(mocks.clearSessionCookie).not.toHaveBeenCalled();
  });
});

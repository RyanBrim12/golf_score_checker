import { scryptSync } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  authenticate,
  authenticateCredentials,
  clearSessionCookie,
  createSessionCookie,
} from '@/lib/auth';
import { AUTH_COOKIE_NAME, SESSION_TTL_SECONDS } from '@/lib/session';

const PASSWORD = 'unit-test-password';
const SESSION_SECRET = 'unit-test-auth-secret';
const SESSION_VERSION = 'unit-test-version';

function createPasswordHash(password: string): string {
  const salt = Buffer.from('stable-test-salt');
  const key = scryptSync(password, salt, 64, { N: 1024, r: 8, p: 1 });
  return ['scrypt', '1024', '8', '1', salt.toString('base64url'), key.toString('base64url')].join(
    '$',
  );
}

function configureCredentials() {
  const passwordHash = createPasswordHash(PASSWORD);
  vi.stubEnv('AUTH_VIEWER_USERNAME', 'test-viewer');
  vi.stubEnv('AUTH_VIEWER_PASSWORD_HASH', passwordHash);
  vi.stubEnv('AUTH_ADMIN_USERNAME', 'test-admin');
  vi.stubEnv('AUTH_ADMIN_PASSWORD_HASH', passwordHash);
  vi.stubEnv('AUTH_SESSION_SECRET', SESSION_SECRET);
  vi.stubEnv('AUTH_SESSION_VERSION', SESSION_VERSION);
}

beforeEach(() => {
  configureCredentials();
});

describe('authenticateCredentials', () => {
  it('authenticates viewer and admin credentials', async () => {
    await expect(authenticateCredentials('test-viewer', PASSWORD)).resolves.toBe('viewer');
    await expect(authenticateCredentials('test-admin', PASSWORD)).resolves.toBe('admin');
  });

  it('rejects incorrect credentials and malformed password hashes', async () => {
    await expect(authenticateCredentials('test-viewer', 'wrong-password')).resolves.toBeNull();
    await expect(authenticateCredentials('unknown', PASSWORD)).resolves.toBeNull();

    vi.stubEnv('AUTH_VIEWER_PASSWORD_HASH', 'not-a-scrypt-hash');
    await expect(authenticateCredentials('test-viewer', PASSWORD)).resolves.toBeNull();
  });

  it('fails closed when any role credentials or signing settings are missing', async () => {
    vi.stubEnv('AUTH_ADMIN_USERNAME', '');
    await expect(authenticateCredentials('test-viewer', PASSWORD)).resolves.toBeNull();
    vi.stubEnv('AUTH_ADMIN_USERNAME', 'test-admin');
    vi.stubEnv('AUTH_SESSION_SECRET', '');
    await expect(authenticateCredentials('test-viewer', PASSWORD)).resolves.toBeNull();
  });
});

describe('session cookie helpers', () => {
  it('creates a secure HttpOnly session cookie with the expected lifetime', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const cookie = createSessionCookie('viewer');

    expect(cookie).toMatchObject({
      name: AUTH_COOKIE_NAME,
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: '/',
      maxAge: SESSION_TTL_SECONDS,
    });
    expect(cookie.value.split('.')).toHaveLength(4);
  });

  it('clears the session cookie with matching scope and zero lifetime', () => {
    const cookie = clearSessionCookie();
    expect(cookie).toMatchObject({
      name: AUTH_COOKIE_NAME,
      value: '',
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
  });
});

describe('authenticate', () => {
  it('allows a viewer for viewer-level access and denies viewer access to admin routes', async () => {
    const cookie = createSessionCookie('viewer').value;
    const request = new Request('https://golf.example/api/db', {
      headers: { cookie: `${AUTH_COOKIE_NAME}=${cookie}` },
    });

    await expect(authenticate(request, 'viewer')).resolves.toBeNull();
    const denied = await authenticate(request, 'admin');
    expect(denied?.status).toBe(401);
    await expect(denied?.json()).resolves.toEqual({ message: 'Authentication required.' });
  });

  it('allows an admin on admin routes and rejects unauthenticated requests', async () => {
    const adminRequest = new Request('https://golf.example/api/db', {
      headers: {
        cookie: `${AUTH_COOKIE_NAME}=${createSessionCookie('admin').value}`,
      },
    });
    const anonymousRequest = new Request('https://golf.example/api/db');

    await expect(authenticate(adminRequest, 'admin')).resolves.toBeNull();
    expect((await authenticate(anonymousRequest))?.status).toBe(401);
  });
});

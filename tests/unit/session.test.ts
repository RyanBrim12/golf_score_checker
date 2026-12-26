import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  getAuthenticatedRole,
  getAuthenticatedRoleFromCookie,
} from '@/lib/session';

const SESSION_SECRET = 'unit-test-session-secret';
const SESSION_VERSION = 'unit-test-version';

function createSignedSession(
  role: 'viewer' | 'admin',
  issuedAt: number,
  version = SESSION_VERSION,
) {
  const payload = `${role}.${issuedAt}.${version}`;
  const signature = createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

beforeEach(() => {
  vi.stubEnv('AUTH_SESSION_SECRET', SESSION_SECRET);
  vi.stubEnv('AUTH_SESSION_VERSION', SESSION_VERSION);
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-09T12:00:00.000Z'));
});

describe('getAuthenticatedRoleFromCookie', () => {
  it.each(['viewer', 'admin'] as const)('accepts a valid %s session', async (role) => {
    const cookie = createSignedSession(role, Date.now());
    await expect(getAuthenticatedRoleFromCookie(cookie)).resolves.toBe(role);
  });

  it('accepts a session at the expiry boundary and rejects one beyond it', async () => {
    const issuedAt = Date.now() - SESSION_TTL_SECONDS * 1000;
    await expect(
      getAuthenticatedRoleFromCookie(createSignedSession('viewer', issuedAt)),
    ).resolves.toBe('viewer');
    await expect(
      getAuthenticatedRoleFromCookie(createSignedSession('viewer', issuedAt - 1)),
    ).resolves.toBeNull();
  });

  it('rejects tampered, malformed, wrong-version, unknown-role, and future sessions', async () => {
    const valid = createSignedSession('viewer', Date.now());
    const [role, issuedAt, version, signature] = valid.split('.');

    await expect(
      getAuthenticatedRoleFromCookie(`${role}.${issuedAt}.${version}.tampered`),
    ).resolves.toBeNull();
    await expect(
      getAuthenticatedRoleFromCookie('viewer.not-a-time.version.signature'),
    ).resolves.toBeNull();
    await expect(
      getAuthenticatedRoleFromCookie(createSignedSession('viewer', Date.now(), 'old-version')),
    ).resolves.toBeNull();
    await expect(
      getAuthenticatedRoleFromCookie(`operator.${issuedAt}.${version}.${signature}`),
    ).resolves.toBeNull();
    await expect(
      getAuthenticatedRoleFromCookie(createSignedSession('admin', Date.now() + 1)),
    ).resolves.toBeNull();
  });

  it('rejects missing configuration and invalid signature encoding', async () => {
    vi.stubEnv('AUTH_SESSION_SECRET', '');
    await expect(
      getAuthenticatedRoleFromCookie(createSignedSession('viewer', Date.now())),
    ).resolves.toBeNull();

    vi.stubEnv('AUTH_SESSION_SECRET', SESSION_SECRET);
    await expect(
      getAuthenticatedRoleFromCookie(`viewer.${Date.now()}.${SESSION_VERSION}.%%%`),
    ).resolves.toBeNull();
    await expect(getAuthenticatedRoleFromCookie(null)).resolves.toBeNull();
  });
});

describe('getAuthenticatedRole', () => {
  it('reads and decodes the configured session cookie', async () => {
    const value = createSignedSession('admin', Date.now());
    const request = new Request('https://golf.example/', {
      headers: { cookie: `${AUTH_COOKIE_NAME}=${encodeURIComponent(value)}` },
    });

    await expect(getAuthenticatedRole(request)).resolves.toBe('admin');
  });

  it('rejects malformed or absent cookie values', async () => {
    await expect(getAuthenticatedRole(new Request('https://golf.example/'))).resolves.toBeNull();
    await expect(
      getAuthenticatedRole(
        new Request('https://golf.example/', {
          headers: { cookie: `${AUTH_COOKIE_NAME}=%ZZ` },
        }),
      ),
    ).resolves.toBeNull();
  });
});

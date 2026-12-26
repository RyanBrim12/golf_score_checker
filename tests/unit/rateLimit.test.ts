import { beforeEach, describe, expect, it, vi } from 'vitest';
import { consumeRateLimit } from '@/lib/rateLimit';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-09T12:00:00.000Z'));
});

describe('consumeRateLimit', () => {
  it('allows requests up to the limit and rejects the next request', () => {
    expect(consumeRateLimit('rate-limit-basic', 2, 60_000)).toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 0,
    });
    expect(consumeRateLimit('rate-limit-basic', 2, 60_000)).toEqual({
      allowed: true,
      remaining: 0,
      retryAfterSeconds: 0,
    });
    expect(consumeRateLimit('rate-limit-basic', 2, 60_000)).toEqual({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 60,
    });
  });

  it('calculates retry time from the oldest active request', () => {
    consumeRateLimit('rate-limit-retry', 1, 10_000);
    vi.advanceTimersByTime(4_001);

    expect(consumeRateLimit('rate-limit-retry', 1, 10_000)).toMatchObject({
      allowed: false,
      retryAfterSeconds: 6,
    });
  });

  it('expires requests at the window boundary', () => {
    consumeRateLimit('rate-limit-expiry', 1, 5_000);
    vi.advanceTimersByTime(5_000);

    expect(consumeRateLimit('rate-limit-expiry', 1, 5_000)).toMatchObject({
      allowed: true,
      remaining: 0,
    });
  });

  it('keeps rate-limit buckets independent by key', () => {
    consumeRateLimit('rate-limit-key-a', 1, 60_000);

    expect(consumeRateLimit('rate-limit-key-b', 1, 60_000).allowed).toBe(true);
    expect(consumeRateLimit('rate-limit-key-a', 1, 60_000).allowed).toBe(false);
  });

  it('replaces a bucket when its configured window changes', () => {
    consumeRateLimit('rate-limit-window-change', 1, 60_000);

    expect(consumeRateLimit('rate-limit-window-change', 1, 30_000)).toMatchObject({
      allowed: true,
      remaining: 0,
    });
  });

  it('evicts the oldest bucket when 10,000 entries are reached', () => {
    for (let index = 0; index < 10_000; index += 1) {
      consumeRateLimit(`rate-limit-entry-${index}`, 1, 60_000);
    }

    expect(consumeRateLimit('rate-limit-entry-10000', 1, 60_000).allowed).toBe(true);
    expect(consumeRateLimit('rate-limit-entry-0', 1, 60_000).allowed).toBe(true);
  });
});

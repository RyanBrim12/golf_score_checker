import { describe, expect, it } from 'vitest';
import { requireSameOrigin } from '@/lib/csrf';

describe('requireSameOrigin', () => {
  it('allows a request whose Origin matches its URL origin', async () => {
    const request = new Request('https://golf.example/api/db', {
      headers: { origin: 'https://golf.example' },
    });

    expect(requireSameOrigin(request)).toBeNull();
  });

  it('rejects missing and mismatched origins', async () => {
    const missing = requireSameOrigin(new Request('https://golf.example/api/db'));
    const mismatched = requireSameOrigin(
      new Request('https://golf.example/api/db', {
        headers: { origin: 'https://attacker.example' },
      }),
    );

    expect(missing?.status).toBe(403);
    expect(await missing?.json()).toEqual({ message: 'Origin header required.' });
    expect(mismatched?.status).toBe(403);
    expect(await mismatched?.json()).toEqual({ message: 'Cross-origin request rejected.' });
  });
});

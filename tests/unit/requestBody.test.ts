import { describe, expect, it, vi } from 'vitest';
import { readJsonObject } from '@/lib/requestBody';

describe('readJsonObject', () => {
  it('returns a parsed JSON object', async () => {
    const request = new Request('http://localhost', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test Golfer' }),
    });

    await expect(readJsonObject(request)).resolves.toEqual({ name: 'Test Golfer' });
  });

  it.each(['[]', 'null', '"string"', '42', 'true'])(
    'returns null for a JSON non-object value: %s',
    async (body) => {
      const request = new Request('http://localhost', { method: 'POST', body });
      await expect(readJsonObject(request)).resolves.toBeNull();
    },
  );

  it('returns null for malformed JSON', async () => {
    const request = new Request('http://localhost', { method: 'POST', body: '{invalid' });
    await expect(readJsonObject(request)).resolves.toBeNull();
  });

  it('propagates unexpected request parsing failures', async () => {
    const request = new Request('http://localhost');
    vi.spyOn(request, 'json').mockRejectedValue(new TypeError('stream failure'));

    await expect(readJsonObject(request)).rejects.toThrow('stream failure');
  });
});

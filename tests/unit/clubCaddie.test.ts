import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createClubCaddieSession,
  fetchTeeSheetHtml,
  parseGolfersFromTeeSheet,
} from '@/lib/clubCaddie';

describe('Club Caddie integration boundary', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('obtains a session cookie and uses it to submit encoded login credentials', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { headers: { 'set-cookie': 'session=abc' } }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      createClubCaddieSession('club & 1', 'golfer@example.com', 'p&ss'),
    ).resolves.toEqual({
      cookie: 'session=abc',
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://customer-cc18.clubcaddie.com/login?clubid=club%20%26%201',
      { method: 'GET' },
    );
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      headers: { Cookie: 'session=abc' },
      body: 'ClubId=club%20%26%201&Username=golfer%40example.com&Password=p%26ss',
    });
  });

  it('fails clearly when a cookie is missing or the login is rejected', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null)));
    await expect(createClubCaddieSession('1', 'user', 'pass')).rejects.toThrow(
      'Unable to obtain Club Caddie session cookie.',
    );

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { headers: { 'set-cookie': 'session=abc' } }))
        .mockResolvedValueOnce(new Response(null, { status: 401 })),
    );
    await expect(createClubCaddieSession('1', 'user', 'pass')).rejects.toThrow(
      'Club Caddie login failed.',
    );
  });

  it('fetches a tee sheet with the session cookie and reports HTTP failures', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('<table>tee sheet</table>'))
      .mockResolvedValueOnce(new Response('', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      fetchTeeSheetHtml({ cookie: 'session=abc' }, 'sheet/2', '2026-02-01'),
    ).resolves.toBe('<table>tee sheet</table>');
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://customer-cc18.clubcaddie.com/TeeSheet/view/sheet%2F2/sheet?date=2026-02-01',
    );
    expect(fetchMock.mock.calls[0][1]).toEqual({ headers: { Cookie: 'session=abc' } });
    await expect(
      fetchTeeSheetHtml({ cookie: 'session=abc' }, 'sheet', '2026-02-01'),
    ).rejects.toThrow('Unable to fetch Club Caddie tee sheet for 2026-02-01.');
  });

  it('extracts unique golfers and associates their tee times', () => {
    expect(
      parseGolfersFromTeeSheet(
        '<div class="slotTime">8:00 AM</div><div class="Green"> Ada Lovelace </div><span class="Green">Ada Lovelace</span><div class="slotTime">8:10 AM</div><p class="Green">Grace Hopper</p><p class="Green"> </p>',
      ),
    ).toEqual([
      {
        clubCaddieName: 'Ada Lovelace',
        name: 'Ada Lovelace',
        firstName: 'Ada',
        lastName: 'Lovelace',
        timeSlot: '8:00 AM',
      },
      {
        clubCaddieName: 'Grace Hopper',
        name: 'Grace Hopper',
        firstName: 'Grace',
        lastName: 'Hopper',
        timeSlot: '8:10 AM',
      },
    ]);
  });
});

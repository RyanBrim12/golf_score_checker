import { parse } from 'node-html-parser';
import type { ClubCaddieGolfer } from './types';

const CLUB_CADDIE_BASE = 'https://customer-cc18.clubcaddie.com';

export type ClubCaddieSession = {
  cookie: string;
};

export async function createClubCaddieSession(
  clubId: string,
  username: string,
  password: string,
): Promise<ClubCaddieSession> {
  const cookieUrl = `${CLUB_CADDIE_BASE}/login?clubid=${encodeURIComponent(clubId)}`;
  const initialResponse = await fetch(cookieUrl, { method: 'GET' });
  const cookie = initialResponse.headers.get('set-cookie');

  if (!cookie) {
    throw new Error('Unable to obtain Club Caddie session cookie.');
  }

  const loginUrl = `${CLUB_CADDIE_BASE}/login`;
  const loginResponse = await fetch(loginUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: cookie,
    },
    body: `ClubId=${encodeURIComponent(clubId)}&Username=${encodeURIComponent(username)}&Password=${encodeURIComponent(password)}`,
  });

  if (!loginResponse.ok) {
    throw new Error('Club Caddie login failed.');
  }

  return { cookie };
}

export async function fetchTeeSheetHtml(
  session: ClubCaddieSession,
  sheetId: string,
  date: string,
): Promise<string> {
  const url = `${CLUB_CADDIE_BASE}/TeeSheet/view/${encodeURIComponent(sheetId)}/sheet?date=${encodeURIComponent(date)}`;
  const response = await fetch(url, { headers: { Cookie: session.cookie } });

  if (!response.ok) {
    throw new Error(`Unable to fetch Club Caddie tee sheet for ${date}.`);
  }

  return response.text();
}

export function parseGolfersFromTeeSheet(html: string): ClubCaddieGolfer[] {
  const parsed = parse(html).querySelectorAll('.Green, .slotTime');
  const filtered = Array.from(
    new Set(
      parsed.map((element) => ({
        isTime: element.classList.contains('slotTime'),
        text: element.textContent?.trim(),
      })),
    ),
  );

  const golferTexts: { time: string; name: string }[] = [];
  const golferNames = new Set<string>();
  let curr_time = '';
  for (const element of filtered) {
    if (element.isTime) {
      curr_time = element.text;
    } else if (element.text && !golferNames.has(element.text)) {
      golferNames.add(element.text);
      golferTexts.push({ time: curr_time, name: element.text });
    }
  }

  return golferTexts.map(({ time, name }) => {
    const parts = name.split(/\s+/).filter(Boolean);
    return {
      clubCaddieName: name,
      name: name,
      firstName: parts[0] ?? '',
      lastName: parts.slice(1).join(' '),
      timeSlot: time,
    };
  });
}

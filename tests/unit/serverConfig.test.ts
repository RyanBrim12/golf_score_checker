import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getDatabaseConfig,
  getGhinConfig,
  getGhinScoringConfig,
  getScoreboardConfig,
  getSweepsConfig,
} from '@/lib/serverConfig';

const requiredVariables = [
  'DATABASE_URL',
  'GHIN_USERNAME',
  'GHIN_PASSWORD',
  'GHIN_COURSE_ID',
  'SWEEPS_API_KEY',
  'CLUB_CADDIE_CLUB_ID',
  'CLUB_CADDIE_USERNAME',
  'CLUB_CADDIE_PASSWORD',
  'CLUB_CADDIE_SHEET_ID',
  'GHIN_STATE',
  'GHIN_COUNTRY',
  'GHIN_CLUB_ID',
];

beforeEach(() => {
  for (const variable of requiredVariables) vi.stubEnv(variable, '');
  vi.stubEnv('GHIN_COUNTRY', '');
  vi.stubEnv('GHIN_CLUB', '');
});

describe('GHIN configuration', () => {
  it('returns optional values only when configured', () => {
    vi.stubEnv('GHIN_USERNAME', 'test-user');
    vi.stubEnv('GHIN_PASSWORD', 'test-password');
    expect(getGhinConfig()).toEqual({
      username: 'test-user',
      password: 'test-password',
      country: undefined,
      courseId: undefined,
    });

    vi.stubEnv('GHIN_COUNTRY', 'USA');
    vi.stubEnv('GHIN_COURSE_ID', 'course-1');
    expect(getGhinConfig()).toMatchObject({ country: 'USA', courseId: 'course-1' });
  });

  it('requires scoring credentials and course ID', () => {
    vi.stubEnv('GHIN_USERNAME', 'test-user');
    vi.stubEnv('GHIN_PASSWORD', 'test-password');
    expect(() => getGhinScoringConfig()).toThrow('GHIN_COURSE_ID');

    vi.stubEnv('GHIN_COURSE_ID', 'course-1');
    expect(getGhinScoringConfig()).toEqual({
      username: 'test-user',
      password: 'test-password',
      courseId: 'course-1',
    });
  });
});

describe('scoreboard configuration', () => {
  it('lists missing required configuration and returns configured values', () => {
    expect(() => getScoreboardConfig()).toThrow(
      'Missing environment variables: CLUB_CADDIE_CLUB_ID',
    );

    for (const [variable, value] of Object.entries({
      CLUB_CADDIE_CLUB_ID: 'club-id',
      CLUB_CADDIE_USERNAME: 'club-user',
      CLUB_CADDIE_PASSWORD: 'club-password',
      CLUB_CADDIE_SHEET_ID: 'sheet-id',
      GHIN_USERNAME: 'ghin-user',
      GHIN_PASSWORD: 'ghin-password',
      GHIN_STATE: 'CA',
      GHIN_COUNTRY: 'USA',
      GHIN_CLUB_ID: 'ghin-club-id',
      GHIN_COURSE_ID: 'course-id',
      SWEEPS_API_KEY: 'test-api-key',
    })) {
      vi.stubEnv(variable, value);
    }

    vi.stubEnv('GHIN_CLUB', 'Test Club');
    expect(getScoreboardConfig()).toMatchObject({
      clubCaddie: { clubId: 'club-id', sheetId: 'sheet-id' },
      ghin: { state: 'CA', country: 'USA', club: 'Test Club' },
      sweeps: { apiKey: 'test-api-key' },
    });
  });
});

describe('database and Sweeps configuration', () => {
  it('requires the database URL', () => {
    expect(() => getDatabaseConfig()).toThrow('Missing environment variables: DATABASE_URL');
    vi.stubEnv('DATABASE_URL', 'postgresql://test:test@localhost/test');
    expect(getDatabaseConfig()).toEqual({
      connectionString: 'postgresql://test:test@localhost/test',
    });
  });

  it('requires the Sweeps API key', () => {
    expect(() => getSweepsConfig()).toThrow('Missing environment variables: SWEEPS_API_KEY');
    vi.stubEnv('SWEEPS_API_KEY', 'test-key');
    expect(getSweepsConfig()).toEqual({ apiKey: 'test-key' });
  });
});

import { describe, expect, it } from 'vitest';
import { getTestDatabaseUrl } from '../../scripts/test-db-url.mjs';

const localUrl = 'postgresql://tester:secret@localhost:54329/golf_score_test';

describe('getTestDatabaseUrl', () => {
  it('requires TEST_DATABASE_URL', () => {
    expect(() => getTestDatabaseUrl({})).toThrow('TEST_DATABASE_URL is required');
  });

  it('accepts the expected database on localhost', () => {
    expect(getTestDatabaseUrl({ TEST_DATABASE_URL: localUrl })).toBe(localUrl);
  });

  it('accepts localhost with a trailing dot', () => {
    const url = 'postgresql://tester:secret@localhost.:54329/golf_score_test';
    expect(getTestDatabaseUrl({ TEST_DATABASE_URL: url })).toBe(url);
  });

  it('rejects invalid percent-encoding in the database name', () => {
    expect(() =>
      getTestDatabaseUrl({
        TEST_DATABASE_URL: 'postgresql://tester:secret@localhost:54329/%',
      }),
    ).toThrow('valid database name');
  });

  it.each(['127.0.0.1', '[::1]'])('accepts loopback host %s', (host) => {
    const url = `postgresql://tester:secret@${host}:5432/golf_score_test`;
    expect(getTestDatabaseUrl({ TEST_DATABASE_URL: url })).toBe(url);
  });

  it('requires explicit opt-in for remote database hosts', () => {
    const url = 'postgresql://tester:secret@db.example.com:5432/golf_score_test';

    expect(() => getTestDatabaseUrl({ TEST_DATABASE_URL: url })).toThrow(
      'TEST_DATABASE_ALLOW_REMOTE=true',
    );
    expect(
      getTestDatabaseUrl({
        TEST_DATABASE_URL: url,
        TEST_DATABASE_ALLOW_REMOTE: 'true',
      }),
    ).toBe(url);
  });

  it('rejects a database name other than the dedicated test database', () => {
    const url = 'postgresql://tester:secret@localhost:5432/application';

    expect(() => getTestDatabaseUrl({ TEST_DATABASE_URL: url })).toThrow(
      'must target the golf_score_test database',
    );
  });

  it('rejects invalid URLs and non-PostgreSQL protocols', () => {
    expect(() => getTestDatabaseUrl({ TEST_DATABASE_URL: 'not a URL' })).toThrow(
      'valid PostgreSQL connection URL',
    );
    expect(() =>
      getTestDatabaseUrl({
        TEST_DATABASE_URL: 'mysql://tester:secret@localhost:3306/golf_score_test',
      }),
    ).toThrow('valid PostgreSQL connection URL');
  });

  it('rejects query parameters that could redirect the connection target', () => {
    for (const parameter of [
      'host=db.example.com',
      'hostaddr=203.0.113.1',
      'port=5432',
      'database=application',
      'service=production',
    ]) {
      expect(() =>
        getTestDatabaseUrl({
          TEST_DATABASE_URL: `${localUrl}?${parameter}`,
        }),
      ).toThrow('must not use query parameters');
    }
  });

  it('rejects a URL that targets the same database as the application URL', () => {
    expect(() =>
      getTestDatabaseUrl({
        TEST_DATABASE_URL: localUrl,
        DATABASE_URL:
          'postgres://different:credentials@127.0.0.1:54329/golf_score_test?schema=public',
      }),
    ).toThrow('same database as DATABASE_URL');
  });

  it('allows the test database to share a server with a different application database', () => {
    expect(
      getTestDatabaseUrl({
        TEST_DATABASE_URL: localUrl,
        DATABASE_URL: 'postgresql://tester:secret@127.0.0.1:54329/golf_score_ci_build',
      }),
    ).toBe(localUrl);
  });
});

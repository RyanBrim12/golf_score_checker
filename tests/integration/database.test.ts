import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { revalidateTag } from 'next/cache';
import {
  assertMatchTablesExist,
  createTestPrismaClient,
  truncateMatchTables,
} from '../setup/database';
import type { PrismaClient } from '@prisma/client';

let prisma: PrismaClient;
let database: typeof import('@/lib/database');

async function truncateMatches() {
  await truncateMatchTables(prisma);
}

beforeAll(async () => {
  prisma = createTestPrismaClient();
  await prisma.$connect();

  await assertMatchTablesExist(prisma);

  database = await import('@/lib/database');
});

beforeEach(async () => {
  await truncateMatches();
  vi.clearAllMocks();
});

afterAll(async () => {
  await database?.closeDb();
  await prisma?.$disconnect();
});

describe('GHIN match database operations', () => {
  it('creates, reads, updates, and deletes a match', async () => {
    await expect(database.createMatch({ name: 'Test Golfer', ghin: 123456 })).resolves.toBe(
      'created',
    );
    await expect(database.getMatchByName('Test Golfer')).resolves.toEqual({
      name: 'Test Golfer',
      ghin: 123456,
    });
    await expect(database.getMatchByGhin(123456)).resolves.toEqual({
      name: 'Test Golfer',
      ghin: 123456,
    });

    await expect(database.updateMatch('Test Golfer', 654321)).resolves.toBe('updated');
    await expect(database.getMatchByName('Test Golfer')).resolves.toMatchObject({
      ghin: 654321,
    });

    await expect(database.deleteMatch('Test Golfer')).resolves.toBe('deleted');
    await expect(database.getMatchByName('Test Golfer')).resolves.toBeNull();
  });

  it('supports null GHIN values', async () => {
    await expect(database.createMatch({ name: 'Unmatched Golfer', ghin: null })).resolves.toBe(
      'created',
    );
    await expect(database.getMatchByName('Unmatched Golfer')).resolves.toEqual({
      name: 'Unmatched Golfer',
      ghin: null,
    });

    await expect(database.updateMatch('Unmatched Golfer', 123456)).resolves.toBe('updated');
    await expect(database.updateMatch('Unmatched Golfer', null)).resolves.toBe('updated');
    await expect(database.getMatchByName('Unmatched Golfer')).resolves.toMatchObject({
      ghin: null,
    });
  });

  it('returns duplicate and not-found results', async () => {
    await expect(database.createMatch({ name: 'Duplicate Golfer', ghin: 111111 })).resolves.toBe(
      'created',
    );
    await expect(database.createMatch({ name: 'Duplicate Golfer', ghin: 222222 })).resolves.toBe(
      'already-exists',
    );
    await expect(database.updateMatch('Missing Golfer', 333333)).resolves.toBe('not-found');
    await expect(database.deleteMatch('Missing Golfer')).resolves.toBe('not-found');
  });

  it('handles concurrent creates as one created and one already-exists', async () => {
    const results = await Promise.all([
      database.createMatch({ name: 'Concurrent Golfer', ghin: 100001 }),
      database.createMatch({ name: 'Concurrent Golfer', ghin: 100001 }),
    ]);

    expect(results.sort()).toEqual(['already-exists', 'created']);
  });

  it('returns matches in name order', async () => {
    await database.createMatches([
      { name: 'Zulu Golfer', ghin: 300003 },
      { name: 'Alpha Golfer', ghin: 300001 },
      { name: 'Mike Golfer', ghin: 300002 },
    ]);

    await expect(database.getAllMatches()).resolves.toEqual([
      { name: 'Alpha Golfer', ghin: 300001 },
      { name: 'Mike Golfer', ghin: 300002 },
      { name: 'Zulu Golfer', ghin: 300003 },
    ]);
  });

  it('creates multiple matches in one transaction', async () => {
    await expect(
      database.createMatches([
        { name: 'Batch One', ghin: 400001 },
        { name: 'Batch Two', ghin: 400002 },
      ]),
    ).resolves.toBeUndefined();

    await expect(database.getAllMatches()).resolves.toEqual([
      { name: 'Batch One', ghin: 400001 },
      { name: 'Batch Two', ghin: 400002 },
    ]);
  });

  it('rolls back a batch containing an existing primary key', async () => {
    await database.createMatch({ name: 'Existing Batch Row', ghin: 500001 });

    await expect(
      database.createMatches([
        { name: 'Rollback One', ghin: 500002 },
        { name: 'Existing Batch Row', ghin: 500003 },
        { name: 'Rollback Three', ghin: 500004 },
      ]),
    ).rejects.toBeDefined();

    await expect(database.getMatchByName('Rollback One')).resolves.toBeNull();
    await expect(database.getMatchByName('Rollback Three')).resolves.toBeNull();
  });

  it('revalidates the GHIN match cache after successful mutations', async () => {
    await database.createMatch({ name: 'Cached Golfer', ghin: 600001 });
    expect(revalidateTag).toHaveBeenCalledWith('ghin-name-matches');

    vi.clearAllMocks();
    await database.updateMatch('Cached Golfer', 600002);
    expect(revalidateTag).toHaveBeenCalledWith('ghin-name-matches');

    vi.clearAllMocks();
    await database.deleteMatch('Cached Golfer');
    expect(revalidateTag).toHaveBeenCalledWith('ghin-name-matches');
  });

  it('does not revalidate for missing updates or deletes', async () => {
    await database.updateMatch('Missing Golfer', 700001);
    await database.deleteMatch('Missing Golfer');
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('reads the updated GHIN match value from the database', async () => {
    await database.createMatch({ name: 'Fresh Golfer', ghin: 800001 });
    await expect(database.getMatchByName('Fresh Golfer')).resolves.toMatchObject({
      ghin: 800001,
    });

    await database.updateMatch('Fresh Golfer', 800002);
    await expect(database.getMatchByName('Fresh Golfer')).resolves.toMatchObject({
      ghin: 800002,
    });
  });
});

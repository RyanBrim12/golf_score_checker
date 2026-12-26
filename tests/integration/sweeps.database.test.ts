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

beforeAll(async () => {
  prisma = createTestPrismaClient();
  await prisma.$connect();
  await assertMatchTablesExist(prisma);
  database = await import('@/lib/database');
});

beforeEach(async () => {
  await truncateMatchTables(prisma);
  vi.clearAllMocks();
});

afterAll(async () => {
  await database?.closeDb();
  await prisma?.$disconnect();
});

describe('Sweeps match database operations', () => {
  it('creates, reads, updates, and deletes a match', async () => {
    await expect(
      database.createSweepsMatch({ name: 'Test Sweeps Golfer', sweepsId: 1001 }),
    ).resolves.toBe('created');
    await expect(database.getSweepsMatchByName('Test Sweeps Golfer')).resolves.toEqual({
      name: 'Test Sweeps Golfer',
      sweepsId: 1001,
    });

    await expect(database.updateSweepsMatch('Test Sweeps Golfer', 1002)).resolves.toBe('updated');
    await expect(database.getSweepsMatchByName('Test Sweeps Golfer')).resolves.toEqual({
      name: 'Test Sweeps Golfer',
      sweepsId: 1002,
    });

    await expect(database.deleteSweepsMatch('Test Sweeps Golfer')).resolves.toBe('deleted');
    await expect(database.getSweepsMatchByName('Test Sweeps Golfer')).resolves.toBeNull();
  });

  it('supports null Sweeps IDs', async () => {
    await expect(
      database.createSweepsMatch({ name: 'Unmatched Sweeps Golfer', sweepsId: null }),
    ).resolves.toBe('created');
    await expect(database.getSweepsMatchByName('Unmatched Sweeps Golfer')).resolves.toEqual({
      name: 'Unmatched Sweeps Golfer',
      sweepsId: null,
    });

    await database.updateSweepsMatch('Unmatched Sweeps Golfer', 2001);
    await database.updateSweepsMatch('Unmatched Sweeps Golfer', null);
    await expect(database.getSweepsMatchByName('Unmatched Sweeps Golfer')).resolves.toEqual({
      name: 'Unmatched Sweeps Golfer',
      sweepsId: null,
    });
  });

  it('returns duplicate and not-found results', async () => {
    await expect(
      database.createSweepsMatch({ name: 'Duplicate Sweeps Golfer', sweepsId: 3001 }),
    ).resolves.toBe('created');
    await expect(
      database.createSweepsMatch({ name: 'Duplicate Sweeps Golfer', sweepsId: 3002 }),
    ).resolves.toBe('already-exists');
    await expect(database.updateSweepsMatch('Missing Sweeps Golfer', 3003)).resolves.toBe(
      'not-found',
    );
    await expect(database.deleteSweepsMatch('Missing Sweeps Golfer')).resolves.toBe('not-found');
  });

  it('handles concurrent Sweeps creates', async () => {
    const results = await Promise.all([
      database.createSweepsMatch({ name: 'Concurrent Sweeps Golfer', sweepsId: 4001 }),
      database.createSweepsMatch({ name: 'Concurrent Sweeps Golfer', sweepsId: 4001 }),
    ]);

    expect(results.sort()).toEqual(['already-exists', 'created']);
  });

  it('returns Sweeps matches in name order', async () => {
    await prisma.sweepsNameMatch.createMany({
      data: [
        { name: 'Zulu Sweeps Golfer', sweepsId: 5003 },
        { name: 'Alpha Sweeps Golfer', sweepsId: 5001 },
        { name: 'Mike Sweeps Golfer', sweepsId: 5002 },
      ],
    });

    await expect(database.getAllSweepsMatches()).resolves.toEqual([
      { name: 'Alpha Sweeps Golfer', sweepsId: 5001 },
      { name: 'Mike Sweeps Golfer', sweepsId: 5002 },
      { name: 'Zulu Sweeps Golfer', sweepsId: 5003 },
    ]);
  });

  it('revalidates only Sweeps cache tags after successful mutations', async () => {
    await database.createSweepsMatch({ name: 'Cached Sweeps Golfer', sweepsId: 6001 });
    expect(revalidateTag).toHaveBeenCalledWith('sweeps-name-matches');

    vi.clearAllMocks();
    await database.updateSweepsMatch('Cached Sweeps Golfer', 6002);
    expect(revalidateTag).toHaveBeenCalledWith('sweeps-name-matches');

    vi.clearAllMocks();
    await database.deleteSweepsMatch('Cached Sweeps Golfer');
    expect(revalidateTag).toHaveBeenCalledWith('sweeps-name-matches');
  });

  it('does not revalidate for missing Sweeps updates or deletes', async () => {
    await database.updateSweepsMatch('Missing Sweeps Golfer', 7001);
    await database.deleteSweepsMatch('Missing Sweeps Golfer');
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('reads the updated Sweeps match value from the database', async () => {
    await database.createSweepsMatch({ name: 'Fresh Sweeps Golfer', sweepsId: 8001 });
    await expect(database.getSweepsMatchByName('Fresh Sweeps Golfer')).resolves.toEqual({
      name: 'Fresh Sweeps Golfer',
      sweepsId: 8001,
    });

    await database.updateSweepsMatch('Fresh Sweeps Golfer', 8002);
    await expect(database.getSweepsMatchByName('Fresh Sweeps Golfer')).resolves.toEqual({
      name: 'Fresh Sweeps Golfer',
      sweepsId: 8002,
    });
  });
});

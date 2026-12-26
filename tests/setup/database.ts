import dotenv from 'dotenv';
import { getTestDatabaseUrl } from '../../scripts/test-db-url.mjs';

dotenv.config({ path: '.env.test' });
dotenv.config();

import { vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const hasValidatedTestUrl =
  process.env.TEST_DATABASE_SETUP_VALIDATED_URL === process.env.TEST_DATABASE_URL;
const validationEnvironment = hasValidatedTestUrl
  ? { ...process.env, DATABASE_URL: undefined }
  : process.env;
const testDatabaseUrl = getTestDatabaseUrl(validationEnvironment);
process.env.TEST_DATABASE_SETUP_VALIDATED_URL = testDatabaseUrl;
process.env.DATABASE_URL = testDatabaseUrl;

vi.mock('next/cache', () => ({
  unstable_cache: (callback: (...args: unknown[]) => unknown) => callback,
  revalidateTag: vi.fn(),
}));

export function createTestPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({ connectionString: testDatabaseUrl });
  return new PrismaClient({ adapter });
}

export async function truncateMatchTables(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "GhinNameMatch", "SweepsNameMatch"');
}

export async function assertMatchTablesExist(prisma: PrismaClient): Promise<void> {
  const tables = await prisma.$queryRawUnsafe<Array<{ table_name: string }>>(`
    SELECT table_name::text AS table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN ('GhinNameMatch', 'SweepsNameMatch')
  `);
  const tableNames = new Set(tables.map((table) => table.table_name));
  if (!tableNames.has('GhinNameMatch') || !tableNames.has('SweepsNameMatch')) {
    throw new Error(
      'Test migrations are missing required match tables. Run npm run test:integration.',
    );
  }
}

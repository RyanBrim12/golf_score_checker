export interface TestDatabaseEnvironment {
  [key: string]: string | undefined;
  TEST_DATABASE_URL?: string;
  TEST_DATABASE_ALLOW_REMOTE?: string;
  DATABASE_URL?: string;
}

export function getTestDatabaseUrl(environment?: TestDatabaseEnvironment): string;

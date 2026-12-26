const TEST_DATABASE_NAME = 'golf_score_test';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const TARGET_OVERRIDE_PARAMETERS = new Set([
  'database',
  'dbname',
  'host',
  'hostaddr',
  'port',
  'service',
]);

function parsePostgresUrl(value, variableName) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variableName} must be a valid PostgreSQL connection URL.`);
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw new Error(`${variableName} must be a valid PostgreSQL connection URL.`);
  }

  if (
    [...url.searchParams.keys()].some((key) => TARGET_OVERRIDE_PARAMETERS.has(key.toLowerCase()))
  ) {
    throw new Error(
      `${variableName} must not use query parameters to override its host, port, database, or service.`,
    );
  }

  let databaseName;
  try {
    databaseName = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error(`${variableName} must include a valid database name.`);
  }

  if (!databaseName) {
    throw new Error(`${variableName} must include a database name.`);
  }

  const hostname = url.hostname
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '')
    .toLowerCase();
  const isLoopback = LOOPBACK_HOSTS.has(hostname);

  return {
    databaseName,
    hostname: isLoopback ? 'loopback' : hostname,
    port: url.port || '5432',
    protocol: 'postgresql:',
  };
}

function getTargetIdentity(target) {
  return `${target.protocol}//${target.hostname}:${target.port}/${target.databaseName}`;
}

export function getTestDatabaseUrl(environment = process.env) {
  const testUrl = environment.TEST_DATABASE_URL;
  if (!testUrl) {
    throw new Error(
      'TEST_DATABASE_URL is required. Copy .env.test.example to .env.test and configure the test database.',
    );
  }

  const testTarget = parsePostgresUrl(testUrl, 'TEST_DATABASE_URL');
  if (testTarget.databaseName !== TEST_DATABASE_NAME) {
    throw new Error(`TEST_DATABASE_URL must target the ${TEST_DATABASE_NAME} database.`);
  }

  const isLoopback = testTarget.hostname === 'loopback';
  if (!isLoopback && environment.TEST_DATABASE_ALLOW_REMOTE !== 'true') {
    throw new Error(
      'TEST_DATABASE_URL must use localhost or a loopback address. For a dedicated remote test database, explicitly set TEST_DATABASE_ALLOW_REMOTE=true.',
    );
  }

  if (environment.DATABASE_URL) {
    const applicationTarget = parsePostgresUrl(environment.DATABASE_URL, 'DATABASE_URL');
    if (getTargetIdentity(testTarget) === getTargetIdentity(applicationTarget)) {
      throw new Error('TEST_DATABASE_URL must not target the same database as DATABASE_URL.');
    }
  }

  return testUrl;
}

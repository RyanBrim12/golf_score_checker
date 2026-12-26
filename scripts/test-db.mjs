import { spawn } from 'node:child_process';
import dotenv from 'dotenv';
import { getTestDatabaseUrl } from './test-db-url.mjs';

dotenv.config({ path: '.env.test' });

function run(command, args, environment) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: environment,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });

    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal) {
        reject(new Error(`${command} terminated by ${signal}`));
        return;
      }
      resolve(code ?? 1);
    });
  });
}

dotenv.config();

const testUrl = getTestDatabaseUrl(process.env);
const migrationEnvironment = { ...process.env, DATABASE_URL: testUrl };
const mode = process.argv[2] ?? 'integration';
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

let exitCode;
if (mode === 'reset') {
  exitCode = await run(
    npx,
    ['prisma', 'migrate', 'reset', '--force', '--config=./prisma/prisma.config.ts'],
    migrationEnvironment,
  );
} else {
  exitCode = await run(
    npx,
    ['prisma', 'migrate', 'deploy', '--config=./prisma/prisma.config.ts'],
    migrationEnvironment,
  );
  if (exitCode === 0) {
    exitCode = await run(
      npx,
      ['vitest', 'run', '--config', 'vitest.integration.config.ts'],
      process.env,
    );
  }
}

process.exit(exitCode);

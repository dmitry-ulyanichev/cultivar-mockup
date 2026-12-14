/**
 * Smoke test against a live database.
 *
 * Applies db/smoke_test.sql, which inserts a realistic set of rows, asserts
 * generated columns, constraints, and triggers, then rolls back.
 *
 *   npm run db:smoke
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { databaseUrl } from '../lib/env';

const here = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const sql = await readFile(path.resolve(here, 'smoke_test.sql'), 'utf8');
  const client = new pg.Client({ connectionString: databaseUrl() });
  await client.connect();

  try {
    await client.query(sql);
    console.log('smoke test passed');
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

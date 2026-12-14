/**
 * Migration runner.
 *
 * Applies db/migrations/*.sql in filename order, once each, recording a
 * checksum. Editing an applied migration is an error; add a new one.
 *
 *   npm run db:migrate
 */

import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { databaseUrl } from '../lib/env';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, 'migrations');
const connectionString = databaseUrl();

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

async function main() {
  const client = new pg.Client({ connectionString });
  await client.connect();

  try {
    await client.query(`
      create table if not exists schema_migrations (
        filename   text primary key,
        checksum   text not null,
        applied_at timestamptz not null default now()
      )
    `);

    const { rows } = await client.query<{
      filename: string;
      checksum: string;
    }>('select filename, checksum from schema_migrations');
    const applied = new Map(rows.map((r) => [r.filename, r.checksum]));

    const files = (await readdir(migrationsDir))
      .filter((name) => name.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const sql = await readFile(path.join(migrationsDir, file), 'utf8');
      const checksum = sha256(sql);
      const previous = applied.get(file);

      if (previous) {
        if (previous !== checksum) {
          throw new Error(
            `${file} changed after it was applied. Add a new migration instead.`
          );
        }
        console.log(`skip   ${file}`);
        continue;
      }

      console.log(`apply  ${file}`);
      await client.query('begin');
      try {
        await client.query(sql);
        await client.query(
          'insert into schema_migrations (filename, checksum) values ($1, $2)',
          [file, checksum]
        );
        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`${file} failed: ${message}`);
      }
    }

    console.log('up to date');
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

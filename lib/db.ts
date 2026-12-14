import { Pool } from 'pg';
import { databaseUrl } from './env';

/**
 * One pool per process. Next.js dev mode reloads modules, so the pool is
 * cached on globalThis to avoid leaking connections on every HMR pass.
 *
 * This module stays free of `server-only` because CLI scripts (migrations,
 * seeding, smoke tests) import it outside the Next bundler. App-facing query
 * modules under lib/ add the guard themselves.
 */

declare global {
  // eslint-disable-next-line no-var
  var __strainyardPool: Pool | undefined;
}

export function getPool(): Pool {
  if (!globalThis.__strainyardPool) {
    globalThis.__strainyardPool = new Pool({
      connectionString: databaseUrl(),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  return globalThis.__strainyardPool;
}

export async function query<T extends Record<string, unknown> | object>(
  text: string,
  params: unknown[] = []
) {
  const result = await getPool().query<T & Record<string, unknown>>(text, params);
  return result.rows as T[];
}

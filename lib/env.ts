/**
 * Single source of truth for the local database URL.
 *
 * Port 5434 is used because 5433 is already occupied on this machine by an
 * unrelated SSH tunnel. Override with DATABASE_URL in production.
 */
export const DEFAULT_DATABASE_URL =
  'postgres://strainyard:strainyard@localhost:5434/strainyard';

export function databaseUrl(): string {
  return process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
}

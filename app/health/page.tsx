import { Suspense } from 'react';
import { query } from '@/lib/db';

// With Cache Components enabled, uncached data must sit inside a Suspense
// boundary. This page is a diagnostic, so it always reads live values.

type Stats =
  | { ok: true; migrations: number; tables: number }
  | { ok: false; message: string };

async function getStats(): Promise<Stats> {
  try {
    const [tablesRow] = await query<{ count: string }>(
      "select count(*)::text as count from information_schema.tables where table_schema = 'public'"
    );
    const [migrationsRow] = await query<{ count: string }>(
      'select count(*)::text as count from schema_migrations'
    );

    return {
      ok: true,
      tables: Number(tablesRow.count),
      migrations: Number(migrationsRow.count),
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

async function StatsPanel() {
  const stats = await getStats();

  if (!stats.ok) {
    return (
      <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 font-mono text-sm text-red-300">
        {stats.message}
      </p>
    );
  }

  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      <div className="rounded-lg border border-white/10 bg-ink-900 p-4">
        <dt className="text-mist-500">Status</dt>
        <dd className="mt-1 font-mono text-leaf-400">connected</dd>
      </div>
      <div className="rounded-lg border border-white/10 bg-ink-900 p-4">
        <dt className="text-mist-500">Migrations applied</dt>
        <dd className="mt-1 font-mono">{stats.migrations}</dd>
      </div>
      <div className="rounded-lg border border-white/10 bg-ink-900 p-4">
        <dt className="text-mist-500">Public tables</dt>
        <dd className="mt-1 font-mono">{stats.tables}</dd>
      </div>
    </dl>
  );
}

export default function HealthPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center gap-6 px-6 py-24">
      <h1 className="font-display text-3xl font-semibold">Database health</h1>
      <Suspense
        fallback={
          <p className="font-mono text-sm text-mist-500">Checking database…</p>
        }
      >
        <StatsPanel />
      </Suspense>
    </main>
  );
}

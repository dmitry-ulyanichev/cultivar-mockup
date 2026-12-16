/** Same footprint as the idle finder module, so a streamed swap does not jump. */
export function ModuleSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[660px]">
      <div className="rounded-xl border border-white/[0.08] bg-ink-850 p-4 sm:p-5">
        <div className="h-6 w-64 animate-pulse rounded bg-white/10" />
        <div className="mt-2 h-3 w-full max-w-sm animate-pulse rounded bg-white/[0.06]" />
        <div className="mt-5 h-4 w-3/5 animate-pulse rounded bg-white/10" />
        <div className="mt-4 h-11 animate-pulse rounded-lg bg-white/[0.05]" />
      </div>
    </div>
  );
}

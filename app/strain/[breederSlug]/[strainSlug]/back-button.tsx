'use client';

import { useRouter } from 'next/navigation';

function ArrowLeftIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

/**
 * Profile back link. Uses browser history when there is any, so returning to
 * the finder restores the exact query/state the user came from instead of
 * opening a fresh finder; a direct visit falls back to /finder.
 */
export function BackButton() {
  const router = useRouter();

  const handleBack = () => {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push('/finder');
    }
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      className="inline-flex w-fit items-center gap-1.5 rounded text-xs font-medium text-mist-500 transition-colors hover:text-mist-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-leaf-400"
    >
      <ArrowLeftIcon className="h-3.5 w-3.5" />
      <span>Back</span>
    </button>
  );
}

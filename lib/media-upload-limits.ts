/** Shared media limits safe to import from client components. */
export const MEDIA_LIMITS = {
  maxFiles: 6,
  maxImageBytes: 10 * 1024 * 1024,
  maxVideoBytes: 40 * 1024 * 1024,
} as const;

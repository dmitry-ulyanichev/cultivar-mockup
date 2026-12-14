import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Recommended defaults for new App Router apps in Next 16.
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,

  // Next blocks dev-resource (HMR) requests from origins other than the one it
  // was started with. Without this, opening the app via 127.0.0.1 while the
  // server advertises localhost kills the HMR client, and hydration never
  // completes — client components look dead in `npm run dev`.
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
};

export default nextConfig;

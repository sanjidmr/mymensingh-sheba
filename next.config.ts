import type {NextConfig} from 'next';
import bundleAnalyzer from '@next/bundle-analyzer';

const isApp = process.env.BUILD_TARGET === 'app';
const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

const imageConfig: NonNullable<NextConfig['images']> = {
  formats: ['image/avif', 'image/webp'],
  minimumCacheTTL: 86400,
  qualities: [75, 85, 90],
  remotePatterns: [
    {
      protocol: 'https',
      hostname: 'picsum.photos',
      port: '',
      pathname: '/**',
    },
    {
      protocol: 'https',
      hostname: 'images.unsplash.com',
      port: '',
      pathname: '/**',
    },
    {
      protocol: 'https',
      hostname: '*.supabase.co',
      port: '',
      pathname: '/storage/v1/**',
    },
  ],
};

const nextConfig: NextConfig = {
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
  productionBrowserSourceMaps: true,
  images: imageConfig,
  reactStrictMode: true,
  experimental: {
    staticGenerationMaxConcurrency: 1,
    staticGenerationRetryCount: 2,
  },
  staticPageGenerationTimeout: 180,
  ...(!isApp
    ? {
        async headers() {
          return [
            {
              source: '/api/:path*',
              headers: [
                { key: 'Cache-Control', value: 'private, no-store, max-age=0, must-revalidate' },
              ],
            },
            {
              source: '/((?!_next/static|_next/image|api/).*)',
              headers: [
                { key: 'Cache-Control', value: 'private, no-store, max-age=0, must-revalidate' },
              ],
            },
            {
              source: '/:path*',
              headers: [
                { key: 'X-Content-Type-Options', value: 'nosniff' },
                { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
                { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
                { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
              ],
            },
            {
              source: '/_next/static/:path*',
              headers: [
                { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
              ],
            },
          ];
        },
      }
    : {}),
  typescript: {
    ignoreBuildErrors: false,
  },
  // images: imageConfig,
  output: 'standalone',
  transpilePackages: ['motion'],
  pageExtensions: isApp
    ? ['app.tsx', 'tsx', 'jsx']
    : ['web.tsx', 'web.ts', 'tsx', 'ts', 'jsx', 'js'],
  ...(isApp
    ? {
        output: 'export' as const,
        images: { ...imageConfig, unoptimized: true },
        trailingSlash: true,
      }
    : {}),
};

export default withBundleAnalyzer(nextConfig);
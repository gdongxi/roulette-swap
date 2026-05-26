/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    // wagmi/@wagmi/connectors imports several optional peer libs (porto,
    // metamask sdk, etc.) that we don't use. Treat missing ones as no-ops.
    config.resolve.fallback = {
      ...(config.resolve.fallback || {}),
      'porto/internal': false,
      'porto/wagmi': false,
      '@metamask/sdk': false,
      'pino-pretty': false,
      encoding: false,
    };
    // Suppress noisy webpack warnings from optional deps
    config.externals = config.externals || [];
    return config;
  },
};

export default nextConfig;

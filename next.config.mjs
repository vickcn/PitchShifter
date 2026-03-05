import path from 'path';

const nextConfig = {
  turbopack: {},
  webpack(config) {
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      '@': path.resolve('.'),
    };
    return config;
  },
};

export default nextConfig;

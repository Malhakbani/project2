import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  // API_URL is read at request time on the server (see lib/api.ts) so the same
  // build can be promoted between environments.
};

export default config;

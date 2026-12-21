/** @type {import('next').NextConfig} */
const nextConfig = {
  // O navegador fala só com o Next (mesma origem); o Next repassa /api/* para a API NestJS.
  async rewrites() {
    const api = process.env.API_URL || 'http://localhost:4000';
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }];
  },
};

export default nextConfig;

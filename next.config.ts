import type {NextConfig} from 'next';

/** Servidor autoritativo (server/). A API passa pela mesma origem: o cookie de sessão HttpOnly dispensa CORS. */
const GAME_SERVER_URL = process.env.GAME_SERVER_URL ?? 'http://127.0.0.1:8080';

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: '/v1/:path*', destination: `${GAME_SERVER_URL}/v1/:path*` }];
  },
  // Cabeçalhos de segurança das páginas (a API do servidor envia os seus). CSP com nonce: src/middleware.ts (/play).
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // HSTS (navegadores ignoram em http, então é inofensivo em dev). Sem includeSubDomains/preload:
          // são compromissos sobre o domínio inteiro, difíceis de desfazer — decisão do PO.
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
    ];
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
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
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;

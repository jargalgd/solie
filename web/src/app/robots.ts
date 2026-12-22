import type { MetadataRoute } from 'next';

/** Public pages are open to search engines; personal ones and the admin side are not (PLAN N-09). */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/profile', '/me', '/chat', '/offers', '/notifications', '/new', '/login', '/wants', '/api/'] }],
    sitemap: 'https://solie.mn/sitemap.xml',
  };
}

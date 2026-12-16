import type { MetadataRoute } from 'next';
import { SITE_CONFIG } from '@/content/homepage';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/privacy', '/terms'],
        disallow: ['/app', '/v1/'],
      },
    ],
    sitemap: `${SITE_CONFIG.productionUrl}/sitemap.xml`,
  };
}

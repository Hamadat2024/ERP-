import type { MetadataRoute } from 'next';
import { SITE_CONFIG } from '@/content/homepage';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_CONFIG.productionUrl;
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/terms`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
  ];
}

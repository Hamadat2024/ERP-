import React from 'react';
import { HomepageClient } from '@/components/home/HomepageClient';
import { SITE_CONFIG } from '@/content/homepage';

export default function HomePage() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_CONFIG.corporateUrl}#organization`,
        name: SITE_CONFIG.ownerName,
        url: SITE_CONFIG.corporateUrl,
      },
      {
        '@type': 'SoftwareApplication',
        name: SITE_CONFIG.productName,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: SITE_CONFIG.productionUrl,
        inLanguage: ['en', 'ar'],
        description:
          'One connected modular ERP SaaS platform for finance, sales, inventory, procurement, HR, projects, portals, and enterprise consolidation. A product owned by Value Plus.',
        publisher: {
          '@id': `${SITE_CONFIG.corporateUrl}#organization`,
        },
        creator: {
          '@id': `${SITE_CONFIG.corporateUrl}#organization`,
        },
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <HomepageClient />
    </>
  );
}

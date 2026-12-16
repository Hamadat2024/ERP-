import React from 'react';
import { HomepageClient } from '@/components/home/HomepageClient';
import { SITE_CONFIG } from '@/content/homepage';

export default function HomePage() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_CONFIG.corporateUrl}#operator`,
        name: SITE_CONFIG.operatorName,
        url: SITE_CONFIG.corporateUrl,
        email: SITE_CONFIG.contactEmail,
      },
      {
        '@type': 'SoftwareApplication',
        name: SITE_CONFIG.productName,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: SITE_CONFIG.productionUrl,
        inLanguage: ['en', 'ar'],
        description:
          'Your entire business. Beautifully connected. Modular ERP SaaS platform for finance, sales, inventory, people and operations. ERP+ is operated by Value Plus Ltd.',
        provider: {
          '@id': `${SITE_CONFIG.corporateUrl}#operator`,
        },
        publisher: {
          '@id': `${SITE_CONFIG.corporateUrl}#operator`,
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

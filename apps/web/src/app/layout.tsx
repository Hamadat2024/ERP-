import type { Metadata } from 'next';
import './globals.css';
import '../styles/homepage.css';
import { SITE_CONFIG } from '@/content/homepage';

const SITE_URL = SITE_CONFIG.productionUrl;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'ERP+ — Your Entire Business. Beautifully Connected. | Value Plus Ltd',
    template: '%s | ERP+ — Value Plus Ltd',
  },
  description:
    'Bring finance, sales, inventory, people and operations together in one flexible bilingual (EN/AR) ERP platform. ERP+ is operated by Value Plus Ltd (www.valueplus-sd.com · info@valueplus-sd.com).',
  applicationName: 'ERP+',
  authors: [{ name: SITE_CONFIG.operatorName, url: SITE_CONFIG.corporateUrl }],
  publisher: SITE_CONFIG.operatorName,
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: 'ERP+ — Operated by Value Plus Ltd',
    title: 'ERP+ — Your Entire Business. Beautifully Connected.',
    description:
      'Modular multitenant ERP SaaS platform for small, growing and large businesses. ERP+ is operated by Value Plus Ltd.',
    locale: 'en_US',
    alternateLocale: ['ar_SD', 'ar_SA'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ERP+ — Modular ERP Platform | Operated by Value Plus Ltd',
    description:
      'Bring finance, sales, inventory, people and operations together in one bilingual EN/AR platform.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body>{children}</body>
    </html>
  );
}

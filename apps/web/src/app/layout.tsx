import type { Metadata } from 'next';
import './globals.css';
import '../styles/homepage.css';
import { SITE_CONFIG } from '@/content/homepage';

const SITE_URL = SITE_CONFIG.productionUrl;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'ERP+ — One Connected Modular ERP Platform by Value Plus',
    template: '%s | ERP+ by Value Plus',
  },
  description:
    'Manage finance, sales, inventory, procurement, people and operations with ERP+. Bilingual English (LTR) and Arabic (RTL) modular ERP SaaS owned by Value Plus (www.valueplus-sd.com).',
  applicationName: 'ERP+',
  authors: [{ name: 'Value Plus', url: SITE_CONFIG.corporateUrl }],
  creator: 'Value Plus',
  publisher: 'Value Plus',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: 'ERP+ by Value Plus',
    title: 'ERP+ — One Connected Platform for Your Entire Business',
    description:
      'Modular multitenant ERP SaaS platform for small, medium and large businesses. Owned by Value Plus (www.valueplus-sd.com).',
    locale: 'en_US',
    alternateLocale: ['ar_SD', 'ar_SA'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ERP+ — Modular ERP SaaS Platform by Value Plus',
    description:
      'Connect finance, sales, inventory, procurement, HR, projects and portals in one bilingual EN/AR platform.',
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

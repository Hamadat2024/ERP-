'use client';

import React from 'react';

interface ErpPlusLogoProps {
  href?: string;
  inverted?: boolean;
  label?: string;
}

/**
 * ERP+ Modular Plus Logo (Business Model Section 12 / Implementation Prompt Section 8):
 * - Four rounded pieces representing connected business functions around a central junction.
 * - Colors: Deep Navy #142B45, Teal #16B8A6, Violet #7565D8.
 * - 250ms hover/focus convergence; static when prefers-reduced-motion: reduce.
 */
export function ErpPlusLogo({ href = '#overview', inverted = false, label = 'ERP+ Module Overview' }: ErpPlusLogoProps) {
  const navy = inverted ? '#FFFFFF' : '#142B45';
  return (
    <a href={href} className="erp-logo-link" aria-label={label}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="erp-logo-svg"
      >
        <rect className="erp-piece erp-piece-top" x="15" y="3" width="10" height="12" rx="4" fill="#16B8A6" />
        <rect className="erp-piece erp-piece-bottom" x="15" y="25" width="10" height="12" rx="4" fill={navy} />
        <rect className="erp-piece erp-piece-left" x="3" y="15" width="12" height="10" rx="4" fill="#7565D8" />
        <rect className="erp-piece erp-piece-right" x="25" y="15" width="12" height="10" rx="4" fill="#16B8A6" />
        <circle cx="20" cy="20" r="3.5" fill={navy} />
      </svg>
      <span className="erp-wordmark" style={{ color: navy }}>
        ERP<span style={{ color: '#16B8A6' }}>+</span>
      </span>
    </a>
  );
}

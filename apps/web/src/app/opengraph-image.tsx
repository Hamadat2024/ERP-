import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'ERP+ — One Connected Modular ERP Platform by Value Plus';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 64,
          background: 'linear-gradient(135deg, #0D1E32 0%, #142B45 65%, #1E3D5E 100%)',
          color: '#FFFFFF',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 12,
              background: '#16B8A6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 32,
              fontWeight: 900,
              color: '#0D1E32',
            }}
          >
            +
          </div>
          <div style={{ fontSize: 38, fontWeight: 800 }}>ERP+</div>
          <div
            style={{
              marginLeft: 'auto',
              padding: '8px 18px',
              borderRadius: 999,
              background: 'rgba(22,184,166,0.2)',
              color: '#6CE5D7',
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            A product by Value Plus
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.12 }}>
            One connected platform for your entire business.
          </div>
          <div style={{ fontSize: 26, color: '#D2DFEC', lineHeight: 1.4 }}>
            Finance · Sales · Inventory · Procurement · HR · Projects · Portals · Group Consolidation
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 22, color: '#9FB4C9' }}>
          <span>English (LTR) &amp; Modern Standard Arabic (RTL)</span>
          <span style={{ color: '#6CE5D7', fontWeight: 700 }}>www.valueplus-sd.com</span>
        </div>
      </div>
    ),
    { ...size },
  );
}

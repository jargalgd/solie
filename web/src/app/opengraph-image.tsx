import { ImageResponse } from 'next/og';

/** The link preview for pages without their own picture (PLAN N-09). Listings use their first photo. */
export const alt = 'Solie — ойр хавьдаа солилц';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{
        width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 80,
        background: '#c8fe00', color: '#141a00',
      }}>
        <div style={{ fontSize: 120, fontWeight: 800, letterSpacing: -4 }}>Solie</div>
        <div style={{ fontSize: 52, marginTop: 16 }}>Ойр хавьдаа солилц</div>
        <div style={{ fontSize: 34, marginTop: 24, opacity: 0.85 }}>Соль, зар, эсвэл үнэгүй өг · solie.mn</div>
      </div>
    ),
    size,
  );
}

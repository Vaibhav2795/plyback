import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import Script from 'next/script';
import '@fontsource-variable/inter';
import '@/styles/globals.css';
import '@/styles/pieces.css';
import { AppShell } from '@/features/shell/AppShell';
import { KofiFloat } from '@/features/support/KofiFloat';
import { GoatCounterTracker } from '@/features/shell/GoatCounterTracker';
import { GOATCOUNTER_DEBUG, GOATCOUNTER_URL } from '@/lib/analytics';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} · ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { type: 'website', siteName: SITE_NAME, title: `${SITE_NAME} · ${SITE_TAGLINE}`, description: SITE_DESCRIPTION, url: '/' },
  twitter: { card: 'summary_large_image', title: `${SITE_NAME} · ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  alternates: { canonical: '/' },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
    { media: '(prefers-color-scheme: light)', color: '#fafafa' },
  ],
};

// no_onload: GoatCounterTracker counts every page view itself. allow_local only with the development debug flag.
const GOATCOUNTER_SETTINGS = JSON.stringify(GOATCOUNTER_DEBUG ? { no_onload: true, allow_local: true } : { no_onload: true });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/* Catches Chrome's one-off install offer before the app starts. React places it in <head>. */}
        <script async src="/install-capture.js" />
        <AppShell>
          {children}
          <KofiFloat />
        </AppShell>
        {GOATCOUNTER_URL ? (
          <>
            {/* no_onload: GoatCounterTracker counts every page view itself, the first one included. */}
            <Script
              id="goatcounter"
              strategy="afterInteractive"
              data-goatcounter={GOATCOUNTER_URL}
              data-goatcounter-settings={GOATCOUNTER_SETTINGS}
              src="https://gc.zgo.at/count.js"
            />
            <Suspense fallback={null}>
              <GoatCounterTracker />
            </Suspense>
          </>
        ) : null}
      </body>
    </html>
  );
}

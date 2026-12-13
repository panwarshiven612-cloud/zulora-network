import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import Navbar from '@/components/Navbar';
import { AuthProvider } from '@/context/AuthContext';
import { getSiteOrigin } from '@/lib/seo';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

const siteUrl = getSiteOrigin();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Zulora Network — Professional Identity, Listings & Media Showcase',
    template: '%s | Zulora Network',
  },
  description:
    'Zulora Network is a LinkedIn-inspired professional and business discovery platform with searchable /u/handle identities, Cloudinary photo & heavy video showcases, listings, and real-time chat.',
  openGraph: {
    type: 'website',
    siteName: 'Zulora Network',
    title: 'Zulora Network — Professional Identity & Business Discovery',
    description:
      'Build your searchable Zulora profile, connect, publish business & service listings, and showcase work media.',
    url: siteUrl,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <body>
        <AuthProvider>
          <div className="app-shell">
            <Navbar />
            <main className="main-container">{children}</main>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}

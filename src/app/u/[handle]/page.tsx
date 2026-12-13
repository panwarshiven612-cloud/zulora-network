import type { Metadata } from 'next';
import PublicProfileClient from '@/components/PublicProfileClient';
import { getOptimizedCloudinaryUrl } from '@/lib/cloudinary';
import {
  buildProfileJsonLd,
  fetchPublicListingsForOwnerServer,
  fetchPublicProfileServer,
  getPublicProfileUrl,
  getSiteOrigin,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ handle: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { handle } = await params;
  const profile = await fetchPublicProfileServer(handle);
  const origin = getSiteOrigin();
  const profileUrl = getPublicProfileUrl(handle, origin);

  if (!profile) {
    return {
      title: `@${handle} — Profile Not Found`,
      robots: { index: false, follow: false },
    };
  }

  if (!profile.isPublic) {
    return {
      title: `Private Profile (@${profile.handle})`,
      description: 'This Zulora Network profile is private.',
      robots: { index: false, follow: false },
    };
  }

  const description =
    [profile.headline, profile.location, profile.bio].filter(Boolean).join(' · ').slice(0, 160) ||
    `View ${profile.displayName} (@${profile.handle}) on Zulora Network.`;

  const ogImage = profile.avatarUrl
    ? getOptimizedCloudinaryUrl(profile.avatarUrl, { width: 600, height: 600, crop: 'fill' })
    : undefined;

  return {
    title: `${profile.displayName} (@${profile.handle})`,
    description,
    alternates: { canonical: profileUrl },
    robots: { index: true, follow: true },
    openGraph: {
      type: 'profile',
      title: `${profile.displayName} (@${profile.handle}) | Zulora Network`,
      description,
      url: profileUrl,
      images: ogImage ? [{ url: ogImage, alt: profile.displayName }] : undefined,
    },
  };
}

export default async function PublicProfilePage({ params }: PageProps) {
  const { handle } = await params;
  const profile = await fetchPublicProfileServer(handle);
  const listings = profile?.isPublic
    ? await fetchPublicListingsForOwnerServer(profile.uid)
    : [];

  const jsonLd = profile?.isPublic ? buildProfileJsonLd(profile, listings) : null;

  return (
    <>
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/[<>&\u2028\u2029]/g, (char) => {
              const escapes: Record<string, string> = {
                '<': '\\u003c',
                '>': '\\u003e',
                '&': '\\u0026',
                '\u2028': '\\u2028',
                '\u2029': '\\u2029',
              };
              return escapes[char];
            }),
          }}
        />
      ) : null}
      <PublicProfileClient
        handle={handle}
        initialProfile={profile}
        initialListings={listings}
      />
    </>
  );
}

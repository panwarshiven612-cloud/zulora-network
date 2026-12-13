import type { MetadataRoute } from 'next';
import { fetchAllPublicProfilesServer, getPublicProfileUrl, getSiteOrigin } from '@/lib/seo';

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getSiteOrigin();
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${origin}/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${origin}/listings`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${origin}/network`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.7,
    },
  ];

  const publicProfiles = await fetchAllPublicProfilesServer(250);
  const profileEntries: MetadataRoute.Sitemap = publicProfiles.map((p) => {
    const updatedAt = p.updatedAt ? new Date(String(p.updatedAt)) : now;
    return {
      url: getPublicProfileUrl(p.handle, origin),
      lastModified: Number.isNaN(updatedAt.getTime()) ? now : updatedAt,
      changeFrequency: 'weekly',
      priority: 0.85,
    };
  });

  return [...staticEntries, ...profileEntries];
}

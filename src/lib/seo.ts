import type { ListingItem, UserProfile } from '@/types/zulora';
import { getOptimizedCloudinaryUrl } from './cloudinary';

export function getSiteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, '');
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return 'https://zulora-network.vercel.app';
}

export function getPublicProfileUrl(handle: string, origin = getSiteOrigin()): string {
  return `${origin.replace(/\/$/, '')}/u/${encodeURIComponent(handle)}`;
}

/* ==========================================================================
   Server-Side Firestore REST Readers (zero-admin-SDK SSR + sitemap.ts)
   ========================================================================== */

const FIRESTORE_PROJECT_ID =
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'zulora-networks';

const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents`;

type FirestoreValue = {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
};

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if (val.stringValue !== undefined) return val.stringValue;
  if (val.booleanValue !== undefined) return val.booleanValue;
  if (val.integerValue !== undefined) return Number(val.integerValue);
  if (val.doubleValue !== undefined) return val.doubleValue;
  if (val.timestampValue !== undefined) return val.timestampValue;
  if (val.nullValue !== undefined) return null;
  if (val.arrayValue) {
    return (val.arrayValue.values || []).map((v) => decodeFirestoreValue(v));
  }
  if (val.mapValue) {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      obj[k] = decodeFirestoreValue(v);
    }
    return obj;
  }
  return undefined;
}

function decodeFirestoreDocument<T>(docJson: {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}): T & { id: string } {
  const id = (docJson.name || '').split('/').pop() || '';
  const out: Record<string, unknown> = { id };
  for (const [key, val] of Object.entries(docJson.fields || {})) {
    out[key] = decodeFirestoreValue(val);
  }
  return out as T & { id: string };
}

export async function fetchPublicProfileServer(rawHandle: string): Promise<UserProfile | null> {
  let handle: string;
  try {
    handle = decodeURIComponent(rawHandle || '').trim().toLowerCase();
  } catch {
    return null;
  }
  if (!handle) return null;

  try {
    const handleRes = await fetch(`${FIRESTORE_REST_BASE}/handles/${encodeURIComponent(handle)}`, {
      next: { revalidate: 60 },
    });
    if (handleRes.ok) {
      const handleDoc = await handleRes.json();
      const decodedHandle = decodeFirestoreDocument<{ uid?: string }>(handleDoc);
      if (decodedHandle.uid) {
        const userRes = await fetch(
          `${FIRESTORE_REST_BASE}/users/${encodeURIComponent(decodedHandle.uid)}`,
          { next: { revalidate: 60 } }
        );
        if (userRes.ok) {
          const userDoc = await userRes.json();
          const profile = decodeFirestoreDocument<UserProfile>(userDoc);
          return { ...profile, uid: profile.uid || profile.id };
        }
      }
    }

    // Fallback structured query by handle
    const queryRes = await fetch(`${FIRESTORE_REST_BASE}:runQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'users' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'handle' },
              op: 'EQUAL',
              value: { stringValue: handle },
            },
          },
          limit: 1,
        },
      }),
      next: { revalidate: 60 },
    });

    if (!queryRes.ok) return null;
    const rows = (await queryRes.json()) as Array<{ document?: { name?: string; fields?: Record<string, FirestoreValue> } }>;
    const firstDoc = rows.find((r) => r.document)?.document;
    if (!firstDoc) return null;
    const profile = decodeFirestoreDocument<UserProfile>(firstDoc);
    return { ...profile, uid: profile.uid || profile.id };
  } catch {
    return null;
  }
}

export async function fetchPublicListingsForOwnerServer(ownerUid: string): Promise<ListingItem[]> {
  if (!ownerUid) return [];
  try {
    const res = await fetch(`${FIRESTORE_REST_BASE}:runQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'listings' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'ownerUid' },
              op: 'EQUAL',
              value: { stringValue: ownerUid },
            },
          },
          limit: 20,
        },
      }),
      next: { revalidate: 60 },
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: { name?: string; fields?: Record<string, FirestoreValue> } }>;
    return rows
      .filter((r) => r.document)
      .map((r) => decodeFirestoreDocument<ListingItem>(r.document!));
  } catch {
    return [];
  }
}

export async function fetchAllPublicProfilesServer(maxResults = 200): Promise<UserProfile[]> {
  try {
    const res = await fetch(`${FIRESTORE_REST_BASE}:runQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'users' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'isPublic' },
              op: 'EQUAL',
              value: { booleanValue: true },
            },
          },
          limit: maxResults,
        },
      }),
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: { name?: string; fields?: Record<string, FirestoreValue> } }>;
    return rows
      .filter((r) => r.document)
      .map((r) => decodeFirestoreDocument<UserProfile>(r.document!))
      .filter((p) => Boolean(p.handle));
  } catch {
    return [];
  }
}

export function buildProfileJsonLd(profile: UserProfile, listings: ListingItem[] = []) {
  const origin = getSiteOrigin();
  const profileUrl = getPublicProfileUrl(profile.handle, origin);
  const imageUrl = profile.avatarUrl
    ? getOptimizedCloudinaryUrl(profile.avatarUrl, { width: 600, height: 600, crop: 'fill' })
    : undefined;

  const schemaType = profile.entityType === 'Organization' ? 'Organization' : 'Person';
  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': schemaType,
    name: profile.displayName || `@${profile.handle}`,
    alternateName: `@${profile.handle}`,
    url: profileUrl,
    description: profile.bio || profile.headline || undefined,
    image: imageUrl,
    sameAs: profile.website ? [profile.website] : undefined,
    knowsAbout: profile.skills?.length ? profile.skills : undefined,
  };

  if (schemaType === 'Person' && profile.headline) {
    jsonLd.jobTitle = profile.headline;
  }
  if (profile.location) {
    jsonLd.address = {
      '@type': 'PostalAddress',
      addressLocality: profile.location,
    };
  }
  if (listings.length > 0) {
    jsonLd.makesOffer = listings.slice(0, 10).map((item) => ({
      '@type': 'Offer',
      name: item.title,
      category: item.category,
      description: item.description?.slice(0, 160),
    }));
  }

  return jsonLd;
}

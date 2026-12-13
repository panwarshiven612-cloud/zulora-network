import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ChatMessage,
  ChatThread,
  CloudinaryMediaItem,
  ConnectionRecord,
  ExperienceEntry,
  FeedPost,
  FollowRecord,
  ListingItem,
  NotificationItem,
  NotificationPreferences,
  PostComment,
  PrivacySettings,
  ProfileFrameMode,
  UserProfile,
} from '@/types/zulora';

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyDW69jqIYu_sfwwBk1u2VrrGY9F62uWvhY',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'zulora-networks.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'zulora-networks',
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'zulora-networks.firebasestorage.app',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '894836859382',
  appId:
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:894836859382:web:00ff9e19610ab8fa24a7d7',
};

const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const PROFILE_CATEGORIES = [
  'Software & AI Engineering',
  'Product & Design',
  'Business & Consulting',
  'Marketing & Creator Media',
  'Finance & Operations',
  'Healthcare & Biotech',
  'Education & Research',
  'Local Business & Trades',
  'Other',
] as const;

export const LISTING_CATEGORIES = [
  'Tech & AI',
  'Local Business',
  'Agency',
  'Freelance',
  'Product',
  'Education',
  'Consulting',
  'Other',
] as const;

export const DEFAULT_PRIVACY: PrivacySettings = {
  whoCanConnect: 'everyone',
  whoCanMessage: 'everyone',
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  connections: true,
  followers: true,
  messages: true,
  feedEngagement: true,
};

function shouldPreferRedirect(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /(FBAN|FBAV|Instagram|Line|MicroMessenger|Twitter|LinkedInApp|wv)/i.test(ua);
}

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/cancelled-popup-request',
  'auth/operation-not-supported-in-this-environment',
]);

export async function signInWithGoogle(): Promise<{ redirected: boolean; user: User | null }> {
  if (shouldPreferRedirect()) {
    await signInWithRedirect(auth, googleProvider);
    return { redirected: true, user: null };
  }
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return { redirected: false, user: cred.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Google sign-in popup was closed before completing.');
    }
    if (POPUP_FALLBACK_CODES.has(code)) {
      await signInWithRedirect(auth, googleProvider);
      return { redirected: true, user: null };
    }
    throw err;
  }
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  const res = await getRedirectResult(auth);
  return res?.user || null;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function formatFirebaseError(error: unknown): string {
  if (!error) return 'An unexpected error occurred.';
  const err = error as { code?: string; message?: string };
  const map: Record<string, string> = {
    'permission-denied':
      'Firestore permission denied. Apply the recommended Firestore rules in README.md to your Firebase project.',
    unavailable: 'Network or Firestore is temporarily unavailable. Please retry.',
    'auth/unauthorized-domain':
      'This domain is not authorized in Firebase Auth. Add your localhost or Vercel domain under Firebase Console → Authentication → Settings → Authorized domains.',
    'auth/network-request-failed': 'Network error during authentication. Check your connection.',
  };
  return (err.code && map[err.code]) || err.message || 'Operation failed.';
}

/* ==========================================================================
   Handles & User Profiles
   ========================================================================== */

export function normalizeHandle(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
}

export function isValidHandle(handle: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(handle);
}

export async function checkHandleAvailability(
  rawHandle: string,
  currentUid?: string
): Promise<{ available: boolean; handle: string; reason?: string }> {
  const handle = normalizeHandle(rawHandle);
  if (!isValidHandle(handle)) {
    return {
      available: false,
      handle,
      reason: 'Handle must be 3–32 characters using lowercase letters, numbers, or hyphens.',
    };
  }
  const snap = await getDoc(doc(db, 'handles', handle));
  if (!snap.exists()) return { available: true, handle };
  const owner = snap.data()?.uid;
  if (currentUid && owner === currentUid) return { available: true, handle };
  return { available: false, handle, reason: `@${handle} is already claimed.` };
}

export async function generateUniqueHandleForUser(user: User): Promise<string> {
  const baseSource = user.displayName || user.email?.split('@')[0] || 'zulora-member';
  const base = normalizeHandle(baseSource) || 'zulora-member';
  const paddedBase = base.length < 3 ? `${base}-id` : base;

  const firstTry = await checkHandleAvailability(paddedBase, user.uid);
  if (firstTry.available) return firstTry.handle;

  for (let i = 0; i < 6; i += 1) {
    const suffix = Math.floor(100 + Math.random() * 9000);
    const candidate = normalizeHandle(`${paddedBase.slice(0, 26)}-${suffix}`);
    const check = await checkHandleAvailability(candidate, user.uid);
    if (check.available) return check.handle;
  }

  return normalizeHandle(`zulora-${user.uid.slice(0, 8)}`);
}

export async function ensureUserProfileOnLogin(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const existingSnap = await getDoc(userRef);
  if (existingSnap.exists()) {
    return { uid: existingSnap.id, ...(existingSnap.data() as Omit<UserProfile, 'uid'>) };
  }

  const handle = await generateUniqueHandleForUser(user);
  const fullName = user.displayName || user.email?.split('@')[0] || 'Zulora Member';
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] || fullName;
  const lastName = parts.slice(1).join(' ');

  return saveUserProfile(user.uid, {
    email: user.email || '',
    handle,
    firstName,
    lastName,
    displayName: fullName,
    pronouns: '',
    headline: 'Member on Zulora Network',
    category: PROFILE_CATEGORIES[0],
    entityType: 'Person',
    location: '',
    website: '',
    bio: '',
    avatarUrl: user.photoURL || '',
    originalAvatarUrl: user.photoURL || '',
    avatarPublicId: '',
    coverUrl: '',
    coverPublicId: '',
    frameMode: 'original',
    skills: [],
    experience: [],
    portfolioMedia: [],
    isPublic: true,
    onboardingComplete: true,
  });
}

export async function saveUserProfile(
  uid: string,
  payload: Partial<UserProfile>
): Promise<UserProfile> {
  if (!uid) throw new Error('User ID is required.');
  const requestedHandle =
    payload.handle !== undefined ? normalizeHandle(payload.handle) : undefined;

  if (requestedHandle !== undefined && !isValidHandle(requestedHandle)) {
    throw new Error('Handle must be 3–32 characters (lowercase letters, numbers, hyphens).');
  }

  const userRef = doc(db, 'users', uid);

  const saved = await runTransaction(db, async (tx) => {
    const snap = await tx.get(userRef);
    const existing = snap.exists() ? (snap.data() as Partial<UserProfile>) : {};
    const prevHandle = existing.handle ? normalizeHandle(existing.handle) : '';
    const nextHandle = requestedHandle !== undefined ? requestedHandle : prevHandle;

    let newHandleRef = null;
    let oldHandleRef = null;

    if (nextHandle && nextHandle !== prevHandle) {
      newHandleRef = doc(db, 'handles', nextHandle);
      const handleSnap = await tx.get(newHandleRef);
      if (handleSnap.exists() && handleSnap.data()?.uid !== uid) {
        throw new Error(`Handle "@${nextHandle}" is already claimed.`);
      }
      if (prevHandle) {
        oldHandleRef = doc(db, 'handles', prevHandle);
      }
    } else if (nextHandle && !snap.exists()) {
      newHandleRef = doc(db, 'handles', nextHandle);
      const handleSnap = await tx.get(newHandleRef);
      if (handleSnap.exists() && handleSnap.data()?.uid !== uid) {
        throw new Error(`Handle "@${nextHandle}" is already claimed.`);
      }
    }

    const firstName = payload.firstName ?? existing.firstName ?? '';
    const lastName = payload.lastName ?? existing.lastName ?? '';
    const computedName = [firstName, lastName].filter(Boolean).join(' ').trim();
    const displayName = payload.displayName ?? (computedName || existing.displayName || 'Zulora Member');

    const merged: UserProfile = {
      uid,
      email: payload.email ?? existing.email ?? '',
      handle: nextHandle,
      firstName,
      lastName,
      displayName,
      pronouns: payload.pronouns ?? existing.pronouns ?? '',
      headline: payload.headline ?? existing.headline ?? '',
      category: payload.category ?? existing.category ?? PROFILE_CATEGORIES[0],
      entityType: payload.entityType ?? existing.entityType ?? 'Person',
      location: payload.location ?? existing.location ?? '',
      website: payload.website ?? existing.website ?? '',
      bio: payload.bio ?? existing.bio ?? '',
      avatarUrl: payload.avatarUrl ?? existing.avatarUrl ?? '',
      originalAvatarUrl:
        payload.originalAvatarUrl ??
        existing.originalAvatarUrl ??
        payload.avatarUrl ??
        existing.avatarUrl ??
        '',
      avatarPublicId: payload.avatarPublicId ?? existing.avatarPublicId ?? '',
      coverUrl: payload.coverUrl ?? existing.coverUrl ?? '',
      coverPublicId: payload.coverPublicId ?? existing.coverPublicId ?? '',
      frameMode: (payload.frameMode ?? existing.frameMode ?? 'original') as ProfileFrameMode,
      skills: Array.isArray(payload.skills) ? payload.skills : existing.skills || [],
      experience: Array.isArray(payload.experience) ? payload.experience : existing.experience || [],
      portfolioMedia: Array.isArray(payload.portfolioMedia)
        ? payload.portfolioMedia
        : existing.portfolioMedia || [],
      isPublic: payload.isPublic !== undefined ? payload.isPublic : (existing.isPublic ?? true),
      followersCount: existing.followersCount ?? 0,
      followingCount: existing.followingCount ?? 0,
      connectionsCount: existing.connectionsCount ?? 0,
      privacy: { ...DEFAULT_PRIVACY, ...(existing.privacy || {}), ...(payload.privacy || {}) },
      notificationPrefs: {
        ...DEFAULT_NOTIFICATION_PREFS,
        ...(existing.notificationPrefs || {}),
        ...(payload.notificationPrefs || {}),
      },
      onboardingComplete: payload.onboardingComplete ?? existing.onboardingComplete ?? true,
      createdAt: existing.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (newHandleRef) {
      tx.set(newHandleRef, { uid, handle: nextHandle, updatedAt: serverTimestamp() });
    }
    if (oldHandleRef) {
      tx.delete(oldHandleRef);
    }
    tx.set(userRef, merged, { merge: true });
    return merged;
  });

  return saved;
}

export async function getProfileByUid(uid: string): Promise<UserProfile | null> {
  if (!uid) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return { uid: snap.id, ...(snap.data() as Omit<UserProfile, 'uid'>) };
}

export async function getProfileByHandle(rawHandle: string): Promise<UserProfile | null> {
  const handle = normalizeHandle(rawHandle);
  if (!handle) return null;
  const handleSnap = await getDoc(doc(db, 'handles', handle));
  if (handleSnap.exists()) {
    const uid = handleSnap.data()?.uid as string | undefined;
    if (uid) {
      const profile = await getProfileByUid(uid);
      if (profile) return profile;
    }
  }
  const q = query(collection(db, 'users'), where('handle', '==', handle), limit(1));
  const res = await getDocs(q);
  if (res.empty) return null;
  const first = res.docs[0];
  return { uid: first.id, ...(first.data() as Omit<UserProfile, 'uid'>) };
}

export function subscribeToProfile(
  uid: string,
  callback: (profile: UserProfile | null) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  if (!uid) return () => {};
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      callback(
        snap.exists()
          ? { uid: snap.id, ...(snap.data() as Omit<UserProfile, 'uid'>) }
          : null
      );
    },
    (err) => onError?.(err)
  );
}

export async function listPublicProfiles(maxResults = 80): Promise<UserProfile[]> {
  const q = query(collection(db, 'users'), where('isPublic', '==', true), limit(maxResults));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, 'uid'>) }))
    .filter((p) => Boolean(p.handle));
}

export async function fetchProfilesByUids(uids: string[]): Promise<Record<string, UserProfile>> {
  const unique = [...new Set(uids.filter(Boolean))];
  const entries = await Promise.all(unique.map((id) => getProfileByUid(id)));
  const out: Record<string, UserProfile> = {};
  for (const p of entries) {
    if (p) out[p.uid] = p;
  }
  return out;
}

export async function upsertExperienceEntry(
  uid: string,
  current: ExperienceEntry[],
  entry: Partial<ExperienceEntry>
): Promise<ExperienceEntry[]> {
  const clean: ExperienceEntry = {
    id: entry.id || `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: String(entry.title || '').trim(),
    organization: String(entry.organization || '').trim(),
    location: String(entry.location || '').trim(),
    startDate: String(entry.startDate || '').trim(),
    endDate: entry.current ? 'Present' : String(entry.endDate || '').trim(),
    current: Boolean(entry.current),
    description: String(entry.description || '').trim(),
  };

  const next = entry.id
    ? current.map((e) => (e.id === entry.id ? clean : e))
    : [clean, ...current];

  await updateDoc(doc(db, 'users', uid), {
    experience: next,
    updatedAt: serverTimestamp(),
  });
  return next;
}

export async function deleteExperienceEntry(
  uid: string,
  current: ExperienceEntry[],
  id: string
): Promise<ExperienceEntry[]> {
  const next = current.filter((e) => e.id !== id);
  await updateDoc(doc(db, 'users', uid), {
    experience: next,
    updatedAt: serverTimestamp(),
  });
  return next;
}

/* ==========================================================================
   Notifications
   ========================================================================== */

export async function createNotification(input: {
  recipientUid: string;
  actorProfile: UserProfile;
  type: NotificationItem['type'];
  title: string;
  body?: string;
  linkHref?: string;
}): Promise<void> {
  if (!input.recipientUid || input.recipientUid === input.actorProfile.uid) return;
  try {
    await addDoc(collection(db, 'notifications'), {
      recipientUid: input.recipientUid,
      actorUid: input.actorProfile.uid,
      actorName: input.actorProfile.displayName || 'Zulora Member',
      actorHandle: input.actorProfile.handle || '',
      actorAvatar: input.actorProfile.avatarUrl || '',
      type: input.type,
      title: input.title,
      body: input.body || '',
      linkHref: input.linkHref || '/notifications',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error('A Zulora notification could not be saved.', err);
  }
}

export function subscribeToNotifications(
  uid: string,
  callback: (items: NotificationItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!uid) return () => {};
  const q = query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
        .sort((a, b) => {
          const tA = (a.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
          const tB = (b.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
          return tB - tA;
        });
      callback(list);
    },
    (err) => onError?.(err)
  );
}

export async function markNotificationRead(id: string): Promise<void> {
  await updateDoc(doc(db, 'notifications', id), { read: true });
}

export async function markAllNotificationsRead(items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  await Promise.all(unread.map((n) => updateDoc(doc(db, 'notifications', n.id), { read: true })));
}

/* ==========================================================================
   Follow / Following & Mutual Connections
   ========================================================================== */

export function getConnectionPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}

export function getFollowDocId(followerUid: string, targetUid: string): string {
  return `${followerUid}__${targetUid}`;
}

export function subscribeToConnections(
  uid: string,
  callback: (data: {
    all: ConnectionRecord[];
    accepted: ConnectionRecord[];
    incoming: ConnectionRecord[];
    outgoing: ConnectionRecord[];
  }) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!uid) return () => {};
  const q = query(collection(db, 'connections'), where('participants', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConnectionRecord, 'id'>) }));
      callback({
        all,
        accepted: all.filter((c) => c.status === 'accepted'),
        incoming: all.filter((c) => c.status === 'pending' && c.recipientUid === uid),
        outgoing: all.filter((c) => c.status === 'pending' && c.requesterUid === uid),
      });
    },
    (err) => onError?.(err)
  );
}

export function subscribeToFollows(
  uid: string,
  callback: (data: {
    following: FollowRecord[];
    followers: FollowRecord[];
    followingIds: Set<string>;
    followerIds: Set<string>;
  }) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!uid) return () => {};
  let following: FollowRecord[] = [];
  let followers: FollowRecord[] = [];

  const emit = () => {
    callback({
      following,
      followers,
      followingIds: new Set(following.map((f) => f.targetUid)),
      followerIds: new Set(followers.map((f) => f.followerUid)),
    });
  };

  const u1 = onSnapshot(
    query(collection(db, 'follows'), where('followerUid', '==', uid)),
    (snap) => {
      following = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FollowRecord, 'id'>) }));
      emit();
    },
    (err) => onError?.(err)
  );

  const u2 = onSnapshot(
    query(collection(db, 'follows'), where('targetUid', '==', uid)),
    (snap) => {
      followers = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FollowRecord, 'id'>) }));
      emit();
    },
    (err) => onError?.(err)
  );

  return () => {
    u1();
    u2();
  };
}

export async function toggleFollowUser(
  actor: UserProfile,
  target: UserProfile
): Promise<boolean> {
  if (!actor?.uid || !target?.uid || actor.uid === target.uid) return false;
  const ref = doc(db, 'follows', getFollowDocId(actor.uid, target.uid));
  const nowFollowing = await runTransaction(db, async (tx) => {
    const followSnap = await tx.get(ref);
    if (followSnap.exists()) {
      tx.delete(ref);
      return false;
    }

    tx.set(ref, {
      followerUid: actor.uid,
      targetUid: target.uid,
      createdAt: serverTimestamp(),
    });
    return true;
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', actor.uid), {
      followingCount: increment(nowFollowing ? 1 : -1),
    });
    batch.update(doc(db, 'users', target.uid), {
      followersCount: increment(nowFollowing ? 1 : -1),
    });
    await batch.commit();
  } catch (err) {
    console.error('Follow state was saved, but profile counts could not be updated.', err);
  }

  if (nowFollowing) {
    await createNotification({
      recipientUid: target.uid,
      actorProfile: actor,
      type: 'follow',
      title: `${actor.displayName} started following you`,
      body: actor.headline || '',
      linkHref: actor.handle ? `/u/${actor.handle}` : '/network',
    });
  }

  return nowFollowing;
}

export async function sendConnectionRequest(
  actor: UserProfile,
  target: UserProfile,
  note = ''
): Promise<void> {
  if (!actor?.uid || !target?.uid || actor.uid === target.uid) {
    throw new Error('Invalid connection target.');
  }

  const pairId = getConnectionPairId(actor.uid, target.uid);
  const connRef = doc(db, 'connections', pairId);
  await runTransaction(db, async (tx) => {
    const existing = await tx.get(connRef);
    if (target.privacy?.whoCanConnect === 'followers') {
      const followSnap = await tx.get(
        doc(db, 'follows', getFollowDocId(actor.uid, target.uid))
      );
      if (!followSnap.exists()) {
        throw new Error(`@${target.handle} only accepts connection requests from followers.`);
      }
    }

    if (existing.exists()) {
      const data = existing.data();
      if (data.status === 'accepted') {
        throw new Error('You are already connected.');
      }
      if (data.status === 'pending') {
        throw new Error(
          data.requesterUid === actor.uid
            ? 'A connection request is already pending.'
            : `@${target.handle} has already invited you. Accept or ignore that request instead.`
        );
      }
    }

    tx.set(connRef, {
      participants: [actor.uid, target.uid].sort(),
      requesterUid: actor.uid,
      recipientUid: target.uid,
      status: 'pending',
      note: note.trim().slice(0, 220),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  await createNotification({
    recipientUid: target.uid,
    actorProfile: actor,
    type: 'connection_request',
    title: `${actor.displayName} sent a connection invitation`,
    body: note.trim() ? `"${note.trim()}"` : 'Review in your Network invitations.',
    linkHref: '/network',
  });
}

export async function respondToConnectionRequest(
  connection: ConnectionRecord,
  currentProfile: UserProfile,
  decision: 'accepted' | 'ignored'
): Promise<void> {
  const ref = doc(db, 'connections', connection.id);
  await runTransaction(db, async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) throw new Error('This connection invitation no longer exists.');
    const data = snapshot.data();
    if (data.recipientUid !== currentProfile.uid) {
      throw new Error('Only the recipient can respond to this invitation.');
    }
    if (data.status !== 'pending') {
      throw new Error('This connection invitation has already been handled.');
    }

    tx.update(ref, { status: decision, updatedAt: serverTimestamp() });
  });

  if (decision === 'accepted') {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', connection.requesterUid), {
        connectionsCount: increment(1),
      });
      batch.update(doc(db, 'users', connection.recipientUid), {
        connectionsCount: increment(1),
      });
      await batch.commit();
    } catch (err) {
      console.error('Connection was accepted, but profile counts could not be updated.', err);
    }

    await createNotification({
      recipientUid: connection.requesterUid,
      actorProfile: currentProfile,
      type: 'connection_accepted',
      title: `${currentProfile.displayName} accepted your connection request`,
      body: 'You are now 1st-degree connections on Zulora Network.',
      linkHref: currentProfile.handle ? `/u/${currentProfile.handle}` : '/network',
    });
  }
}

export async function removeConnection(uidA: string, uidB: string): Promise<void> {
  const ref = doc(db, 'connections', getConnectionPairId(uidA, uidB));
  const wasAccepted = await runTransaction(db, async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) return false;

    const data = snapshot.data();
    if (
      !Array.isArray(data.participants) ||
      !data.participants.includes(uidA) ||
      !data.participants.includes(uidB)
    ) {
      throw new Error('This connection does not belong to both users.');
    }

    tx.delete(ref);
    return data.status === 'accepted';
  });

  if (wasAccepted) {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uidA), { connectionsCount: increment(-1) });
      batch.update(doc(db, 'users', uidB), { connectionsCount: increment(-1) });
      await batch.commit();
    } catch (err) {
      console.error('Connection was removed, but profile counts could not be updated.', err);
    }
  }
}

/* ==========================================================================
   Feed Posts & Comments
   ========================================================================== */

export function subscribeToFeedPosts(
  callback: (posts: FeedPost[]) => void,
  onError?: (err: unknown) => void,
  maxPosts = 60
): Unsubscribe {
  const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(maxPosts));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeedPost, 'id'>) })));
    },
    (err) => onError?.(err)
  );
}

export async function createFeedPost(
  author: UserProfile,
  input: {
    text: string;
    tags?: string[];
    media?: CloudinaryMediaItem[];
    visibility?: 'public' | 'connections';
  }
): Promise<string> {
  const text = input.text.trim();
  const media = input.media || [];
  if (!text && media.length === 0) {
    throw new Error('Add a message, image, or video before posting.');
  }

  const ref = await addDoc(collection(db, 'posts'), {
    authorUid: author.uid,
    authorName: author.displayName || 'Zulora Member',
    authorHandle: author.handle,
    authorHeadline: author.headline || '',
    authorAvatar: author.avatarUrl || '',
    authorFrame: author.frameMode || 'original',
    text,
    tags: [...new Set((input.tags || []).map((t) => t.trim().replace(/^#/, '')).filter(Boolean))],
    media,
    likes: [],
    likesCount: 0,
    commentsCount: 0,
    visibility: input.visibility || 'public',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function toggleLikeFeedPost(post: FeedPost, actor: UserProfile): Promise<void> {
  const postRef = doc(db, 'posts', post.id);
  const nowLiked = await runTransaction(db, async (tx) => {
    const snapshot = await tx.get(postRef);
    if (!snapshot.exists()) throw new Error('This post is no longer available.');
    const data = snapshot.data();
    const likes = Array.isArray(data.likes) ? (data.likes as string[]) : [];
    const wasLiked = likes.includes(actor.uid);
    const currentCount = Number(data.likesCount) || 0;
    tx.update(postRef, {
      likes: wasLiked ? arrayRemove(actor.uid) : arrayUnion(actor.uid),
      likesCount: Math.max(0, currentCount + (wasLiked ? -1 : 1)),
    });
    return !wasLiked;
  });

  if (nowLiked && post.authorUid !== actor.uid) {
    await createNotification({
      recipientUid: post.authorUid,
      actorProfile: actor,
      type: 'like',
      title: `${actor.displayName} liked your post`,
      body: post.text.slice(0, 90),
      linkHref: '/',
    });
  }
}

export function subscribeToPostComments(
  postId: string,
  callback: (comments: PostComment[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'posts', postId, 'comments'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostComment, 'id'>) })));
    },
    (err) => onError?.(err)
  );
}

export async function addPostComment(
  post: FeedPost,
  actor: UserProfile,
  text: string
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Comment cannot be empty.');
  const batch = writeBatch(db);
  const commentRef = doc(collection(db, 'posts', post.id, 'comments'));
  batch.set(commentRef, {
    authorUid: actor.uid,
    authorName: actor.displayName || 'Zulora Member',
    authorHandle: actor.handle,
    authorAvatar: actor.avatarUrl || '',
    text: trimmed,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'posts', post.id), { commentsCount: increment(1) });
  await batch.commit();

  if (post.authorUid !== actor.uid) {
    await createNotification({
      recipientUid: post.authorUid,
      actorProfile: actor,
      type: 'comment',
      title: `${actor.displayName} commented on your post`,
      body: trimmed.slice(0, 100),
      linkHref: '/',
    });
  }
}

export async function deleteFeedPost(postId: string): Promise<void> {
  await deleteDoc(doc(db, 'posts', postId));
}

/* ==========================================================================
   Business & Service Listings
   ========================================================================== */

export function subscribeToListings(
  callback: (items: ListingItem[]) => void,
  onError?: (err: unknown) => void,
  maxItems = 80
): Unsubscribe {
  const q = query(collection(db, 'listings'), orderBy('createdAt', 'desc'), limit(maxItems));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ListingItem, 'id'>) })));
    },
    (err) => onError?.(err)
  );
}

export async function fetchListingsByOwner(ownerUid: string): Promise<ListingItem[]> {
  const q = query(collection(db, 'listings'), where('ownerUid', '==', ownerUid), limit(30));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ListingItem, 'id'>) }));
}

export async function createListing(
  owner: UserProfile,
  input: {
    title: string;
    category: string;
    priceLabel: string;
    location: string;
    remote: boolean;
    description: string;
    tags?: string[];
    media?: CloudinaryMediaItem[];
  }
): Promise<string> {
  const title = input.title.trim();
  const description = input.description.trim();
  if (!title || !description) {
    throw new Error('Title and description are required.');
  }

  const ref = await addDoc(collection(db, 'listings'), {
    ownerUid: owner.uid,
    ownerName: owner.displayName || 'Zulora Member',
    ownerHandle: owner.handle,
    ownerAvatar: owner.avatarUrl || '',
    title,
    category: input.category || LISTING_CATEGORIES[0],
    priceLabel: input.priceLabel.trim() || 'Contact for Quote',
    location: input.location.trim() || 'Remote / Global',
    remote: Boolean(input.remote),
    description,
    tags: [...new Set((input.tags || []).map((t) => t.trim()).filter(Boolean))],
    media: input.media || [],
    savedBy: [],
    isPublic: owner.isPublic ?? true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function toggleBookmarkListing(
  listingId: string,
  uid: string,
  currentlySaved: boolean
): Promise<void> {
  await updateDoc(doc(db, 'listings', listingId), {
    savedBy: currentlySaved ? arrayRemove(uid) : arrayUnion(uid),
  });
}

export async function deleteListing(listingId: string): Promise<void> {
  await deleteDoc(doc(db, 'listings', listingId));
}

/* ==========================================================================
   Real-Time Social Chat
   ========================================================================== */

export function getChatThreadId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}

export function subscribeToChatThreads(
  uid: string,
  callback: (threads: ChatThread[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!uid) return () => {};
  const q = query(collection(db, 'chats'), where('participants', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const threads = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) }))
        .sort((a, b) => {
          const tA = (a.lastMessageAt as { toMillis?: () => number })?.toMillis?.() || 0;
          const tB = (b.lastMessageAt as { toMillis?: () => number })?.toMillis?.() || 0;
          return tB - tA;
        });
      callback(threads);
    },
    (err) => onError?.(err)
  );
}

export async function getOrCreateChatThread(
  current: UserProfile,
  target: UserProfile,
  relations: { isConnected: boolean; isFollowerOrFollowing: boolean }
): Promise<ChatThread> {
  if (current.uid === target.uid) {
    throw new Error('Cannot start a chat with yourself.');
  }

  const rule = target.privacy?.whoCanMessage || 'everyone';
  if (rule === 'off') {
    throw new Error(`@${target.handle} has disabled direct messages.`);
  }
  if (
    rule === 'connections_followers' &&
    !relations.isConnected &&
    !relations.isFollowerOrFollowing
  ) {
    throw new Error(
      `@${target.handle} only accepts messages from connections or followers.`
    );
  }

  const chatId = getChatThreadId(current.uid, target.uid);
  const ref = doc(db, 'chats', chatId);
  const existing = await getDoc(ref);

  const participantMeta = {
    [current.uid]: {
      uid: current.uid,
      displayName: current.displayName || 'Zulora Member',
      handle: current.handle,
      avatarUrl: current.avatarUrl || '',
      frameMode: current.frameMode || 'original',
    },
    [target.uid]: {
      uid: target.uid,
      displayName: target.displayName || 'Zulora Member',
      handle: target.handle,
      avatarUrl: target.avatarUrl || '',
      frameMode: target.frameMode || 'original',
    },
  };

  if (!existing.exists()) {
    await setDoc(ref, {
      participants: [current.uid, target.uid].sort(),
      participantMeta,
      lastMessage: '',
      lastMessageAt: serverTimestamp(),
      lastSenderUid: '',
      unreadBy: [],
      createdAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      [`participantMeta.${current.uid}`]: participantMeta[current.uid],
      [`participantMeta.${target.uid}`]: participantMeta[target.uid],
    });
  }

  return {
    id: chatId,
    participants: [current.uid, target.uid].sort(),
    participantMeta,
    lastMessage: existing.exists() ? (existing.data()?.lastMessage as string) || '' : '',
    lastSenderUid: existing.exists() ? (existing.data()?.lastSenderUid as string) || '' : '',
    unreadBy: existing.exists() ? (existing.data()?.unreadBy as string[]) || [] : [],
  };
}

export function subscribeToChatMessages(
  chatId: string,
  callback: (messages: ChatMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) })));
    },
    (err) => onError?.(err)
  );
}

export async function sendChatMessage(
  chatId: string,
  sender: UserProfile,
  recipientUid: string,
  input: {
    text: string;
    listingRef?: { id: string; title: string; priceLabel?: string } | null;
    mediaUrl?: string | null;
  }
): Promise<void> {
  const trimmed = input.text.trim();
  if (!trimmed && !input.mediaUrl && !input.listingRef) return;

  const batch = writeBatch(db);
  const messageRef = doc(collection(db, 'chats', chatId, 'messages'));
  batch.set(messageRef, {
    senderUid: sender.uid,
    text: trimmed,
    listingRef: input.listingRef || null,
    mediaUrl: input.mediaUrl || null,
    createdAt: serverTimestamp(),
  });

  const preview =
    trimmed ||
    (input.listingRef ? `Shared listing: ${input.listingRef.title}` : 'Shared media attachment');

  batch.update(doc(db, 'chats', chatId), {
    lastMessage: preview.slice(0, 140),
    lastMessageAt: serverTimestamp(),
    lastSenderUid: sender.uid,
    unreadBy: recipientUid ? [recipientUid] : [],
  });
  await batch.commit();

  if (recipientUid) {
    await createNotification({
      recipientUid,
      actorProfile: sender,
      type: input.listingRef ? 'listing_inquiry' : 'message',
      title: input.listingRef
        ? `${sender.displayName} inquired about "${input.listingRef.title}"`
        : `New message from ${sender.displayName}`,
      body: preview.slice(0, 90),
      linkHref: `/chat?thread=${encodeURIComponent(chatId)}`,
    });
  }
}

export async function markChatThreadRead(chatId: string, uid: string): Promise<void> {
  await updateDoc(doc(db, 'chats', chatId), {
    unreadBy: arrayRemove(uid),
  });
}

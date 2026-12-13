'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, MessageSquare, Search, UserPlus, Users, X } from 'lucide-react';
import ProfileFrameAvatar from '@/components/ProfileFrameAvatar';
import { useAuth } from '@/context/AuthContext';
import {
  fetchProfilesByUids,
  formatFirebaseError,
  getOrCreateChatThread,
  listPublicProfiles,
  removeConnection,
  respondToConnectionRequest,
  sendConnectionRequest,
  toggleFollowUser,
} from '@/lib/firebase';
import type { ConnectionRecord, UserProfile } from '@/types/zulora';

type NetworkTab = 'discover' | 'invitations' | 'connections' | 'followers' | 'following';

export default function NetworkPage() {
  const router = useRouter();
  const { user, profile, connections, follows, globalSearch, loginWithGoogle, showToast } =
    useAuth();

  const [tab, setTab] = useState<NetworkTab>('discover');
  const [localSearch, setLocalSearch] = useState('');
  const [directory, setDirectory] = useState<UserProfile[]>([]);
  const [profileMap, setProfileMap] = useState<Record<string, UserProfile>>({});

  useEffect(() => {
    listPublicProfiles(100)
      .then(setDirectory)
      .catch((err) => showToast(formatFirebaseError(err), 'error'));
  }, [showToast]);

  // Hydrate profiles referenced in connections & follows
  useEffect(() => {
    if (!user?.uid) return;
    const neededUids = new Set<string>();
    connections.all.forEach((c) => c.participants.forEach((p) => p !== user.uid && neededUids.add(p)));
    follows.following.forEach((f) => neededUids.add(f.targetUid));
    follows.followers.forEach((f) => neededUids.add(f.followerUid));

    const missing = [...neededUids].filter((id) => !profileMap[id]);
    if (missing.length > 0) {
      fetchProfilesByUids(missing).then((res) =>
        setProfileMap((prev) => ({ ...prev, ...res }))
      ).catch((err) => showToast(formatFirebaseError(err), 'error'));
    }
  }, [user?.uid, connections.all, follows.following, follows.followers, profileMap, showToast]);

  const combinedQuery = (localSearch || globalSearch).trim().toLowerCase();

  const matchProfile = useCallback((p?: UserProfile) => {
    if (!p) return false;
    if (!combinedQuery) return true;
    const hay = [p.displayName, p.handle, p.headline, p.location, p.category, ...(p.skills || [])]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(combinedQuery);
  }, [combinedQuery]);

  const connectedUidSet = useMemo(() => {
    const s = new Set<string>();
    if (!user?.uid) return s;
    connections.accepted.forEach((c) => {
      const other = c.participants.find((id) => id !== user.uid);
      if (other) s.add(other);
    });
    return s;
  }, [connections.accepted, user?.uid]);

  const pendingOutgoingSet = useMemo(
    () => new Set(connections.outgoing.map((c) => c.recipientUid)),
    [connections.outgoing]
  );

  const peopleYouMayKnow = useMemo(
    () =>
      directory
        .filter((p) => p.uid !== user?.uid && !connectedUidSet.has(p.uid))
        .filter(matchProfile),
    [directory, user?.uid, connectedUidSet, matchProfile]
  );

  const connectedProfiles = useMemo(
    () =>
      [...connectedUidSet]
        .map((id) => profileMap[id] || directory.find((d) => d.uid === id))
        .filter((p): p is UserProfile => Boolean(p))
        .filter(matchProfile),
    [connectedUidSet, profileMap, directory, matchProfile]
  );

  const followerProfiles = useMemo(
    () =>
      follows.followers
        .map((f) => profileMap[f.followerUid] || directory.find((d) => d.uid === f.followerUid))
        .filter((p): p is UserProfile => Boolean(p))
        .filter(matchProfile),
    [follows.followers, profileMap, directory, matchProfile]
  );

  const followingProfiles = useMemo(
    () =>
      follows.following
        .map((f) => profileMap[f.targetUid] || directory.find((d) => d.uid === f.targetUid))
        .filter((p): p is UserProfile => Boolean(p))
        .filter(matchProfile),
    [follows.following, profileMap, directory, matchProfile]
  );

  const handleConnect = async (target: UserProfile) => {
    if (!profile) {
      await loginWithGoogle();
      return;
    }
    try {
      await sendConnectionRequest(profile, target);
      showToast(`Invitation sent to @${target.handle}.`, 'success');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleFollow = async (target: UserProfile) => {
    if (!profile) {
      await loginWithGoogle();
      return;
    }
    try {
      const nowFollowing = await toggleFollowUser(profile, target);
      showToast(
        nowFollowing ? `Following @${target.handle}` : `Unfollowed @${target.handle}`,
        'success'
      );
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleMessage = async (target: UserProfile) => {
    if (!profile) {
      await loginWithGoogle();
      return;
    }
    try {
      const thread = await getOrCreateChatThread(profile, target, {
        isConnected: connectedUidSet.has(target.uid),
        isFollowerOrFollowing:
          follows.followingIds.has(target.uid) || follows.followerIds.has(target.uid),
      });
      router.push(`/chat?thread=${encodeURIComponent(thread.id)}`);
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleRespondToInvitation = async (
    invitation: ConnectionRecord,
    decision: 'accepted' | 'ignored'
  ) => {
    if (!profile) return;
    try {
      await respondToConnectionRequest(invitation, profile, decision);
      showToast(
        decision === 'accepted' ? 'Connection request accepted.' : 'Invitation ignored.',
        'success'
      );
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleRemoveConnection = async (targetUid: string) => {
    if (!user) return;
    try {
      await removeConnection(user.uid, targetUid);
      showToast('Connection removed.', 'info');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const renderPersonCard = (person: UserProfile) => {
    const isConnected = connectedUidSet.has(person.uid);
    const isPendingOut = pendingOutgoingSet.has(person.uid);
    const isFollowing = follows.followingIds.has(person.uid);

    return (
      <article key={person.uid} className="card stack-sm">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <Link href={`/u/${person.handle}`}>
            <ProfileFrameAvatar
              src={person.avatarUrl}
              name={person.displayName}
              frameMode={person.frameMode}
              size={54}
              showBadge
            />
          </Link>
          <div style={{ minWidth: 0, flex: 1 }}>
            <Link
              href={`/u/${person.handle}`}
              style={{ color: 'inherit', fontWeight: 700, fontSize: '0.98rem' }}
            >
              {person.displayName}
            </Link>
            <div className="small-meta">@{person.handle}</div>
            <p className="muted" style={{ marginTop: 3 }}>
              {person.headline}
            </p>
            {person.location ? (
              <div className="small-meta" style={{ marginTop: 3 }}>
                {person.location}
              </div>
            ) : null}
          </div>
        </div>

        {person.skills?.length ? (
          <div className="row wrap" style={{ gap: 5 }}>
            {person.skills.slice(0, 4).map((s) => (
              <span key={s} className="chip">
                {s}
              </span>
            ))}
          </div>
        ) : null}

        <div className="row wrap" style={{ gap: 8, marginTop: 'auto' }}>
          {isConnected ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => handleRemoveConnection(person.uid)}
            >
              Connected
            </button>
          ) : isPendingOut ? (
            <button type="button" className="btn btn-outline btn-sm" disabled>
              Pending
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => handleConnect(person)}
            >
              <UserPlus size={14} /> Connect
            </button>
          )}

          <button
            type="button"
            className={`btn btn-sm ${isFollowing ? 'btn-secondary' : 'btn-outline'}`}
            onClick={() => handleFollow(person)}
          >
            {isFollowing ? 'Following' : '+ Follow'}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => handleMessage(person)}
          >
            <MessageSquare size={14} /> Message
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="stack">
      <div className="card row-between wrap">
        <div>
          <h1 style={{ fontSize: '1.35rem' }}>My Network</h1>
          <p className="muted">
            Grow 1st-degree connections, follow creators &amp; businesses, and discover professionals.
          </p>
        </div>

        <div className="row" style={{ gap: 8 }}>
          <Search size={16} color="#64748b" />
          <input
            type="search"
            className="input"
            style={{ width: 240, padding: '7px 12px', fontSize: '0.86rem' }}
            placeholder="Search name, skills, location..."
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="row wrap" style={{ gap: 8 }}>
        {[
          { id: 'discover', label: `People You May Know (${peopleYouMayKnow.length})` },
          { id: 'invitations', label: `Invitations (${connections.incoming.length})` },
          { id: 'connections', label: `Connections (${connectedProfiles.length})` },
          { id: 'followers', label: `Followers (${followerProfiles.length})` },
          { id: 'following', label: `Following (${followingProfiles.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            className={`chip chip-btn ${tab === item.id ? 'active' : ''}`}
            onClick={() => setTab(item.id as NetworkTab)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'invitations' ? (
        <div className="stack">
          {!user ? (
            <div className="card stack-sm">
              <p className="muted">Sign in with Google to view incoming connection invitations.</p>
              <div>
                <button type="button" className="btn btn-primary btn-sm" onClick={loginWithGoogle}>
                  Continue with Google
                </button>
              </div>
            </div>
          ) : connections.incoming.length === 0 ? (
            <div className="card muted" style={{ textAlign: 'center', padding: 32 }}>
              No pending invitations right now.
            </div>
          ) : (
            connections.incoming.map((inv) => {
              const requester =
                profileMap[inv.requesterUid] || directory.find((d) => d.uid === inv.requesterUid);
              return (
                <div key={inv.id} className="card row-between wrap">
                  <div className="row">
                    <ProfileFrameAvatar
                      src={requester?.avatarUrl}
                      name={requester?.displayName || 'Member'}
                      frameMode={requester?.frameMode || 'original'}
                      size={48}
                      showBadge={false}
                    />
                    <div>
                      <Link
                        href={requester?.handle ? `/u/${requester.handle}` : '/network'}
                        style={{ fontWeight: 700, color: 'inherit' }}
                      >
                        {requester?.displayName || 'Zulora Member'}
                      </Link>
                      <div className="small-meta">
                        @{requester?.handle || 'member'} · {requester?.headline}
                      </div>
                      {inv.note ? (
                        <p className="muted" style={{ marginTop: 4 }}>
                          &ldquo;{inv.note}&rdquo;
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="row">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleRespondToInvitation(inv, 'accepted')}
                    >
                      <Check size={14} /> Accept
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleRespondToInvitation(inv, 'ignored')}
                    >
                      <X size={14} /> Ignore
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : null}

      {tab === 'discover' ? (
        <div className="listings-grid">
          {peopleYouMayKnow.length === 0 ? (
            <div className="card muted">No matching people found.</div>
          ) : (
            peopleYouMayKnow.map(renderPersonCard)
          )}
        </div>
      ) : null}

      {tab === 'connections' ? (
        <div className="listings-grid">
          {connectedProfiles.length === 0 ? (
            <div className="card stack-sm" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 32 }}>
              <Users size={28} style={{ margin: '0 auto', color: 'var(--text-muted)' }} />
              <p className="muted">No connections yet. Send invitations from People You May Know!</p>
            </div>
          ) : (
            connectedProfiles.map(renderPersonCard)
          )}
        </div>
      ) : null}

      {tab === 'followers' ? (
        <div className="listings-grid">
          {followerProfiles.length === 0 ? (
            <div className="card muted">No followers yet.</div>
          ) : (
            followerProfiles.map(renderPersonCard)
          )}
        </div>
      ) : null}

      {tab === 'following' ? (
        <div className="listings-grid">
          {followingProfiles.length === 0 ? (
            <div className="card muted">You are not following anyone yet.</div>
          ) : (
            followingProfiles.map(renderPersonCard)
          )}
        </div>
      ) : null}
    </div>
  );
}

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Briefcase, Globe, Plus, Search, Users } from 'lucide-react';
import FeedCard from '@/components/FeedCard';
import ListingModal from '@/components/ListingModal';
import PostComposer from '@/components/PostComposer';
import ProfileFrameAvatar from '@/components/ProfileFrameAvatar';
import { useAuth } from '@/context/AuthContext';
import {
  listPublicProfiles,
  subscribeToFeedPosts,
  subscribeToListings,
  toggleFollowUser,
  formatFirebaseError,
} from '@/lib/firebase';
import type { FeedPost, ListingItem, UserProfile } from '@/types/zulora';

export default function HomePage() {
  const {
    user,
    profile,
    connections,
    follows,
    globalSearch,
    setGlobalSearch,
    loginWithGoogle,
    showToast,
  } = useAuth();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [publicProfiles, setPublicProfiles] = useState<UserProfile[]>([]);
  const [listings, setListings] = useState<ListingItem[]>([]);
  const [feedFilter, setFeedFilter] = useState<'all' | 'following' | 'videos'>('all');
  const [listingModalOpen, setListingModalOpen] = useState(false);

  useEffect(() => {
    const reportError = (err: unknown) => showToast(formatFirebaseError(err), 'error');
    const u1 = subscribeToFeedPosts(setPosts, reportError);
    const u2 = subscribeToListings(setListings, reportError, 12);
    listPublicProfiles(24).then(setPublicProfiles).catch(reportError);
    return () => {
      u1();
      u2();
    };
  }, [showToast]);

  const filteredPosts = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return posts.filter((post) => {
      if (
        post.visibility === 'connections' &&
        post.authorUid !== user?.uid &&
        !connections.accepted.some((connection) =>
          connection.participants.includes(post.authorUid)
        )
      ) {
        return false;
      }
      if (feedFilter === 'following' && user?.uid) {
        const isMine = post.authorUid === user.uid;
        if (!isMine && !follows.followingIds.has(post.authorUid)) return false;
      }
      if (feedFilter === 'videos') {
        const hasVideo = post.media?.some((m) => m.resourceType === 'video');
        if (!hasVideo) return false;
      }
      if (!q) return true;
      const hay = [
        post.text,
        post.authorName,
        post.authorHandle,
        post.authorHeadline,
        ...(post.tags || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [posts, feedFilter, globalSearch, user?.uid, follows.followingIds, connections.accepted]);

  const discoveryPeople = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return publicProfiles
      .filter((p) => p.uid !== user?.uid)
      .filter((p) => {
        if (!q) return true;
        return [p.displayName, p.handle, p.headline, p.category, ...(p.skills || [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 5);
  }, [publicProfiles, user?.uid, globalSearch]);

  const handleQuickFollow = async (target: UserProfile) => {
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

  return (
    <div className="grid-3col">
      {/* Left Rail: Identity Snapshot */}
      <aside className="stack">
        {profile ? (
          <section className="card stack-sm" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="profile-cover" style={{ height: 76 }} />
            <div style={{ padding: '0 18px 18px', marginTop: -36 }}>
              <Link href={`/u/${profile.handle}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <ProfileFrameAvatar
                  src={profile.avatarUrl}
                  name={profile.displayName}
                  frameMode={profile.frameMode}
                  size={68}
                  showBadge
                />
                <h2 style={{ fontSize: '1.05rem', marginTop: 10 }}>{profile.displayName}</h2>
              </Link>
              <div className="small-meta">@{profile.handle}</div>
              <p className="muted" style={{ marginTop: 4 }}>
                {profile.headline || 'Complete your headline in Settings'}
              </p>

              <hr className="divider" style={{ margin: '12px 0' }} />

              <div className="stack-sm" style={{ fontSize: '0.84rem' }}>
                <div className="row-between">
                  <span className="muted">Connections</span>
                  <strong>{profile.connectionsCount || 0}</strong>
                </div>
                <div className="row-between">
                  <span className="muted">Followers</span>
                  <strong>{profile.followersCount || 0}</strong>
                </div>
                <div className="row-between">
                  <span className="muted">Google Indexing</span>
                  <span className={`chip ${profile.isPublic ? 'chip-emerald' : ''}`}>
                    {profile.isPublic ? 'Public' : 'Private'}
                  </span>
                </div>
              </div>

              <div className="stack-sm" style={{ marginTop: 14 }}>
                <Link href={`/u/${profile.handle}`} className="btn btn-secondary btn-sm">
                  View Public Profile
                </Link>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setListingModalOpen(true)}
                >
                  <Plus size={14} /> New Business Listing
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section className="card stack-sm">
            <h2 style={{ fontSize: '1.05rem' }}>Zulora Identity</h2>
            <p className="muted">
              Claim your <code>/u/handle</code> public profile, showcase work photos &amp; videos,
              and get indexed on Google.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={loginWithGoogle}>
              Continue with Google
            </button>
          </section>
        )}

        <section className="card stack-sm">
          <div className="row-between">
            <strong style={{ fontSize: '0.9rem' }}>Quick Links</strong>
            <Globe size={15} color="#0284c7" />
          </div>
          <Link href="/network" className="row-between muted">
            <span>Manage Connections &amp; Follows</span>
            <ArrowRight size={14} />
          </Link>
          <Link href="/listings" className="row-between muted">
            <span>Browse Service Listings</span>
            <ArrowRight size={14} />
          </Link>
          <Link href="/settings" className="row-between muted">
            <span>SEO &amp; Visibility Controls</span>
            <ArrowRight size={14} />
          </Link>
        </section>
      </aside>

      {/* Center Column: Composer + Feed */}
      <div className="stack">
        <PostComposer />

        <div className="card row-between wrap" style={{ padding: '12px 16px' }}>
          <div className="row wrap" style={{ gap: 6 }}>
            <button
              type="button"
              className={`chip chip-btn ${feedFilter === 'all' ? 'active' : ''}`}
              onClick={() => setFeedFilter('all')}
            >
              All Updates
            </button>
            {user ? (
              <button
                type="button"
                className={`chip chip-btn ${feedFilter === 'following' ? 'active' : ''}`}
                onClick={() => setFeedFilter('following')}
              >
                Following
              </button>
            ) : null}
            <button
              type="button"
              className={`chip chip-btn ${feedFilter === 'videos' ? 'active' : ''}`}
              onClick={() => setFeedFilter('videos')}
            >
              Video Showcases
            </button>
          </div>

          <div className="row" style={{ gap: 6 }}>
            <Search size={14} color="#64748b" />
            <input
              type="search"
              className="input"
              style={{ width: 170, padding: '5px 10px', fontSize: '0.82rem' }}
              placeholder="Filter feed..."
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
            />
          </div>
        </div>

        {filteredPosts.length === 0 ? (
          <div className="card stack-sm" style={{ textAlign: 'center', padding: 36 }}>
            <h3 style={{ fontSize: '1.05rem' }}>No matching posts yet</h3>
            <p className="muted">
              Publish the first project update, image gallery, or heavy demo video above!
            </p>
          </div>
        ) : (
          filteredPosts.map((post) => <FeedCard key={post.id} post={post} />)
        )}
      </div>

      {/* Right Rail: Quick Discovery (People & Listings) */}
      <aside className="stack">
        <section className="card stack-sm">
          <div className="row-between">
            <h3 style={{ fontSize: '0.96rem' }}>People &amp; Businesses</h3>
            <Link href="/network" className="small-meta" style={{ fontWeight: 600 }}>
              See all
            </Link>
          </div>

          {discoveryPeople.length === 0 ? (
            <p className="muted">Public profiles will appear here as members join.</p>
          ) : (
            <div className="stack-sm">
              {discoveryPeople.map((person) => {
                const isFollowing = follows.followingIds.has(person.uid);
                return (
                  <div
                    key={person.uid}
                    className="row-between"
                    style={{
                      paddingBottom: 10,
                      borderBottom: '1px solid var(--border)',
                      alignItems: 'flex-start',
                    }}
                  >
                    <Link
                      href={`/u/${person.handle}`}
                      className="row"
                      style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}
                    >
                      <ProfileFrameAvatar
                        src={person.avatarUrl}
                        name={person.displayName}
                        frameMode={person.frameMode}
                        size={40}
                        showBadge={false}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className="truncate" style={{ fontSize: '0.86rem', fontWeight: 700 }}>
                          {person.displayName}
                        </div>
                        <div className="small-meta truncate">@{person.handle}</div>
                        <div className="small-meta truncate" style={{ maxWidth: 135 }}>
                          {person.headline}
                        </div>
                      </div>
                    </Link>

                    <button
                      type="button"
                      className={`btn btn-sm ${isFollowing ? 'btn-secondary' : 'btn-outline'}`}
                      onClick={() => handleQuickFollow(person)}
                    >
                      {isFollowing ? 'Following' : '+ Follow'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="card stack-sm">
          <div className="row-between">
            <div className="row" style={{ gap: 6 }}>
              <Briefcase size={16} color="#0284c7" />
              <h3 style={{ fontSize: '0.96rem' }}>Featured Listings</h3>
            </div>
            <Link href="/listings" className="small-meta" style={{ fontWeight: 600 }}>
              Explore
            </Link>
          </div>

          {listings.length === 0 ? (
            <p className="muted">No listings published yet. Create one to showcase services!</p>
          ) : (
            <div className="stack-sm">
              {listings.slice(0, 4).map((l) => (
                <Link
                  key={l.id}
                  href="/listings"
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 10,
                    textDecoration: 'none',
                    color: 'inherit',
                  }}
                >
                  <div className="row-between" style={{ marginBottom: 4 }}>
                    <span className="chip chip-azure">{l.category}</span>
                    <span className="small-meta" style={{ fontWeight: 700, color: '#047857' }}>
                      {l.priceLabel}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.87rem' }}>{l.title}</div>
                  <div className="small-meta">by @{l.ownerHandle}</div>
                </Link>
              ))}
            </div>
          )}

          {user ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setListingModalOpen(true)}
            >
              <Users size={14} /> Post a Listing
            </button>
          ) : null}
        </section>
      </aside>

      <ListingModal open={listingModalOpen} onClose={() => setListingModalOpen(false)} />
    </div>
  );
}

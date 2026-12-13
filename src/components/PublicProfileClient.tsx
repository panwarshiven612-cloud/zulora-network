'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Briefcase,
  Camera,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  MapPin,
  MessageSquare,
  Plus,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import ListingCard from '@/components/ListingCard';
import MediaUploader, { OptimizedMediaView } from '@/components/MediaUploader';
import ProfileFrameAvatar, { FRAME_MODES } from '@/components/ProfileFrameAvatar';
import { useAuth } from '@/context/AuthContext';
import { getOptimizedCloudinaryUrl } from '@/lib/cloudinary';
import {
  PROFILE_CATEGORIES,
  deleteExperienceEntry,
  deleteListing,
  fetchListingsByOwner,
  formatFirebaseError,
  getOrCreateChatThread,
  getProfileByHandle,
  respondToConnectionRequest,
  saveUserProfile,
  sendConnectionRequest,
  subscribeToProfile,
  toggleBookmarkListing,
  toggleFollowUser,
  upsertExperienceEntry,
} from '@/lib/firebase';
import type {
  CloudinaryMediaItem,
  ExperienceEntry,
  ListingItem,
  ProfileFrameMode,
  UserProfile,
} from '@/types/zulora';

interface PublicProfileClientProps {
  handle: string;
  initialProfile: UserProfile | null;
  initialListings: ListingItem[];
}

export default function PublicProfileClient({
  handle,
  initialProfile,
  initialListings,
}: PublicProfileClientProps) {
  const router = useRouter();
  const { user, profile: myProfile, connections, follows, loginWithGoogle, showToast } = useAuth();

  const [viewedProfile, setViewedProfile] = useState<UserProfile | null>(initialProfile);
  const [listings, setListings] = useState<ListingItem[]>(initialListings);
  const [loading, setLoading] = useState(!initialProfile);
  const [profileLoadError, setProfileLoadError] = useState('');

  // Edit modals / inline drawers
  const [editingIntro, setEditingIntro] = useState(false);
  const [editingMedia, setEditingMedia] = useState(false);
  const [editingExp, setEditingExp] = useState<ExperienceEntry | null>(null);
  const [showExpForm, setShowExpForm] = useState(false);
  const [skillDraft, setSkillDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const [introForm, setIntroForm] = useState({
    firstName: '',
    lastName: '',
    pronouns: '',
    headline: '',
    category: PROFILE_CATEGORIES[0] as string,
    entityType: 'Person' as 'Person' | 'Organization',
    location: '',
    website: '',
    bio: '',
  });

  const [expForm, setExpForm] = useState({
    title: '',
    organization: '',
    location: '',
    startDate: '',
    endDate: '',
    current: false,
    description: '',
  });

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let mounted = true;
    setLoading(true);
    setProfileLoadError('');
    setViewedProfile(initialProfile);
    setListings(initialListings);

    async function load() {
      try {
        const fetched = await getProfileByHandle(handle);
        if (!mounted) return;
        if (fetched) {
          setViewedProfile(fetched);
          const ownerListings = await fetchListingsByOwner(fetched.uid);
          if (mounted) setListings(ownerListings);
          unsub = subscribeToProfile(
            fetched.uid,
            (live) => {
              if (live) setViewedProfile(live);
            },
            (err) => showToast(formatFirebaseError(err), 'error')
          );
        } else {
          setViewedProfile(null);
        }
      } catch (err) {
        if (mounted) {
          setProfileLoadError(formatFirebaseError(err));
          showToast(formatFirebaseError(err), 'error');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();
    return () => {
      mounted = false;
      unsub?.();
    };
  }, [handle, initialProfile, initialListings, showToast]);

  const isOwnProfile = Boolean(user?.uid && viewedProfile?.uid === user.uid);
  const effectiveProfile = isOwnProfile && myProfile ? myProfile : viewedProfile;

  const connectionRecord = useMemo(() => {
    if (!effectiveProfile?.uid || !user?.uid) return null;
    return connections.all.find((c) => c.participants.includes(effectiveProfile.uid)) || null;
  }, [connections.all, effectiveProfile?.uid, user?.uid]);

  const connectionState = useMemo(() => {
    if (!connectionRecord) return 'none';
    if (connectionRecord.status === 'accepted') return 'accepted';
    if (connectionRecord.status === 'pending') {
      return connectionRecord.requesterUid === user?.uid ? 'pending_outgoing' : 'pending_incoming';
    }
    return 'none';
  }, [connectionRecord, user?.uid]);

  const isFollowing = Boolean(effectiveProfile?.uid && follows.followingIds.has(effectiveProfile.uid));

  if (loading && !effectiveProfile) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center' }}>
        Loading profile @{handle}...
      </div>
    );
  }

  if (!effectiveProfile) {
    return (
      <div className="card stack-sm" style={{ padding: 40, textAlign: 'center' }}>
        <h1>{profileLoadError ? 'Profile could not be loaded' : `Profile @${handle} not found`}</h1>
        <p className="muted">
          {profileLoadError || 'This handle has not been claimed on Zulora Network yet.'}
        </p>
      </div>
    );
  }

  if (!effectiveProfile.isPublic && !isOwnProfile) {
    return (
      <div className="card stack-sm" style={{ padding: 40, textAlign: 'center' }}>
        <EyeOff size={32} style={{ margin: '0 auto', color: 'var(--text-muted)' }} />
        <h1>Private Profile (@{effectiveProfile.handle})</h1>
        <p className="muted">
          This member set their Zulora Identity visibility to Private and excluded it from Google Search indexing.
        </p>
      </div>
    );
  }

  const openIntroEditor = () => {
    setIntroForm({
      firstName: effectiveProfile.firstName || '',
      lastName: effectiveProfile.lastName || '',
      pronouns: effectiveProfile.pronouns || '',
      headline: effectiveProfile.headline || '',
      category: effectiveProfile.category || PROFILE_CATEGORIES[0],
      entityType: effectiveProfile.entityType || 'Person',
      location: effectiveProfile.location || '',
      website: effectiveProfile.website || '',
      bio: effectiveProfile.bio || '',
    });
    setEditingIntro((v) => !v);
  };

  const handleSaveIntro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnProfile) return;
    setSaving(true);
    try {
      await saveUserProfile(effectiveProfile.uid, introForm);
      setEditingIntro(false);
      showToast('Profile intro saved.', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchFrame = async (mode: ProfileFrameMode) => {
    if (!isOwnProfile) return;
    try {
      await saveUserProfile(effectiveProfile.uid, { frameMode: mode });
      showToast(`Photo frame updated to ${FRAME_MODES.find((f) => f.id === mode)?.label}.`, 'success');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleToggleVisibility = async () => {
    if (!isOwnProfile) return;
    try {
      const next = !effectiveProfile.isPublic;
      await saveUserProfile(effectiveProfile.uid, { isPublic: next });
      showToast(
        next ? 'Profile is now Public & eligible for Google indexing.' : 'Profile set to Private (noindex).',
        'success'
      );
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    const skill = skillDraft.trim();
    if (!skill || !isOwnProfile) return;
    const next = [...new Set([...(effectiveProfile.skills || []), skill])];
    try {
      await saveUserProfile(effectiveProfile.uid, { skills: next });
      setSkillDraft('');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleRemoveSkill = async (skill: string) => {
    if (!isOwnProfile) return;
    const next = (effectiveProfile.skills || []).filter((s) => s !== skill);
    try {
      await saveUserProfile(effectiveProfile.uid, { skills: next });
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const openNewExperience = () => {
    setEditingExp(null);
    setExpForm({
      title: '',
      organization: '',
      location: '',
      startDate: '',
      endDate: '',
      current: false,
      description: '',
    });
    setShowExpForm(true);
  };

  const handleSaveExperience = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnProfile) return;
    setSaving(true);
    try {
      await upsertExperienceEntry(effectiveProfile.uid, effectiveProfile.experience || [], {
        id: editingExp?.id,
        ...expForm,
      });
      setShowExpForm(false);
      setEditingExp(null);
      showToast('Experience updated.', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExperience = async (id: string) => {
    if (!isOwnProfile) return;
    try {
      await deleteExperienceEntry(effectiveProfile.uid, effectiveProfile.experience || [], id);
      showToast('Experience entry removed.', 'info');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleAddPortfolioMedia = async (item: CloudinaryMediaItem) => {
    if (!isOwnProfile) return;
    const next = [item, ...(effectiveProfile.portfolioMedia || [])];
    try {
      await saveUserProfile(effectiveProfile.uid, { portfolioMedia: next });
      showToast('Added media to portfolio showcase!', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleRemovePortfolioMedia = async (idx: number) => {
    if (!isOwnProfile) return;
    const next = (effectiveProfile.portfolioMedia || []).filter((_, i) => i !== idx);
    try {
      await saveUserProfile(effectiveProfile.uid, { portfolioMedia: next });
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleConnect = async () => {
    if (!myProfile) {
      await loginWithGoogle();
      return;
    }
    try {
      await sendConnectionRequest(myProfile, effectiveProfile);
      showToast(`Connection invitation sent to @${effectiveProfile.handle}.`, 'success');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleAccept = async () => {
    if (!myProfile || !connectionRecord) return;
    try {
      await respondToConnectionRequest(connectionRecord, myProfile, 'accepted');
      showToast(`Connected with @${effectiveProfile.handle}!`, 'success');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleFollow = async () => {
    if (!myProfile) {
      await loginWithGoogle();
      return;
    }
    try {
      const nowFollowing = await toggleFollowUser(myProfile, effectiveProfile);
      showToast(
        nowFollowing ? `Following @${effectiveProfile.handle}` : `Unfollowed @${effectiveProfile.handle}`,
        'success'
      );
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleMessage = async () => {
    if (!myProfile) {
      await loginWithGoogle();
      return;
    }
    try {
      const thread = await getOrCreateChatThread(myProfile, effectiveProfile, {
        isConnected: connectionState === 'accepted',
        isFollowerOrFollowing:
          follows.followingIds.has(effectiveProfile.uid) ||
          follows.followerIds.has(effectiveProfile.uid),
      });
      router.push(`/chat?thread=${encodeURIComponent(thread.id)}`);
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleCopyUrl = async () => {
    const url = `${window.location.origin}/u/${effectiveProfile.handle}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Copied ${url}`, 'success');
    } catch {
      showToast(url, 'info');
    }
  };

  const coverImg = effectiveProfile.coverUrl
    ? getOptimizedCloudinaryUrl(effectiveProfile.coverUrl, { width: 1200, height: 340, crop: 'fill' })
    : '';

  return (
    <div className="stack">
      {/* Header Card */}
      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="profile-cover">
          {coverImg ? (
            <img
              src={coverImg}
              alt={`${effectiveProfile.displayName} banner`}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : null}

          {isOwnProfile ? (
            <div style={{ position: 'absolute', top: 12, right: 12 }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ background: 'rgba(255,255,255,0.92)' }}
                onClick={() => setEditingMedia((v) => !v)}
              >
                <Camera size={14} /> Photo &amp; Frame
              </button>
            </div>
          ) : null}
        </div>

        <div style={{ padding: '0 22px 22px', marginTop: -54, position: 'relative' }}>
          <div className="row-between wrap" style={{ alignItems: 'flex-end', marginBottom: 12 }}>
            <ProfileFrameAvatar
              src={effectiveProfile.avatarUrl}
              name={effectiveProfile.displayName}
              frameMode={effectiveProfile.frameMode}
              size={104}
              showBadge
            />

            <div className="row wrap">
              {isOwnProfile ? (
                <>
                  <button type="button" className="btn btn-outline btn-sm" onClick={openIntroEditor}>
                    <Edit3 size={14} /> Edit Intro
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${effectiveProfile.isPublic ? 'btn-secondary' : 'btn-outline'}`}
                    onClick={handleToggleVisibility}
                  >
                    {effectiveProfile.isPublic ? <Eye size={14} /> : <EyeOff size={14} />}
                    {effectiveProfile.isPublic ? 'Public · Indexed' : 'Private (noindex)'}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopyUrl}>
                    <Copy size={14} /> Copy URL
                  </button>
                </>
              ) : (
                <>
                  {connectionState === 'accepted' ? (
                    <span className="chip chip-emerald">
                      <UserCheck size={14} /> Connected
                    </span>
                  ) : connectionState === 'pending_incoming' ? (
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleAccept}>
                      <Check size={14} /> Accept Invitation
                    </button>
                  ) : connectionState === 'pending_outgoing' ? (
                    <button type="button" className="btn btn-outline btn-sm" disabled>
                      Pending
                    </button>
                  ) : (
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleConnect}>
                      <UserPlus size={14} /> Connect
                    </button>
                  )}

                  <button
                    type="button"
                    className={`btn btn-sm ${isFollowing ? 'btn-secondary' : 'btn-outline'}`}
                    onClick={handleFollow}
                  >
                    {isFollowing ? 'Following' : '+ Follow'}
                  </button>

                  <button type="button" className="btn btn-outline btn-sm" onClick={handleMessage}>
                    <MessageSquare size={14} /> Message
                  </button>

                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopyUrl}>
                    <Copy size={14} />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="stack-sm">
            <div className="row wrap" style={{ gap: 8 }}>
              <h1 style={{ fontSize: '1.5rem' }}>{effectiveProfile.displayName}</h1>
              {effectiveProfile.pronouns ? (
                <span className="chip">{effectiveProfile.pronouns}</span>
              ) : null}
              <span className="chip chip-azure">@{effectiveProfile.handle}</span>
              {effectiveProfile.entityType === 'Organization' ? (
                <span className="chip">Organization</span>
              ) : null}
            </div>

            {effectiveProfile.headline ? (
              <p style={{ fontSize: '1.02rem', fontWeight: 500 }}>{effectiveProfile.headline}</p>
            ) : null}

            <div className="row wrap muted" style={{ gap: 14 }}>
              <span>{effectiveProfile.category}</span>
              {effectiveProfile.location ? (
                <span className="row" style={{ gap: 4 }}>
                  <MapPin size={14} /> {effectiveProfile.location}
                </span>
              ) : null}
              {effectiveProfile.website ? (
                <a
                  href={
                    effectiveProfile.website.startsWith('http')
                      ? effectiveProfile.website
                      : `https://${effectiveProfile.website}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="row"
                  style={{ gap: 4 }}
                >
                  <Globe size={14} /> {effectiveProfile.website.replace(/^https?:\/\//, '')}
                </a>
              ) : null}
            </div>

            <div className="row wrap" style={{ gap: 18, fontSize: '0.88rem', marginTop: 4 }}>
              <span>
                <strong>{effectiveProfile.connectionsCount || 0}</strong> Connections
              </span>
              <span>
                <strong>{effectiveProfile.followersCount || 0}</strong> Followers
              </span>
              <span>
                <strong>{effectiveProfile.followingCount || 0}</strong> Following
              </span>
            </div>

            {isOwnProfile ? (
              <div
                className="row wrap"
                style={{
                  marginTop: 8,
                  paddingTop: 10,
                  borderTop: '1px solid var(--border)',
                  gap: 8,
                }}
              >
                <span className="small-meta" style={{ fontWeight: 700 }}>
                  Photo Frame:
                </span>
                {FRAME_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`chip chip-btn ${effectiveProfile.frameMode === m.id ? 'active' : ''}`}
                    onClick={() => handleSwitchFrame(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Photo & Cover Upload Drawer */}
      {isOwnProfile && editingMedia ? (
        <section className="card stack-sm">
          <div className="row-between">
            <h2 style={{ fontSize: '1.05rem' }}>Update Profile Photo &amp; Cover Banner</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingMedia(false)}>
              Close
            </button>
          </div>
          <p className="muted">
            Your original avatar URL is preserved whenever you switch between Original, #OpenToWork, and #Hiring frames.
          </p>
          <div className="row wrap" style={{ gap: 16 }}>
            <MediaUploader
              folder="zulora_avatars"
              allowVideo={false}
              ownerUid={effectiveProfile.uid}
              buttonLabel="Upload New Avatar Photo"
              onUploaded={async (res) => {
                await saveUserProfile(effectiveProfile.uid, {
                  avatarUrl: res.secureUrl,
                  originalAvatarUrl: res.secureUrl,
                  avatarPublicId: res.publicId,
                });
                showToast('Avatar uploaded to Cloudinary!', 'success');
              }}
              onError={(msg) => showToast(msg, 'error')}
            />
            <MediaUploader
              folder="zulora_media"
              allowVideo={false}
              ownerUid={effectiveProfile.uid}
              buttonLabel="Upload Cover Banner"
              onUploaded={async (res) => {
                await saveUserProfile(effectiveProfile.uid, {
                  coverUrl: res.secureUrl,
                  coverPublicId: res.publicId,
                });
                showToast('Cover banner updated!', 'success');
              }}
              onError={(msg) => showToast(msg, 'error')}
            />
          </div>
        </section>
      ) : null}

      {/* Inline Intro Editor */}
      {isOwnProfile && editingIntro ? (
        <form className="card stack" onSubmit={handleSaveIntro}>
          <div className="row-between">
            <h2 style={{ fontSize: '1.1rem' }}>Edit Intro &amp; Bio</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingIntro(false)}>
              Cancel
            </button>
          </div>

          <div className="row wrap">
            <div className="field" style={{ flex: 1, minWidth: 160 }}>
              <label htmlFor="p-first">First Name</label>
              <input
                id="p-first"
                className="input"
                required
                value={introForm.firstName}
                onChange={(e) => setIntroForm((f) => ({ ...f, firstName: e.target.value }))}
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 160 }}>
              <label htmlFor="p-last">Last Name</label>
              <input
                id="p-last"
                className="input"
                value={introForm.lastName}
                onChange={(e) => setIntroForm((f) => ({ ...f, lastName: e.target.value }))}
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 140 }}>
              <label htmlFor="p-pronouns">Pronouns</label>
              <input
                id="p-pronouns"
                className="input"
                placeholder="They/Them, She/Her"
                value={introForm.pronouns}
                onChange={(e) => setIntroForm((f) => ({ ...f, pronouns: e.target.value }))}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="p-headline">Headline</label>
            <input
              id="p-headline"
              className="input"
              required
              value={introForm.headline}
              onChange={(e) => setIntroForm((f) => ({ ...f, headline: e.target.value }))}
            />
          </div>

          <div className="row wrap">
            <div className="field" style={{ flex: 1, minWidth: 180 }}>
              <label htmlFor="p-cat">Category</label>
              <select
                id="p-cat"
                className="select"
                value={introForm.category}
                onChange={(e) => setIntroForm((f) => ({ ...f, category: e.target.value }))}
              >
                {PROFILE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ flex: 1, minWidth: 180 }}>
              <label htmlFor="p-entity">Schema.org Type</label>
              <select
                id="p-entity"
                className="select"
                value={introForm.entityType}
                onChange={(e) =>
                  setIntroForm((f) => ({
                    ...f,
                    entityType: e.target.value as 'Person' | 'Organization',
                  }))
                }
              >
                <option value="Person">Person</option>
                <option value="Organization">Organization / Business</option>
              </select>
            </div>
          </div>

          <div className="row wrap">
            <div className="field" style={{ flex: 1, minWidth: 160 }}>
              <label htmlFor="p-location">Location / City</label>
              <input
                id="p-location"
                className="input"
                value={introForm.location}
                onChange={(e) => setIntroForm((f) => ({ ...f, location: e.target.value }))}
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 160 }}>
              <label htmlFor="p-website">Website</label>
              <input
                id="p-website"
                className="input"
                type="url"
                placeholder="https://..."
                value={introForm.website}
                onChange={(e) => setIntroForm((f) => ({ ...f, website: e.target.value }))}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="p-bio">About / Bio</label>
            <textarea
              id="p-bio"
              className="textarea"
              value={introForm.bio}
              onChange={(e) => setIntroForm((f) => ({ ...f, bio: e.target.value }))}
            />
          </div>

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      ) : null}

      <div className="grid-2col">
        <div className="stack">
          {/* About */}
          <section className="card stack-sm">
            <h2 style={{ fontSize: '1.1rem' }}>About</h2>
            <p style={{ whiteSpace: 'pre-wrap' }}>
              {effectiveProfile.bio || 'No bio added yet.'}
            </p>
          </section>

          {/* Experience */}
          <section className="card stack">
            <div className="row-between">
              <h2 style={{ fontSize: '1.1rem' }}>Experience</h2>
              {isOwnProfile ? (
                <button type="button" className="btn btn-outline btn-sm" onClick={openNewExperience}>
                  <Plus size={14} /> Add Role
                </button>
              ) : null}
            </div>

            {showExpForm && isOwnProfile ? (
              <form
                onSubmit={handleSaveExperience}
                className="stack-sm"
                style={{
                  background: 'var(--bg-subtle)',
                  padding: 14,
                  borderRadius: 12,
                  border: '1px solid var(--border)',
                }}
              >
                <div className="row wrap">
                  <input
                    className="input"
                    required
                    placeholder="Title (e.g. Senior Engineer)"
                    value={expForm.title}
                    onChange={(e) => setExpForm((f) => ({ ...f, title: e.target.value }))}
                    style={{ flex: 1, minWidth: 170 }}
                  />
                  <input
                    className="input"
                    required
                    placeholder="Organization / Company"
                    value={expForm.organization}
                    onChange={(e) => setExpForm((f) => ({ ...f, organization: e.target.value }))}
                    style={{ flex: 1, minWidth: 170 }}
                  />
                </div>
                <div className="row wrap">
                  <input
                    className="input"
                    required
                    placeholder="Start (e.g. Jan 2023)"
                    value={expForm.startDate}
                    onChange={(e) => setExpForm((f) => ({ ...f, startDate: e.target.value }))}
                    style={{ flex: 1, minWidth: 130 }}
                  />
                  {!expForm.current ? (
                    <input
                      className="input"
                      placeholder="End (e.g. Dec 2025)"
                      value={expForm.endDate}
                      onChange={(e) => setExpForm((f) => ({ ...f, endDate: e.target.value }))}
                      style={{ flex: 1, minWidth: 130 }}
                    />
                  ) : null}
                  <label className="row" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={expForm.current}
                      onChange={(e) => setExpForm((f) => ({ ...f, current: e.target.checked }))}
                    />
                    Current role
                  </label>
                </div>
                <textarea
                  className="textarea"
                  placeholder="Impact, responsibilities, or key deliverables..."
                  value={expForm.description}
                  onChange={(e) => setExpForm((f) => ({ ...f, description: e.target.value }))}
                />
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowExpForm(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    Save Role
                  </button>
                </div>
              </form>
            ) : null}

            {(effectiveProfile.experience || []).length === 0 ? (
              <p className="muted">No experience entries added yet.</p>
            ) : (
              <div className="stack">
                {effectiveProfile.experience.map((exp) => (
                  <div
                    key={exp.id}
                    className="row-between"
                    style={{
                      alignItems: 'flex-start',
                      paddingBottom: 12,
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div className="row" style={{ alignItems: 'flex-start' }}>
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 10,
                          background: 'var(--azure-50)',
                          color: 'var(--azure-600)',
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Briefcase size={18} />
                      </div>
                      <div>
                        <strong style={{ fontSize: '0.96rem' }}>{exp.title}</strong>
                        <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                          {exp.organization}
                        </div>
                        <div className="small-meta">
                          {exp.startDate} — {exp.current ? 'Present' : exp.endDate || 'Present'}
                        </div>
                        {exp.description ? (
                          <p style={{ marginTop: 6, fontSize: '0.88rem', whiteSpace: 'pre-line' }}>
                            {exp.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {isOwnProfile ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleDeleteExperience(exp.id)}
                        aria-label="Delete experience"
                      >
                        <Trash2 size={14} />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Work Portfolio Media Showcase */}
          <section className="card stack">
            <div className="row-between wrap">
              <div>
                <h2 style={{ fontSize: '1.1rem' }}>Work Photos &amp; Heavy Video Showcase</h2>
                <p className="small-meta">
                  Stored &amp; optimized via Cloudinary (<code>f_auto, q_auto</code>)
                </p>
              </div>

              {isOwnProfile ? (
                <MediaUploader
                  folder="zulora_products"
                  multiple
                  allowVideo
                  ownerUid={effectiveProfile.uid}
                  buttonLabel="Add Work Media"
                  compact
                  onUploaded={handleAddPortfolioMedia}
                  onError={(msg) => showToast(msg, 'error')}
                />
              ) : null}
            </div>

            {(effectiveProfile.portfolioMedia || []).length === 0 ? (
              <p className="muted">No portfolio images or videos uploaded yet.</p>
            ) : (
              <div className="media-gallery">
                {effectiveProfile.portfolioMedia.map((item, idx) => (
                  <div
                    key={item.publicId || idx}
                    className="media-frame"
                    style={{ position: 'relative' }}
                  >
                    <OptimizedMediaView item={item} alt={`${effectiveProfile.displayName} work`} />
                    {isOwnProfile ? (
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Remove media"
                        onClick={() => handleRemovePortfolioMedia(idx)}
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          width: 28,
                          height: 28,
                          background: 'rgba(255,255,255,0.9)',
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* User's Public Listings */}
          {listings.length > 0 ? (
            <section className="stack-sm">
              <h2 style={{ fontSize: '1.1rem' }}>Published Listings</h2>
              <div className="listings-grid">
                {listings.map((item) => (
                  <ListingCard
                    key={item.id}
                    listing={item}
                    onToggleSave={
                      myProfile
                        ? (l) =>
                            toggleBookmarkListing(
                              l.id,
                              myProfile.uid,
                              Boolean(l.savedBy?.includes(myProfile.uid))
                            )
                        : undefined
                    }
                    onDelete={isOwnProfile ? (l) => deleteListing(l.id) : undefined}
                    onMessageOwner={!isOwnProfile ? () => handleMessage() : undefined}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        {/* Right Column: Skills & Public SEO Status */}
        <aside className="stack">
          <section className="card stack-sm">
            <h2 style={{ fontSize: '1.02rem' }}>Skills &amp; Specialties</h2>

            {isOwnProfile ? (
              <form onSubmit={handleAddSkill} className="row" style={{ gap: 6 }}>
                <input
                  className="input"
                  placeholder="Add a skill..."
                  value={skillDraft}
                  onChange={(e) => setSkillDraft(e.target.value)}
                  style={{ padding: '6px 10px', fontSize: '0.84rem' }}
                />
                <button type="submit" className="btn btn-secondary btn-sm">
                  Add
                </button>
              </form>
            ) : null}

            {(effectiveProfile.skills || []).length === 0 ? (
              <p className="muted">No skills listed yet.</p>
            ) : (
              <div className="row wrap" style={{ gap: 6 }}>
                {effectiveProfile.skills.map((skill) => (
                  <span key={skill} className="chip chip-azure">
                    {skill}
                    {isOwnProfile ? (
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(skill)}
                        aria-label={`Remove ${skill}`}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          padding: 0,
                          marginLeft: 4,
                        }}
                      >
                        ×
                      </button>
                    ) : null}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="card stack-sm">
            <h2 style={{ fontSize: '1.02rem' }}>Google Search Indexing</h2>
            <p className="muted">
              Status:{' '}
              <strong>
                {effectiveProfile.isPublic
                  ? 'Indexable (Person/Organization JSON-LD + /sitemap.xml)'
                  : 'Private (noindex)'}
              </strong>
            </p>
            <code
              style={{
                fontSize: '0.76rem',
                background: 'var(--bg-subtle)',
                padding: '6px 8px',
                borderRadius: 8,
                wordBreak: 'break-all',
              }}
            >
              /u/{effectiveProfile.handle}
            </code>
          </section>
        </aside>
      </div>
    </div>
  );
}

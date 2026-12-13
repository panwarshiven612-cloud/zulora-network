'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, Check, Copy, Globe, LogOut, Shield, User } from 'lucide-react';
import ProfileFrameAvatar, { FRAME_MODES } from '@/components/ProfileFrameAvatar';
import { useAuth } from '@/context/AuthContext';
import {
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_PRIVACY,
  checkHandleAvailability,
  formatFirebaseError,
  normalizeHandle,
  saveUserProfile,
} from '@/lib/firebase';
import type { ProfileFrameMode, WhoCanConnect, WhoCanMessage } from '@/types/zulora';

type SettingsTab = 'identity' | 'visibility' | 'privacy' | 'notifications' | 'account';

export default function SettingsPage() {
  const { user, profile, loginWithGoogle, logout, showToast } = useAuth();
  const [tab, setTab] = useState<SettingsTab>('identity');
  const [saving, setSaving] = useState(false);
  const handleCheckId = useRef(0);

  // Identity state
  const [handle, setHandle] = useState('');
  const [handleStatus, setHandleStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [pronouns, setPronouns] = useState('');
  const [headline, setHeadline] = useState('');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');
  const [frameMode, setFrameMode] = useState<ProfileFrameMode>('original');

  // Visibility & privacy & notifications
  const [isPublic, setIsPublic] = useState(true);
  const [whoCanConnect, setWhoCanConnect] = useState<WhoCanConnect>('everyone');
  const [whoCanMessage, setWhoCanMessage] = useState<WhoCanMessage>('everyone');
  const [notifPrefs, setNotifPrefs] = useState(DEFAULT_NOTIFICATION_PREFS);

  useEffect(() => {
    if (!profile) return;
    setHandle(profile.handle || '');
    setFirstName(profile.firstName || '');
    setLastName(profile.lastName || '');
    setPronouns(profile.pronouns || '');
    setHeadline(profile.headline || '');
    setLocation(profile.location || '');
    setBio(profile.bio || '');
    setFrameMode(profile.frameMode || 'original');
    setIsPublic(profile.isPublic ?? true);
    setWhoCanConnect(profile.privacy?.whoCanConnect || DEFAULT_PRIVACY.whoCanConnect);
    setWhoCanMessage(profile.privacy?.whoCanMessage || DEFAULT_PRIVACY.whoCanMessage);
    setNotifPrefs({ ...DEFAULT_NOTIFICATION_PREFS, ...(profile.notificationPrefs || {}) });
  }, [profile]);

  if (!user || !profile) {
    return (
      <div className="card stack-sm" style={{ textAlign: 'center', padding: 40 }}>
        <h1>Account &amp; Settings</h1>
        <p className="muted">Sign in with Google to configure your Zulora Identity, SEO visibility, and privacy.</p>
        <div>
          <button type="button" className="btn btn-primary" onClick={loginWithGoogle}>
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  const verifyHandle = async (val: string) => {
    const clean = normalizeHandle(val);
    setHandle(clean);
    setHandleStatus(null);
    const requestId = ++handleCheckId.current;
    if (!clean) {
      return;
    }
    try {
      const res = await checkHandleAvailability(clean, profile.uid);
      if (requestId !== handleCheckId.current) return;
      setHandleStatus({
        ok: res.available,
        msg: res.available ? `@${res.handle} is available!` : res.reason || 'Unavailable',
      });
    } catch (err) {
      if (requestId !== handleCheckId.current) return;
      setHandleStatus({ ok: false, msg: 'Could not verify handle availability. Please retry.' });
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveUserProfile(profile.uid, {
        handle,
        firstName,
        lastName,
        pronouns,
        headline,
        location,
        bio,
        frameMode,
      });
      showToast('Identity & profile settings saved.', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleIndexing = async (nextPublic: boolean) => {
    setIsPublic(nextPublic);
    try {
      await saveUserProfile(profile.uid, { isPublic: nextPublic });
      showToast(
        nextPublic
          ? 'Public profile enabled — eligible for Google Search indexing & sitemap.xml.'
          : 'Profile set to Private (noindex).',
        'success'
      );
    } catch (err) {
      setIsPublic(!nextPublic);
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleSavePrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveUserProfile(profile.uid, {
        privacy: { whoCanConnect, whoCanMessage },
      });
      showToast('Privacy & social controls saved.', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleNotif = async (key: keyof typeof DEFAULT_NOTIFICATION_PREFS) => {
    const previous = notifPrefs;
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(next);
    try {
      await saveUserProfile(profile.uid, { notificationPrefs: next });
      showToast('Notification preferences updated.', 'success');
    } catch (err) {
      setNotifPrefs(previous);
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const publicUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/u/${profile.handle}`
      : `/u/${profile.handle}`;

  return (
    <div className="stack">
      <div className="card row-between wrap">
        <div>
          <h1 style={{ fontSize: '1.35rem' }}>Settings</h1>
          <p className="muted">Manage your identity, Google Search indexing, privacy, and notifications.</p>
        </div>
        <Link href={`/u/${profile.handle}`} className="btn btn-secondary btn-sm">
          View /u/{profile.handle}
        </Link>
      </div>

      <div className="row wrap" style={{ gap: 8 }}>
        {[
          { id: 'identity', label: 'Profile & Identity', icon: User },
          { id: 'visibility', label: 'Search Visibility & Google Indexing', icon: Globe },
          { id: 'privacy', label: 'Privacy & Social Controls', icon: Shield },
          { id: 'notifications', label: 'Notifications', icon: Bell },
          { id: 'account', label: 'Account & Session', icon: LogOut },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`chip chip-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id as SettingsTab)}
            >
              <Icon size={14} /> {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'identity' ? (
        <form className="card stack" onSubmit={handleSaveIdentity}>
          <div className="row" style={{ gap: 14 }}>
            <ProfileFrameAvatar
              src={profile.avatarUrl}
              name={profile.displayName}
              frameMode={frameMode}
              size={68}
              showBadge
            />
            <div className="stack-sm">
              <strong style={{ fontSize: '0.92rem' }}>Profile Frame Mode</strong>
              <div className="row wrap" style={{ gap: 6 }}>
                {FRAME_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`chip chip-btn ${frameMode === m.id ? 'active' : ''}`}
                    onClick={() => setFrameMode(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="field">
            <label htmlFor="s-handle">Unique Public Handle (/u/handle)</label>
            <input
              id="s-handle"
              className="input"
              required
              minLength={3}
              value={handle}
              onChange={(e) => verifyHandle(e.target.value)}
            />
            {handleStatus ? (
              <span
                className="small-meta"
                style={{ color: handleStatus.ok ? 'var(--emerald-700)' : 'var(--danger-700)' }}
              >
                {handleStatus.msg}
              </span>
            ) : null}
          </div>

          <div className="row wrap">
            <div className="field" style={{ flex: 1, minWidth: 160 }}>
              <label htmlFor="s-fn">First Name</label>
              <input
                id="s-fn"
                className="input"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 160 }}>
              <label htmlFor="s-ln">Last Name</label>
              <input
                id="s-ln"
                className="input"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 140 }}>
              <label htmlFor="s-pronouns">Pronouns</label>
              <input
                id="s-pronouns"
                className="input"
                value={pronouns}
                onChange={(e) => setPronouns(e.target.value)}
              />
            </div>
          </div>

          <div className="row wrap">
            <div className="field" style={{ flex: 2, minWidth: 220 }}>
              <label htmlFor="s-headline">Headline</label>
              <input
                id="s-headline"
                className="input"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 160 }}>
              <label htmlFor="s-loc">Location</label>
              <input
                id="s-loc"
                className="input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="s-bio">Bio / About</label>
            <textarea
              id="s-bio"
              className="textarea"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Check size={15} /> {saving ? 'Saving...' : 'Save Identity Settings'}
            </button>
          </div>
        </form>
      ) : null}

      {tab === 'visibility' ? (
        <section className="card stack">
          <h2 style={{ fontSize: '1.1rem' }}>Search Visibility &amp; Google Search Indexing</h2>
          <p className="muted">
            When Public Indexing is enabled, your <code>/u/{profile.handle}</code> route renders dynamic metadata,{' '}
            <code>Person</code> / <code>Organization</code> JSON-LD structured data, and appears automatically in{' '}
            <code>/sitemap.xml</code> for Google Search Console discovery.
          </p>

          <div
            className="row-between wrap"
            style={{
              padding: 14,
              borderRadius: 12,
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <div>
              <strong>Public Search Discovery</strong>
              <div className="small-meta">
                Current mode: {isPublic ? 'Public (index, follow)' : 'Private / Unlisted (noindex, nofollow)'}
              </div>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${isPublic ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => handleToggleIndexing(!isPublic)}
            >
              {isPublic ? 'Public · Switch to Private' : 'Private · Enable Public Indexing'}
            </button>
          </div>

          <div className="row wrap">
            <input readOnly className="input" value={publicUrl} style={{ flex: 1 }} />
            <button
              type="button"
              className="btn btn-outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(publicUrl);
                  showToast('Copied public profile URL.', 'success');
                } catch {
                  showToast(publicUrl, 'info');
                }
              }}
            >
              <Copy size={14} /> Copy URL
            </button>
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
              View /sitemap.xml
            </a>
          </div>
        </section>
      ) : null}

      {tab === 'privacy' ? (
        <form className="card stack" onSubmit={handleSavePrivacy}>
          <h2 style={{ fontSize: '1.1rem' }}>Privacy &amp; Social Controls</h2>

          <div className="field">
            <label htmlFor="p-conn">Who can send you connection requests</label>
            <select
              id="p-conn"
              className="select"
              value={whoCanConnect}
              onChange={(e) => setWhoCanConnect(e.target.value as WhoCanConnect)}
            >
              <option value="everyone">Everyone on Zulora Network</option>
              <option value="followers">People who follow me first</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="p-msg">Who can message you directly</label>
            <select
              id="p-msg"
              className="select"
              value={whoCanMessage}
              onChange={(e) => setWhoCanMessage(e.target.value as WhoCanMessage)}
            >
              <option value="everyone">Everyone</option>
              <option value="connections_followers">Connections &amp; Followers</option>
              <option value="off">Off (Disable incoming chat)</option>
            </select>
          </div>

          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              Save Privacy Controls
            </button>
          </div>
        </form>
      ) : null}

      {tab === 'notifications' ? (
        <section className="card stack">
          <h2 style={{ fontSize: '1.1rem' }}>Notification Preferences</h2>
          {[
            { key: 'connections', label: 'Connection invitations & acceptances' },
            { key: 'followers', label: 'New followers' },
            { key: 'messages', label: 'Direct chat & listing inquiry alerts' },
            { key: 'feedEngagement', label: 'Post likes and comments' },
          ].map((item) => {
            const k = item.key as keyof typeof DEFAULT_NOTIFICATION_PREFS;
            const enabled = notifPrefs[k];
            return (
              <div
                key={item.key}
                className="row-between"
                style={{ paddingBottom: 10, borderBottom: '1px solid var(--border)' }}
              >
                <span>{item.label}</span>
                <button
                  type="button"
                  className={`btn btn-sm ${enabled ? 'btn-secondary' : 'btn-outline'}`}
                  onClick={() => handleToggleNotif(k)}
                >
                  {enabled ? 'Enabled' : 'Muted'}
                </button>
              </div>
            );
          })}
        </section>
      ) : null}

      {tab === 'account' ? (
        <section className="card stack">
          <h2 style={{ fontSize: '1.1rem' }}>Account &amp; Google Sign-In Session</h2>
          <div className="stack-sm">
            <div>
              <span className="small-meta">Signed-in Google Email</span>
              <div style={{ fontWeight: 600 }}>{user.email}</div>
            </div>
            <div>
              <span className="small-meta">Firebase UID</span>
              <div className="small-meta">
                <code>{user.uid}</code>
              </div>
            </div>
          </div>

          <div className="row wrap">
            <button
              type="button"
              className="btn btn-outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(publicUrl);
                  showToast('Copied public URL.', 'success');
                } catch {
                  showToast(publicUrl, 'info');
                }
              }}
            >
              <Copy size={14} /> Copy Public Profile URL
            </button>
            <button type="button" className="btn btn-danger" onClick={logout}>
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}

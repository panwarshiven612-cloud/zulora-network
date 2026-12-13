'use client';

import React, { useState } from 'react';
import { Send, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { createFeedPost, formatFirebaseError } from '@/lib/firebase';
import type { CloudinaryMediaItem } from '@/types/zulora';
import MediaUploader, { OptimizedMediaView } from './MediaUploader';
import ProfileFrameAvatar from './ProfileFrameAvatar';

export default function PostComposer({ onPosted }: { onPosted?: () => void }) {
  const { user, profile, loginWithGoogle, showToast } = useAuth();
  const [text, setText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'connections'>('public');
  const [media, setMedia] = useState<CloudinaryMediaItem[]>([]);
  const [posting, setPosting] = useState(false);

  if (!user || !profile) {
    return (
      <div className="hero-banner stack-sm">
        <h2 style={{ fontSize: '1.2rem' }}>Share work updates, photos &amp; heavy demo videos</h2>
        <p className="muted">
          Sign in with Google to publish posts, build your searchable <code>/u/handle</code> identity,
          and showcase media powered by Cloudinary.
        </p>
        <div>
          <button type="button" className="btn btn-primary" onClick={loginWithGoogle}>
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && media.length === 0) return;
    setPosting(true);
    try {
      const tags = tagsText
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, '').trim())
        .filter(Boolean);

      await createFeedPost(profile, {
        text,
        tags,
        media,
        visibility,
      });

      setText('');
      setTagsText('');
      setMedia([]);
      showToast('Post published to Zulora feed.', 'success');
      onPosted?.();
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    } finally {
      setPosting(false);
    }
  };

  return (
    <form className="card stack-sm" onSubmit={handleSubmit}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <ProfileFrameAvatar
          src={profile.avatarUrl}
          name={profile.displayName}
          frameMode={profile.frameMode}
          size={44}
          showBadge={false}
        />
        <div style={{ flex: 1 }}>
          <textarea
            className="textarea"
            rows={3}
            placeholder={`Share an update, project demo, or opportunity, ${profile.firstName || profile.displayName}...`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Write a post"
          />
        </div>
      </div>

      {media.length > 0 ? (
        <div className="media-gallery">
          {media.map((m, idx) => (
            <div key={m.publicId || idx} className="media-frame" style={{ position: 'relative' }}>
              <OptimizedMediaView item={m} alt="Draft attachment" width={640} />
              <button
                type="button"
                className="icon-btn"
                aria-label="Remove attachment"
                onClick={() => setMedia((prev) => prev.filter((_, i) => i !== idx))}
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  width: 30,
                  height: 30,
                  background: 'rgba(255,255,255,0.92)',
                }}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="row wrap" style={{ gap: 10 }}>
        <input
          type="text"
          className="input"
          style={{ flex: 1, minWidth: 180, padding: '7px 12px', fontSize: '0.84rem' }}
          placeholder="Tags (e.g. #AI #NextJS #Design)"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          aria-label="Post tags"
        />
        <select
          className="select"
          style={{ width: 'auto', padding: '7px 12px', fontSize: '0.84rem' }}
          value={visibility}
          onChange={(e) => setVisibility(e.target.value as 'public' | 'connections')}
          aria-label="Post visibility"
        >
          <option value="public">Public Feed</option>
          <option value="connections">Connections Only</option>
        </select>
      </div>

      <div className="row-between wrap" style={{ paddingTop: 4 }}>
        <MediaUploader
          multiple
          allowVideo
          ownerUid={profile.uid}
          tags={['zulora-feed', profile.handle]}
          buttonLabel="Attach Photo / Heavy Video"
          compact
          onUploaded={(item) => setMedia((prev) => [...prev, item])}
          onError={(msg) => showToast(msg, 'error')}
        />

        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={posting || (!text.trim() && media.length === 0)}
        >
          <Send size={14} /> {posting ? 'Publishing...' : 'Publish Post'}
        </button>
      </div>
    </form>
  );
}

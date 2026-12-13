'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart, MessageCircle, Share2, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  addPostComment,
  deleteFeedPost,
  formatFirebaseError,
  subscribeToPostComments,
  toggleLikeFeedPost,
} from '@/lib/firebase';
import type { FeedPost, PostComment } from '@/types/zulora';
import { OptimizedMediaView } from './MediaUploader';
import ProfileFrameAvatar from './ProfileFrameAvatar';

function formatRelative(ts: unknown): string {
  if (!ts) return 'Just now';
  const maybe = ts as { toDate?: () => Date };
  const date = maybe.toDate ? maybe.toDate() : new Date(String(ts));
  const diff = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return date.toLocaleDateString();
}

export default function FeedCard({ post }: { post: FeedPost }) {
  const { user, profile, loginWithGoogle, showToast } = useAuth();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  const isLiked = Boolean(user?.uid && post.likes?.includes(user.uid));
  const isOwner = Boolean(user?.uid && post.authorUid === user.uid);

  useEffect(() => {
    if (!commentsOpen) return undefined;
    return subscribeToPostComments(post.id, setComments, (err) =>
      showToast(formatFirebaseError(err), 'error')
    );
  }, [commentsOpen, post.id, showToast]);

  const handleLike = async () => {
    if (!profile) {
      await loginWithGoogle();
      return;
    }
    try {
      await toggleLikeFeedPost(post, profile);
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      await loginWithGoogle();
      return;
    }
    if (!commentText.trim()) return;
    setSubmittingComment(true);
    try {
      await addPostComment(post, profile, commentText);
      setCommentText('');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/u/${post.authorHandle}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Copied @${post.authorHandle} profile link.`, 'success');
    } catch {
      showToast(url, 'info');
    }
  };

  const handleDelete = async () => {
    try {
      await deleteFeedPost(post.id);
      showToast('Post deleted.', 'info');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  return (
    <article className="card stack-sm">
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <Link
          href={`/u/${post.authorHandle}`}
          className="row"
          style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}
        >
          <ProfileFrameAvatar
            src={post.authorAvatar}
            name={post.authorName}
            frameMode={post.authorFrame || 'original'}
            size={46}
            showBadge
          />
          <div style={{ minWidth: 0 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              <strong style={{ fontSize: '0.95rem' }}>{post.authorName}</strong>
              <span className="small-meta">@{post.authorHandle}</span>
            </div>
            {post.authorHeadline ? (
              <div className="small-meta truncate" style={{ maxWidth: 380 }}>
                {post.authorHeadline}
              </div>
            ) : null}
            <div className="small-meta">
              {formatRelative(post.createdAt)} ·{' '}
              {post.visibility === 'connections' ? 'Connections' : 'Public'}
            </div>
          </div>
        </Link>

        {isOwner ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleDelete}
            aria-label="Delete post"
          >
            <Trash2 size={15} />
          </button>
        ) : null}
      </div>

      {post.text ? (
        <p style={{ whiteSpace: 'pre-wrap', fontSize: '0.94rem' }}>{post.text}</p>
      ) : null}

      {post.tags?.length ? (
        <div className="row wrap" style={{ gap: 6 }}>
          {post.tags.map((tag) => (
            <span key={tag} className="chip chip-azure">
              #{tag}
            </span>
          ))}
        </div>
      ) : null}

      {post.media?.length ? (
        <div className="media-gallery">
          {post.media.map((m, idx) => (
            <div key={m.publicId || idx} className="media-frame">
              <OptimizedMediaView item={m} alt={`${post.authorName} media ${idx + 1}`} />
            </div>
          ))}
        </div>
      ) : null}

      <hr className="divider" />

      <div className="row-between wrap">
        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className={`btn btn-sm ${isLiked ? 'btn-secondary' : 'btn-ghost'}`}
            onClick={handleLike}
          >
            <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
            <span>{post.likesCount || 0}</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setCommentsOpen((v) => !v)}
          >
            <MessageCircle size={15} />
            <span>{post.commentsCount || 0} Comments</span>
          </button>
        </div>

        <button type="button" className="btn btn-ghost btn-sm" onClick={handleShare}>
          <Share2 size={15} /> Share Profile
        </button>
      </div>

      {commentsOpen ? (
        <div className="stack-sm" style={{ paddingTop: 6 }}>
          <form className="row" onSubmit={handleComment}>
            <input
              type="text"
              className="input"
              placeholder="Write a comment..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              style={{ padding: '7px 12px', fontSize: '0.86rem' }}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={submittingComment || !commentText.trim()}
            >
              Reply
            </button>
          </form>

          {comments.map((c) => (
            <div
              key={c.id}
              style={{
                background: 'var(--bg-subtle)',
                borderRadius: 10,
                padding: '8px 12px',
              }}
            >
              <div className="row-between">
                <Link
                  href={`/u/${c.authorHandle}`}
                  style={{ fontWeight: 700, fontSize: '0.83rem', color: 'var(--text-primary)' }}
                >
                  {c.authorName}{' '}
                  <span className="small-meta" style={{ fontWeight: 500 }}>
                    @{c.authorHandle}
                  </span>
                </Link>
                <span className="small-meta">{formatRelative(c.createdAt)}</span>
              </div>
              <p style={{ fontSize: '0.86rem', marginTop: 2 }}>{c.text}</p>
            </div>
          ))}
        </div>
      ) : null}
    </article>
  );
}

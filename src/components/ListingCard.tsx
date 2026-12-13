'use client';

import React from 'react';
import Link from 'next/link';
import { Bookmark, MapPin, MessageSquare, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import type { ListingItem } from '@/types/zulora';
import { OptimizedMediaView } from './MediaUploader';
import ProfileFrameAvatar from './ProfileFrameAvatar';

interface ListingCardProps {
  listing: ListingItem;
  onToggleSave?: (listing: ListingItem) => void;
  onMessageOwner?: (listing: ListingItem) => void;
  onDelete?: (listing: ListingItem) => void;
}

export default function ListingCard({
  listing,
  onToggleSave,
  onMessageOwner,
  onDelete,
}: ListingCardProps) {
  const { user } = useAuth();
  const isSaved = Boolean(user?.uid && listing.savedBy?.includes(user.uid));
  const isOwner = Boolean(user?.uid && listing.ownerUid === user.uid);
  const coverMedia = listing.media?.[0];

  return (
    <article className="card stack-sm" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {coverMedia ? (
        <div className="media-frame" style={{ maxHeight: 210 }}>
          <OptimizedMediaView item={coverMedia} alt={listing.title} width={640} />
        </div>
      ) : null}

      <div className="row-between wrap" style={{ gap: 6 }}>
        <span className="chip chip-azure">{listing.category}</span>
        <span className="chip chip-emerald">{listing.priceLabel}</span>
      </div>

      <h3 style={{ fontSize: '1.05rem' }}>{listing.title}</h3>

      <div className="row wrap small-meta" style={{ gap: 8 }}>
        <span className="row" style={{ gap: 4 }}>
          <MapPin size={13} /> {listing.location}
        </span>
        {listing.remote ? <span className="chip">Remote OK</span> : null}
      </div>

      <p className="muted" style={{ flex: 1, whiteSpace: 'pre-line' }}>
        {listing.description.length > 210
          ? `${listing.description.slice(0, 210)}...`
          : listing.description}
      </p>

      {listing.tags?.length ? (
        <div className="row wrap" style={{ gap: 5 }}>
          {listing.tags.slice(0, 5).map((tag) => (
            <span key={tag} className="chip">
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      <hr className="divider" />

      <div className="row-between wrap">
        <Link
          href={`/u/${listing.ownerHandle}`}
          className="row"
          style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}
        >
          <ProfileFrameAvatar
            src={listing.ownerAvatar}
            name={listing.ownerName}
            size={32}
            showBadge={false}
          />
          <div style={{ minWidth: 0 }}>
            <div className="truncate" style={{ fontSize: '0.82rem', fontWeight: 700 }}>
              {listing.ownerName}
            </div>
            <div className="small-meta truncate">@{listing.ownerHandle}</div>
          </div>
        </Link>

        <div className="row" style={{ gap: 6 }}>
          {onToggleSave ? (
            <button
              type="button"
              className={`btn btn-sm ${isSaved ? 'btn-secondary' : 'btn-ghost'}`}
              onClick={() => onToggleSave(listing)}
              aria-label={isSaved ? 'Remove bookmark' : 'Save listing'}
            >
              <Bookmark size={14} fill={isSaved ? 'currentColor' : 'none'} />
            </button>
          ) : null}

          {!isOwner && onMessageOwner ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onMessageOwner(listing)}
            >
              <MessageSquare size={14} /> Message
            </button>
          ) : null}

          {isOwner && onDelete ? (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => onDelete(listing)}
              aria-label="Delete listing"
            >
              <Trash2 size={14} />
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

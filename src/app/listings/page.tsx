'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bookmark, Plus, Search } from 'lucide-react';
import ListingCard from '@/components/ListingCard';
import ListingModal from '@/components/ListingModal';
import { useAuth } from '@/context/AuthContext';
import {
  LISTING_CATEGORIES,
  deleteListing,
  formatFirebaseError,
  getOrCreateChatThread,
  getProfileByUid,
  sendChatMessage,
  subscribeToListings,
  toggleBookmarkListing,
} from '@/lib/firebase';
import type { ListingItem } from '@/types/zulora';

export default function ListingsPage() {
  const router = useRouter();
  const { user, profile, connections, follows, globalSearch, loginWithGoogle, showToast } =
    useAuth();

  const [listings, setListings] = useState<ListingItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [savedOnly, setSavedOnly] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    return subscribeToListings(setListings, (err) =>
      showToast(formatFirebaseError(err), 'error')
    );
  }, [showToast]);

  const searchQ = (localSearch || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return listings.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (savedOnly && (!user?.uid || !item.savedBy?.includes(user.uid))) return false;
      if (!searchQ) return true;
      const hay = [
        item.title,
        item.category,
        item.location,
        item.description,
        item.ownerName,
        item.ownerHandle,
        ...(item.tags || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(searchQ);
    });
  }, [listings, selectedCategory, savedOnly, user?.uid, searchQ]);

  const handleToggleSave = async (listing: ListingItem) => {
    if (!user) {
      await loginWithGoogle();
      return;
    }
    const currentlySaved = Boolean(listing.savedBy?.includes(user.uid));
    try {
      await toggleBookmarkListing(listing.id, user.uid, currentlySaved);
      showToast(currentlySaved ? 'Removed bookmark.' : 'Listing saved!', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleMessageOwner = async (listing: ListingItem) => {
    if (!profile) {
      await loginWithGoogle();
      return;
    }
    try {
      const owner = await getProfileByUid(listing.ownerUid);
      if (!owner) {
        showToast('Owner profile could not be loaded.', 'error');
        return;
      }
      const isConnected = connections.accepted.some((c) => c.participants.includes(owner.uid));
      const isFollowerOrFollowing =
        follows.followingIds.has(owner.uid) || follows.followerIds.has(owner.uid);

      const thread = await getOrCreateChatThread(profile, owner, {
        isConnected,
        isFollowerOrFollowing,
      });

      await sendChatMessage(thread.id, profile, owner.uid, {
        text: `Hi ${owner.firstName || owner.displayName}, I'm interested in your listing "${listing.title}".`,
        listingRef: {
          id: listing.id,
          title: listing.title,
          priceLabel: listing.priceLabel,
        },
      });

      router.push(`/chat?thread=${encodeURIComponent(thread.id)}`);
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleDelete = async (listing: ListingItem) => {
    try {
      await deleteListing(listing.id);
      showToast('Listing removed.', 'info');
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  return (
    <div className="stack">
      <section className="card row-between wrap">
        <div>
          <h1 style={{ fontSize: '1.35rem' }}>Business &amp; Service Listings</h1>
          <p className="muted">
            Showcase products, agency services, freelance offerings, and collaborations with Cloudinary photos &amp; videos.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => (user ? setModalOpen(true) : loginWithGoogle())}
        >
          <Plus size={16} /> Create Listing
        </button>
      </section>

      <section className="card stack-sm">
        <div className="row-between wrap">
          <div className="row" style={{ flex: 1, minWidth: 220 }}>
            <Search size={16} color="#64748b" />
            <input
              type="search"
              className="input"
              placeholder="Search listings by keyword, location, or creator..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
            />
          </div>

          <button
            type="button"
            className={`btn btn-sm ${savedOnly ? 'btn-secondary' : 'btn-outline'}`}
            onClick={() => setSavedOnly((v) => !v)}
          >
            <Bookmark size={14} /> Saved Only
          </button>
        </div>

        <div className="row wrap" style={{ gap: 6 }}>
          {['All', ...LISTING_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              className={`chip chip-btn ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="card stack-sm" style={{ textAlign: 'center', padding: 40 }}>
          <h3>No matching listings</h3>
          <p className="muted">Publish a service, product, or collaboration to appear here.</p>
        </div>
      ) : (
        <div className="listings-grid">
          {filtered.map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              onToggleSave={handleToggleSave}
              onMessageOwner={handleMessageOwner}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      <ListingModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}

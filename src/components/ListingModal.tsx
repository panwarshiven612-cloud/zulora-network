'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { LISTING_CATEGORIES, createListing, formatFirebaseError } from '@/lib/firebase';
import type { CloudinaryMediaItem } from '@/types/zulora';
import MediaUploader, { OptimizedMediaView } from './MediaUploader';

interface ListingModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

export default function ListingModal({ open, onClose, onCreated }: ListingModalProps) {
  const { profile, showToast } = useAuth();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(LISTING_CATEGORIES[0]);
  const [priceLabel, setPriceLabel] = useState('');
  const [location, setLocation] = useState('');
  const [remote, setRemote] = useState(true);
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [media, setMedia] = useState<CloudinaryMediaItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for light-dismiss when closedBy is unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return undefined;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleClose = () => {
    if (dialogRef.current) dialogRef.current.returnValue = '';
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      showToast('Please sign in with Google first.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createListing(profile, {
        title,
        category,
        priceLabel,
        location,
        remote,
        description,
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        media,
      });
      setTitle('');
      setPriceLabel('');
      setLocation('');
      setDescription('');
      setTagsText('');
      setMedia([]);
      showToast('Listing published!', 'success');
      onCreated?.();
      dialogRef.current?.close();
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="zulora-dialog"
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={handleClose}
    >
      <div className="dialog-head">
        <h2 id={titleId} style={{ fontSize: '1.1rem' }}>
          Create Business or Service Listing
        </h2>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close modal"
          onClick={() => dialogRef.current?.close()}
        >
          <X size={18} />
        </button>
      </div>

      <form id="create-listing-form" onSubmit={handleSubmit} className="dialog-body">
        <div className="field">
          <label htmlFor="listing-title">Listing Title</label>
          <input
            id="listing-title"
            className="input"
            required
            minLength={3}
            placeholder="e.g. Full-Stack Next.js & AI Product Architecture"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <div className="error-msg">Enter a title of at least 3 characters.</div>
        </div>

        <div className="row wrap">
          <div className="field" style={{ flex: 1, minWidth: 180 }}>
            <label htmlFor="listing-category">Category</label>
            <select
              id="listing-category"
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {LISTING_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ flex: 1, minWidth: 160 }}>
            <label htmlFor="listing-price">Price / Budget</label>
            <input
              id="listing-price"
              className="input"
              placeholder="e.g. $2,500 / project or Contact for Quote"
              value={priceLabel}
              onChange={(e) => setPriceLabel(e.target.value)}
            />
          </div>
        </div>

        <div className="row wrap">
          <div className="field" style={{ flex: 1, minWidth: 180 }}>
            <label htmlFor="listing-location">Location</label>
            <input
              id="listing-location"
              className="input"
              placeholder="City, Country or Global"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          <label className="row" style={{ marginTop: 18, fontSize: '0.88rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={remote}
              onChange={(e) => setRemote(e.target.checked)}
            />
            Remote friendly
          </label>
        </div>

        <div className="field">
          <label htmlFor="listing-desc">Description</label>
          <textarea
            id="listing-desc"
            className="textarea"
            required
            minLength={10}
            placeholder="Describe deliverables, business capabilities, turnaround time, or collaboration details..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="error-msg">Provide at least 10 characters describing your listing.</div>
        </div>

        <div className="field">
          <label htmlFor="listing-tags">Skills / Keywords (comma separated)</label>
          <input
            id="listing-tags"
            className="input"
            placeholder="Next.js, Firebase, Video Production, Branding"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
          />
        </div>

        <div className="field">
          <label>Gallery Photos &amp; Demo Videos (Cloudinary)</label>
          <MediaUploader
            folder="zulora_products"
            multiple
            allowVideo
            ownerUid={profile?.uid}
            buttonLabel="Upload Listing Image / Promo Video"
            onUploaded={(item) => setMedia((prev) => [...prev, item])}
            onError={(msg) => showToast(msg, 'error')}
          />

          {media.length > 0 ? (
            <div className="media-gallery" style={{ marginTop: 8 }}>
              {media.map((m, idx) => (
                <div key={m.publicId || idx} className="media-frame" style={{ position: 'relative' }}>
                  <OptimizedMediaView item={m} alt="Listing preview" width={480} />
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Remove listing media"
                    onClick={() => setMedia((prev) => prev.filter((_, i) => i !== idx))}
                    style={{
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      width: 28,
                      height: 28,
                      background: 'rgba(255,255,255,0.9)',
                    }}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </form>

      <div className="dialog-foot">
        <button type="button" className="btn btn-ghost" onClick={() => dialogRef.current?.close()}>
          Cancel
        </button>
        <button
          type="submit"
          form="create-listing-form"
          className="btn btn-primary"
          disabled={saving}
        >
          {saving ? 'Publishing...' : 'Publish Listing'}
        </button>
      </div>
    </dialog>
  );
}

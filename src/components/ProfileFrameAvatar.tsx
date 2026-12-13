'use client';

import React, { useState } from 'react';
import { getOptimizedCloudinaryUrl } from '@/lib/cloudinary';
import type { ProfileFrameMode } from '@/types/zulora';

export const FRAME_MODES: Array<{
  id: ProfileFrameMode;
  label: string;
  pillText: string;
  description: string;
}> = [
  { id: 'original', label: 'Original', pillText: '', description: 'Clean avatar without badge' },
  {
    id: 'open_to_work',
    label: '#OpenToWork',
    pillText: '#OPENTOWORK',
    description: 'Show availability for roles, gigs, or projects',
  },
  {
    id: 'hiring',
    label: '#Hiring',
    pillText: '#HIRING',
    description: 'Highlight active team or collaborator hiring',
  },
];

interface ProfileFrameAvatarProps {
  src?: string;
  name?: string;
  frameMode?: ProfileFrameMode;
  size?: number;
  showBadge?: boolean;
}

export default function ProfileFrameAvatar({
  src,
  name = 'Zulora Member',
  frameMode = 'original',
  size = 64,
  showBadge = true,
}: ProfileFrameAvatarProps) {
  const [failedSrc, setFailedSrc] = useState('');
  const initials = (name || 'Z')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const optimizedSrc = src
    ? getOptimizedCloudinaryUrl(src, {
        width: size * 2,
        height: size * 2,
        crop: 'fill',
        gravity: 'auto',
      })
    : '';

  const meta = FRAME_MODES.find((m) => m.id === frameMode);

  return (
    <div
      className="avatar-frame-wrap"
      style={{ width: size + 8, height: size + 8 }}
    >
      <div className={`avatar-ring frame-${frameMode}`}>
        {optimizedSrc && failedSrc !== optimizedSrc ? (
          <img
            src={optimizedSrc}
            alt={`${name} profile photo`}
            width={size}
            height={size}
            className="avatar-img"
            style={{ width: size, height: size }}
            onError={() => setFailedSrc(optimizedSrc)}
          />
        ) : (
          <div
            className="avatar-initials"
            style={{
              width: size,
              height: size,
              fontSize: Math.max(12, Math.round(size * 0.34)),
            }}
            aria-label={`${name} avatar`}
          >
            {initials || 'Z'}
          </div>
        )}
      </div>

      {showBadge && frameMode !== 'original' && meta?.pillText ? (
        <span className={`avatar-badge-pill frame-${frameMode}`}>{meta.pillText}</span>
      ) : null}
    </div>
  );
}

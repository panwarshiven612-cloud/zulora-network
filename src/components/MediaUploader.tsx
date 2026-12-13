'use client';

import React, { useRef, useState } from 'react';
import { Film, ImagePlus, RotateCcw, UploadCloud, X } from 'lucide-react';
import {
  CLOUDINARY_DEFAULT_FOLDER,
  formatFileSize,
  getCloudinaryVideoPoster,
  getOptimizedCloudinaryUrl,
  uploadMediaToCloudinary,
} from '@/lib/cloudinary';
import type { CloudinaryMediaItem } from '@/types/zulora';

interface UploadTask {
  id: string;
  file: File;
  fileName: string;
  size: number;
  percent: number;
  status: 'uploading' | 'error';
  error: string;
  controller: AbortController;
  uploadedItem?: CloudinaryMediaItem;
}

interface MediaUploaderProps {
  folder?: string;
  tags?: string[];
  allowVideo?: boolean;
  multiple?: boolean;
  ownerUid?: string;
  buttonLabel?: string;
  compact?: boolean;
  onUploaded: (item: CloudinaryMediaItem) => void | Promise<void>;
  onError?: (message: string) => void;
}

export default function MediaUploader({
  folder = CLOUDINARY_DEFAULT_FOLDER,
  tags = ['zulora-network'],
  allowVideo = true,
  multiple = false,
  ownerUid,
  buttonLabel = 'Upload Image / Heavy Video',
  compact = false,
  onUploaded,
  onError,
}: MediaUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [tasks, setTasks] = useState<UploadTask[]>([]);
  const [selectedFolder, setSelectedFolder] = useState(folder);

  const runUpload = async (
    file: File,
    retryId?: string,
    uploadedItem?: CloudinaryMediaItem
  ) => {
    const id = retryId || `up_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const controller = new AbortController();

    setTasks((prev) => {
      const entry: UploadTask = {
        id,
        file,
        fileName: file.name,
        size: file.size,
        percent: uploadedItem ? 100 : 0,
        status: 'uploading',
        error: '',
        controller,
        uploadedItem,
      };
      return retryId ? prev.map((t) => (t.id === retryId ? entry : t)) : [...prev, entry];
    });

    try {
      const result =
        uploadedItem ||
        (await uploadMediaToCloudinary(file, {
          folder: selectedFolder,
          tags,
          allowVideo,
          ownerUid,
          signal: controller.signal,
          onProgress: ({ percent }) => {
            setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, percent } : t)));
          },
        }));
      setTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, percent: 100, uploadedItem: result } : t))
      );
      await onUploaded(result);
      setTasks((prev) => prev.filter((t) => t.id !== id));
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setTasks((prev) => prev.filter((t) => t.id !== id));
        return;
      }
      const msg = (err as Error)?.message || 'Upload failed.';
      setTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, status: 'error', error: msg } : t))
      );
      onError?.(msg);
    }
  };

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    files.forEach((f) => runUpload(f));
  };

  const accept = allowVideo
    ? 'image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime,video/x-matroska'
    : 'image/jpeg,image/png,image/webp,image/gif,image/avif';

  return (
    <div className="stack-sm">
      <div className="row wrap" style={{ gap: 8 }}>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleFiles}
          className="visually-hidden"
        />
        <button
          type="button"
          className={compact ? 'btn btn-outline btn-sm' : 'btn btn-secondary'}
          onClick={() => inputRef.current?.click()}
        >
          {allowVideo ? <UploadCloud size={16} /> : <ImagePlus size={16} />}
          <span>{buttonLabel}</span>
        </button>

        {!compact ? (
          <select
            aria-label="Cloudinary asset folder"
            className="select"
            style={{ width: 'auto', minWidth: 165, padding: '6px 10px', fontSize: '0.8rem' }}
            value={selectedFolder}
            onChange={(e) => setSelectedFolder(e.target.value)}
          >
            <option value="zulora_products">Folder: zulora_products</option>
            <option value="zulora_avatars">Folder: zulora_avatars</option>
            <option value="zulora_media">Folder: zulora_media</option>
            <option value="zulora_listings">Folder: zulora_listings</option>
          </select>
        ) : null}
      </div>

      {tasks.map((task) => (
        <div key={task.id} className="upload-box">
          <div className="row-between">
            <div className="row" style={{ minWidth: 0 }}>
              <Film size={15} color="#0284c7" />
              <span className="truncate" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                {task.fileName}
              </span>
              <span className="small-meta">({formatFileSize(task.size)})</span>
            </div>

            {task.status === 'uploading' ? (
              <div className="row">
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--azure-700)' }}>
                  {task.percent}%
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => task.controller.abort()}
                >
                  <X size={14} /> Cancel
                </button>
              </div>
            ) : (
              <div className="row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => runUpload(task.file, task.id, task.uploadedItem)}
                >
                  <RotateCcw size={13} /> {task.uploadedItem ? 'Retry save' : 'Retry upload'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setTasks((prev) => prev.filter((t) => t.id !== task.id))}
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>

          {task.status === 'uploading' ? (
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${task.percent}%` }} />
            </div>
          ) : (
            <div style={{ fontSize: '0.8rem', color: 'var(--danger-700)' }}>{task.error}</div>
          )}
        </div>
      ))}
    </div>
  );
}

export function OptimizedMediaView({
  item,
  alt = 'Zulora work media',
  width = 960,
}: {
  item: CloudinaryMediaItem;
  alt?: string;
  width?: number;
}) {
  if (!item?.secureUrl) return null;

  if (item.resourceType === 'video') {
    return <OptimizedVideoView item={item} width={width} />;
  }

  return <OptimizedImageView item={item} alt={alt} width={width} />;
}

function OptimizedVideoView({
  item,
  width,
}: {
  item: CloudinaryMediaItem;
  width: number;
}) {
  const src = getOptimizedCloudinaryUrl(item.secureUrl, { resourceType: 'video', width });
  const poster = getCloudinaryVideoPoster(item.secureUrl);
  const [failedSrc, setFailedSrc] = useState('');
  if (failedSrc === src) {
    return <p role="status">This video could not be loaded.</p>;
  }
  return (
    <video
      src={src}
      poster={poster || undefined}
      controls
      playsInline
      preload="metadata"
      onError={() => setFailedSrc(src)}
      style={{ width: '100%', maxHeight: 420, background: '#0f172a' }}
    />
  );
}

function OptimizedImageView({
  item,
  alt,
  width,
}: {
  item: CloudinaryMediaItem;
  alt: string;
  width: number;
}) {
  const src = getOptimizedCloudinaryUrl(item.secureUrl, { width });
  const [failedSrc, setFailedSrc] = useState('');
  if (failedSrc === src) {
    return <p role="status">{alt} could not be loaded.</p>;
  }
  return (
    <img
      src={src}
      alt={item.caption || alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(src)}
    />
  );
}

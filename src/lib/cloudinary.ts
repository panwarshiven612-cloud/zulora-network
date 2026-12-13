import type { CloudinaryMediaItem } from '@/types/zulora';

export const CLOUDINARY_CLOUD_NAME =
  process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || 'g2udlmgl';

export const CLOUDINARY_UPLOAD_PRESET =
  process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || 'zulora_unsigned';

export const CLOUDINARY_DEFAULT_FOLDER =
  process.env.NEXT_PUBLIC_CLOUDINARY_ASSET_FOLDER || 'zulora_products';

export const CLOUDINARY_AUTO_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`;

export const MEDIA_LIMITS = {
  allowedImageTypes: new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
  ]),
  allowedVideoTypes: new Set([
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-matroska',
  ]),
  maxImageBytes: 10 * 1024 * 1024, // 10 MB
  maxVideoBytes: 100 * 1024 * 1024, // 100 MB
  maxVideoDurationSec: 300, // 5 minutes
};

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const video = document.createElement('video');
    video.preload = 'metadata';
    const objectUrl = URL.createObjectURL(file);
    const done = (val: number | null) => {
      URL.revokeObjectURL(objectUrl);
      resolve(val);
    };
    video.onloadedmetadata = () => {
      done(Number.isFinite(video.duration) ? video.duration : null);
    };
    video.onerror = () => done(null);
    video.src = objectUrl;
  });
}

export async function validateCloudinaryFile(
  file: File,
  options: { allowVideo?: boolean } = {}
): Promise<{ resourceType: 'image' | 'video'; duration: number | null }> {
  const { allowVideo = true } = options;
  if (!file) {
    throw new Error('No file was selected.');
  }

  const isImage = MEDIA_LIMITS.allowedImageTypes.has(file.type);
  const isVideo = MEDIA_LIMITS.allowedVideoTypes.has(file.type);

  if (!isImage && (!allowVideo || !isVideo)) {
    const allowed = allowVideo
      ? 'JPG, PNG, WebP, GIF, AVIF images or MP4, WebM, MOV videos'
      : 'JPG, PNG, WebP, GIF, or AVIF images';
    throw new Error(`Unsupported file type (${file.type || 'unknown'}). Allowed: ${allowed}.`);
  }

  if (isImage && file.size > MEDIA_LIMITS.maxImageBytes) {
    throw new Error(
      `Image "${file.name}" (${formatFileSize(file.size)}) exceeds the ${formatFileSize(
        MEDIA_LIMITS.maxImageBytes
      )} limit.`
    );
  }

  if (isVideo && file.size > MEDIA_LIMITS.maxVideoBytes) {
    throw new Error(
      `Video "${file.name}" (${formatFileSize(file.size)}) exceeds the ${formatFileSize(
        MEDIA_LIMITS.maxVideoBytes
      )} limit.`
    );
  }

  let duration: number | null = null;
  if (isVideo) {
    duration = await readVideoDuration(file);
    if (duration && duration > MEDIA_LIMITS.maxVideoDurationSec) {
      throw new Error(
        `Video duration (${Math.round(duration)}s) exceeds the ${MEDIA_LIMITS.maxVideoDurationSec}s limit.`
      );
    }
  }

  return {
    resourceType: isVideo ? 'video' : 'image',
    duration,
  };
}

export interface UploadProgressInfo {
  percent: number;
  loaded: number;
  total: number;
}

export interface UploadCloudinaryOptions {
  folder?: string;
  tags?: string[];
  allowVideo?: boolean;
  ownerUid?: string;
  caption?: string;
  onProgress?: (progress: UploadProgressInfo) => void;
  signal?: AbortSignal;
}

/**
 * Direct browser upload to Cloudinary `auto/upload` using unsigned preset `zulora_unsigned`.
 * Supports images and heavy videos with XMLHttpRequest real-time progress and AbortSignal cancel.
 */
export async function uploadMediaToCloudinary(
  file: File,
  options: UploadCloudinaryOptions = {}
): Promise<CloudinaryMediaItem> {
  const {
    folder = CLOUDINARY_DEFAULT_FOLDER,
    tags = ['zulora-network'],
    allowVideo = true,
    ownerUid,
    caption = '',
    onProgress,
    signal,
  } = options;

  const { resourceType, duration } = await validateCloudinaryFile(file, { allowVideo });

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  if (folder) {
    formData.append('folder', folder);
  }
  if (tags.length > 0) {
    formData.append('tags', tags.join(','));
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', CLOUDINARY_AUTO_UPLOAD_URL);

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException('Upload cancelled.', 'AbortError'));
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress({ percent, loaded: event.loaded, total: event.total });
      }
    };

    xhr.onload = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as {
            secure_url?: unknown;
            public_id?: unknown;
            resource_type?: unknown;
            format?: unknown;
            width?: unknown;
            height?: unknown;
            bytes?: unknown;
            duration?: unknown;
          };
          if (typeof data.secure_url !== 'string' || typeof data.public_id !== 'string') {
            throw new Error('Cloudinary returned an incomplete upload response.');
          }
          resolve({
            id: `med_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            secureUrl: data.secure_url,
            publicId: data.public_id,
            resourceType:
              data.resource_type === 'video' ? 'video' : data.resource_type === 'image' ? 'image' : resourceType,
            format: typeof data.format === 'string' ? data.format : null,
            width: typeof data.width === 'number' ? data.width : null,
            height: typeof data.height === 'number' ? data.height : null,
            bytes: typeof data.bytes === 'number' ? data.bytes : file.size,
            duration: typeof data.duration === 'number' ? data.duration : duration ?? null,
            caption: caption.trim(),
            ownerUid,
            createdAt: new Date().toISOString(),
          });
        } catch {
          reject(new Error('Invalid response from Cloudinary.'));
        }
      } else {
        let message = `Cloudinary upload failed (${xhr.status}).`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed?.error?.message) {
            message = parsed.error.message;
          }
        } catch {
          // ignore
        }
        reject(new Error(message));
      }
    };

    xhr.onerror = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(new Error('Network error while uploading to Cloudinary. Check your connection and retry.'));
    };

    xhr.send(formData);
  });
}

/**
 * Applies Cloudinary delivery optimizations (`f_auto`, `q_auto`, optional sizing/crop).
 */
export function getOptimizedCloudinaryUrl(
  url: string,
  options: {
    width?: number;
    height?: number;
    crop?: 'limit' | 'fill' | 'thumb' | 'scale';
    gravity?: 'auto' | 'face';
    resourceType?: 'image' | 'video' | 'raw';
  } = {}
): string {
  if (!url || typeof url !== 'string') return '';
  if (!url.includes('res.cloudinary.com/') || !url.includes('/upload/')) {
    return url;
  }

  const { width, height, crop = 'limit', gravity = 'auto', resourceType = 'image' } = options;
  const transforms: string[] = ['f_auto', 'q_auto'];
  if (resourceType === 'video') {
    transforms.push('vc_auto');
  }
  if (width) transforms.push(`w_${Math.round(width)}`);
  if (height) transforms.push(`h_${Math.round(height)}`);
  if (width || height) {
    transforms.push(`c_${crop}`);
    if (crop === 'fill' || crop === 'thumb') {
      transforms.push(`g_${gravity}`);
    }
  }

  const marker = '/upload/';
  const [prefix, rest] = url.split(marker);
  if (!rest) return url;
  if (/^(f_auto|q_auto|vc_auto|w_|h_|c_)/.test(rest)) {
    return url;
  }
  return `${prefix}${marker}${transforms.join(',')}/${rest}`;
}

/**
 * Generates an optimized JPEG poster frame URL for a Cloudinary video.
 */
export function getCloudinaryVideoPoster(videoUrl: string): string {
  if (!videoUrl || typeof videoUrl !== 'string') return '';
  if (!videoUrl.includes('res.cloudinary.com/') || !videoUrl.includes('/video/upload/')) {
    return '';
  }
  const [prefix, rest] = videoUrl.split('/upload/');
  if (!rest) return '';
  const cleanRest = rest.replace(/\.[a-z0-9]+$/i, '');
  return `${prefix}/upload/so_auto,f_auto,q_auto,w_960,c_limit/${cleanRest}.jpg`;
}

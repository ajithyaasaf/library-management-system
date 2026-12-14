import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

export interface StoredMedia {
  url: string;
  key: string;
  provider: 'cloudinary' | 'local';
}

export interface MediaStorageProvider {
  uploadImage(
    dataUrl: string,
    options: { folder: string; publicIdPrefix?: string }
  ): Promise<StoredMedia>;
  deleteImage(key: string): Promise<void>;
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB decoded limit
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);

function parseDataUrl(dataUrl: string): { mime: string; ext: string; buffer: Buffer } {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Invalid image format. Please upload a valid PNG, JPG, WEBP, or GIF image.');
  }

  const mime = match[1].toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    throw new Error(`Unsupported image type "${mime}". Allowed: JPG, PNG, WEBP, GIF.`);
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new Error('Image size must be between 1 byte and 8 MB.');
  }

  const ext = mime === 'image/jpeg' || mime === 'image/jpg' ? 'jpg' : mime.split('/')[1];
  return { mime, ext, buffer };
}

/**
 * Cloudinary media storage provider.
 * Ideal for cloud deployments; can be swapped for Cloudflare R2 or local disk via STORAGE_PROVIDER.
 */
class CloudinaryStorageProvider implements MediaStorageProvider {
  constructor() {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }

  async uploadImage(
    dataUrl: string,
    options: { folder: string; publicIdPrefix?: string }
  ): Promise<StoredMedia> {
    parseDataUrl(dataUrl);

    const publicId = options.publicIdPrefix
      ? `${options.publicIdPrefix}_${crypto.randomUUID().slice(0, 8)}`
      : crypto.randomUUID();

    const result = await cloudinary.uploader.upload(dataUrl, {
      folder: `campus-library/${options.folder}`,
      public_id: publicId,
      resource_type: 'image',
      overwrite: false,
    });

    return {
      url: result.secure_url,
      key: result.public_id,
      provider: 'cloudinary',
    };
  }

  async deleteImage(key: string): Promise<void> {
    if (!key) return;
    await cloudinary.uploader.destroy(key, { resource_type: 'image' });
  }
}

/**
 * Local filesystem storage provider (useful for offline campus servers or future migration).
 */
class LocalStorageProvider implements MediaStorageProvider {
  private readonly baseDir = path.join(process.cwd(), 'uploads');

  async uploadImage(
    dataUrl: string,
    options: { folder: string; publicIdPrefix?: string }
  ): Promise<StoredMedia> {
    const { ext, buffer } = parseDataUrl(dataUrl);
    const safeFolder = options.folder.replace(/[^a-zA-Z0-9/_-]/g, '');
    const targetDir = path.join(this.baseDir, safeFolder);
    await fs.mkdir(targetDir, { recursive: true });

    const filename = `${options.publicIdPrefix || 'img'}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const relativeKey = `${safeFolder}/${filename}`.replace(/^\/+/, '');
    await fs.writeFile(path.join(this.baseDir, relativeKey), buffer);

    return {
      url: `/uploads/${relativeKey}`,
      key: relativeKey,
      provider: 'local',
    };
  }

  async deleteImage(key: string): Promise<void> {
    if (!key) return;
    const resolved = path.resolve(this.baseDir, key);
    if (!resolved.startsWith(path.resolve(this.baseDir))) return;
    await fs.unlink(resolved).catch(() => undefined);
  }
}

function hasCloudinaryConfig(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

let cachedProvider: MediaStorageProvider | null = null;

/**
 * Returns the configured MediaStorageProvider (Cloudinary by default when configured, else local disk).
 */
export function getStorageProvider(): MediaStorageProvider {
  if (cachedProvider) return cachedProvider;

  const preferred = (process.env.STORAGE_PROVIDER || 'cloudinary').toLowerCase();
  if (preferred === 'local' || !hasCloudinaryConfig()) {
    if (preferred === 'cloudinary' && !hasCloudinaryConfig()) {
      console.warn('[Storage] Cloudinary credentials not found; falling back to local /uploads storage.');
    }
    cachedProvider = new LocalStorageProvider();
  } else {
    cachedProvider = new CloudinaryStorageProvider();
  }

  return cachedProvider;
}

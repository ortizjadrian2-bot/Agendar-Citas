import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { fileURLToPath } from 'url';
import type { BusinessConfig } from '../src/types';
import { logger } from './logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.SERVER_DATA_DIR?.trim() || path.resolve(__dirname, '..', 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const DATA_IMAGE_RE = /^data:image\/(png|jpe?g|webp|gif|avif);base64,([A-Za-z0-9+/=\s]+)$/i;

export function ensureUploadsDir(): void {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function resolveSafeMediaPath(filename: string): string | null {
  if (!/^[a-f0-9]{16,32}\.webp$/i.test(filename)) return null;
  const full = path.join(UPLOADS_DIR, filename);
  if (!full.startsWith(UPLOADS_DIR)) return null;
  return full;
}

/**
 * Converts a base64 data:image/* string into a deduplicated .webp file on disk
 * and returns its public URL (/api/media/<sha256>.webp).
 * Non-data URLs are returned unchanged.
 */
export async function persistDataUrlAsWebp(value?: string): Promise<string | undefined> {
  if (!value || typeof value !== 'string') return value;
  const trimmed = value.trim();
  const match = DATA_IMAGE_RE.exec(trimmed);
  if (!match) return value;

  try {
    const rawBuf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (rawBuf.length < 32 || rawBuf.length > 8 * 1024 * 1024) {
      return value;
    }

    ensureUploadsDir();
    const hash = crypto.createHash('sha256').update(rawBuf).digest('hex').slice(0, 24);
    const filename = `${hash}.webp`;
    const filePath = path.join(UPLOADS_DIR, filename);

    if (!fs.existsSync(filePath)) {
      const webpBuf = await sharp(rawBuf)
        .rotate()
        .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      const tmpPath = `${filePath}.tmp`;
      fs.writeFileSync(tmpPath, webpBuf);
      fs.renameSync(tmpPath, filePath);
    }

    return `/api/media/${filename}`;
  } catch (err) {
    logger.warn({ err }, 'Failed to convert base64 image to .webp; keeping original');
    return value;
  }
}

/**
 * Replaces every embedded base64 data URL inside a BusinessConfig with
 * disk-backed /api/media/*.webp URLs so JSON/SQLite records stay tiny (<20 KB).
 */
export async function externalizeBusinessImages(
  biz: BusinessConfig
): Promise<{ business: BusinessConfig; convertedCount: number }> {
  let convertedCount = 0;

  const convert = async (val?: string): Promise<string | undefined> => {
    if (!val || !val.startsWith('data:image/')) return val;
    const next = await persistDataUrlAsWebp(val);
    if (next && next !== val) convertedCount += 1;
    return next;
  };

  const coverImage = (await convert(biz.coverImage)) ?? biz.coverImage;
  const detailImage = (await convert(biz.detailImage)) ?? biz.detailImage;

  const landingPage = biz.landingPage
    ? {
        ...biz.landingPage,
        heroImage: await convert(biz.landingPage.heroImage),
        galleryImages: biz.landingPage.galleryImages
          ? (
              await Promise.all(biz.landingPage.galleryImages.map((img) => convert(img)))
            ).filter((x): x is string => Boolean(x))
          : undefined,
      }
    : undefined;

  const services = await Promise.all(
    (biz.services ?? []).map(async (s) => ({
      ...s,
      image: await convert(s.image),
    }))
  );

  const professionals = await Promise.all(
    (biz.professionals ?? []).map(async (p) => ({
      ...p,
      avatar: await convert(p.avatar),
    }))
  );

  const products = biz.products
    ? await Promise.all(
        biz.products.map(async (prod) => ({
          ...prod,
          image: await convert(prod.image),
          images: prod.images
            ? (
                await Promise.all(prod.images.map((img) => convert(img)))
              ).filter((x): x is string => Boolean(x))
            : undefined,
        }))
      )
    : undefined;

  return {
    business: {
      ...biz,
      coverImage,
      detailImage,
      landingPage,
      services,
      professionals,
      products,
    },
    convertedCount,
  };
}

import sharp from 'sharp';
import { logger } from './logger';

export type StudioBackdropStyle = 'dark-studio' | 'warm-ivory' | 'clean-white' | 'transparent';

export interface StudioEnhanceResult {
  enhancedDataUrl: string;
  backgroundRemoved: boolean;
  engine: 'rembg+sharp' | 'sharp-only';
}

// Strict 1-at-a-time queue so CPU-only VPS never spikes RAM/CPU under concurrent requests
let studioQueue: Promise<unknown> = Promise.resolve();

function enqueueStudioTask<T>(fn: () => Promise<T>): Promise<T> {
  const next = studioQueue.then(fn, fn);
  studioQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function buildBackdropSvg(style: Exclude<StudioBackdropStyle, 'transparent'>, width: number, height: number): Buffer {
  const palettes: Record<
    Exclude<StudioBackdropStyle, 'transparent'>,
    { inner: string; outer: string }
  > = {
    'dark-studio': { inner: '#272D3F', outer: '#0B0E17' },
    'warm-ivory': { inner: '#FFFDF8', outer: '#E8DFD1' },
    'clean-white': { inner: '#FFFFFF', outer: '#EDF1F7' },
  };
  const { inner, outer } = palettes[style];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs>
      <radialGradient id="bg" cx="50%" cy="42%" r="65%">
        <stop offset="0%" stop-color="${inner}" />
        <stop offset="100%" stop-color="${outer}" />
      </radialGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#bg)" />
  </svg>`;
  return Buffer.from(svg, 'utf8');
}

async function callRembgService(pngBuffer: Buffer, rembgUrl: string): Promise<Buffer | null> {
  const cleanBase = rembgUrl.replace(/\/+$/, '');
  try {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(pngBuffer)], { type: 'image/png' });
    form.append('file', blob, 'product.png');
    form.append('model', 'u2netp');

    const res = await fetch(`${cleanBase}/api/remove`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(22_000),
    });
    if (!res.ok) {
      logger.warn({ status: res.status }, 'rembg HTTP error, falling back to sharp-only polish');
      return null;
    }
    const arr = await res.arrayBuffer();
    if (arr.byteLength < 100) return null;
    return Buffer.from(arr);
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, 'rembg unavailable, falling back to sharp-only');
    return null;
  }
}

/**
 * Transforms a smartphone product photo into a crisp 4:3 studio product shot:
 * 1. Downscales to <= 960px PNG
 * 2. Calls local Docker rembg (u2netp) if REMBG_URL is configured
 * 3. Applies Sharp lighting/sharpness enhancement and composites onto a luxury studio backdrop in WebP
 */
export async function enhanceProductPhotoInStudio(
  imageDataUrl: string,
  backdrop: StudioBackdropStyle = 'dark-studio'
): Promise<StudioEnhanceResult> {
  const match = imageDataUrl.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/);
  if (!match) {
    throw new Error('Formato de imagen inválido (se esperaba data:image/*;base64,...).');
  }
  const rawBuffer = Buffer.from(match[1], 'base64');
  if (rawBuffer.byteLength > 8 * 1024 * 1024) {
    throw new Error('Imagen demasiado grande (máximo 8 MB).');
  }

  return enqueueStudioTask(async () => {
    const normalizedPng = await sharp(rawBuffer)
      .rotate()
      .resize(900, 900, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();

    const rembgUrl = process.env.REMBG_URL?.trim();
    const cutoutBuffer = rembgUrl ? await callRembgService(normalizedPng, rembgUrl) : null;
    const backgroundRemoved = Boolean(cutoutBuffer);

    const CANVAS_W = 800;
    const CANVAS_H = 600;

    // Enhance lighting & clarity with Sharp
    let subject = sharp(cutoutBuffer ?? normalizedPng)
      .modulate({ brightness: 1.04, saturation: 1.08 })
      .sharpen({ sigma: 0.9 });

    if (backgroundRemoved) {
      try {
        subject = subject.trim({ threshold: 10 });
      } catch {
        // Skip trim if image is uniform
      }
    }

    const resizedSubject = await subject
      .resize(Math.round(CANVAS_W * 0.82), Math.round(CANVAS_H * 0.84), {
        fit: 'inside',
        withoutEnlargement: false,
      })
      .png()
      .toBuffer();

    let finalWebp: Buffer;
    if (backdrop === 'transparent' && backgroundRemoved) {
      finalWebp = await sharp(resizedSubject).webp({ quality: 86 }).toBuffer();
    } else {
      const effectiveBackdrop: Exclude<StudioBackdropStyle, 'transparent'> =
        backdrop === 'transparent' ? 'dark-studio' : backdrop;
      const bgSvg = buildBackdropSvg(effectiveBackdrop, CANVAS_W, CANVAS_H);
      finalWebp = await sharp(bgSvg)
        .composite([{ input: resizedSubject, gravity: 'center' }])
        .webp({ quality: 86 })
        .toBuffer();
    }

    return {
      enhancedDataUrl: `data:image/webp;base64,${finalWebp.toString('base64')}`,
      backgroundRemoved,
      engine: backgroundRemoved ? 'rembg+sharp' : 'sharp-only',
    };
  });
}

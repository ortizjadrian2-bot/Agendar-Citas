import { LANDING_PHOTO_TARGETS, type ProductImageFitMode } from '../types';

/**
 * Re-encodes an image until the data URL fits the shared landing photo cap.
 * Photos with a lot of detail shrink in quality and, if needed, in dimensions.
 */
function compressToTarget(
  rawDataUrl: string,
  maxDimension: number,
  startQuality: number,
  maxLength: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const initialScale = Math.min(
        1,
        maxDimension / Math.max(img.width, img.height)
      );
      let width = Math.max(1, Math.round(img.width * initialScale));
      let height = Math.max(1, Math.round(img.height * initialScale));
      let quality = startQuality;

      const draw = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return rawDataUrl;
        ctx.fillStyle = '#0a0a0a';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        return canvas.toDataURL('image/jpeg', quality);
      };

      let data = draw();
      for (let attempt = 0; attempt < 18 && data.length > maxLength; attempt += 1) {
        if (quality > 0.52) {
          quality = Math.max(0.52, quality - 0.07);
        } else {
          width = Math.max(1, Math.round(width * 0.82));
          height = Math.max(1, Math.round(height * 0.82));
        }
        data = draw();
      }
      resolve(data);
    };
    img.onerror = () => reject(new Error('INVALID_IMAGE'));
    img.src = rawDataUrl;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('READ_ERROR'));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) {
        reject(new Error('EMPTY_RESULT'));
        return;
      }
      resolve(raw);
    };
    reader.readAsDataURL(file);
  });
}

/** Landing hero: max 1600px and the shared hero cap. */
export async function readAndOptimizeHeroImage(file: File): Promise<string> {
  const raw = await readFileAsDataUrl(file);
  return compressToTarget(raw, 1600, 0.86, LANDING_PHOTO_TARGETS.heroImage);
}

/** Landing gallery: max 1200px and one third of the shared gallery total. */
export async function readAndOptimizeLandingGalleryImage(file: File): Promise<string> {
  const raw = await readFileAsDataUrl(file);
  return compressToTarget(raw, 1200, 0.82, LANDING_PHOTO_TARGETS.galleryImage);
}

export function readAndOptimizeImage(file: File, maxDimension = 560, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('READ_ERROR'));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('EMPTY_RESULT'));
        return;
      }

      const img = new Image();
      img.onload = () => {
        const largestSide = Math.max(img.width, img.height);
        const scale = largestSide > maxDimension ? maxDimension / largestSide : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('INVALID_IMAGE'));
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function loadRawDataUrl(source: File | string): Promise<string> {
  if (typeof source === 'string') {
    return Promise.resolve(source);
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('READ_ERROR'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('EMPTY_RESULT'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(source);
  });
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Automatically transforms ANY raw phone photo (vertical bottle, square jar, horizontal flatlay)
 * into a uniform 640x480 (4:3) editorial studio product card (~35-55KB JPEG):
 * - 'studio': If the source is already near 4:3, cleanly center-crops with subtle color polish;
 *   if vertical or ultra-wide, creates a soft blurred ambient backdrop and frames the full product
 *   in the center with a soft studio shadow so bottles/packages are never awkwardly cropped.
 * - 'cover': Full-bleed 4:3 center crop with balanced studio contrast/saturation polish.
 */
export async function formatProductStudioImage(
  source: File | string,
  mode: ProductImageFitMode = 'studio',
  options?: { compact?: boolean }
): Promise<{ formattedUrl: string; rawPreviewUrl: string }> {
  const rawDataUrl = await loadRawDataUrl(source);
  const compact = Boolean(options?.compact);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const targetW = compact ? 520 : 640;
      const targetH = compact ? 390 : 480;
      const targetAspect = targetW / targetH; // 1.333...
      const srcAspect = img.width / Math.max(1, img.height);

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ formattedUrl: rawDataUrl, rawPreviewUrl: rawDataUrl });
        return;
      }

      // Base studio neutral gradient (prevents transparent PNG seams)
      const baseGrad = ctx.createRadialGradient(
        targetW * 0.5,
        targetH * 0.38,
        24,
        targetW * 0.5,
        targetH * 0.5,
        targetW * 0.72
      );
      baseGrad.addColorStop(0, '#2a2d37');
      baseGrad.addColorStop(1, '#121319');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, targetW, targetH);

      const isAlreadyNearLandscape = srcAspect >= 1.14 && srcAspect <= 1.58;
      const useFullBleedCover = mode === 'cover' || isAlreadyNearLandscape;

      if (useFullBleedCover) {
        // Center-crop to exact 4:3 with subtle studio tonal enhancement
        let cropW = img.width;
        let cropH = img.height;
        if (srcAspect > targetAspect) {
          cropW = img.height * targetAspect;
        } else {
          cropH = img.width / targetAspect;
        }
        const sx = (img.width - cropW) / 2;
        const sy = (img.height - cropH) / 2;

        ctx.save();
        ctx.filter = 'contrast(1.04) saturate(1.06) brightness(1.02)';
        ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, targetW, targetH);
        ctx.restore();

        // Subtle gallery vignette for consistent card depth
        const vignette = ctx.createRadialGradient(
          targetW * 0.5,
          targetH * 0.48,
          targetW * 0.28,
          targetW * 0.5,
          targetH * 0.5,
          targetW * 0.72
        );
        vignette.addColorStop(0, 'rgba(0,0,0,0)');
        vignette.addColorStop(1, 'rgba(0,0,0,0.22)');
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, targetW, targetH);
      } else {
        // Studio ambient framing for portrait / tall bottles or ultra-wide shots
        // 1. Draw overscanned blurred ambient fill derived from photo palette
        const overscan = 1.24;
        const bgScale = Math.max(targetW / img.width, targetH / img.height) * overscan;
        const bgW = img.width * bgScale;
        const bgH = img.height * bgScale;
        const bgX = (targetW - bgW) / 2;
        const bgY = (targetH - bgH) / 2;

        ctx.save();
        ctx.filter = 'blur(28px) brightness(0.62) saturate(1.15)';
        ctx.drawImage(img, bgX, bgY, bgW, bgH);
        ctx.restore();

        // Soft studio lighting veil
        const studioVeil = ctx.createRadialGradient(
          targetW * 0.5,
          targetH * 0.35,
          30,
          targetW * 0.5,
          targetH * 0.5,
          targetW * 0.72
        );
        studioVeil.addColorStop(0, 'rgba(255,255,255,0.08)');
        studioVeil.addColorStop(1, 'rgba(6,8,12,0.48)');
        ctx.fillStyle = studioVeil;
        ctx.fillRect(0, 0, targetW, targetH);

        // 2. Fit full product cleanly inside padded center stage
        const maxStageW = targetW * 0.86;
        const maxStageH = targetH * 0.86;
        const fitScale = Math.min(maxStageW / img.width, maxStageH / img.height);
        const drawW = Math.round(img.width * fitScale);
        const drawH = Math.round(img.height * fitScale);
        const drawX = Math.round((targetW - drawW) / 2);
        const drawY = Math.round((targetH - drawH) / 2);

        // Soft studio drop shadow beneath the framed product
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
        ctx.shadowBlur = 28;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 10;
        ctx.fillStyle = '#181a22';
        traceRoundedRect(ctx, drawX, drawY, drawW, drawH, 16);
        ctx.fill();
        ctx.restore();

        // Crisp clipped product photo with balanced contrast
        ctx.save();
        traceRoundedRect(ctx, drawX, drawY, drawW, drawH, 16);
        ctx.clip();
        ctx.filter = 'contrast(1.04) saturate(1.06) brightness(1.02)';
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        ctx.restore();

        // Hairline glass border around framed subject
        ctx.save();
        traceRoundedRect(ctx, drawX + 0.5, drawY + 0.5, drawW - 1, drawH - 1, 16);
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // Also return a compact raw preview (max 900px) so switching studio/cover mode is instant
      const rawCanvas = document.createElement('canvas');
      const maxRaw = 900;
      const rawScale = Math.max(img.width, img.height) > maxRaw
        ? maxRaw / Math.max(img.width, img.height)
        : 1;
      rawCanvas.width = Math.max(1, Math.round(img.width * rawScale));
      rawCanvas.height = Math.max(1, Math.round(img.height * rawScale));
      const rawCtx = rawCanvas.getContext('2d');
      if (rawCtx) {
        rawCtx.drawImage(img, 0, 0, rawCanvas.width, rawCanvas.height);
      }

      resolve({
        formattedUrl: canvas.toDataURL('image/jpeg', compact ? 0.78 : 0.84),
        rawPreviewUrl: rawCtx ? rawCanvas.toDataURL('image/jpeg', 0.84) : rawDataUrl,
      });
    };
    img.onerror = () => reject(new Error('INVALID_IMAGE'));
    img.src = rawDataUrl;
  });
}

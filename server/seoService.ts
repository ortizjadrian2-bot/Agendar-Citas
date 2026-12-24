import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { getNicheConfig } from '../src/config/niches';
import type { BusinessConfig } from '../src/types';

export type SeoPageMode = 'landing' | 'booking' | 'reschedule';

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const OG_CACHE_DIR = path.resolve(MODULE_DIR, '..', 'data', 'og-cache');
const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const FALLBACK_BASE = 'https://agenda.sorocuba.com.br';

export function getPublicBaseUrl(req: { protocol?: string; get?: (name: string) => string | undefined }): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  const host = req.get?.('host');
  if (!host) return FALLBACK_BASE;
  const proto = req.get?.('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol || 'https';
  return `${proto}://${host}`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncate(value: string, max: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function escapeXml(value: string): string {
  return escapeHtml(value);
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function imageSource(biz: BusinessConfig): string | undefined {
  return (
    biz.landingPage?.heroImage?.trim() ||
    biz.coverImage?.trim() ||
    biz.detailImage?.trim() ||
    undefined
  );
}

function imageVersion(biz: BusinessConfig): string {
  const source = imageSource(biz) ?? `${biz.name}|${biz.updatedAt ?? ''}`;
  return crypto.createHash('sha1').update(source).digest('hex').slice(0, 10);
}

export function buildOgImageUrl(biz: BusinessConfig, baseUrl: string): string {
  return `${baseUrl}/og/${encodeURIComponent(biz.slug)}.jpg?v=${imageVersion(biz)}`;
}

function nicheTagline(biz: BusinessConfig): string {
  try {
    return getNicheConfig(biz.niche).copy[biz.language ?? 'pt-BR'].heroTagline;
  } catch {
    return biz.category;
  }
}

function pageCopy(biz: BusinessConfig, mode: SeoPageMode): { title: string; description: string } {
  const isPt = (biz.language ?? 'pt-BR') === 'pt-BR';
  const landing = biz.landingPage;
  const services = biz.services
    .slice(0, 3)
    .map((s) => s.name)
    .join(', ');

  if (mode === 'reschedule') {
    return {
      title: truncate(
        isPt ? `Reagendar horário — ${biz.name}` : `Reprogramar cita — ${biz.name}`,
        64
      ),
      description: truncate(
        isPt
          ? `Escolha um novo horário para sua cita em ${biz.name}.`
          : `Elige un nuevo horario para tu cita en ${biz.name}.`,
        155
      ),
    };
  }

  if (mode === 'landing' && landing?.enabled) {
    return {
      title: truncate(landing.headline?.trim() || `${biz.name} — ${biz.category}`, 64),
      description: truncate(
        landing.subheadline?.trim() ||
          landing.aboutText?.trim() ||
          nicheTagline(biz),
        155
      ),
    };
  }

  const parts = isPt
    ? [`Agende online em ${biz.name}`, services || biz.category, biz.address]
    : [`Reserva online en ${biz.name}`, services || biz.category, biz.address];
  return {
    title: truncate(
      isPt ? `Agendar horário em ${biz.name}` : `Reservar cita en ${biz.name}`,
      64
    ),
    description: truncate(
      parts
        .map((part) => part?.trim())
        .filter((part): part is string => Boolean(part))
        .join('. '),
      155
    ),
  };
}

function openingHours(biz: BusinessConfig): string {
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const specs = (biz.hours ?? [])
    .filter((day) => day.enabled)
    .map((day) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: `https://schema.org/${dayNames[day.jsDay] ?? 'Monday'}`,
      opens: day.open,
      closes: day.close,
    }));
  return JSON.stringify(specs);
}

function jsonLd(biz: BusinessConfig, baseUrl: string, ogImageUrl: string): string {
  const canonical = `${baseUrl}/b/${biz.slug}`;
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: biz.name,
    url: canonical,
    image: ogImageUrl,
    inLanguage: biz.language ?? 'pt-BR',
    ...(biz.category ? { description: biz.category } : {}),
    ...(biz.address ? { address: { '@type': 'PostalAddress', streetAddress: biz.address } } : {}),
    ...(biz.whatsapp ? { telephone: `+${biz.whatsapp.replace(/\D/g, '')}` } : {}),
  };
  const hours = openingHours(biz);
  if (hours !== '[]') data.openingHoursSpecification = JSON.parse(hours);
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/** Server-rendered head for /b/:slug so crawlers and link previews see real data. */
export function renderBusinessHead(
  biz: BusinessConfig,
  options: { mode: SeoPageMode; baseUrl: string; noindex?: boolean }
): string {
  const { mode, baseUrl, noindex } = options;
  const { title, description } = pageCopy(biz, mode);
  const canonical = `${baseUrl}/b/${biz.slug}`;
  const ogImage = buildOgImageUrl(biz, baseUrl);
  const locale = (biz.language ?? 'pt-BR') === 'pt-BR' ? 'pt_BR' : 'es_ES';
  const alternate = locale === 'pt_BR' ? 'es_ES' : 'pt_BR';
  const robots =
    mode === 'reschedule' || noindex
      ? 'noindex, nofollow'
      : 'index, follow, max-image-preview:large';
  const alt = truncate(biz.landingPage?.headline?.trim() || biz.name, 100);

  return [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<meta name="robots" content="${robots}" />`,
    ...(mode === 'reschedule' ? [] : [`<link rel="canonical" href="${escapeHtml(canonical)}" />`]),
    `<meta property="og:site_name" content="Turno" />`,
    `<meta property="og:locale" content="${locale}" />`,
    `<meta property="og:locale:alternate" content="${alternate}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="${OG_WIDTH}" />`,
    `<meta property="og:image:height" content="${OG_HEIGHT}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(alt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    `<script type="application/ld+json">${jsonLd(biz, baseUrl, ogImage)}</script>`,
  ].join('\n    ');
}

/** Replace the token block in index.html and set the page language. */
export function injectSeoIntoHtml(html: string, head: string, language: string): string {
  const startToken = '<!--SEO_HEAD_START-->';
  const endToken = '<!--SEO_HEAD_END-->';
  const start = html.indexOf(startToken);
  const end = html.indexOf(endToken);
  let output = html;
  if (start !== -1 && end > start) {
    output =
      html.slice(0, start + startToken.length) +
      `\n    ${head}\n    ` +
      html.slice(end);
  }
  const lang = language === 'es' ? 'es' : 'pt-BR';
  output = output.replace(/<html[^>]*>/i, `<html lang="${lang}" class="dark">`);
  return output;
}

export function renderSeoNotFoundHtml(baseUrl: string): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Negócio não encontrado — Turno</title>
<link rel="icon" href="${escapeHtml(baseUrl)}/favicon.ico" />
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#090A0F;color:#F5F5F7;font-family:system-ui,sans-serif;text-align:center;padding:24px}a{color:#E5B96F}</style>
</head>
<body>
<main>
<h1>Negócio não encontrado</h1>
<p>Confira se o link está correto ou peça um link novo ao estabelecimento.</p>
<p><a href="${escapeHtml(baseUrl)}">Ir para o início</a></p>
</main>
</body>
</html>`;
}

function fallbackSvg(biz: BusinessConfig): string {
  const name = truncate(biz.name, 38);
  const tagline = truncate(biz.category || nicheTagline(biz), 64);
  return `<svg width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="#090A0F"/>
  <circle cx="1080" cy="90" r="260" fill="#E5B96F" opacity="0.10"/>
  <circle cx="1030" cy="560" r="180" fill="#E5B96F" opacity="0.06"/>
  <rect x="80" y="96" width="8" height="132" fill="#E5B96F"/>
  <text x="120" y="150" fill="#E5B96F" font-size="24" font-family="Arial, sans-serif" letter-spacing="4">${escapeXml(tagline.toUpperCase())}</text>
  <text x="120" y="300" fill="#F5F5F7" font-size="72" font-weight="700" font-family="Georgia, serif">${escapeXml(name)}</text>
  <text x="120" y="372" fill="#A1A1AA" font-size="26" font-family="Arial, sans-serif">${escapeXml(truncate(nicheTagline(biz), 70))}</text>
  <text x="120" y="540" fill="#E5B96F" font-size="24" font-family="Arial, sans-serif">agenda.sorocuba.com.br</text>
</svg>`;
}

async function loadSourceBuffer(biz: BusinessConfig, distDir: string): Promise<Buffer | null> {
  const source = imageSource(biz);
  if (!source) return null;

  if (source.startsWith('data:image/')) {
    const comma = source.indexOf(',');
    if (comma === -1) return null;
    const buffer = Buffer.from(source.slice(comma + 1), 'base64');
    return buffer.length > 0 && buffer.length <= MAX_SOURCE_BYTES ? buffer : null;
  }

  if (source.startsWith('/')) {
    if (source.includes('..')) return null;
    const filePath = path.join(distDir, source);
    if (!filePath.startsWith(distDir)) return null;
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile() || stat.size > MAX_SOURCE_BYTES) return null;
      return fs.readFileSync(filePath);
    } catch {
      return null;
    }
  }

  if (isHttpsUrl(source)) {
    try {
      const res = await fetch(source, {
        signal: AbortSignal.timeout(8000),
        headers: { accept: 'image/*' },
      });
      if (!res.ok) return null;
      const type = res.headers.get('content-type') ?? '';
      if (!type.startsWith('image/')) return null;
      const array = await res.arrayBuffer();
      if (array.byteLength === 0 || array.byteLength > MAX_SOURCE_BYTES) return null;
      return Buffer.from(array);
    } catch {
      return null;
    }
  }

  return null;
}

/** Resize any business image to 1200x630 JPEG. Cached on disk by source hash. */
export async function buildBusinessOgImage(biz: BusinessConfig, distDir: string): Promise<Buffer> {
  fs.mkdirSync(OG_CACHE_DIR, { recursive: true });
  const version = imageVersion(biz);
  const cacheFile = path.join(OG_CACHE_DIR, `${version}.jpg`);
  try {
    return fs.readFileSync(cacheFile);
  } catch {
    // not cached yet
  }

  const source = await loadSourceBuffer(biz, distDir);
  let buffer: Buffer;
  if (source) {
    try {
      buffer = await sharp(source, { failOn: 'none' })
        .rotate()
        .resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover', position: 'centre' })
        .jpeg({ quality: 80, mozjpeg: true })
        .toBuffer();
    } catch {
      buffer = await sharp(Buffer.from(fallbackSvg(biz)))
        .resize(OG_WIDTH, OG_HEIGHT)
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
    }
  } else {
    buffer = await sharp(Buffer.from(fallbackSvg(biz)))
      .resize(OG_WIDTH, OG_HEIGHT)
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  }

  try {
    fs.writeFileSync(cacheFile, buffer);
  } catch {
    // cache is best effort
  }
  return buffer;
}

export function renderRobotsTxt(baseUrl: string): string {
  return `User-agent: *
Allow: /
Disallow: /admin
Disallow: /cita
Disallow: /sistema
Disallow: /crear
Disallow: /api

Sitemap: ${baseUrl}/sitemap.xml
`;
}

export function renderSitemapXml(businesses: BusinessConfig[], baseUrl: string): string {
  const urls = businesses
    .filter(
      (biz) => biz.status !== 'suspended' && biz.subscriptionStatus !== 'expired'
    )
    .map((biz) => {
      const lastmod = biz.updatedAt ? `<lastmod>${escapeHtml(biz.updatedAt)}</lastmod>` : '';
      return `  <url><loc>${escapeHtml(`${baseUrl}/b/${biz.slug}`)}</loc>${lastmod}</url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
}

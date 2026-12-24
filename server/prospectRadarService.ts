import crypto from 'crypto';
import { getNicheConfig } from '../src/config/niches';
import {
  auditProspectWebsite,
  classifyProspectPhone,
} from './prospectEnrichmentService';
import type {
  AppLanguage,
  BusinessConfig,
  BusinessLandingTemplateId,
  BusinessNiche,
  DaySchedule,
  ProspectDataSource,
  ProspectLead,
  ProspectPitchBundle,
  ServiceItem,
} from '../src/types';

export interface RadarSearchInput {
  city: string;
  niche: BusinessNiche;
  language?: AppLanguage;
  onlyWithoutWebsite?: boolean;
  limit?: number;
}

export interface RadarSearchResponse {
  source: ProspectDataSource;
  cityResolved: string;
  totalFound: number;
  withoutWebsiteCount: number;
  results: ProspectLead[];
  note?: string;
}

const DEFAULT_HOURS: DaySchedule[] = [
  { key: 'lun', jsDay: 1, enabled: true, open: '09:00', close: '20:00' },
  { key: 'mar', jsDay: 2, enabled: true, open: '09:00', close: '20:00' },
  { key: 'mie', jsDay: 3, enabled: true, open: '09:00', close: '20:00' },
  { key: 'jue', jsDay: 4, enabled: true, open: '09:00', close: '20:00' },
  { key: 'vie', jsDay: 5, enabled: true, open: '09:00', close: '20:00' },
  { key: 'sab', jsDay: 6, enabled: true, open: '09:00', close: '18:00' },
  { key: 'dom', jsDay: 0, enabled: false, open: '10:00', close: '15:00' },
];

const NICHE_TEMPLATE_DEFAULTS: Record<BusinessNiche, BusinessLandingTemplateId> = {
  barberia: 'luxe',
  salon_unas: 'bento',
  estetica_pestanas: 'editorial',
  salon_belleza: 'bento',
  spa_estetica: 'minimal',
  clinica_salud: 'minimal',
  fitness_entrenamiento: 'modern',
  tatuajes_arte: 'luxe',
};

const NICHE_GOOGLE_QUERY: Record<BusinessNiche, Record<AppLanguage, string>> = {
  barberia: { 'pt-BR': 'barbearia', es: 'barbería' },
  salon_unas: { 'pt-BR': 'esmalteria salão de unhas manicure', es: 'salón de uñas manicure' },
  estetica_pestanas: { 'pt-BR': 'design de sobrancelhas extensão de cílios', es: 'estudio de pestañas y cejas' },
  salon_belleza: { 'pt-BR': 'salão de beleza cabeleireiro', es: 'salón de belleza peluquería' },
  spa_estetica: { 'pt-BR': 'clínica de estética spa', es: 'spa centro de estética' },
  clinica_salud: { 'pt-BR': 'clínica odontológica consultório', es: 'clínica dental consultorio médico' },
  fitness_entrenamiento: { 'pt-BR': 'academia estúdio pilates personal', es: 'gimnasio estudio pilates entrenamiento' },
  tatuajes_arte: { 'pt-BR': 'estúdio de tatuagem piercing', es: 'estudio de tatuajes piercing' },
};

const NICHE_OSM_FILTERS: Record<BusinessNiche, string[]> = {
  barberia: [
    '["shop"="hairdresser"]["name"~"barbe|barber|corte|navaja|navalha|homem|man|men",i]',
    '["shop"="barber"]',
    '["shop"="hairdresser"]',
  ],
  salon_unas: [
    '["shop"="beauty"]["beauty"~"nails|manicure",i]',
    '["shop"="beauty"]["name"~"unha|esmalte|nail|manicure|uña",i]',
    '["shop"="beauty"]',
  ],
  estetica_pestanas: [
    '["shop"="beauty"]["name"~"cilios|cílios|sobrancelha|lash|brow|pestaña|ceja|estetica|estética",i]',
    '["shop"="beauty"]',
  ],
  salon_belleza: [
    '["shop"="hairdresser"]',
    '["shop"="beauty"]',
  ],
  spa_estetica: [
    '["leisure"="spa"]',
    '["shop"="massage"]',
    '["amenity"="spa"]',
    '["shop"="beauty"]["name"~"spa|estetica|estética|massagem|masaje",i]',
  ],
  clinica_salud: [
    '["amenity"="dentist"]',
    '["amenity"="clinic"]',
    '["healthcare"="dentist"]',
    '["healthcare"="physiotherapist"]',
  ],
  fitness_entrenamiento: [
    '["leisure"="fitness_centre"]',
    '["leisure"="sports_centre"]["name"~"pilates|crossfit|academia|gym|studio|box",i]',
    '["sport"="fitness"]',
  ],
  tatuajes_arte: [
    '["shop"="tattoo"]',
  ],
};

export function cleanPhoneDigits(raw?: string): string {
  return (raw ?? '').replace(/[^\d]/g, '');
}

export function extractInstagramHandle(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const urlMatch = trimmed.match(/instagram\.com\/([a-zA-Z0-9._]{2,30})/i);
  if (urlMatch?.[1] && !['p', 'reel', 'explore', 'stories'].includes(urlMatch[1].toLowerCase())) {
    return urlMatch[1].replace(/\/+$/, '');
  }
  if (/^@?[a-zA-Z0-9._]{2,30}$/.test(trimmed) && !trimmed.includes('http')) {
    return trimmed.replace(/^@/, '');
  }
  return undefined;
}

function normalizeTime24(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? '0');
  const ampm = m[3]?.toLowerCase();
  if (ampm === 'pm' && h < 12) h += 12;
  if (ampm === 'am' && h === 12) h = 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

const DAY_TOKEN_MAP: Record<string, DaySchedule['key']> = {
  mo: 'lun', mon: 'lun', monday: 'lun', lun: 'lun', lunes: 'lun', seg: 'lun', segunda: 'lun', 'segunda-feira': 'lun',
  tu: 'mar', tue: 'mar', tuesday: 'mar', mar: 'mar', martes: 'mar', ter: 'mar', terca: 'mar', terça: 'mar', 'terça-feira': 'mar',
  we: 'mie', wed: 'mie', wednesday: 'mie', mie: 'mie', miercoles: 'mie', miércoles: 'mie', qua: 'mie', quarta: 'mie', 'quarta-feira': 'mie',
  th: 'jue', thu: 'jue', thursday: 'jue', jue: 'jue', jueves: 'jue', qui: 'jue', quinta: 'jue', 'quinta-feira': 'jue',
  fr: 'vie', fri: 'vie', friday: 'vie', vie: 'vie', viernes: 'vie', sex: 'vie', sexta: 'vie', 'sexta-feira': 'vie',
  sa: 'sab', sat: 'sab', saturday: 'sab', sab: 'sab', sabado: 'sab', sábado: 'sab',
  su: 'dom', sun: 'dom', sunday: 'dom', dom: 'dom', domingo: 'dom',
};

const ORDERED_DAY_KEYS: DaySchedule['key'][] = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];

/**
 * Parses real opening hours from Google Maps JSON (gosom), Google Places weekdayDescriptions,
 * or OpenStreetMap `opening_hours` strings into Turno's structured DaySchedule[].
 */
export function parseOpeningHoursToSchedule(raw?: string): DaySchedule[] | undefined {
  if (!raw || !raw.trim()) return undefined;
  const schedule: DaySchedule[] = DEFAULT_HOURS.map((d) => ({ ...d, enabled: false }));
  let matchedAny = false;

  const setDay = (key: DaySchedule['key'], open: string, close: string) => {
    const slot = schedule.find((d) => d.key === key);
    if (!slot) return;
    slot.enabled = true;
    slot.open = open;
    slot.close = close;
    matchedAny = true;
  };

  // 1. Try JSON object from gosom (e.g. {"Monday":["09:00–19:00"],"Sunday":["Closed"]})
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, string[] | string>;
      for (const [dayRaw, val] of Object.entries(obj)) {
        const dayKey = DAY_TOKEN_MAP[dayRaw.trim().toLowerCase()];
        if (!dayKey) continue;
        const text = Array.isArray(val) ? val.join(' ') : String(val ?? '');
        if (/closed|fechado|cerrado/i.test(text)) continue;
        const range = text.match(/(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*[-–—toàa]+\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i);
        if (range) {
          const o = normalizeTime24(range[1]);
          const c = normalizeTime24(range[2]);
          if (o && c && o < c) setDay(dayKey, o, c);
        }
      }
      if (matchedAny) return schedule;
    } catch {
      // Fall through to text parser
    }
  }

  // 2. Parse OSM / text rules separated by ';' or newline or '|'
  const segments = trimmed.split(/[;\n|]+/);
  for (const seg of segments) {
    const s = seg.trim();
    if (!s || /off|closed|fechado|cerrado/i.test(s)) continue;
    const range = s.match(/(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*[-–—]+\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i);
    if (!range) continue;
    const o = normalizeTime24(range[1]);
    const c = normalizeTime24(range[2]);
    if (!o || !c || o >= c) continue;

    const prefix = s.slice(0, range.index ?? 0).trim().toLowerCase();
    // Range like Mo-Sa or Seg-Sex
    const spanMatch = prefix.match(/([a-zçáéíóú-]+)\s*[-–—a]+\s*([a-zçáéíóú-]+)/i);
    if (spanMatch) {
      const startKey = DAY_TOKEN_MAP[spanMatch[1].replace(/[:,]/g, '')];
      const endKey = DAY_TOKEN_MAP[spanMatch[2].replace(/[:,]/g, '')];
      if (startKey && endKey) {
        const i1 = ORDERED_DAY_KEYS.indexOf(startKey);
        const i2 = ORDERED_DAY_KEYS.indexOf(endKey);
        if (i1 >= 0 && i2 >= 0) {
          let idx = i1;
          for (let guard = 0; guard < 7; guard += 1) {
            setDay(ORDERED_DAY_KEYS[idx], o, c);
            if (idx === i2) break;
            idx = (idx + 1) % 7;
          }
          continue;
        }
      }
    }

    // Individual day tokens like "Mo,Tu,We" or "Segunda-feira:"
    const tokens = prefix.split(/[\s,:/]+/).filter(Boolean);
    for (const tk of tokens) {
      const key = DAY_TOKEN_MAP[tk];
      if (key) setDay(key, o, c);
    }
  }

  return matchedAny ? schedule : undefined;
}

function summarizeScheduleForHighlights(hours: DaySchedule[], isPt: boolean): string | null {
  const active = hours.filter((h) => h.enabled);
  if (active.length === 0) return null;
  const labelsPt: Record<DaySchedule['key'], string> = {
    lun: 'Seg', mar: 'Ter', mie: 'Qua', jue: 'Qui', vie: 'Sex', sab: 'Sáb', dom: 'Dom',
  };
  const labelsEs: Record<DaySchedule['key'], string> = {
    lun: 'Lun', mar: 'Mar', mie: 'Mié', jue: 'Jue', vie: 'Vie', sab: 'Sáb', dom: 'Dom',
  };
  const map = isPt ? labelsPt : labelsEs;
  const first = active[0];
  const last = active[active.length - 1];
  const daySpan = active.length === 1 ? map[first.key] : `${map[first.key]}–${map[last.key]}`;
  return isPt
    ? `Horário real: ${daySpan} · ${first.open} às ${first.close}`
    : `Horario real: ${daySpan} · ${first.open} a ${first.close}`;
}

export function slugifyBusinessName(raw: string): string {
  const base = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return base || 'demo-negocio';
}

export function computeOpportunityScore(input: {
  hasWebsite: boolean;
  phone?: string;
  address?: string;
  rating?: number;
  reviewCount?: number;
}): number {
  let score = 0;
  if (!input.hasWebsite) score += 50;
  const phoneDigits = cleanPhoneDigits(input.phone);
  if (phoneDigits.length >= 8) score += 25;
  if ((input.address ?? '').trim().length >= 8) score += 15;
  if (typeof input.rating === 'number' && input.rating >= 4.0) {
    score += 10;
  } else if (typeof input.reviewCount === 'number' && input.reviewCount >= 5) {
    score += 7;
  } else {
    score += 5;
  }
  return Math.max(0, Math.min(100, score));
}

function buildMapsLink(name: string, city: string, lat?: number, lon?: number): string {
  if (typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon)) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${city}`)}`;
}

async function searchViaGooglePlaces(
  input: RadarSearchInput,
  apiKey: string
): Promise<RadarSearchResponse | null> {
  const lang: AppLanguage = input.language ?? 'pt-BR';
  const textQuery = `${NICHE_GOOGLE_QUERY[input.niche][lang]} em ${input.city}`;
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask':
        'places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.rating,places.userRatingCount,places.regularOpeningHours,places.editorialSummary',
    },
    body: JSON.stringify({
      textQuery,
      languageCode: lang === 'pt-BR' ? 'pt-BR' : 'es',
      maxResultCount: Math.min(20, Math.max(5, input.limit ?? 20)),
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as {
    places?: Array<{
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      nationalPhoneNumber?: string;
      internationalPhoneNumber?: string;
      websiteUri?: string;
      googleMapsUri?: string;
      rating?: number;
      userRatingCount?: number;
      regularOpeningHours?: { weekdayDescriptions?: string[] };
      editorialSummary?: { text?: string };
    }>;
  };

  const now = new Date().toISOString();
  const mapped: ProspectLead[] = (data.places ?? [])
    .filter((p) => Boolean(p.displayName?.text?.trim()))
    .map((p) => {
      const name = p.displayName!.text!.trim();
      const websiteUrl = p.websiteUri?.trim() || undefined;
      const instagramHandle = extractInstagramHandle(websiteUrl);
      const hasWebsite = Boolean(websiteUrl && !/instagram\.com|facebook\.com|wa\.me/i.test(websiteUrl));
      const phone = p.internationalPhoneNumber?.trim() || p.nationalPhoneNumber?.trim() || undefined;
      const address = p.formattedAddress?.trim() || input.city;
      const openingHoursText = p.regularOpeningHours?.weekdayDescriptions?.join(' | ') || undefined;
      const parsedHours = parseOpeningHoursToSchedule(openingHoursText);
      const description = p.editorialSummary?.text?.trim() || undefined;
      const opportunityScore = computeOpportunityScore({
        hasWebsite,
        phone,
        address,
        rating: p.rating,
        reviewCount: p.userRatingCount,
      });
      return {
        id: `pros_${crypto.randomBytes(6).toString('hex')}`,
        externalId: p.id ? `gplaces:${p.id}` : undefined,
        name,
        niche: input.niche,
        city: input.city.trim(),
        address,
        phone,
        hasWebsite,
        websiteUrl,
        instagramHandle,
        openingHoursText,
        parsedHours,
        description,
        googleMapsUrl: p.googleMapsUri || buildMapsLink(name, input.city),
        rating: p.rating,
        reviewCount: p.userRatingCount,
        opportunityScore,
        source: 'google_places',
        status: 'new',
        language: lang,
        createdAt: now,
        updatedAt: now,
      };
    });

  const withoutWebsiteCount = mapped.filter((m) => !m.hasWebsite).length;
  const filtered = input.onlyWithoutWebsite ? mapped.filter((m) => !m.hasWebsite) : mapped;
  filtered.sort((a, b) => b.opportunityScore - a.opportunityScore);

  return {
    source: 'google_places',
    cityResolved: input.city.trim(),
    totalFound: mapped.length,
    withoutWebsiteCount,
    results: filtered.slice(0, input.limit ?? 25),
  };
}

async function geocodeCityOsm(
  city: string
): Promise<{ displayName: string; bbox: [number, number, number, number] } | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(city)}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'TurnoProspectRadar/1.0 (https://turno.app)',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<{
    display_name?: string;
    boundingbox?: [string, string, string, string];
  }>;
  const first = rows[0];
  if (!first?.boundingbox) return null;
  const [south, north, west, east] = first.boundingbox.map(Number);
  if (![south, north, west, east].every(Number.isFinite)) return null;

  // Clamp very large metro bounding boxes so Overpass responds quickly
  const maxSpan = 0.25;
  const latMid = (south + north) / 2;
  const lonMid = (west + east) / 2;
  const latHalf = Math.min(maxSpan / 2, Math.max(0.03, (north - south) / 2));
  const lonHalf = Math.min(maxSpan / 2, Math.max(0.03, (east - west) / 2));

  return {
    displayName: first.display_name || city,
    bbox: [latMid - latHalf, lonMid - lonHalf, latMid + latHalf, lonMid + lonHalf],
  };
}

async function queryOverpass(query: string): Promise<{
  elements?: Array<{
    type: string;
    id: number;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
  }>;
}> {
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];

  let lastErr: unknown = null;
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'TurnoProspectRadar/1.0',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        return (await res.json()) as {
          elements?: Array<{
            type: string;
            id: number;
            lat?: number;
            lon?: number;
            center?: { lat: number; lon: number };
            tags?: Record<string, string>;
          }>;
        };
      }
      lastErr = new Error(`Overpass HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('Overpass API unavailable');
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

async function searchViaGosomScraper(
  input: RadarSearchInput,
  baseUrl: string
): Promise<RadarSearchResponse | null> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const lang: AppLanguage = input.language ?? 'pt-BR';
  const keyword = `${NICHE_GOOGLE_QUERY[input.niche][lang]} ${input.city}`;

  // Geocode city center so gosom fast_mode receives required geo coordinates
  const geo = await geocodeCityOsm(input.city).catch(() => null);
  const jobPayload: Record<string, unknown> = {
    name: `turno-${Date.now()}`,
    keywords: [keyword],
    lang: lang === 'pt-BR' ? 'pt' : 'es',
    depth: 1,
    max_time: 55,
  };
  if (geo) {
    const [south, west, north, east] = geo.bbox;
    jobPayload.fast_mode = true;
    jobPayload.lat = ((south + north) / 2).toFixed(5);
    jobPayload.lon = ((west + east) / 2).toFixed(5);
    jobPayload.zoom = 14;
    jobPayload.radius = 12000;
  } else {
    jobPayload.fast_mode = false;
  }

  const createRes = await fetch(`${cleanBase}/api/v1/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(jobPayload),
    signal: AbortSignal.timeout(10_000),
  });
  if (!createRes.ok) return null;

  const created = (await createRes.json()) as { id?: string };
  if (!created.id) return null;

  // Poll up to 38 seconds for Google Maps scraping completion
  const deadline = Date.now() + 38_000;
  let completed = false;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1500));
    const stRes = await fetch(`${cleanBase}/api/v1/jobs/${encodeURIComponent(created.id)}`, {
      signal: AbortSignal.timeout(6_000),
    });
    if (!stRes.ok) break;
    const st = (await stRes.json()) as { status?: string; Status?: string };
    const statusVal = String(st.status ?? st.Status ?? '').toLowerCase();
    if (statusVal === 'ok' || statusVal === 'completed' || statusVal === 'done') {
      completed = true;
      break;
    }
    if (statusVal === 'failed' || statusVal === 'error') {
      return null;
    }
  }
  if (!completed) return null;

  const dlRes = await fetch(
    `${cleanBase}/api/v1/jobs/${encodeURIComponent(created.id)}/download`,
    { signal: AbortSignal.timeout(10_000) }
  );
  if (!dlRes.ok) return null;

  const csvText = await dlRes.text();
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;

  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idxOf = (...names: string[]) => headers.findIndex((h) => names.includes(h));
  const iTitle = idxOf('title', 'name');
  const iAddr = idxOf('address', 'complete_address');
  const iPhone = idxOf('phone');
  const iWeb = idxOf('website', 'web_site');
  const iLink = idxOf('link', 'url');
  const iRating = idxOf('review_rating', 'rating');
  const iReviews = idxOf('review_count', 'reviews');
  const iCid = idxOf('cid', 'place_id');
  const iHours = idxOf('open_hours', 'opening_hours', 'hours');
  const iThumb = idxOf('thumbnail', 'image', 'photo');
  const iImages = idxOf('images');
  const iDesc = idxOf('descriptions', 'description', 'about');
  const iCategory = idxOf('category', 'categories');

  const now = new Date().toISOString();
  const leads: ProspectLead[] = [];
  for (let r = 1; r < lines.length; r += 1) {
    const cols = parseCsvLine(lines[r]);
    const name = (iTitle >= 0 ? cols[iTitle] : '').trim();
    if (!name) continue;
    const websiteRaw = (iWeb >= 0 ? cols[iWeb] : '').trim();
    const instagramHandle = extractInstagramHandle(websiteRaw);
    const hasWebsite = Boolean(websiteRaw && !/instagram\.com|facebook\.com|wa\.me/i.test(websiteRaw));
    const phone = (iPhone >= 0 ? cols[iPhone] : '').trim() || undefined;
    const address = (iAddr >= 0 ? cols[iAddr] : '').trim() || input.city.trim();
    const ratingNum = iRating >= 0 ? Number(cols[iRating]) : NaN;
    const reviewsNum = iReviews >= 0 ? Number(cols[iReviews]) : NaN;
    const rating = Number.isFinite(ratingNum) && ratingNum > 0 ? ratingNum : undefined;
    const reviewCount = Number.isFinite(reviewsNum) && reviewsNum > 0 ? reviewsNum : undefined;
    const cid = (iCid >= 0 ? cols[iCid] : '').trim();
    const hoursRaw = (iHours >= 0 ? cols[iHours] : '').trim() || undefined;
    const parsedHours = parseOpeningHoursToSchedule(hoursRaw);
    const thumbRaw = (iThumb >= 0 ? cols[iThumb] : '').trim();
    const photoUrl = /^https?:\/\//i.test(thumbRaw) ? thumbRaw : undefined;
    const galleryPhotos: string[] = [];
    if (iImages >= 0 && cols[iImages]?.trim()) {
      const matches = cols[iImages].match(/https?:\/\/[^"'\\s,\]]+/gi) ?? [];
      for (const u of matches) {
        if (u !== photoUrl && !galleryPhotos.includes(u) && galleryPhotos.length < 3) {
          galleryPhotos.push(u);
        }
      }
    }
    const description = (iDesc >= 0 ? cols[iDesc] : '').trim().slice(0, 280) || undefined;
    const catRaw = (iCategory >= 0 ? cols[iCategory] : '').trim();
    const extractedServices = catRaw
      ? catRaw
          .split(/[,;|]+/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 3 && s.length <= 45)
          .slice(0, 4)
      : undefined;

    leads.push({
      id: `pros_${crypto.randomBytes(6).toString('hex')}`,
      externalId: cid ? `gosom:${cid}` : undefined,
      name,
      niche: input.niche,
      city: input.city.trim(),
      address,
      phone,
      hasWebsite,
      websiteUrl: websiteRaw || undefined,
      instagramHandle,
      openingHoursText: hoursRaw,
      parsedHours,
      photoUrl,
      galleryPhotos: galleryPhotos.length > 0 ? galleryPhotos : undefined,
      description,
      extractedServices,
      googleMapsUrl: (iLink >= 0 && cols[iLink]?.trim()) || buildMapsLink(name, input.city),
      rating,
      reviewCount,
      opportunityScore: computeOpportunityScore({
        hasWebsite,
        phone,
        address,
        rating,
        reviewCount,
      }),
      source: 'gosom',
      status: 'new',
      language: lang,
      createdAt: now,
      updatedAt: now,
    });
  }

  const withoutWebsiteCount = leads.filter((l) => !l.hasWebsite).length;
  const filtered = input.onlyWithoutWebsite ? leads.filter((l) => !l.hasWebsite) : leads;
  filtered.sort((a, b) => b.opportunityScore - a.opportunityScore);

  return {
    source: 'gosom',
    cityResolved: input.city.trim(),
    totalFound: leads.length,
    withoutWebsiteCount,
    results: filtered.slice(0, input.limit ?? 30),
  };
}

async function searchViaNominatimPoi(
  input: RadarSearchInput
): Promise<RadarSearchResponse> {
  const city = input.city.trim();
  const lang: AppLanguage = input.language ?? 'pt-BR';
  const limit = Math.min(40, Math.max(5, input.limit ?? 25));

  const queryTerms: Record<BusinessNiche, string[]> = {
    barberia: lang === 'pt-BR' ? ['barbearia', 'barber'] : ['barbería', 'barberia'],
    salon_unas:
      lang === 'pt-BR'
        ? ['esmalteria', 'manicure', 'unhas', 'studio unhas', 'nail']
        : ['salón de uñas', 'manicure', 'uñas', 'nail studio'],
    estetica_pestanas: lang === 'pt-BR' ? ['sobrancelha cílios', 'estética'] : ['pestañas cejas', 'estética'],
    salon_belleza: lang === 'pt-BR' ? ['salão de beleza', 'cabeleireiro'] : ['salón de belleza', 'peluquería'],
    spa_estetica: lang === 'pt-BR' ? ['clínica estética', 'spa massagem'] : ['spa', 'centro estética'],
    clinica_salud: lang === 'pt-BR' ? ['clínica odontológica', 'dentista'] : ['clínica dental', 'consultorio'],
    fitness_entrenamiento: lang === 'pt-BR' ? ['academia', 'pilates'] : ['gimnasio', 'pilates'],
    tatuajes_arte: lang === 'pt-BR' ? ['tatuagem', 'tattoo'] : ['tatuajes', 'tattoo'],
  };

  const terms = queryTerms[input.niche] ?? ['salão'];
  const now = new Date().toISOString();
  const seen = new Set<string>();
  const leads: ProspectLead[] = [];

  for (const term of terms) {
    if (leads.length >= limit) break;
    const q = `${term} ${city}`;
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=30&addressdetails=1&extratags=1&q=${encodeURIComponent(q)}`;
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'TurnoAgenda/1.0 (+https://agenda.sorocuba.com.br)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(9_000),
      });
      if (!res.ok) continue;
      const rows = (await res.json()) as Array<{
        place_id?: number;
        osm_type?: string;
        osm_id?: number;
        lat?: string;
        lon?: string;
        category?: string;
        type?: string;
        name?: string;
        display_name?: string;
        address?: Record<string, string>;
        extratags?: Record<string, string>;
      }>;

      for (const row of rows) {
        const name = (row.name || '').trim();
        if (!name || name.length < 2) continue;
        // Skip administrative boundaries or streets
        if (row.category === 'boundary' || row.category === 'highway') continue;
        const dedup = name.toLowerCase();
        if (seen.has(dedup)) continue;
        seen.add(dedup);

        const extra = row.extratags ?? {};
        const addrObj = row.address ?? {};
        const websiteRaw = (extra.website || extra['contact:website'] || extra.url || '').trim();
        const instagramHandle =
          extractInstagramHandle(extra['contact:instagram'] || extra.instagram) ||
          extractInstagramHandle(websiteRaw);
        const hasWebsite = Boolean(
          websiteRaw && !/instagram\.com|facebook\.com|wa\.me/i.test(websiteRaw)
        );
        const phoneRaw = (
          extra['contact:whatsapp'] ||
          extra['contact:phone'] ||
          extra.phone ||
          extra['phone:mobile'] ||
          ''
        ).trim();
        const openingHoursText = (extra.opening_hours || '').trim() || undefined;
        const parsedHours = parseOpeningHoursToSchedule(openingHoursText);
        const description = (extra.description || '').trim() || undefined;

        const street = [addrObj.road, addrObj.house_number].filter(Boolean).join(', ');
        const area = [addrObj.suburb || addrObj.neighbourhood, addrObj.city || addrObj.town || city]
          .filter(Boolean)
          .join(' - ');
        const address = [street, area].filter(Boolean).join(', ') || row.display_name || city;

        const lat = row.lat ? Number(row.lat) : undefined;
        const lon = row.lon ? Number(row.lon) : undefined;

        leads.push({
          id: `pros_${crypto.randomBytes(6).toString('hex')}`,
          externalId: row.osm_id ? `osm:${row.osm_type || 'node'}:${row.osm_id}` : undefined,
          name,
          niche: input.niche,
          city,
          address,
          phone: phoneRaw || undefined,
          hasWebsite,
          websiteUrl: websiteRaw || undefined,
          instagramHandle,
          openingHoursText,
          parsedHours,
          description,
          googleMapsUrl: buildMapsLink(name, city, lat, lon),
          opportunityScore: computeOpportunityScore({
            hasWebsite,
            phone: phoneRaw || undefined,
            address,
          }),
          source: 'osm',
          status: 'new',
          language: lang,
          createdAt: now,
          updatedAt: now,
        });
      }
    } catch {
      // Try next term gracefully
    }
  }

  const withoutWebsiteCount = leads.filter((l) => !l.hasWebsite).length;
  const filtered = input.onlyWithoutWebsite ? leads.filter((l) => !l.hasWebsite) : leads;
  filtered.sort((a, b) => b.opportunityScore - a.opportunityScore);

  return {
    source: 'osm',
    cityResolved: city,
    totalFound: leads.length,
    withoutWebsiteCount,
    results: filtered.slice(0, limit),
  };
}

async function enrichRadarResponse(
  response: RadarSearchResponse,
  lang: AppLanguage
): Promise<RadarSearchResponse> {
  const isPt = lang === 'pt-BR';
  let auditedCount = 0;

  const enriched = await Promise.all(
    response.results.map(async (lead) => {
      const phoneInfo = classifyProspectPhone(lead.phone, lang);
      let websiteAudit = lead.websiteAudit;

      if (!lead.websiteUrl) {
        websiteAudit = {
          status: 'none',
          label: isPt ? 'Sem site próprio' : 'Sin sitio web',
        };
      } else if (auditedCount < 8) {
        auditedCount += 1;
        websiteAudit = await auditProspectWebsite(lead.websiteUrl, lang);
      }

      let scoreBoost = 0;
      if (phoneInfo.isMobileWhatsapp) scoreBoost += 10;
      if (phoneInfo.phoneType === 'landline') scoreBoost -= 10;
      if (
        websiteAudit &&
        (websiteAudit.status === 'linktree_only' ||
          websiteAudit.status === 'broken' ||
          websiteAudit.status === 'no_booking' ||
          websiteAudit.status === 'no_ssl')
      ) {
        scoreBoost += 12;
      }

      return {
        ...lead,
        phone: phoneInfo.e164 || lead.phone,
        phoneType: phoneInfo.phoneType,
        isMobileWhatsapp: phoneInfo.isMobileWhatsapp,
        websiteAudit,
        opportunityScore: Math.max(0, Math.min(100, lead.opportunityScore + scoreBoost)),
      };
    })
  );

  enriched.sort((a, b) => b.opportunityScore - a.opportunityScore);
  return { ...response, results: enriched };
}

export async function searchProspectsOnRadar(
  input: RadarSearchInput
): Promise<RadarSearchResponse> {
  const city = input.city.trim();
  const lang: AppLanguage = input.language ?? 'pt-BR';
  const limit = Math.min(40, Math.max(5, input.limit ?? 25));

  const gosomUrl = process.env.GOSOM_SCRAPER_URL?.trim();
  if (gosomUrl) {
    try {
      const gosomResult = await searchViaGosomScraper(input, gosomUrl);
      if (gosomResult && gosomResult.totalFound > 0) {
        return enrichRadarResponse(gosomResult, lang);
      }
    } catch {
      // Fall back gracefully to Google Places / OSM
    }
  }

  const googleKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (googleKey) {
    try {
      const googleResult = await searchViaGooglePlaces(input, googleKey);
      if (googleResult && googleResult.totalFound > 0) {
        return enrichRadarResponse(googleResult, lang);
      }
    } catch {
      // Fall back gracefully to free OpenStreetMap radar
    }
  }

  // Fast, reliable OpenStreetMap Nominatim POI search (responds in <1s, never blocked by Overpass 406/504)
  const nominatimResult = await searchViaNominatimPoi(input);
  if (nominatimResult.results.length > 0) {
    return enrichRadarResponse(nominatimResult, lang);
  }

  // Secondary fallback: Overpass bounding-box scan if Nominatim found 0 results
  const geo = await geocodeCityOsm(city);
  if (!geo) {
    return {
      source: 'osm',
      cityResolved: city,
      totalFound: 0,
      withoutWebsiteCount: 0,
      results: [],
      note:
        lang === 'pt-BR'
          ? 'Não encontramos resultados para essa cidade. Tente "Cidade, Estado" (ex: Sorocaba, SP) ou cadastre manualmente.'
          : 'No encontramos resultados para esa ciudad. Prueba "Ciudad, Estado" (ej. Sorocaba, SP) o crea un prospecto manual.',
    };
  }

  const [s, w, n, e] = geo.bbox;
  const bboxStr = `${s.toFixed(5)},${w.toFixed(5)},${n.toFixed(5)},${e.toFixed(5)}`;
  const filters = NICHE_OSM_FILTERS[input.niche] ?? ['["shop"="beauty"]'];

  const clauses = filters
    .map((f) => `node${f}(${bboxStr});\nway${f}(${bboxStr});`)
    .join('\n');

  const overpassQuery = `[out:json][timeout:10];\n(\n${clauses}\n);\nout center 60;`;
  let data: Awaited<ReturnType<typeof queryOverpass>>;
  try {
    data = await queryOverpass(overpassQuery);
  } catch {
    return {
      source: 'osm',
      cityResolved: geo.displayName,
      totalFound: 0,
      withoutWebsiteCount: 0,
      results: [],
      note:
        lang === 'pt-BR'
          ? 'Os servidores públicos do mapa estão lentos agora. Tente outra cidade ou use "Prospecto manual".'
          : 'Los servidores públicos del mapa están lentos en este momento. Prueba otra búsqueda o usa "Prospecto manual".',
    };
  }

  const now = new Date().toISOString();
  const seenKeys = new Set<string>();
  const leads: ProspectLead[] = [];

  for (const el of data.elements ?? []) {
    const tags = el.tags ?? {};
    const name = (tags.name || tags.brand || '').trim();
    if (!name || name.length < 2) continue;

    const dedupKey = name.toLowerCase();
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    const websiteRaw = (tags.website || tags['contact:website'] || tags.url || '').trim();
    const hasWebsite = Boolean(websiteRaw && !/instagram\.com|facebook\.com|wa\.me/i.test(websiteRaw));
    const phoneRaw = (
      tags['contact:whatsapp'] ||
      tags['contact:phone'] ||
      tags.phone ||
      tags['phone:mobile'] ||
      ''
    ).trim();

    const streetParts = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(', ');
    const areaParts = [tags['addr:suburb'] || tags['addr:neighbourhood'], tags['addr:city'] || city]
      .filter(Boolean)
      .join(' - ');
    const address = [streetParts, areaParts].filter(Boolean).join(', ') || city;

    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;

    const opportunityScore = computeOpportunityScore({
      hasWebsite,
      phone: phoneRaw || undefined,
      address,
    });

    leads.push({
      id: `pros_${crypto.randomBytes(6).toString('hex')}`,
      externalId: `osm:${el.type}:${el.id}`,
      name,
      niche: input.niche,
      city,
      address,
      phone: phoneRaw || undefined,
      hasWebsite,
      websiteUrl: websiteRaw || undefined,
      googleMapsUrl: buildMapsLink(name, city, lat, lon),
      opportunityScore,
      source: 'osm',
      status: 'new',
      language: lang,
      createdAt: now,
      updatedAt: now,
    });
  }

  const withoutWebsiteCount = leads.filter((l) => !l.hasWebsite).length;
  const filtered = input.onlyWithoutWebsite ? leads.filter((l) => !l.hasWebsite) : leads;
  filtered.sort((a, b) => b.opportunityScore - a.opportunityScore);

  return {
    source: 'osm',
    cityResolved: geo.displayName,
    totalFound: leads.length,
    withoutWebsiteCount,
    results: filtered.slice(0, limit),
  };
}

export function buildProspectDemoBusiness(
  lead: ProspectLead,
  options: {
    existingSlugs: Set<string>;
    language?: AppLanguage;
    templateStyle?: BusinessLandingTemplateId;
    salesWhatsapp?: string;
    aiServices?: ServiceItem[];
    brandAccentColor?: string;
  }
): BusinessConfig {
  const lang: AppLanguage = options.language ?? lead.language ?? 'pt-BR';
  const nicheCfg = getNicheConfig(lead.niche);
  const templateStyle = options.templateStyle ?? NICHE_TEMPLATE_DEFAULTS[lead.niche] ?? 'editorial';

  const baseSlug = slugifyBusinessName(lead.name);
  let slug = baseSlug;
  let counter = 2;
  while (options.existingSlugs.has(slug)) {
    slug = `${baseSlug}-${counter}`;
    counter += 1;
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const digits = cleanPhoneDigits(lead.phone);
  const countryCode = lang === 'pt-BR' ? '+55' : '+52';
  const localNumber = digits.length > 11 ? digits.slice(-11) : digits || (lang === 'pt-BR' ? '11999990000' : '5512345678');

  const services: ServiceItem[] =
    options.aiServices && options.aiServices.length >= 2
      ? options.aiServices
      : nicheCfg.presetServices.map((srv, idx) => ({
          id: `srv-demo-${idx + 1}`,
          name: srv.name[lang],
          description: srv.description[lang],
          durationMin: srv.durationMin,
          price: srv.price[lang],
        }));

  const isPt = lang === 'pt-BR';
  const resolvedHours: DaySchedule[] =
    lead.parsedHours && lead.parsedHours.length === 7
      ? lead.parsedHours
      : parseOpeningHoursToSchedule(lead.openingHoursText) ?? DEFAULT_HOURS;

  const hoursHighlight = summarizeScheduleForHighlights(resolvedHours, isPt);
  const ratingHighlight =
    typeof lead.rating === 'number' && lead.rating > 0
      ? isPt
        ? `⭐ ${lead.rating.toFixed(1)} no Google${lead.reviewCount ? ` (${lead.reviewCount} avaliações)` : ''}`
        : `⭐ ${lead.rating.toFixed(1)} en Google${lead.reviewCount ? ` (${lead.reviewCount} reseñas)` : ''}`
      : null;

  const headline = isPt
    ? `${lead.name} — Agendamento Online 24h`
    : `${lead.name} — Reservas Online 24/7`;
  const subheadline = lead.description
    ? lead.description
    : isPt
      ? `${nicheCfg.copy[lang].heroTagline} · ${lead.address || lead.city}`
      : `${nicheCfg.copy[lang].heroTagline} · ${lead.address || lead.city}`;
  const aboutTitle = isPt ? `Sobre ${lead.name} e Regras` : `Sobre ${lead.name} y Reglas`;
  const rulesText = isPt
    ? 'Regras do espaço: agendamento com hora marcada, tolerância de 10 min e cancelamento ou reagendamento gratuito com até 3h de antecedência pelo seu Passaporte Mágico.'
    : 'Reglas del local: atención con cita previa, tolerancia de 10 min y cancelación o reagendamiento gratuito hasta 3h antes desde tu Pase Mágico.';
  const aboutText = lead.description
    ? `${lead.description}\n\n${rulesText}`
    : isPt
      ? `Bem-vindo(a) ao espaço oficial de ${lead.name} em ${lead.address || lead.city}. Escolha seu serviço, selecione o melhor horário em menos de 30 segundos e receba confirmação imediata no celular.\n\n${rulesText}`
      : `Bienvenido(a) al portal oficial de ${lead.name} en ${lead.address || lead.city}. Elige tu servicio, selecciona tu horario en menos de 30 segundos y recibe confirmación inmediata en tu celular.\n\n${rulesText}`;

  const highlights = [
    ratingHighlight,
    hoursHighlight,
    isPt
      ? 'Regras claras: cancelamento grátis até 3h antes pelo link'
      : 'Reglas claras: cancelación gratis hasta 3h antes por el link',
    isPt
      ? 'Confirmação imediata via WhatsApp + Passaporte Mágico QR'
      : 'Confirmación inmediata por WhatsApp + Pase Mágico QR',
  ]
    .filter((item): item is string => Boolean(item))
    .slice(0, 4);

  const heroImg = lead.photoUrl || nicheCfg.coverImage;

  return {
    id: `biz-demo-${crypto.randomBytes(5).toString('hex')}`,
    slug,
    niche: lead.niche,
    name: lead.name,
    category: nicheCfg.category[lang],
    address: lead.address || lead.city,
    whatsappCountryCode: countryCode,
    whatsappNumber: localNumber,
    whatsapp: digits || `${countryCode.replace('+', '')}${localNumber}`,
    timezone: isPt ? 'America/Sao_Paulo' : 'America/Mexico_City',
    language: lang,
    status: 'active',
    subscriptionStatus: 'trial',
    trialEndsAt: expiresAt,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    pin: '1234',
    cancelLimitHours: 3,
    hasProfessionals: true,
    professionals: nicheCfg.sampleProfessionals[lang].map((name, idx) => ({
      id: `pro-demo-${idx + 1}`,
      name,
      pin: `100${idx + 1}`,
      commissionPercent: 50,
      addedAt: now.toISOString().slice(0, 10),
    })),
    hasBreak: false,
    breaks: [],
    blockedSlots: [],
    payment: {
      policy: 'none',
      fixedAmount: isPt ? 30 : 15,
      percentAmount: 30,
      acceptedMethods: isPt ? ['pix', 'card', 'cash'] : ['transfer', 'card', 'cash'],
      verificationMode: 'hybrid',
      aiAutoApprove: true,
    },
    coverImage: heroImg,
    detailImage: nicheCfg.detailImage,
    hours: resolvedHours,
    services,
    hasProducts: false,
    products: [],
    landingPage: {
      enabled: true,
      templateStyle,
      headline,
      subheadline,
      ctaLabel: isPt ? 'Agendar horário agora' : 'Reservar cita ahora',
      aboutTitle,
      aboutText,
      highlights,
      heroImage: heroImg,
      galleryImages: lead.galleryPhotos && lead.galleryPhotos.length > 0 ? lead.galleryPhotos : undefined,
      instagramHandle: lead.instagramHandle,
      googleMapsUrl: lead.googleMapsUrl,
      brandAccentColor: options.brandAccentColor || lead.brandAccentColor,
    },
    isProspectDemo: true,
    prospectDemoExpiresAt: expiresAt,
    prospectSalesWhatsapp: cleanPhoneDigits(options.salesWhatsapp) || undefined,
  };
}

export function buildWhatsAppPitchBundle(
  lead: Pick<ProspectLead, 'name' | 'city' | 'niche'>,
  demoUrl: string,
  language: AppLanguage = 'pt-BR'
): ProspectPitchBundle {
  const nicheLabel = getNicheConfig(lead.niche).label[language].toLowerCase();

  if (language === 'pt-BR') {
    return {
      scripts: [
        {
          id: 'valy_5_blocks',
          title: 'Abordagem 5 Blocos (Alta Conversão)',
          body: [
            `Olá! Tudo bem? Vi o perfil da *${lead.name}* aqui em ${lead.city} e notei que vocês ainda não têm um site próprio com agendamento online.`,
            `Como trabalhamos com ${nicheLabel}s, tomei a liberdade de montar uma *prévia exclusiva e funcional* com o nome de vocês para mostrar como ficaria:`,
            `👉 ${demoUrl}`,
            `Nesse link o cliente já vê os serviços, escolhe o horário 24h por dia em 30 segundos e ainda pode pagar sinal no Pix com verificação automática por IA (zero faltas).`,
            `Se gostar da prévia, consigo ativar tudo para a *${lead.name}* ainda hoje com *7 dias grátis para testar*. O que achou?`,
          ].join('\n\n'),
        },
        {
          id: 'short_direct',
          title: 'Curto e Direto (WhatsApp Rápido)',
          body: `Oi, pessoal da *${lead.name}*! 👋 Vi que vocês ainda não têm site com agenda online em ${lead.city}, então montei um modelo pronto com o nome de vocês para testarem sem compromisso:\n\n👉 ${demoUrl}\n\nSe curtirem, ativamos com 7 dias grátis e seus clientes já passam a agendar sozinhos 24h!`,
        },
        {
          id: 'followup_48h',
          title: 'Follow-up (48h depois)',
          body: `Oi! Passando só para saber se conseguiram abrir a prévia que montei para a *${lead.name}*: ${demoUrl}\n\nEla fica no ar por mais alguns dias — se quiserem ajustar preços, fotos ou testar grátis por 7 dias, me avisem que libero agora!`,
        },
      ],
      objections: [
        {
          objection: '“Já tenho Instagram / atendo pelo WhatsApp”',
          reply: 'Perfeito! O link vai direto na bio do seu Instagram e nas respostas do WhatsApp: enquanto você está atendendo, o cliente agenda sozinho 24h e você não perde quem manda mensagem à noite.',
        },
        {
          objection: '“Quanto custa?”',
          reply: 'Você testa 7 dias totalmente grátis para ver os primeiros agendamentos entrarem. Depois, o plano mensal custa menos que 1 ou 2 atendimentos que você salva evitando faltas.',
        },
        {
          objection: '“Não tenho tempo para configurar”',
          reply: 'A prévia que te mandei já está 80% pronta! Só precisamos ajustar seus preços e horários — eu mesmo deixo tudo pronto para você em 5 minutos.',
        },
      ],
    };
  }

  return {
    scripts: [
      {
        id: 'valy_5_blocks',
        title: 'Abordaje 5 Bloques (Alta Conversión)',
        body: [
          `¡Hola! ¿Cómo están? Vi a *${lead.name}* en ${lead.city} y noté que todavía no tienen página web con agenda online.`,
          `Como ayudamos a negocios de ${nicheLabel}, me tomé el atrevimiento de armarles una *demo personalizada y funcional* con su nombre para que vean cómo quedaría:`,
          `👉 ${demoUrl}`,
          `Ahí sus clientes ya pueden ver servicios, reservar solos 24/7 en 30 segundos y hasta dejar anticipo verificado automáticamente con IA para evitar plantones.`,
          `Si les gusta, se los dejo activo hoy mismo con *7 días gratis para probar*. ¿Qué les pareció?`,
        ].join('\n\n'),
      },
      {
        id: 'short_direct',
        title: 'Corto y Directo (WhatsApp Rápido)',
        body: `¡Hola equipo de *${lead.name}*! 👋 Vi que aún no tienen web con reservas online en ${lead.city}, así que les armé una demo lista con su nombre para que la vean sin compromiso:\n\n👉 ${demoUrl}\n\nSi les gusta, la activamos con 7 días gratis y empiezan a recibir citas 24/7.`,
      },
      {
        id: 'followup_48h',
        title: 'Seguimiento (48h después)',
        body: `¡Hola! Solo pasaba a preguntar si pudieron ver la demo que armé para *${lead.name}*: ${demoUrl}\n\nSigue activa unos días más — si quieren ajustar precios/fotos o probarla 7 días gratis, ¡me avisan y la activamos en 5 minutos!`,
      },
    ],
    objections: [
      {
        objection: '“Ya tengo Instagram / agendo por WhatsApp”',
        reply: '¡Buenísimo! Justo este link se pone en tu bio de Instagram y en tu WhatsApp: mientras atiendes, tus clientes reservan solos 24/7 y no pierdes a nadie que escriba de noche.',
      },
      {
        objection: '“¿Cuánto cuesta?”',
        reply: 'Primero lo pruebas 7 días 100% gratis para ver citas reales entrar. Después la mensualidad se paga sola evitando apenas 1 o 2 plantones al mes.',
      },
      {
        objection: '“No tengo tiempo para configurarlo”',
        reply: '¡La demo que te mandé ya está casi lista! Solo ajustamos tus precios y horarios — yo mismo te lo dejo funcionando en 5 minutos.',
      },
    ],
  };
}

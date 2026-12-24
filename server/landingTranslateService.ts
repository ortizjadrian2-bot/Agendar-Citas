import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import type { AppLanguage } from '../src/types';

export interface LandingTranslateItem {
  id: string;
  name: string;
  description?: string;
}

export interface LandingTranslatePayload {
  businessName?: string;
  category?: string;
  headline?: string;
  subheadline?: string;
  ctaLabel?: string;
  aboutTitle?: string;
  aboutText?: string;
  highlights?: string[];
  services?: LandingTranslateItem[];
  products?: LandingTranslateItem[];
}

const GEMINI_TRANSLATE_MODELS = ['gemini-2.5-flash-lite', 'gemini-2.5-flash'] as const;
const TRANSLATE_TIMEOUT_MS = 10_000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;

interface CacheEntry {
  data: LandingTranslatePayload;
  expiresAt: number;
}

const translationCache = new Map<string, CacheEntry>();
const cachedClients = new Map<string, GoogleGenAI>();

function getConfiguredKeys(singleEnvNames: string[], listEnvName: string): string[] {
  const keys: string[] = [];
  const addKey = (candidate: string | null | undefined) => {
    const clean = candidate?.trim();
    if (!clean) return;
    if (clean.startsWith('MY_') && clean.endsWith('_KEY')) return;
    if (!keys.includes(clean)) keys.push(clean);
  };
  for (const name of singleEnvNames) addKey(process.env[name]);
  const rawList = process.env[listEnvName];
  if (rawList) {
    for (const part of rawList.split(/[\s,;]+/)) addKey(part);
  }
  return keys;
}

function getGeminiClient(apiKey: string): GoogleGenAI {
  let client = cachedClients.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({ apiKey });
    cachedClients.set(apiKey, client);
  }
  return client;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TRANSLATE_TIMEOUT')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function clampString(val: unknown, max: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

export function sanitizeLandingTranslatePayload(raw: unknown): LandingTranslatePayload {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const highlights = Array.isArray(obj.highlights)
    ? obj.highlights
        .map((item) => clampString(item, 140))
        .filter((item): item is string => Boolean(item))
        .slice(0, 6)
    : undefined;

  const sanitizeItems = (list: unknown, maxItems: number): LandingTranslateItem[] | undefined => {
    if (!Array.isArray(list)) return undefined;
    const out: LandingTranslateItem[] = [];
    for (const rawItem of list.slice(0, maxItems)) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as Record<string, unknown>;
      const id = clampString(item.id, 64);
      const name = clampString(item.name, 120);
      if (!id || !name) continue;
      const description = clampString(item.description, 260);
      out.push(description ? { id, name, description } : { id, name });
    }
    return out.length > 0 ? out : undefined;
  };

  return {
    businessName: clampString(obj.businessName, 100),
    category: clampString(obj.category, 100),
    headline: clampString(obj.headline, 160),
    subheadline: clampString(obj.subheadline, 320),
    ctaLabel: clampString(obj.ctaLabel, 60),
    aboutTitle: clampString(obj.aboutTitle, 100),
    aboutText: clampString(obj.aboutText, 1200),
    highlights: highlights && highlights.length > 0 ? highlights : undefined,
    services: sanitizeItems(obj.services, 12),
    products: sanitizeItems(obj.products, 12),
  };
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1));
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function mergeTranslatedPayload(
  source: LandingTranslatePayload,
  parsed: Record<string, unknown>
): LandingTranslatePayload {
  const pickStr = (key: keyof LandingTranslatePayload, max: number): string | undefined => {
    const orig = source[key];
    if (typeof orig !== 'string') return undefined;
    return clampString(parsed[key], max) ?? orig;
  };

  const mergeItems = (
    origItems: LandingTranslateItem[] | undefined,
    rawItems: unknown
  ): LandingTranslateItem[] | undefined => {
    if (!origItems || origItems.length === 0) return undefined;
    const byId = new Map<string, Record<string, unknown>>();
    if (Array.isArray(rawItems)) {
      for (const item of rawItems) {
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          if (typeof rec.id === 'string') byId.set(rec.id, rec);
        }
      }
    }
    return origItems.map((orig) => {
      const tr = byId.get(orig.id);
      const name = clampString(tr?.name, 120) ?? orig.name;
      const description = orig.description
        ? (clampString(tr?.description, 260) ?? orig.description)
        : undefined;
      return description ? { id: orig.id, name, description } : { id: orig.id, name };
    });
  };

  let highlights: string[] | undefined;
  if (source.highlights && source.highlights.length > 0) {
    const rawH = Array.isArray(parsed.highlights) ? parsed.highlights : [];
    highlights = source.highlights.map((orig, idx) => clampString(rawH[idx], 140) ?? orig);
  }

  return {
    category: pickStr('category', 100),
    headline: pickStr('headline', 160),
    subheadline: pickStr('subheadline', 320),
    ctaLabel: pickStr('ctaLabel', 60),
    aboutTitle: pickStr('aboutTitle', 100),
    aboutText: pickStr('aboutText', 1200),
    highlights,
    services: mergeItems(source.services, parsed.services),
    products: mergeItems(source.products, parsed.products),
  };
}

function buildPrompt(payload: LandingTranslatePayload, targetLanguage: AppLanguage): string {
  const targetName = targetLanguage === 'pt-BR' ? 'Brazilian Portuguese (pt-BR)' : 'neutral Latin American Spanish (es)';
  const { businessName, ...translatable } = payload;
  return [
    `Translate all string values in the following JSON object to ${targetName}.`,
    'Rules:',
    '- Return ONLY valid JSON with the exact same keys, array lengths, and item "id" values.',
    `- Preserve the business brand name${businessName ? ` ("${businessName}")` : ''}, proper nouns, numbers, and emojis.`,
    '- Keep the tone natural, warm, and commercial for a local appointment-booking storefront.',
    '- If a field is already in the target language, keep it natural in the target language.',
    '- Do not wrap in markdown or add explanations.',
    '',
    JSON.stringify(translatable),
  ].join('\n');
}

async function callGeminiTranslate(prompt: string): Promise<string | null> {
  const keys = getConfiguredKeys(['GEMINI_API_KEY', 'GEMINI_API_KEY_BACKUP'], 'GEMINI_API_KEYS');
  if (keys.length === 0) return null;

  for (const apiKey of keys) {
    const ai = getGeminiClient(apiKey);
    for (const model of GEMINI_TRANSLATE_MODELS) {
      try {
        const res = await withTimeout(
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
          TRANSLATE_TIMEOUT_MS
        );
        const text = res.text?.trim();
        if (text) return text;
      } catch {
        // try next model or key
      }
    }
  }
  return null;
}

async function callOpenAiCompatibleTranslate(
  url: string,
  apiKey: string,
  model: string,
  prompt: string
): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TRANSLATE_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content?.trim() || null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export async function translateLandingContent(
  rawPayload: unknown,
  targetLanguage: AppLanguage
): Promise<LandingTranslatePayload | null> {
  const payload = sanitizeLandingTranslatePayload(rawPayload);
  const hasContent = Boolean(
    payload.category ||
      payload.headline ||
      payload.subheadline ||
      payload.ctaLabel ||
      payload.aboutTitle ||
      payload.aboutText ||
      (payload.highlights && payload.highlights.length > 0) ||
      (payload.services && payload.services.length > 0) ||
      (payload.products && payload.products.length > 0)
  );
  if (!hasContent) return null;

  const cacheKey = crypto
    .createHash('sha256')
    .update(`${targetLanguage}:${JSON.stringify(payload)}`)
    .digest('hex');

  const now = Date.now();
  const cached = translationCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const prompt = buildPrompt(payload, targetLanguage);
  let rawText = await callGeminiTranslate(prompt);

  if (!rawText) {
    const groqKeys = getConfiguredKeys(['GROQ_API_KEY'], 'GROQ_API_KEYS');
    if (groqKeys[0]) {
      rawText = await callOpenAiCompatibleTranslate(
        'https://api.groq.com/openai/v1/chat/completions',
        groqKeys[0],
        'llama-3.1-8b-instant',
        prompt
      );
    }
  }

  if (!rawText) {
    const mistralKeys = getConfiguredKeys(['MISTRAL_API_KEY'], 'MISTRAL_API_KEYS');
    if (mistralKeys[0]) {
      rawText = await callOpenAiCompatibleTranslate(
        'https://api.mistral.ai/v1/chat/completions',
        mistralKeys[0],
        'mistral-small-latest',
        prompt
      );
    }
  }

  if (!rawText) return null;

  const parsed = extractJsonObject(rawText);
  if (!parsed) return null;

  const merged = mergeTranslatedPayload(payload, parsed);

  if (translationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey) translationCache.delete(oldestKey);
  }
  translationCache.set(cacheKey, { data: merged, expiresAt: now + CACHE_TTL_MS });
  return merged;
}

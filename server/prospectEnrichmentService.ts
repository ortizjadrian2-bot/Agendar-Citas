import * as cheerio from 'cheerio';
import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { Vibrant } from 'node-vibrant/node';
import type { AppLanguage, ProspectLead, ServiceItem } from '../src/types';
import { logger } from './logger';

export interface PhoneClassification {
  phoneType: 'mobile' | 'landline' | 'unknown';
  isMobileWhatsapp: boolean;
  e164?: string;
}

/**
 * Uses libphonenumber-js/max (MIT) to accurately distinguish mobile (WhatsApp-capable)
 * numbers from landlines (fixo) in Brazil (+55) and LatAm, and normalizes to E.164.
 */
export function classifyProspectPhone(
  rawPhone?: string,
  language: AppLanguage = 'pt-BR'
): PhoneClassification {
  if (!rawPhone || !rawPhone.trim()) {
    return { phoneType: 'unknown', isMobileWhatsapp: false };
  }
  const defaultCountry = language === 'pt-BR' ? 'BR' : 'MX';
  const parsed = parsePhoneNumberFromString(rawPhone.trim(), defaultCountry);
  if (!parsed || !parsed.isValid()) {
    // Fallback heuristic for Brazilian 11-digit numbers starting with 9 after DDD
    const digits = rawPhone.replace(/\D/g, '');
    if (language === 'pt-BR' && (digits.length === 11 || (digits.length === 13 && digits.startsWith('55')))) {
      const local = digits.length === 13 ? digits.slice(2) : digits;
      if (local[2] === '9') {
        return { phoneType: 'mobile', isMobileWhatsapp: true, e164: `+55${local}` };
      }
    }
    return { phoneType: 'unknown', isMobileWhatsapp: false };
  }

  const type = parsed.getType();
  const isMobile = type === 'MOBILE' || type === 'FIXED_LINE_OR_MOBILE';
  const isLandline = type === 'FIXED_LINE' || type === 'TOLL_FREE';

  return {
    phoneType: isMobile ? 'mobile' : isLandline ? 'landline' : 'unknown',
    isMobileWhatsapp: isMobile,
    e164: parsed.number,
  };
}

export type WebsiteAuditStatus =
  | 'none'
  | 'linktree_only'
  | 'broken'
  | 'no_ssl'
  | 'no_booking'
  | 'has_booking';

export interface WebsiteAuditResult {
  status: WebsiteAuditStatus;
  label: string;
}

const LINKTREE_OR_SOCIAL_RE =
  /instagram\.com|facebook\.com|fb\.com|wa\.me|whatsapp\.com|linktr\.ee|bio\.link|beacons\.ai|taplink\.cc|linkbio\.co|campsite\.bio/i;

const BOOKING_SIGNALS_RE =
  /\b(agendar|agendamento|reservar|reserva online|marcar hor[aá]rio|book now|booksy|trinks|fresha|avec|gendo|appbarber|calendly|agenda online|turno)\b/i;

/**
 * Pure HTML auditor powered by Cheerio (MIT) to detect whether a prospect's site
 * actually has online booking or is just a static brochure / Linktree.
 */
export function auditProspectWebsiteHtml(
  url: string,
  html: string,
  language: AppLanguage = 'pt-BR'
): WebsiteAuditResult {
  const isPt = language === 'pt-BR';
  if (LINKTREE_OR_SOCIAL_RE.test(url)) {
    return {
      status: 'linktree_only',
      label: isPt ? 'Só Linktree/Rede · Sem agenda 24h' : 'Solo Linktree/Red · Sin agenda 24/7',
    };
  }
  const $ = cheerio.load(html);
  const textSample = `${$('title').text()} ${$('body').text()}`.replace(/\s+/g, ' ').slice(0, 6000);
  const hrefs = $('a[href]')
    .map((_, el) => $(el).attr('href') || '')
    .get()
    .join(' ');

  if (BOOKING_SIGNALS_RE.test(textSample) || BOOKING_SIGNALS_RE.test(hrefs)) {
    return {
      status: 'has_booking',
      label: isPt ? 'Site com agenda' : 'Web con agenda',
    };
  }
  if (url.toLowerCase().startsWith('http://')) {
    return {
      status: 'no_ssl',
      label: isPt ? 'Site sem HTTPS e sem agenda' : 'Sitio sin HTTPS ni agenda',
    };
  }
  return {
    status: 'no_booking',
    label: isPt ? 'Site sem agenda online' : 'Web sin agenda online',
  };
}

/**
 * Fast 3.5-second live website audit for a prospect URL using Cheerio.
 */
export async function auditProspectWebsite(
  url?: string,
  language: AppLanguage = 'pt-BR'
): Promise<WebsiteAuditResult> {
  const isPt = language === 'pt-BR';
  const clean = (url ?? '').trim();
  if (!clean) {
    return {
      status: 'none',
      label: isPt ? 'Sem site próprio' : 'Sin sitio web',
    };
  }
  if (LINKTREE_OR_SOCIAL_RE.test(clean)) {
    return {
      status: 'linktree_only',
      label: isPt ? 'Só Linktree/Rede · Sem agenda 24h' : 'Solo Linktree/Red · Sin agenda 24/7',
    };
  }

  const normalizedUrl = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
  try {
    const res = await fetch(normalizedUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'TurnoProspectAuditor/1.0 (+https://agenda.sorocuba.com.br)',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(3_500),
    });
    if (!res.ok) {
      return {
        status: 'broken',
        label: isPt ? `Site fora do ar (HTTP ${res.status})` : `Sitio caído (HTTP ${res.status})`,
      };
    }
    const html = (await res.text()).slice(0, 60_000);
    return auditProspectWebsiteHtml(res.url || normalizedUrl, html, language);
  } catch {
    return {
      status: 'broken',
      label: isPt ? 'Site lento ou fora do ar' : 'Sitio lento o caído',
    };
  }
}

/**
 * Extracts a vivid brand accent hex color from the business's real photo using node-vibrant (MIT).
 * Ensures the color has enough brightness to read cleanly on Turno's luxury dark surfaces.
 */
export async function extractBrandAccentColor(photoUrl?: string): Promise<string | undefined> {
  if (!photoUrl || !/^https?:\/\//i.test(photoUrl)) return undefined;
  try {
    const res = await fetch(photoUrl, {
      signal: AbortSignal.timeout(5_000),
      headers: { Accept: 'image/*' },
    });
    if (!res.ok) return undefined;
    const arr = await res.arrayBuffer();
    if (arr.byteLength < 200 || arr.byteLength > 3 * 1024 * 1024) return undefined;

    const palette = await Vibrant.from(Buffer.from(arr)).getPalette();
    const candidates = [palette.Vibrant, palette.LightVibrant, palette.Muted];
    for (const swatch of candidates) {
      if (!swatch) continue;
      const [r, g, b] = swatch.rgb;
      // Compute perceived luminance so we never pick near-black accents on dark backgrounds
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luma >= 85) {
        return swatch.hex;
      }
    }
    return palette.LightVibrant?.hex || palette.Vibrant?.hex || undefined;
  } catch (err) {
    logger.debug({ err: err instanceof Error ? err.message : String(err) }, 'Vibrant color extraction skipped');
    return undefined;
  }
}

/**
 * Uses the existing free AI providers on the VPS (Groq / OpenRouter / Gemini) to generate
 * 4 realistic, localized services and prices tailored to the prospect's name, niche, and city.
 */
export async function generateLocalizedServicesWithAI(
  lead: Pick<ProspectLead, 'name' | 'niche' | 'city' | 'description' | 'extractedServices'>,
  language: AppLanguage = 'pt-BR'
): Promise<ServiceItem[] | null> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!groqKey && !openRouterKey) return null;

  const isPt = language === 'pt-BR';
  const prompt = isPt
    ? `Você é especialista em precificação de negócios locais no Brasil.
Negócio: "${lead.name}" | Nicho: ${lead.niche} | Cidade: ${lead.city}
${lead.description ? `Descrição: ${lead.description}` : ''}
${lead.extractedServices?.length ? `Categorias/Tags: ${lead.extractedServices.join(', ')}` : ''}
Retorne APENAS um JSON válido (sem markdown) com um array de 4 serviços realistas para este negócio em ${lead.city}, com preços realistas em BRL (número inteiro):
[{"name":"...","description":"curta 1 frase","durationMin":45,"price":60}]`
    : `Eres especialista en precios de negocios locales en Latinoamérica.
Negocio: "${lead.name}" | Nicho: ${lead.niche} | Ciudad: ${lead.city}
${lead.description ? `Descripción: ${lead.description}` : ''}
${lead.extractedServices?.length ? `Categorías: ${lead.extractedServices.join(', ')}` : ''}
Devuelve SOLO un JSON válido (sin markdown) con un array de 4 servicios realistas para este negocio en ${lead.city}, con precios realistas (número entero):
[{"name":"...","description":"corta 1 frase","durationMin":45,"price":25}]`;

  const endpoint = groqKey
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : 'https://openrouter.ai/api/v1/chat/completions';
  const apiKey = groqKey || openRouterKey!;
  const model = groqKey ? 'llama-3.1-8b-instant' : 'google/gemma-3-12b-it:free';

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: 450,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content?.trim() ?? '';
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]) as Array<{
      name?: string;
      description?: string;
      durationMin?: number;
      price?: number;
    }>;
    if (!Array.isArray(parsed) || parsed.length < 2) return null;

    const cleanServices: ServiceItem[] = parsed
      .slice(0, 5)
      .filter((s) => typeof s.name === 'string' && s.name.trim().length >= 2)
      .map((s, idx) => ({
        id: `srv-ai-${idx + 1}`,
        name: s.name!.trim().slice(0, 60),
        description:
          typeof s.description === 'string' && s.description.trim()
            ? s.description.trim().slice(0, 140)
            : '',
        durationMin:
          typeof s.durationMin === 'number' && s.durationMin >= 15 && s.durationMin <= 240
            ? Math.round(s.durationMin / 5) * 5
            : 45,
        price:
          typeof s.price === 'number' && s.price > 0 && s.price < 10_000
            ? Math.round(s.price)
            : isPt
              ? 60
              : 25,
      }));

    return cleanServices.length >= 2 ? cleanServices : null;
  } catch (err) {
    logger.debug({ err: err instanceof Error ? err.message : String(err) }, 'AI service generation skipped');
    return null;
  }
}

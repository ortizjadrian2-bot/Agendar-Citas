import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Instagram,
  MapPin,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import {
  getNicheConfig,
  resolveLocalizedNicheCategory,
  resolveLocalizedPresetService,
} from '../config/niches';
import type { AppLanguage, BusinessConfig, BusinessLandingTemplateId } from '../types';
import { formatCurrency, formatDuration } from '../utils/scheduling';
import { BusinessLocationMap } from './BusinessLocationMap';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useShowcaseChoreography } from '../hooks/useTurnoMotion';

interface TranslatedLandingItem {
  id: string;
  name: string;
  description?: string;
}

interface TranslatedLandingData {
  category?: string;
  headline?: string;
  subheadline?: string;
  ctaLabel?: string;
  aboutTitle?: string;
  aboutText?: string;
  highlights?: string[];
  services?: TranslatedLandingItem[];
  products?: TranslatedLandingItem[];
}

function normalizePhrase(value?: string): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

const COMMON_CTA_MAP: Record<string, Record<AppLanguage, string>> = {
  'agendar horario': { 'pt-BR': 'Agendar horário', es: 'Reservar cita' },
  'agendar agora': { 'pt-BR': 'Agendar agora', es: 'Reservar ahora' },
  'marcar horario': { 'pt-BR': 'Marcar horário', es: 'Reservar cita' },
  'reservar horario': { 'pt-BR': 'Reservar horário', es: 'Reservar cita' },
  agendar: { 'pt-BR': 'Agendar', es: 'Reservar' },
  'agendar cita': { 'pt-BR': 'Agendar horário', es: 'Agendar cita' },
  'reservar cita': { 'pt-BR': 'Agendar horário', es: 'Reservar cita' },
  'reservar ahora': { 'pt-BR': 'Agendar agora', es: 'Reservar ahora' },
  reservar: { 'pt-BR': 'Agendar', es: 'Reservar' },
};

const COMMON_ABOUT_TITLE_MAP: Record<string, Record<AppLanguage, string>> = {
  'sobre o negocio': { 'pt-BR': 'Sobre o negócio', es: 'Sobre el negocio' },
  'sobre nos': { 'pt-BR': 'Sobre nós', es: 'Sobre nosotros' },
  'quem somos': { 'pt-BR': 'Quem somos', es: 'Quiénes somos' },
  'sobre a empresa': { 'pt-BR': 'Sobre a empresa', es: 'Sobre la empresa' },
  'sobre o estudio': { 'pt-BR': 'Sobre o estúdio', es: 'Sobre el estudio' },
  'sobre o salao': { 'pt-BR': 'Sobre o salão', es: 'Sobre el salón' },
  'sobre el negocio': { 'pt-BR': 'Sobre o negócio', es: 'Sobre el negocio' },
  'sobre nosotros': { 'pt-BR': 'Sobre nós', es: 'Sobre nosotros' },
  'quienes somos': { 'pt-BR': 'Quem somos', es: 'Quiénes somos' },
  'sobre la empresa': { 'pt-BR': 'Sobre a empresa', es: 'Sobre la empresa' },
  'sobre el estudio': { 'pt-BR': 'Sobre o estúdio', es: 'Sobre el estudio' },
  'sobre el salon': { 'pt-BR': 'Sobre o salão', es: 'Sobre el salón' },
};

function looksLikeOtherLanguage(text: string, target: AppLanguage): boolean {
  if (!text.trim()) return false;
  const lower = text.toLowerCase();
  if (target === 'es') {
    if (/[çãõ]/i.test(text)) return true;
    return /\b(você|voce|nosso|nossa|nossos|nossas|horário|horario|serviços|servicos|salão|salao|beleza|atendimento|agendamento|bem-vindo|bem-vinda|cabelo|unhas|cílios|cilios|sobrancelhas|clique|agende|marque|estúdio|estudio|espaço|espaco|equipe|produtos|disponíveis|disponiveis)\b/i.test(
      lower
    );
  }
  if (/[ñ¿¡]/i.test(text)) return true;
  return /\b(nuestro|nuestra|nuestros|nuestras|cita|citas|peluquería|peluqueria|belleza|pestañas|pestanas|uñas|unas|bienvenido|bienvenida|reserva|reservar|cabello|equipo|productos|disponibles|ubicación|ubicacion|horarios|servicios)\b/i.test(
    lower
  );
}

function simpleTextHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

interface BusinessLandingPageProps {
  business: BusinessConfig;
  language: AppLanguage;
  onBook: () => void;
  /** Renders inside the admin preview: no fixed CTA bar, shorter hero. */
  previewMode?: boolean;
}

type TemplateId = BusinessLandingTemplateId;

function safeHttpsUrl(value?: string): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return /^https:\/\//i.test(trimmed) ? trimmed : undefined;
}

function instagramUrl(handle?: string): string | undefined {
  const clean = handle?.trim().replace(/^@+/, '');
  if (!clean) return undefined;
  if (!/^[A-Za-z0-9._]+$/.test(clean)) return undefined;
  return `https://instagram.com/${clean}`;
}

/**
 * Optional presentation page, shown before the booking flow only when the owner
 * enabled it. Trial plans always render the basic template.
 */
export function BusinessLandingPage({
  business,
  language,
  onBook,
  previewMode = false,
}: BusinessLandingPageProps) {
  const isPt = language === 'pt-BR';
  const nicheCfg = getNicheConfig(business.niche);
  const nicheVoice = nicheCfg.copy[language];
  const cfg = business.landingPage;
  const [heroFailed, setHeroFailed] = useState(false);

  useEffect(() => {
    setHeroFailed(false);
  }, [business.landingPage?.heroImage, business.coverImage]);

  const paid = business.subscriptionStatus === 'active' || Boolean(business.isProspectDemo);
  const requested = (cfg?.templateStyle ?? 'basic') as TemplateId;
  const template: TemplateId = paid || requested === 'basic' ? requested : 'basic';
  const isEditorial = template === 'editorial';
  const isModern = template === 'modern';
  const isMinimal = template === 'minimal';
  const isBento = template === 'bento';
  const isLuxe = template === 'luxe';

  const heroImage = cfg?.heroImage?.trim() || business.coverImage || nicheCfg.coverImage;
  const rawCategory = resolveLocalizedNicheCategory(business.niche, business.category, language);
  const rawHeadline = cfg?.headline?.trim() || '';
  const rawSubheadline = cfg?.subheadline?.trim() || '';
  const rawCta = cfg?.ctaLabel?.trim() || '';
  const mappedCta = rawCta ? COMMON_CTA_MAP[normalizePhrase(rawCta)]?.[language] : undefined;
  const rawAboutTitle = cfg?.aboutTitle?.trim() || '';
  const mappedAboutTitle = rawAboutTitle
    ? COMMON_ABOUT_TITLE_MAP[normalizePhrase(rawAboutTitle)]?.[language]
    : undefined;
  const rawAboutText = cfg?.aboutText?.trim() || '';
  const rawHighlights = useMemo(
    () => (cfg?.highlights ?? []).map((h) => h.trim()).filter(Boolean).slice(0, 4),
    [cfg?.highlights]
  );
  const gallery = (cfg?.galleryImages ?? []).filter(Boolean).slice(0, 3);
  const instagram = instagramUrl(cfg?.instagramHandle);
  const mapsUrl = safeHttpsUrl(cfg?.googleMapsUrl);
  const rawServices = useMemo(() => business.services.slice(0, 6), [business.services]);
  const presetResolvedServices = useMemo(
    () =>
      rawServices.map((service) => {
        const resolved = resolveLocalizedPresetService(business.niche, service, language);
        return { ...service, name: resolved.name, description: resolved.description, _presetMatched: resolved.matched };
      }),
    [rawServices, business.niche, language]
  );
  const professionals = business.hasProfessionals ? business.professionals : [];
  const rawProducts = useMemo(
    () =>
      business.hasProducts
        ? (business.products ?? []).filter((p) => p.active && p.stock > 0).slice(0, 8)
        : [],
    [business.hasProducts, business.products]
  );

  // Build payload of custom texts that may need automatic translation when visitor switches language
  const translatePayload = useMemo(() => {
    const customServices = presetResolvedServices
      .filter((s) => !s._presetMatched)
      .map((s) => (s.description ? { id: s.id, name: s.name, description: s.description } : { id: s.id, name: s.name }));
    const customProducts = rawProducts.map((p) =>
      p.description ? { id: p.id, name: p.name, description: p.description } : { id: p.id, name: p.name }
    );
    return {
      businessName: business.name,
      category: rawCategory !== nicheCfg.category[language] ? rawCategory : undefined,
      headline: rawHeadline && rawHeadline !== business.name ? rawHeadline : undefined,
      subheadline: rawSubheadline || undefined,
      ctaLabel: rawCta && !mappedCta ? rawCta : undefined,
      aboutTitle: rawAboutTitle && !mappedAboutTitle ? rawAboutTitle : undefined,
      aboutText: rawAboutText || undefined,
      highlights: rawHighlights.length > 0 ? rawHighlights : undefined,
      services: customServices.length > 0 ? customServices : undefined,
      products: customProducts.length > 0 ? customProducts : undefined,
    };
  }, [
    business.name,
    rawCategory,
    nicheCfg.category,
    language,
    rawHeadline,
    rawSubheadline,
    rawCta,
    mappedCta,
    rawAboutTitle,
    mappedAboutTitle,
    rawAboutText,
    rawHighlights,
    presetResolvedServices,
    rawProducts,
  ]);

  const combinedCustomSample = useMemo(
    () =>
      [
        translatePayload.category,
        translatePayload.headline,
        translatePayload.subheadline,
        translatePayload.ctaLabel,
        translatePayload.aboutTitle,
        translatePayload.aboutText,
        ...(translatePayload.highlights ?? []),
        ...(translatePayload.services?.flatMap((s) => [s.name, s.description ?? '']) ?? []),
        ...(translatePayload.products?.flatMap((p) => [p.name, p.description ?? '']) ?? []),
      ]
        .filter(Boolean)
        .join(' '),
    [translatePayload]
  );

  const shouldAutoTranslate =
    combinedCustomSample.length > 0 &&
    (language !== business.language || looksLikeOtherLanguage(combinedCustomSample, language));

  const payloadFingerprint = useMemo(
    () => simpleTextHash(JSON.stringify(translatePayload)),
    [translatePayload]
  );

  const [translated, setTranslated] = useState<TranslatedLandingData | null>(null);

  useEffect(() => {
    if (!shouldAutoTranslate) {
      setTranslated(null);
      return;
    }

    const cacheKey = `turno_landing_tr_v1:${business.id}:${language}:${payloadFingerprint}`;
    try {
      const cachedRaw = window.sessionStorage.getItem(cacheKey);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as TranslatedLandingData;
        if (parsed && typeof parsed === 'object') {
          setTranslated(parsed);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    const controller = new AbortController();
    setTranslated(null);

    void fetch('/api/public/translate-landing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetLanguage: language, payload: translatePayload }),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; translated?: TranslatedLandingData } | null) => {
        if (controller.signal.aborted || !data?.ok || !data.translated) return;
        setTranslated(data.translated);
        try {
          window.sessionStorage.setItem(cacheKey, JSON.stringify(data.translated));
        } catch {
          // ignore storage quota errors
        }
      })
      .catch(() => {
        // graceful fallback: synchronous localization already active
      });

    return () => controller.abort();
  }, [shouldAutoTranslate, business.id, language, payloadFingerprint, translatePayload]);

  const categoryLabel = translated?.category || rawCategory;
  const headline = translated?.headline || rawHeadline || business.name;
  const subheadline = translated?.subheadline || rawSubheadline || nicheVoice.heroTagline;
  const ctaLabel =
    mappedCta || translated?.ctaLabel || rawCta || (isPt ? 'Agendar horário' : 'Reservar cita');
  const aboutTitle =
    mappedAboutTitle ||
    translated?.aboutTitle ||
    rawAboutTitle ||
    (isPt ? 'Sobre o negócio' : 'Sobre el negocio');
  const aboutText = translated?.aboutText || rawAboutText;
  const highlights =
    translated?.highlights && translated.highlights.length === rawHighlights.length
      ? translated.highlights
      : rawHighlights;

  const services = useMemo(() => {
    const trById = new Map((translated?.services ?? []).map((s) => [s.id, s]));
    return presetResolvedServices.map((s) => {
      const tr = trById.get(s.id);
      return tr ? { ...s, name: tr.name, description: tr.description ?? s.description } : s;
    });
  }, [presetResolvedServices, translated?.services]);

  const activeProducts = useMemo(() => {
    const trById = new Map((translated?.products ?? []).map((p) => [p.id, p]));
    return rawProducts.map((p) => {
      const tr = trById.get(p.id);
      return tr ? { ...p, name: tr.name, description: tr.description ?? p.description } : p;
    });
  }, [rawProducts, translated?.products]);

  const whatsappDigits = business.whatsapp.replace(/\D/g, '');
  const whatsappHref = whatsappDigits ? `https://wa.me/${whatsappDigits}` : undefined;

  const labels = {
    services: isPt ? 'Serviços em destaque' : 'Servicios destacados',
    team: isPt ? 'Nossa equipe' : 'Nuestro equipo',
    products: isPt ? 'Produtos disponíveis' : 'Productos en stock',
    productsHint: isPt
      ? 'Reserve junto com seu horário e retire no local'
      : 'Resérvalos junto con tu cita y retíralos en el local',
    inStock: (n: number) => (isPt ? `${n} em estoque` : `${n} en stock`),
    gallery: isPt ? 'Nosso espaço' : 'Nuestro espacio',
    contact: isPt ? 'Onde estamos' : 'Dónde estamos',
    bookService: isPt ? 'Escolher' : 'Elegir',
    map: isPt ? 'Ver no mapa' : 'Ver en el mapa',
    whatsapp: isPt ? 'Falar no WhatsApp' : 'Escribir por WhatsApp',
    highlights: isPt ? 'Por que escolher' : 'Por qué elegirnos',
  };

  const sectionShell = isMinimal
    ? 'mx-auto w-full max-w-3xl px-5 sm:px-8'
    : isEditorial
      ? 'mx-auto w-full max-w-6xl px-5 sm:px-8'
      : 'mx-auto w-full max-w-5xl px-5 sm:px-8';
  const sectionTitleClass = isModern
    ? 'niche-display text-2xl font-bold uppercase tracking-tight text-[var(--niche-text)] sm:text-4xl'
    : isMinimal
      ? 'text-xs font-semibold uppercase tracking-[0.24em] text-[var(--niche-text-muted)]'
      : 'niche-display text-2xl font-semibold text-[var(--niche-text)] sm:text-3xl';

  const ctaButton = (extraClass = '') => (
    <button
      type="button"
      data-wow-magnetic
      onClick={onBook}
      className={`wow-cta niche-btn-radius inline-flex min-h-[52px] items-center justify-center gap-2 bg-[var(--niche-accent)] px-6 text-sm font-semibold text-[var(--niche-accent-fg)] hover:bg-[var(--niche-accent-hover)] cursor-pointer ${extraClass}`}
    >
      <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{ctaLabel}</span>
      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
    </button>
  );

  const hero = (() => {
    // Bento Grid (Magic UI / Lumina inspired) — ideal for Nail Studios & Beauty Salons
    if (isBento) {
      const topServices = services.slice(0, 3);
      return (
        <section className="mx-auto w-full max-w-6xl px-5 pt-10 sm:px-8 sm:pt-14">
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Main Bento Hero Tile */}
            <div
              data-wow-media
              className="wow-media-frame relative overflow-hidden rounded-[2rem] border border-[var(--niche-border)] bg-[var(--niche-surface)] lg:col-span-7 min-h-[420px] flex flex-col justify-end p-6 sm:p-9"
            >
              {!heroFailed && (
                <img
                  src={heroImage}
                  alt={business.name}
                  onError={() => setHeroFailed(true)}
                  className="absolute inset-0 h-full w-full object-cover opacity-55"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/65 to-black/20" />
              <div className="relative z-10 space-y-4">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.16em] text-white/90">
                  {categoryLabel}
                </span>
                <h1 className="niche-display text-3xl font-bold leading-[1.04] text-white sm:text-5xl">
                  {headline}
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
                  {subheadline}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {ctaButton('shadow-lg')}
                  {whatsappHref && (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="niche-btn-radius inline-flex min-h-[52px] items-center justify-center gap-2 border border-white/25 bg-white/10 px-5 text-sm font-medium text-white backdrop-blur-md hover:bg-white/20"
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{labels.whatsapp}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Right Bento Stack: Live 24/7 Card + Quick Services Bento */}
            <div className="grid gap-4 lg:col-span-5">
              <div className="niche-surface rounded-[1.75rem] border border-[var(--niche-border)] p-6 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--niche-border)] bg-[var(--niche-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--niche-text-secondary)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {isPt ? 'Agenda 24h aberta' : 'Agenda 24/7 abierta'}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--niche-text-muted)]">
                    {isPt ? 'Confirmação imediata' : 'Confirmación inmediata'}
                  </span>
                </div>
                <div className="mt-4 space-y-2">
                  {topServices.map((srv) => (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={onBook}
                      className="w-full rounded-xl border border-[var(--niche-border)] bg-[var(--niche-surface-subtle)] hover:bg-[var(--niche-surface-hover)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--niche-text)] truncate">
                          {srv.name}
                        </div>
                        <div className="text-[11px] text-[var(--niche-text-muted)] flex items-center gap-1.5 mt-0.5">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {formatDuration(srv.durationMin, language)}
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-[var(--niche-accent)] shrink-0">
                        {formatCurrency(srv.price, language)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="niche-surface rounded-[1.5rem] border border-[var(--niche-border)] p-4">
                  <div className="text-2xl font-bold text-[var(--niche-accent)] font-mono">24/7</div>
                  <div className="text-xs text-[var(--niche-text-muted)] mt-1">
                    {isPt ? 'Agendamento sem espera' : 'Reserva sin esperar'}
                  </div>
                </div>
                <div className="niche-surface rounded-[1.5rem] border border-[var(--niche-border)] p-4">
                  <div className="text-2xl font-bold text-[var(--niche-text)] font-mono">QR</div>
                  <div className="text-xs text-[var(--niche-text-muted)] mt-1">
                    {isPt ? 'Passaporte Mágico' : 'Pase Mágico digital'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      );
    }

    // Luxe Showcase (Cruip / Shadcn Landing inspired) — ideal for Barbershops & Tattoo Studios
    if (isLuxe) {
      return (
        <section className="relative overflow-hidden mx-auto w-full max-w-6xl px-5 pt-12 sm:px-8 sm:pt-16">
          <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div className="space-y-5">
              <div
                data-wow-hero
                className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--niche-accent)]"
              >
                {categoryLabel}
              </div>
              <h1
                data-wow-hero
                className="niche-display text-4xl font-bold leading-[1.01] tracking-tight text-[var(--niche-text)] sm:text-6xl"
              >
                {headline}
              </h1>
              <p
                data-wow-hero
                className="max-w-xl text-sm leading-relaxed text-[var(--niche-text-secondary)] sm:text-lg"
              >
                {subheadline}
              </p>
              <div data-wow-hero className="flex flex-wrap items-center gap-3 pt-1">
                {ctaButton('shadow-xl')}
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="niche-btn-radius inline-flex min-h-[52px] items-center justify-center gap-2 border border-[var(--niche-border-strong)] px-5 text-sm font-medium text-[var(--niche-text-secondary)] hover:bg-[var(--niche-surface-hover)]"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{labels.whatsapp}</span>
                  </a>
                )}
              </div>

              {/* Cruip-style trust strip */}
              <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[var(--niche-border)] max-w-lg">
                <div>
                  <div className="text-base font-bold text-[var(--niche-text)]">30 seg</div>
                  <div className="text-[11px] text-[var(--niche-text-muted)]">
                    {isPt ? 'Para agendar' : 'Para reservar'}
                  </div>
                </div>
                <div>
                  <div className="text-base font-bold text-[var(--niche-accent)]">100%</div>
                  <div className="text-[11px] text-[var(--niche-text-muted)]">
                    {isPt ? 'Online 24h' : 'Online 24/7'}
                  </div>
                </div>
                <div>
                  <div className="text-base font-bold text-[var(--niche-text)]">
                    {services.length}+
                  </div>
                  <div className="text-[11px] text-[var(--niche-text-muted)]">
                    {isPt ? 'Serviços' : 'Servicios'}
                  </div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div
                data-wow-media
                className="wow-media-frame relative aspect-[4/5] overflow-hidden niche-card-radius border border-[var(--niche-border)] bg-[var(--niche-surface)]"
              >
                {!heroFailed ? (
                  <img
                    src={heroImage}
                    alt={business.name}
                    onError={() => setHeroFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-[var(--niche-text-muted)]">
                    {business.name}
                  </div>
                )}
                <div className="absolute inset-x-3 bottom-3 rounded-lg border border-white/12 bg-[#0E0F12]/92 p-3.5 text-white">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#C9A25B]">
                        {isPt ? 'Próximos horários hoje' : 'Próximos horarios hoy'}
                      </div>
                      <div className="text-[11px] text-white/70 mt-0.5 truncate">
                        {business.address}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onBook}
                      className="niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] px-3.5 py-2 text-xs font-semibold text-[var(--niche-accent-fg)] transition-colors cursor-pointer shrink-0"
                    >
                      {isPt ? 'Reservar' : 'Reservar'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (isEditorial) {
      return (
        <section className="mx-auto w-full max-w-6xl px-5 pt-12 sm:px-8 sm:pt-16">
          <div className="grid gap-8 sm:grid-cols-[1.05fr_0.95fr] sm:items-center">
            <div>
              <p
                data-wow-hero
                className="mb-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--niche-accent)]"
              >
                {categoryLabel}
              </p>
              <h1
                data-wow-hero
                className="niche-display max-w-xl text-4xl font-semibold leading-[1.02] text-[var(--niche-text)] sm:text-6xl"
              >
                {headline}
              </h1>
              <p
                data-wow-hero
                className="mt-5 max-w-lg text-sm leading-relaxed text-[var(--niche-text-secondary)] sm:text-base"
              >
                {subheadline}
              </p>
              <div data-wow-hero className="mt-7 flex flex-wrap items-center gap-3">
                {ctaButton()}
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="niche-btn-radius inline-flex min-h-[52px] items-center justify-center gap-2 border border-[var(--niche-border-strong)] px-5 text-sm font-medium text-[var(--niche-text-secondary)] hover:bg-[var(--niche-surface-hover)]"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{labels.whatsapp}</span>
                  </a>
                )}
              </div>
            </div>
            <div
              data-wow-media
              className="wow-media-frame relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-[var(--niche-border)] bg-[var(--niche-surface)]"
            >
              {!heroFailed ? (
                <img
                  src={heroImage}
                  alt={business.name}
                  onError={() => setHeroFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-[var(--niche-text-muted)]">
                  {business.name}
                </div>
              )}
            </div>
          </div>
        </section>
      );
    }

    if (isMinimal) {
      return (
        <section className="mx-auto w-full max-w-4xl px-5 pt-14 text-center sm:px-8 sm:pt-20">
          <p
            data-wow-hero
            className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[var(--niche-accent)]"
          >
            {categoryLabel}
          </p>
          <h1
            data-wow-hero
            className="niche-display mx-auto mt-4 max-w-2xl text-4xl font-semibold leading-[1.04] tracking-tight text-[var(--niche-text)] sm:text-6xl"
          >
            {headline}
          </h1>
          <p
            data-wow-hero
            className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-[var(--niche-text-secondary)] sm:text-base"
          >
            {subheadline}
          </p>
          <div data-wow-hero className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {ctaButton()}
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="turno-pressable niche-btn-radius inline-flex min-h-[52px] items-center justify-center gap-2 border border-[var(--niche-border-strong)] px-5 text-sm font-medium text-[var(--niche-text-secondary)] hover:bg-[var(--niche-surface-hover)]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{labels.whatsapp}</span>
              </a>
            )}
          </div>
          {!heroFailed && (
            <div
              data-wow-media
              className="wow-media-frame mx-auto mt-10 aspect-[16/10] w-full niche-card-radius border border-[var(--niche-border)] bg-[var(--niche-surface)]"
            >
              <img
                src={heroImage}
                alt={business.name}
                onError={() => setHeroFailed(true)}
                className="h-full w-full object-cover"
              />
            </div>
          )}
        </section>
      );
    }

    // basic + modern: full-bleed architectural cover with editorial framing.
    return (
      <section className="relative isolate overflow-hidden">
        <div data-wow-media className="wow-media-frame absolute inset-0">
          {!heroFailed && (
            <img
              src={heroImage}
              alt={business.name}
              onError={() => setHeroFailed(true)}
              className="h-full w-full object-cover"
            />
          )}
          <div
            className={`absolute inset-0 ${
              isModern
                ? 'bg-gradient-to-tr from-[#0B0C0E] via-[#0B0C0E]/75 to-[#0B0C0E]/20'
                : 'bg-gradient-to-t from-[#0B0C0E] via-[#0B0C0E]/55 to-[#0B0C0E]/15'
            }`}
          />
        </div>

        <div
          className={`relative mx-auto flex w-full max-w-5xl flex-col justify-end px-5 pb-12 pt-24 sm:px-8 sm:pb-16 ${
            previewMode ? 'min-h-[420px]' : 'min-h-[78svh] sm:min-h-[70svh]'
          }`}
        >
          <p
            data-wow-hero
            className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3.5 py-1 text-[11px] font-medium uppercase tracking-[0.18em] text-white/90"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--niche-accent)]" aria-hidden="true" />
            {categoryLabel}
          </p>
          <h1
            data-wow-hero
            className={`niche-display max-w-3xl text-4xl font-semibold leading-[1.02] text-white sm:text-6xl ${
              isModern ? 'uppercase tracking-tight sm:text-7xl' : ''
            }`}
          >
            {headline}
          </h1>
          <p
            data-wow-hero
            className="mt-4 max-w-2xl text-sm leading-relaxed text-white/80 sm:text-lg"
          >
            {subheadline}
          </p>
          <div data-wow-hero className="mt-7 flex flex-wrap items-center gap-3">
            {ctaButton(isModern ? 'uppercase tracking-wide' : '')}
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="niche-btn-radius inline-flex min-h-[52px] items-center justify-center gap-2 border border-white/25 bg-white/10 px-5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{labels.whatsapp}</span>
              </a>
            )}
          </div>
        </div>
      </section>
    );
  })();

  const RootTag = previewMode ? 'div' : 'main';
  const prospectDemoBannerWaHref = (() => {
    if (!business.isProspectDemo) return null;
    const digits = (business.prospectSalesWhatsapp ?? '').replace(/[^\d]/g, '');
    const msg = isPt
      ? `Olá! Vi a prévia exclusiva da ${business.name} no Turno e quero ativar meus 14 dias grátis.`
      : `¡Hola! Vi la vista previa exclusiva de ${business.name} en Turno y quiero activar mis 14 días gratis.`;
    const q = `?text=${encodeURIComponent(msg)}`;
    return digits ? `https://wa.me/${digits}${q}` : `https://wa.me/${q}`;
  })();

  const brandAccentStyle = business.landingPage?.brandAccentColor
    ? ({
        '--niche-accent': business.landingPage.brandAccentColor,
        '--niche-accent-hover': business.landingPage.brandAccentColor,
      } as React.CSSProperties)
    : undefined;

  const templateRootRef = useRef<HTMLDivElement | null>(null);
  useShowcaseChoreography(templateRootRef, [business.id, business.niche, template]);

  return (
    <RootTag
      ref={templateRootRef as React.RefObject<HTMLDivElement & HTMLElement>}
      data-niche={business.niche}
      style={brandAccentStyle}
      className={`niche-canvas relative ${previewMode ? 'min-h-full pb-8' : 'min-h-dvh pb-28'}`}
    >
      {!previewMode && business.isProspectDemo && (
        <div className="sticky top-0 z-50 border-b border-amber-400/30 bg-[#0B0D14]/95 px-4 py-2.5 text-xs text-slate-100 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              <span>
                {isPt
                  ? `Prévia exclusiva criada para ${business.name} · Web + Agenda 24h`
                  : `Vista previa exclusiva creada para ${business.name} · Web + Agenda 24/7`}
              </span>
            </span>
            {prospectDemoBannerWaHref && (
              <a
                href={prospectDemoBannerWaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold text-[#0B0D14] hover:bg-amber-300 transition-colors"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {isPt ? 'Ativar 14 dias grátis' : 'Activar 14 días gratis'}
              </a>
            )}
          </div>
        </div>
      )}
      {/* Bespoke Editorial Brand Top Bar tailored to each of the 8 niches */}
      <header className="relative z-20 border-b border-[var(--niche-border)] bg-[var(--niche-bg)]/95">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 bg-[var(--niche-accent)] ${
                business.niche === 'barberia' ||
                business.niche === 'fitness_entrenamiento' ||
                business.niche === 'tatuajes_arte'
                  ? 'rounded-[2px]'
                  : 'rounded-full'
              }`}
            />
            <span className="niche-display text-sm sm:text-base font-semibold tracking-tight text-[var(--niche-text)] truncate">
              {business.name}
            </span>
            <span className="hidden md:inline-block text-[11px] text-[var(--niche-text-muted)] truncate">
              · {categoryLabel}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--niche-text-muted)]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              {isPt ? 'Online 24h' : 'Online 24/7'}
            </span>
            {!previewMode && <LanguageSwitcher variant="niche" />}
            <button
              type="button"
              onClick={onBook}
              className="turno-pressable niche-btn-radius h-8 px-3.5 bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs font-semibold cursor-pointer"
            >
              {isPt ? 'Agendar' : 'Reservar'}
            </button>
          </div>
        </div>
      </header>
      {hero}

      {/* About */}
      {aboutText && (
        <section
          data-wow-reveal
          className={`${sectionShell} ${
            isEditorial ? 'border-t border-[var(--niche-border)] pt-10 sm:pt-14' : 'pt-12 sm:pt-16'
          }`}
        >
          {isModern ? (
            <div className="niche-surface niche-card-radius border-l-4 border-[var(--niche-accent)] p-6 sm:p-8">
              <h2 className={sectionTitleClass}>{aboutTitle}</h2>
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-[var(--niche-text-secondary)] sm:text-base">
                {aboutText}
              </p>
            </div>
          ) : isMinimal ? (
            <div className="text-center">
              <h2 className={sectionTitleClass}>{aboutTitle}</h2>
              <p className="mx-auto mt-4 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-[var(--niche-text-secondary)] sm:text-base">
                {aboutText}
              </p>
            </div>
          ) : (
            <div
              className={`grid gap-6 ${
                isEditorial
                  ? 'sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)] sm:gap-12'
                  : 'sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] sm:gap-10'
              }`}
            >
              <h2 className={sectionTitleClass}>{aboutTitle}</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--niche-text-secondary)] sm:text-base">
                {aboutText}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Highlights */}
      {highlights.length > 0 && (
        <section data-wow-reveal className={`${sectionShell} pt-10 sm:pt-14`}>
          <h2 className={sectionTitleClass}>{labels.highlights}</h2>
          {isEditorial ? (
            <ul className="mt-5 grid gap-0 border-t border-[var(--niche-border)]">
              {highlights.map((item, index) => (
                <li
                  key={item}
                  className="flex items-center gap-4 border-b border-[var(--niche-border)] py-3.5 text-sm text-[var(--niche-text-secondary)]"
                >
                  <span className="font-mono text-[11px] text-[var(--niche-accent)]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : isMinimal ? (
            <ul className="mx-auto mt-4 max-w-xl space-y-2 text-left">
              {highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-[var(--niche-text-secondary)]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--niche-accent)]" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {highlights.map((item) => (
                <li
                  key={item}
                  className="niche-inner-radius flex items-center gap-2.5 border border-[var(--niche-border)] bg-[var(--niche-surface)] px-4 py-3 text-sm text-[var(--niche-text-secondary)]"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--niche-accent-soft)] text-[var(--niche-accent)]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Services */}
      {services.length > 0 && (
        <section data-wow-reveal className={`${sectionShell} pt-12 sm:pt-16`}>
          <div className="flex items-end justify-between gap-4">
            <h2 className={sectionTitleClass}>{labels.services}</h2>
            <button
              type="button"
              onClick={onBook}
              className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-[var(--niche-accent)] hover:underline sm:inline-flex cursor-pointer"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {isEditorial ? (
            <ul className="mt-5 divide-y divide-[var(--niche-border)] border-y border-[var(--niche-border)]">
              {services.map((service) => (
                <li key={service.id} className="flex items-start justify-between gap-6 py-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--niche-text)]">{service.name}</p>
                    {service.description && (
                      <p className="mt-1 text-xs leading-relaxed text-[var(--niche-text-muted)]">
                        {service.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <span className="font-mono text-sm text-[var(--niche-accent)] tabular-nums">
                      {formatCurrency(service.price, language)}
                    </span>
                    <button
                      type="button"
                      onClick={onBook}
                      className="text-xs font-semibold text-[var(--niche-text-secondary)] hover:text-[var(--niche-accent)]"
                    >
                      {labels.bookService}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {services.map((service, index) => (
                <li
                  key={service.id}
                  data-wow-reveal
                  className={`wow-card niche-surface niche-card-radius flex items-start justify-between gap-4 p-4 sm:p-5 ${
                    isModern ? 'border-t-2 border-[var(--niche-accent)]' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {service.image && (
                      <img
                        src={service.image}
                        alt={service.name}
                        loading="lazy"
                        className="h-14 w-14 shrink-0 niche-inner-radius object-cover border border-[var(--niche-border)]"
                      />
                    )}
                    <div className="min-w-0">
                      {isModern && (
                        <span className="font-mono text-[11px] text-[var(--niche-accent)]">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                      )}
                      <p className="text-sm font-semibold text-[var(--niche-text)]">{service.name}</p>
                      {service.description && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--niche-text-muted)]">
                          {service.description}
                        </p>
                      )}
                      <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--niche-text-muted)]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{formatDuration(service.durationMin, language)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[var(--niche-accent)]">
                      {formatCurrency(service.price, language)}
                    </span>
                    <button
                      type="button"
                      onClick={onBook}
                      className="niche-inner-radius border border-[var(--niche-border-strong)] px-3 py-1.5 text-[11px] font-semibold text-[var(--niche-text-secondary)] transition-colors hover:bg-[var(--niche-surface-hover)] cursor-pointer"
                    >
                      {labels.bookService}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Team / Professionals */}
      {professionals.length > 0 && (
        <section data-wow-reveal className={`${sectionShell} pt-12 sm:pt-16`}>
          <h2 className={sectionTitleClass}>{labels.team}</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {professionals.map((pro) => (
              <li
                key={pro.id}
                data-wow-reveal
                className="wow-card niche-surface niche-card-radius flex items-center gap-3.5 p-4"
              >
                {pro.avatar ? (
                  <img
                    src={pro.avatar}
                    alt={pro.name}
                    loading="lazy"
                    className="h-14 w-14 shrink-0 rounded-full object-cover border border-[var(--niche-border-strong)]"
                  />
                ) : (
                  <div className="h-14 w-14 shrink-0 rounded-full bg-[var(--niche-accent-soft)] border border-[var(--niche-border-strong)] flex items-center justify-center niche-display text-sm font-bold text-[var(--niche-accent)]">
                    {pro.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--niche-text)] truncate">
                    {pro.name}
                  </p>
                  <p className="text-xs text-[var(--niche-text-muted)] truncate">
                    {nicheVoice.professionalRoleLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onBook}
                  className="niche-inner-radius border border-[var(--niche-border-strong)] px-3 py-1.5 text-[11px] font-semibold text-[var(--niche-text-secondary)] transition-colors hover:bg-[var(--niche-surface-hover)] cursor-pointer shrink-0"
                >
                  {labels.bookService}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Product Storefront */}
      {activeProducts.length > 0 && (
        <section data-wow-reveal className={`${sectionShell} pt-12 sm:pt-16`}>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className={sectionTitleClass}>{labels.products}</h2>
              <p className="mt-1 text-xs text-[var(--niche-text-muted)]">{labels.productsHint}</p>
            </div>
            <button
              type="button"
              onClick={onBook}
              className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-[var(--niche-accent)] hover:underline sm:inline-flex cursor-pointer"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {activeProducts.map((prod) => (
              <li
                key={prod.id}
                data-wow-reveal
                className="wow-card wow-media-frame niche-surface niche-card-radius overflow-hidden flex flex-col"
              >
                {prod.image && (
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--niche-surface-subtle)] border-b border-[var(--niche-border)]">
                    <img
                      src={prod.image}
                      alt={prod.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-[var(--niche-text)] line-clamp-2">
                      {prod.name}
                    </p>
                    {prod.description && (
                      <p className="mt-1 text-[11px] text-[var(--niche-text-muted)] line-clamp-2">
                        {prod.description}
                      </p>
                    )}
                  </div>
                  <div className="pt-2 border-t border-[var(--niche-border)] flex items-center justify-between gap-2">
                    <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-[var(--niche-accent)]">
                      {formatCurrency(prod.price, language)}
                    </span>
                    <span className="text-[10px] font-medium text-[var(--niche-text-muted)]">
                      {labels.inStock(prod.stock)}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Gallery */}
      {gallery.length > 0 && (
        <section data-wow-reveal className={`${sectionShell} pt-12 sm:pt-16`}>
          <h2 className={sectionTitleClass}>{labels.gallery}</h2>
          <div
            className={`mt-5 grid gap-3 ${
              gallery.length === 1 ? 'grid-cols-1' : isMinimal ? 'grid-cols-3' : 'grid-cols-3'
            }`}
          >
            {gallery.map((src, index) => (
              <img
                key={`${index}-${src.slice(-24)}`}
                src={src}
                alt=""
                loading="lazy"
                className={`niche-inner-radius w-full object-cover ${
                  isEditorial && index === 0
                    ? 'col-span-3 aspect-[16/9]'
                    : isMinimal
                      ? 'aspect-[4/5]'
                      : 'aspect-square'
                }`}
              />
            ))}
          </div>
        </section>
      )}

      {/* Contact */}
      <section className={`${sectionShell} pt-12 sm:pt-16`}>
        <h2 className={sectionTitleClass}>{labels.contact}</h2>
        <div
          className={`niche-surface niche-card-radius mt-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between ${
            isMinimal ? 'sm:flex-col sm:items-start' : ''
          }`}
        >
          <div className="min-w-0 space-y-2 text-sm text-[var(--niche-text-secondary)]">
            <p className="inline-flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-[var(--niche-accent)]" aria-hidden="true" />
              <span>{business.address}</span>
            </p>
            <p className="inline-flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-[var(--niche-accent)]" aria-hidden="true" />
              <span>{isPt ? 'Atendimento com hora marcada' : 'Atención con cita previa'}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {instagram && (
              <a
                href={instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="niche-inner-radius inline-flex items-center gap-1.5 border border-[var(--niche-border-strong)] px-3 py-2 text-xs font-medium text-[var(--niche-text-secondary)] hover:bg-[var(--niche-surface-hover)]"
              >
                <Instagram className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Instagram</span>
              </a>
            )}
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="niche-inner-radius inline-flex items-center gap-1.5 border border-[var(--niche-border-strong)] px-3 py-2 text-xs font-medium text-[var(--niche-text-secondary)] hover:bg-[var(--niche-surface-hover)]"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{labels.map}</span>
              </a>
            )}
          </div>
        </div>

        {!previewMode && business.address?.trim() && (
          <BusinessLocationMap
            businessName={business.name}
            address={business.address}
            googleMapsUrl={mapsUrl}
            language={language}
          />
        )}
      </section>

      <footer
        className={`${sectionShell} mt-12 pb-6 text-center text-[11px] text-[var(--niche-text-muted)]`}
      >
        {business.name} · {categoryLabel}
      </footer>

      {!previewMode && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--niche-border)] bg-[var(--niche-surface)] px-4 py-3 backdrop-blur-md sm:hidden">
          <button
            type="button"
            onClick={onBook}
            className="niche-btn-radius inline-flex min-h-[50px] w-full items-center justify-center gap-2 bg-[var(--niche-accent)] text-sm font-semibold text-[var(--niche-accent-fg)] cursor-pointer"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>{ctaLabel}</span>
          </button>
        </div>
      )}
    </RootTag>
  );
}

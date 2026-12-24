import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Layers,
  Link2,
  Lock,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  BusinessLandingConfig,
  BusinessLandingTemplateId,
} from '../types';
import { copyToClipboard } from '../utils/scheduling';
import {
  readAndOptimizeHeroImage,
  readAndOptimizeLandingGalleryImage,
} from '../utils/imageUpload';
import { BusinessLandingPage } from './BusinessLandingPage';
import { ImageCropModal } from './ImageCropModal';

interface AdminLandingTabProps {
  onSaved: (message: string) => void;
}

interface LandingDraft {
  enabled: boolean;
  templateStyle: BusinessLandingTemplateId;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  aboutTitle: string;
  aboutText: string;
  highlights: string[];
  heroImage?: string;
  galleryImages: string[];
  instagramHandle: string;
  googleMapsUrl: string;
}

const TEMPLATES: Array<{
  id: BusinessLandingTemplateId;
  pt: string;
  es: string;
  descPt: string;
  descEs: string;
  premium: boolean;
}> = [
  {
    id: 'basic',
    pt: 'Básica',
    es: 'Básica',
    descPt: 'Portada grande, serviços e contato. Funciona em qualquer nicho.',
    descEs: 'Portada grande, servicios y contacto. Funciona en cualquier nicho.',
    premium: false,
  },
  {
    id: 'editorial',
    pt: 'Editorial',
    es: 'Editorial',
    descPt: 'Texto e foto lado a lado, com ar de revista.',
    descEs: 'Texto y foto lado a lado, con aire de revista.',
    premium: true,
  },
  {
    id: 'modern',
    pt: 'Moderna',
    es: 'Moderna',
    descPt: 'Títulos fortes, blocos de cor e visual marcante.',
    descEs: 'Títulos fuertes, bloques de color y visual llamativo.',
    premium: true,
  },
  {
    id: 'minimal',
    pt: 'Minimalista',
    es: 'Minimalista',
    descPt: 'Limpa, centralizada e com muito espaço em branco.',
    descEs: 'Limpia, centrada y con mucho espacio en blanco.',
    premium: true,
  },
  {
    id: 'bento',
    pt: 'Bento Grid',
    es: 'Bento Grid',
    descPt: 'Grade moderna com serviços em destaque e agenda 24h ao vivo.',
    descEs: 'Grilla moderna con servicios destacados y agenda 24/7 en vivo.',
    premium: true,
  },
  {
    id: 'luxe',
    pt: 'Luxe Showcase',
    es: 'Luxe Showcase',
    descPt: 'Editorial premium com faixa de confiança e card flutuante de horários.',
    descEs: 'Editorial premium con barra de confianza y tarjeta flotante de horarios.',
    premium: true,
  },
];

function buildDraft(landing?: BusinessLandingConfig): LandingDraft {
  return {
    enabled: landing?.enabled ?? false,
    templateStyle: landing?.templateStyle ?? 'basic',
    headline: landing?.headline ?? '',
    subheadline: landing?.subheadline ?? '',
    ctaLabel: landing?.ctaLabel ?? '',
    aboutTitle: landing?.aboutTitle ?? '',
    aboutText: landing?.aboutText ?? '',
    highlights: [...(landing?.highlights ?? []), '', '', '', ''].slice(0, 4),
    heroImage: landing?.heroImage,
    galleryImages: (landing?.galleryImages ?? []).slice(0, 3),
    instagramHandle: landing?.instagramHandle ?? '',
    googleMapsUrl: landing?.googleMapsUrl ?? '',
  };
}

export function AdminLandingTab({ onSaved }: AdminLandingTabProps) {
  const { business, language, updateBusinessProfile } = useApp();
  const isPt = language === 'pt-BR';
  const isPaid = business.subscriptionStatus === 'active';
  const [draft, setDraft] = useState<LandingDraft>(() => buildDraft(business.landingPage));

  const [copied, setCopied] = useState<'page' | 'booking' | null>(null);
  const [uploading, setUploading] = useState<'hero' | number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [heroCropSrc, setHeroCropSrc] = useState<string | null>(null);
  const heroInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(buildDraft(business.landingPage));
  }, [business.id]);

  const text = isPt
    ? {
        title: 'Página de apresentação',
        subtitle:
          'Sua mini-web antes do agendamento. O cliente vê sua vitrine e toca em agendar.',
        toggle: 'Ativar página de apresentação',
        toggleHint: 'Desligada, o link vai direto para o agendamento.',
        links: 'Links do negócio',
        pageLink: 'Página',
        bookingLink: 'Campanhas',
        pageHint: 'Use na bio do Instagram.',
        bookingHint: 'Use em anúncios para ir direto ao calendário.',
        copy: 'Copiar',
        copied: 'Copiado',
        open: 'Abrir',
        templates: 'Modelo',
        premium: 'Plano pago',
        lockedHint:
          'No teste grátis você pode usar o modelo Básico. Os outros 5 ficam disponíveis no plano pago.',
        content: 'Conteúdo',
        headline: 'Título principal',
        subheadline: 'Subtítulo',
        cta: 'Texto do botão',
        aboutTitle: 'Título da seção sobre',
        aboutText: 'Sobre o negócio',
        highlights: 'Pontos fortes (até 4)',
        highlightPlaceholder: 'Ex.: Estacionamento grátis',
        photos: 'Fotos',
        hero: 'Foto de capa',
        heroHint: 'JPG ou PNG do celular. Otimizamos automaticamente.',
        gallery: 'Galeria (até 3 fotos)',
        remove: 'Remover',
        social: 'Redes e localização',
        instagram: 'Instagram (sem @)',
        maps: 'Link do Google Maps (https)',
        preview: 'Prévia no celular',
        previewNote: 'A prévia mostra a página como o cliente vê.',
        save: 'Salvar página',
        saved: 'Página de apresentação atualizada.',
        invalidImage: 'Escolha uma imagem válida (JPG, PNG ou WebP).',
        disabledNote: 'A página está desligada. O link abre direto o agendamento.',
        trial: 'Teste grátis',
        needPlan: 'Disponível no plano pago',
      }
    : {
        title: 'Página de presentación',
        subtitle:
          'Tu mini-web antes de la reserva. El cliente ve tu vitrina y toca en reservar.',
        toggle: 'Activar página de presentación',
        toggleHint: 'Apagada, el enlace va directo a la reserva.',
        links: 'Enlaces del negocio',
        pageLink: 'Página',
        bookingLink: 'Campañas',
        pageHint: 'Úsalo en la bio de Instagram.',
        bookingHint: 'Úsalo en anuncios para ir directo al calendario.',
        copy: 'Copiar',
        copied: 'Copiado',
        open: 'Abrir',
        templates: 'Plantilla',
        premium: 'Plan pagado',
        lockedHint:
          'En la prueba gratis puedes usar la plantilla Básica. Las otras 5 están disponibles en el plan pagado.',
        content: 'Contenido',
        headline: 'Título principal',
        subheadline: 'Subtítulo',
        cta: 'Texto del botón',
        aboutTitle: 'Título de la sección sobre',
        aboutText: 'Sobre el negocio',
        highlights: 'Puntos fuertes (hasta 4)',
        highlightPlaceholder: 'Ej.: Estacionamiento gratis',
        photos: 'Fotos',
        hero: 'Foto de portada',
        heroHint: 'JPG o PNG del celular. La optimizamos automáticamente.',
        gallery: 'Galería (hasta 3 fotos)',
        remove: 'Quitar',
        social: 'Redes y ubicación',
        instagram: 'Instagram (sin @)',
        maps: 'Enlace de Google Maps (https)',
        preview: 'Vista previa en el celular',
        previewNote: 'La vista previa muestra la página como la ve el cliente.',
        save: 'Guardar página',
        saved: 'Página de presentación actualizada.',
        invalidImage: 'Elige una imagen válida (JPG, PNG o WebP).',
        disabledNote: 'La página está apagada. El enlace abre directo la reserva.',
        trial: 'Prueba gratis',
        needPlan: 'Disponible en el plan pagado',
      };

  const pageUrl = `${window.location.origin}/b/${business.slug}`;
  const bookingUrl = `${pageUrl}?agendar=1`;

  const buildLanding = (): BusinessLandingConfig => ({
    enabled: draft.enabled,
    templateStyle: isPaid ? draft.templateStyle : 'basic',
    headline: draft.headline.trim() || undefined,
    subheadline: draft.subheadline.trim() || undefined,
    ctaLabel: draft.ctaLabel.trim() || undefined,
    aboutTitle: draft.aboutTitle.trim() || undefined,
    aboutText: draft.aboutText.trim() || undefined,
    highlights: draft.highlights.map((item) => item.trim()).filter(Boolean).slice(0, 4),
    heroImage: draft.heroImage,
    galleryImages: draft.galleryImages.filter(Boolean).slice(0, 3),
    instagramHandle: draft.instagramHandle.trim().replace(/^@+/, '') || undefined,
    googleMapsUrl: draft.googleMapsUrl.trim() || undefined,
  });

  const previewBusiness = {
    ...business,
    landingPage: { ...buildLanding(), enabled: true },
  };

  const handleCopy = async (kind: 'page' | 'booking') => {
    await copyToClipboard(kind === 'page' ? pageUrl : bookingUrl);
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 1800);
  };

  const handleHeroUpload = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError(text.invalidImage);
      return;
    }
    setUploadError(null);
    setUploading('hero');
    try {
      const image = await readAndOptimizeHeroImage(file);
      setHeroCropSrc(image);
    } catch {
      setUploadError(text.invalidImage);
    } finally {
      setUploading(null);
    }
  };

  const handleGalleryUpload = async (index: number, file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError(text.invalidImage);
      return;
    }
    setUploadError(null);
    setUploading(index);
    try {
      const image = await readAndOptimizeLandingGalleryImage(file);
      setDraft((prev) => {
        const next = [...prev.galleryImages];
        next[index] = image;
        return { ...prev, galleryImages: next.filter(Boolean).slice(0, 3) };
      });
    } catch {
      setUploadError(text.invalidImage);
    } finally {
      setUploading(null);
    }
  };

  const setField = <K extends keyof LandingDraft,>(key: K, value: LandingDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    updateBusinessProfile({ landingPage: buildLanding() });
    onSaved(text.saved);
  };

  const inputClass =
    'w-full min-h-[46px] rounded-xl bg-black/40 border border-white/12 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]';
  const labelClass = 'block text-xs font-medium text-zinc-300 mb-1.5';

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-base sm:text-lg font-semibold text-white">{text.title}</h2>
        <p className="mt-1 text-xs sm:text-sm text-zinc-400 leading-relaxed">{text.subtitle}</p>
      </div>

      {/* Links always visible for campaigns */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Link2 className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
          <span>{text.links}</span>
        </div>
        {[
          { kind: 'page' as const, label: text.pageLink, hint: text.pageHint, url: pageUrl },
          {
            kind: 'booking' as const,
            label: text.bookingLink,
            hint: text.bookingHint,
            url: bookingUrl,
          },
        ].map((item) => (
          <div key={item.kind} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-200">{item.label}</span>
              <span className="text-[10px] text-zinc-500">{item.hint}</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={item.url}
                aria-label={item.label}
                className="w-full min-h-[42px] rounded-xl bg-black/40 border border-white/10 px-3 font-mono text-[11px] sm:text-xs text-zinc-200"
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                onClick={() => handleCopy(item.kind)}
                className="min-h-[42px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 shrink-0"
              >
                {copied === item.kind ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copied === item.kind ? text.copied : text.copy}</span>
              </button>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={text.open}
                className="min-h-[42px] min-w-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 inline-flex items-center justify-center shrink-0"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="space-y-5 min-w-0">
          {/* Enable toggle */}
          <div className="glass-surface rounded-2xl p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white">{text.toggle}</div>
              <div className="mt-0.5 text-[11px] text-zinc-400">{text.toggleHint}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.enabled}
              onClick={() => setField('enabled', !draft.enabled)}
              className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${
                draft.enabled
                  ? 'bg-[var(--niche-accent)] border-[var(--niche-accent)]'
                  : 'bg-white/10 border-white/15'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                  draft.enabled ? 'left-6' : 'left-0.5'
                }`}
              />
            </button>
          </div>
          {!draft.enabled && (
            <p className="text-[11px] text-amber-200/80">{text.disabledNote}</p>
          )}

          {/* Templates */}
          <div className="glass-surface rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Layers className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
              <span>{text.templates}</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {TEMPLATES.map((tpl) => {
                const locked = tpl.premium && !isPaid;
                const active = draft.templateStyle === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={locked}
                    onClick={() => setField('templateStyle', tpl.id)}
                    className={`rounded-2xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-[var(--niche-accent)] bg-[var(--niche-accent-soft)]'
                        : 'border-white/10 bg-black/25 hover:bg-white/[0.06]'
                    } ${locked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">
                        {isPt ? tpl.pt : tpl.es}
                      </span>
                      {locked ? (
                        <Lock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      ) : active ? (
                        <Check className="h-3.5 w-3.5 text-[var(--niche-accent)]" aria-hidden="true" />
                      ) : null}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                      {isPt ? tpl.descPt : tpl.descEs}
                    </p>
                    {locked && (
                      <span className="mt-2 inline-flex rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                        {text.premium}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {!isPaid && <p className="text-[11px] text-zinc-400">{text.lockedHint}</p>}
          </div>

          {/* Copy fields */}
          <div className="glass-surface rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
              <span>{text.content}</span>
            </div>
            <div>
              <label className={labelClass} htmlFor="landing-headline">
                {text.headline}
              </label>
              <input
                id="landing-headline"
                value={draft.headline}
                maxLength={100}
                onChange={(e) => setField('headline', e.target.value)}
                className={inputClass}
                placeholder={business.name}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="landing-sub">
                {text.subheadline}
              </label>
              <textarea
                id="landing-sub"
                value={draft.subheadline}
                maxLength={160}
                rows={2}
                onChange={(e) => setField('subheadline', e.target.value)}
                className={`${inputClass} py-2.5 resize-y`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="landing-cta">
                {text.cta}
              </label>
              <input
                id="landing-cta"
                value={draft.ctaLabel}
                maxLength={40}
                onChange={(e) => setField('ctaLabel', e.target.value)}
                className={inputClass}
                placeholder={isPt ? 'Agendar horário' : 'Reservar cita'}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="landing-about-title">
                {text.aboutTitle}
              </label>
              <input
                id="landing-about-title"
                value={draft.aboutTitle}
                maxLength={80}
                onChange={(e) => setField('aboutTitle', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="landing-about">
                {text.aboutText}
              </label>
              <textarea
                id="landing-about"
                value={draft.aboutText}
                maxLength={1200}
                rows={5}
                onChange={(e) => setField('aboutText', e.target.value)}
                className={`${inputClass} py-2.5 resize-y`}
              />
            </div>
            <div>
              <span className={labelClass}>{text.highlights}</span>
              <div className="grid gap-2 sm:grid-cols-2">
                {draft.highlights.map((item, index) => (
                  <input
                    key={index}
                    value={item}
                    maxLength={60}
                    onChange={(e) => {
                      const next = [...draft.highlights];
                      next[index] = e.target.value;
                      setField('highlights', next);
                    }}
                    className={inputClass}
                    placeholder={text.highlightPlaceholder}
                    aria-label={`${text.highlights} ${index + 1}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Photos */}
          <div className="glass-surface rounded-2xl p-4 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ImagePlus className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
              <span>{text.photos}</span>
            </div>
            {uploadError && <p className="text-[11px] text-rose-300">{uploadError}</p>}

            <div>
              <span className={labelClass}>{text.hero}</span>
              <div className="flex items-center gap-3">
                <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/40">
                  {draft.heroImage ? (
                    <img src={draft.heroImage} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[10px] text-zinc-500">
                      {text.hero}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={heroInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      void handleHeroUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => heroInputRef.current?.click()}
                    disabled={uploading === 'hero'}
                    className="min-h-[38px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-xs font-medium text-white disabled:opacity-60"
                  >
                    {uploading === 'hero' ? '...' : text.hero}
                  </button>
                  {draft.heroImage && (
                    <button
                      type="button"
                      onClick={() => setField('heroImage', undefined)}
                      className="min-h-[38px] px-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-zinc-300 inline-flex items-center gap-1"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{text.remove}</span>
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-2 text-[10px] text-zinc-500">{text.heroHint}</p>
            </div>

            <div>
              <span className={labelClass}>{text.gallery}</span>
              <div className="grid grid-cols-3 gap-2">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="space-y-1.5">
                    <label className="block aspect-square overflow-hidden rounded-xl border border-white/10 bg-black/40 cursor-pointer">
                      {draft.galleryImages[index] ? (
                        <img
                          src={draft.galleryImages[index]}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full items-center justify-center text-lg text-zinc-600">
                          +
                        </span>
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          void handleGalleryUpload(index, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {draft.galleryImages[index] && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = draft.galleryImages.filter((_, i) => i !== index);
                          setField('galleryImages', next);
                        }}
                        className="w-full text-[10px] text-zinc-400 hover:text-rose-300"
                      >
                        {text.remove}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Social */}
          <div className="glass-surface rounded-2xl p-4 space-y-3.5">
            <div className="text-sm font-semibold text-white">{text.social}</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="landing-ig">
                  {text.instagram}
                </label>
                <input
                  id="landing-ig"
                  value={draft.instagramHandle}
                  maxLength={40}
                  onChange={(e) => setField('instagramHandle', e.target.value)}
                  className={inputClass}
                  placeholder="studio.exemplo"
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="landing-maps">
                  {text.maps}
                </label>
                <input
                  id="landing-maps"
                  type="url"
                  value={draft.googleMapsUrl}
                  maxLength={300}
                  onChange={(e) => setField('googleMapsUrl', e.target.value)}
                  className={inputClass}
                  placeholder="https://maps.google.com/..."
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="w-full min-h-[52px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{text.save}</span>
          </button>
        </div>

        {/* Live preview */}
        <div className="xl:sticky xl:top-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-300">{text.preview}</span>
            <span className="text-[10px] text-zinc-500">{text.previewNote}</span>
          </div>
          <div className="mx-auto w-full max-w-[360px] overflow-hidden rounded-[2rem] border border-white/15 bg-[var(--niche-surface)] shadow-2xl">
            <div className="max-h-[620px] overflow-y-auto">
              <BusinessLandingPage
                key={`${draft.templateStyle}-${draft.enabled ? 1 : 0}`}
                business={previewBusiness}
                language={language}
                onBook={() => undefined}
                previewMode
              />
            </div>
          </div>
        </div>
      </div>
      {heroCropSrc && (
        <ImageCropModal
          imageSrc={heroCropSrc}
          aspect={16 / 9}
          title={isPt ? 'Recortar foto de capa (16:9)' : 'Recortar foto de portada (16:9)'}
          onCancel={() => setHeroCropSrc(null)}
          onCropped={(croppedDataUrl) => {
            setDraft((prev) => ({ ...prev, heroImage: croppedDataUrl }));
            setHeroCropSrc(null);
          }}
        />
      )}
    </section>
  );
}

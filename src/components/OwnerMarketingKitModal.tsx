import { useEffect, useMemo, useRef, useState } from 'react';
import { domToBlob, domToPng } from 'modern-screenshot';
import QRCodeStyling from 'qr-code-styling';
import {
  Calendar,
  Camera,
  Download,
  QrCode,
  Share2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { AppLanguage, Appointment, BusinessConfig, PaymentHold } from '../types';
import {
  buildPublicUrl,
  formatCurrency,
  formatHumanDate,
  getLocalDateISO,
  getTimeSlotsForDay,
  isBrazilBusiness,
} from '../utils/scheduling';

interface OwnerMarketingKitModalProps {
  open: boolean;
  onClose: () => void;
  business: BusinessConfig;
  appointments: Appointment[];
  paymentHolds: PaymentHold[];
  language: AppLanguage;
  onNotice?: (message: string) => void;
}

type KitTab = 'work' | 'story' | 'qr';
type WorkStoryStyle = 'luxe' | 'polaroid' | 'split';

const ACCENT_PRESETS = ['#E5B96F', '#10B981', '#EC4899', '#38BDF8', '#0F172A'];
const WORK_ACCENT_PRESETS = ['#E5B96F', '#F4A6C1', '#34D399', '#38BDF8', '#FFFFFF'];

export function OwnerMarketingKitModal({
  open,
  onClose,
  business,
  appointments,
  paymentHolds,
  language,
  onNotice,
}: OwnerMarketingKitModalProps) {
  const isPt = language === 'pt-BR';
  const currencyLang = isBrazilBusiness(business) ? 'pt-BR' : language;

  const [tab, setTab] = useState<KitTab>('work');
  const [qrColor, setQrColor] = useState('#0F172A');
  const [qrDotsStyle, setQrDotsStyle] = useState<'rounded' | 'dots' | 'classy-rounded'>('rounded');
  const [storyDayOffset, setStoryDayOffset] = useState<0 | 1>(0);
  const [exportingStory, setExportingStory] = useState(false);

  // Story de Trabajo state
  const firstService = business.services[0];
  const [workStyle, setWorkStyle] = useState<WorkStoryStyle>('luxe');
  const [workAccent, setWorkAccent] = useState('#E5B96F');
  const [workPhotoAfter, setWorkPhotoAfter] = useState<string | null>(null);
  const [workPhotoBefore, setWorkPhotoBefore] = useState<string | null>(null);
  const [workServiceName, setWorkServiceName] = useState(
    firstService?.name ?? (isPt ? 'Trabalho Realizado' : 'Trabajo Realizado')
  );
  const [workPriceText, setWorkPriceText] = useState(
    firstService ? formatCurrency(firstService.price, currencyLang) : ''
  );
  const [workTagline, setWorkTagline] = useState(
    isPt
      ? 'Gostou desse resultado? Agende seu horário hoje'
      : '¿Te gustó este resultado? Agenda tu turno hoy'
  );
  const [showWorkPrice, setShowWorkPrice] = useState(Boolean(firstService));
  const [showWorkSlots, setShowWorkSlots] = useState(true);
  const [showWorkIg, setShowWorkIg] = useState(Boolean(business.landingPage?.instagramHandle));

  const qrContainerRef = useRef<HTMLDivElement | null>(null);
  const qrInstanceRef = useRef<QRCodeStyling | null>(null);
  const storyCardRef = useRef<HTMLDivElement | null>(null);
  const workCardRef = useRef<HTMLDivElement | null>(null);

  const publicUrl = useMemo(() => buildPublicUrl(`/b/${business.slug}`), [business.slug]);
  const cleanPublicUrl = useMemo(() => publicUrl.replace(/^https?:\/\//, ''), [publicUrl]);
  const instagramHandle = useMemo(() => {
    const raw = business.landingPage?.instagramHandle?.trim().replace(/^@+/, '');
    return raw ? `@${raw}` : '';
  }, [business.landingPage?.instagramHandle]);

  const targetDateISO = useMemo(
    () => getLocalDateISO(storyDayOffset, business.timezone),
    [storyDayOffset, business.timezone]
  );

  const todayISO = useMemo(() => getLocalDateISO(0, business.timezone), [business.timezone]);

  const openSlots = useMemo(() => {
    const baseDuration = business.services[0]?.durationMin || 45;
    return getTimeSlotsForDay(
      business,
      targetDateISO,
      baseDuration,
      appointments,
      undefined,
      undefined,
      paymentHolds,
      undefined,
      storyDayOffset === 0
    )
      .filter((s) => s.available)
      .map((s) => s.time);
  }, [business, targetDateISO, appointments, paymentHolds, storyDayOffset]);

  const todayOpenSlotsCount = useMemo(() => {
    const baseDuration = business.services[0]?.durationMin || 45;
    return getTimeSlotsForDay(
      business,
      todayISO,
      baseDuration,
      appointments,
      undefined,
      undefined,
      paymentHolds,
      undefined,
      true
    ).filter((s) => s.available).length;
  }, [business, todayISO, appointments, paymentHolds]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const brandImage = business.detailImage || business.landingPage?.heroImage;

  // Render / update branded QR code with qr-code-styling
  useEffect(() => {
    if (!open || tab !== 'qr' || !qrContainerRef.current) return;

    const qr = new QRCodeStyling({
      width: 240,
      height: 240,
      type: 'canvas',
      data: publicUrl,
      image: brandImage || undefined,
      margin: 8,
      dotsOptions: {
        color: qrColor,
        type: qrDotsStyle,
      },
      cornersSquareOptions: {
        color: qrColor,
        type: 'extra-rounded',
      },
      cornersDotOptions: {
        color: qrColor,
        type: 'dot',
      },
      backgroundOptions: {
        color: '#FFFFFF',
      },
      imageOptions: {
        crossOrigin: 'anonymous',
        margin: 6,
        imageSize: 0.32,
      },
    });

    qrContainerRef.current.innerHTML = '';
    qr.append(qrContainerRef.current);
    qrInstanceRef.current = qr;
  }, [open, tab, publicUrl, brandImage, qrColor, qrDotsStyle]);

  if (!open) return null;

  const handlePhotoUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'after' | 'before'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'after') setWorkPhotoAfter(reader.result);
        else setWorkPhotoBefore(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadQr = async (ext: 'png' | 'svg') => {
    if (!qrInstanceRef.current) return;
    await qrInstanceRef.current.download({
      name: `qr-${business.slug}`,
      extension: ext,
    });
    onNotice?.(
      isPt
        ? `QR Code (${ext.toUpperCase()}) baixado com sucesso.`
        : `Código QR (${ext.toUpperCase()}) descargado.`
    );
  };

  const exportNodeAsStory = async (
    node: HTMLElement | null,
    fileName: string,
    mode: 'download' | 'share'
  ) => {
    if (!node || exportingStory) return;
    setExportingStory(true);
    try {
      const rect = node.getBoundingClientRect();
      const targetScale = rect.width > 0 ? Math.min(5, Math.max(3, 1080 / rect.width)) : 4;

      if (mode === 'share' && typeof navigator !== 'undefined' && 'share' in navigator) {
        const blob = await domToBlob(node, {
          scale: targetScale,
          type: 'image/png',
        });
        if (blob) {
          const file = new File([blob], fileName, { type: 'image/png' });
          const nav = navigator as Navigator & {
            canShare?: (data: { files?: File[] }) => boolean;
          };
          if (!nav.canShare || nav.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: business.name,
              text: `${business.name} · ${publicUrl}`,
            });
            onNotice?.(
              isPt ? 'Story compartilhada com sucesso!' : '¡Story compartida con éxito!'
            );
            return;
          }
        }
      }

      const dataUrl = await domToPng(node, {
        scale: targetScale,
      });
      const link = document.createElement('a');
      link.download = fileName;
      link.href = dataUrl;
      link.click();
      onNotice?.(
        isPt
          ? 'Story 1080×1920 pronta para Instagram e WhatsApp!'
          : '¡Story 1080×1920 lista para Instagram y WhatsApp!'
      );
    } catch (err) {
      // Ignore user cancelling native share sheet
      if (err instanceof Error && err.name === 'AbortError') return;
      onNotice?.(
        isPt ? 'Não foi possível gerar a imagem.' : 'No se pudo generar la imagen.'
      );
    } finally {
      setExportingStory(false);
    }
  };

  const initials = business.name.trim().slice(0, 2).toUpperCase() || 'TN';
  const workSlotsBadge =
    todayOpenSlotsCount > 0
      ? isPt
        ? `${todayOpenSlotsCount} ${todayOpenSlotsCount === 1 ? 'horário livre hoje' : 'horários livres hoje'}`
        : `${todayOpenSlotsCount} ${todayOpenSlotsCount === 1 ? 'horario libre hoy' : 'horarios libres hoy'}`
      : isPt
        ? 'Agende para amanhã'
        : 'Agenda para mañana';

  const renderPhotoOrPlaceholder = (photo: string | null, isBefore = false) => {
    if (photo) {
      return (
        <img
          src={photo}
          alt={isBefore ? 'Antes' : workServiceName}
          className="w-full h-full object-cover"
        />
      );
    }
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center text-center px-5"
        style={{
          background: isBefore
            ? 'linear-gradient(155deg, #232630 0%, #101218 100%)'
            : `radial-gradient(circle at 65% 28%, ${workAccent}44, transparent 52%), linear-gradient(155deg, #26211B 0%, #10121A 70%, #07080C 100%)`,
        }}
      >
        <div
          className="h-12 w-12 rounded-2xl flex items-center justify-center mb-2.5 border"
          style={{
            backgroundColor: `${workAccent}1A`,
            borderColor: `${workAccent}55`,
            color: workAccent,
          }}
        >
          <Camera className="h-5 w-5" />
        </div>
        <p className="text-xs font-bold text-white/90">
          {isBefore
            ? isPt
              ? 'Foto ANTES'
              : 'Foto ANTES'
            : isPt
              ? 'Suba a foto do seu trabalho'
              : 'Sube la foto de tu trabajo'}
        </p>
        <p className="text-[10px] text-zinc-400 mt-1">
          {isPt ? 'Aparece aqui em alta definição' : 'Se verá aquí en alta definición'}
        </p>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isPt ? 'Kit de Marketing do Negócio' : 'Kit de Marketing del Negocio'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-3xl border border-white/15 bg-[#11141D] text-white shadow-2xl overflow-hidden my-auto max-h-[94dvh] flex flex-col">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[var(--niche-accent-soft-strong)] border border-[var(--niche-accent-border)] flex items-center justify-center text-[var(--niche-accent)]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                {isPt ? 'Kit de Marketing do Negócio' : 'Kit de Marketing del Negocio'}
              </h2>
              <p className="text-[11px] text-zinc-400">
                {isPt
                  ? 'Story do seu trabalho, horários livres e QR Code 1080×1920'
                  : 'Story de tu trabajo, horarios libres y código QR 1080×1920'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isPt ? 'Fechar' : 'Cerrar'}
            className="h-9 w-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="shrink-0 px-5 pt-3.5">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/40 border border-white/10">
            <button
              type="button"
              onClick={() => setTab('work')}
              className={`min-h-[40px] rounded-xl text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer px-2 ${
                tab === 'work'
                  ? 'bg-[var(--niche-accent)] text-[#090A0F]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Camera className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{isPt ? 'Story Trabalho' : 'Story Trabajo'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('story')}
              className={`min-h-[40px] rounded-xl text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer px-2 ${
                tab === 'story'
                  ? 'bg-[var(--niche-accent)] text-[#090A0F]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{isPt ? 'Story Horários' : 'Story Horarios'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('qr')}
              className={`min-h-[40px] rounded-xl text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer px-2 ${
                tab === 'qr'
                  ? 'bg-[var(--niche-accent)] text-[#090A0F]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <QrCode className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{isPt ? 'QR Code' : 'Código QR'}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'work' ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Left: Controls */}
              <div className="md:col-span-6 space-y-3.5">
                {/* Style Selector */}
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    {isPt ? '1. Estilo da Story' : '1. Estilo de la Story'}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'luxe', label: 'Luxe Full' },
                        { id: 'polaroid', label: 'Polaroid' },
                        { id: 'split', label: isPt ? 'Antes/Depois' : 'Antes/Después' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setWorkStyle(s.id)}
                        className={`min-h-[36px] px-2 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                          workStyle === s.id
                            ? 'bg-white text-slate-950 border-white'
                            : 'bg-white/[0.04] text-zinc-300 border-white/10 hover:text-white'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Photo upload */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    {isPt ? '2. Foto do trabalho' : '2. Foto del trabajo'}
                  </p>
                  <div className={workStyle === 'split' ? 'grid grid-cols-2 gap-2' : ''}>
                    {workStyle === 'split' && (
                      <label className="min-h-[42px] px-3 rounded-xl border border-dashed border-white/25 hover:border-[var(--niche-accent)] bg-white/[0.03] flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-200 cursor-pointer transition-colors">
                        <Upload className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                        <span>{workPhotoBefore ? (isPt ? 'Trocar Antes' : 'Cambiar Antes') : 'Foto Antes'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handlePhotoUpload(e, 'before')}
                          className="hidden"
                        />
                      </label>
                    )}
                    <label className="min-h-[42px] px-3 rounded-xl border border-dashed border-white/25 hover:border-[var(--niche-accent)] bg-white/[0.03] flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-200 cursor-pointer transition-colors">
                      <Camera className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                      <span>
                        {workStyle === 'split'
                          ? workPhotoAfter
                            ? isPt
                              ? 'Trocar Depois'
                              : 'Cambiar Después'
                            : isPt
                              ? 'Foto Depois'
                              : 'Foto Después'
                          : workPhotoAfter
                            ? isPt
                              ? 'Trocar foto do trabalho'
                              : 'Cambiar foto del trabajo'
                            : isPt
                              ? 'Subir foto do celular'
                              : 'Subir foto del celular'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePhotoUpload(e, 'after')}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Quick service presets */}
                {business.services.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                      {isPt ? '3. Serviço realizado' : '3. Servicio realizado'}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {business.services.slice(0, 5).map((svc) => (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => {
                            setWorkServiceName(svc.name);
                            setWorkPriceText(formatCurrency(svc.price, currencyLang));
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                            workServiceName === svc.name
                              ? 'bg-[var(--niche-accent)]/20 border-[var(--niche-accent)] text-white'
                              : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:text-white'
                          }`}
                        >
                          {svc.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={workServiceName}
                    onChange={(e) => setWorkServiceName(e.target.value)}
                    placeholder={isPt ? 'Nome do serviço' : 'Nombre del servicio'}
                    className="col-span-2 min-h-[38px] px-3 rounded-xl bg-black/35 border border-white/15 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
                  />
                  <input
                    type="text"
                    value={workPriceText}
                    onChange={(e) => setWorkPriceText(e.target.value)}
                    placeholder={isPt ? 'R$ 75' : '$25'}
                    className="min-h-[38px] px-2.5 rounded-xl bg-black/35 border border-white/15 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
                  />
                </div>

                <input
                  type="text"
                  value={workTagline}
                  onChange={(e) => setWorkTagline(e.target.value)}
                  placeholder={isPt ? 'Frase curta (opcional)' : 'Frase corta (opcional)'}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-black/35 border border-white/15 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
                />

                {/* Accent & Toggles */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-zinc-400">
                    {isPt ? 'Cor de destaque:' : 'Color de acento:'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {WORK_ACCENT_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setWorkAccent(c)}
                        style={{ backgroundColor: c }}
                        aria-label={c}
                        className={`h-5 w-5 rounded-full border-2 cursor-pointer transition-transform ${
                          workAccent === c ? 'border-white scale-110' : 'border-white/25'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-zinc-300">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>{isPt ? 'Mostrar preço' : 'Mostrar precio'}</span>
                    <input
                      type="checkbox"
                      checked={showWorkPrice}
                      onChange={(e) => setShowWorkPrice(e.target.checked)}
                      className="h-4 w-4 accent-[#E5B96F]"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>{isPt ? 'Mostrar horários livres hoje' : 'Mostrar cupos libres hoy'}</span>
                    <input
                      type="checkbox"
                      checked={showWorkSlots}
                      onChange={(e) => setShowWorkSlots(e.target.checked)}
                      className="h-4 w-4 accent-[#E5B96F]"
                    />
                  </label>
                  {instagramHandle && (
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>{isPt ? `Mostrar ${instagramHandle}` : `Mostrar ${instagramHandle}`}</span>
                      <input
                        type="checkbox"
                        checked={showWorkIg}
                        onChange={(e) => setShowWorkIg(e.target.checked)}
                        className="h-4 w-4 accent-[#E5B96F]"
                      />
                    </label>
                  )}
                </div>

                {/* Action buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={exportingStory}
                    onClick={() =>
                      void exportNodeAsStory(
                        workCardRef.current,
                        `story-trabajo-${business.slug}-${todayISO}.png`,
                        'share'
                      )
                    }
                    className="min-h-[44px] px-3 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[#090A0F] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    <Share2 className="h-4 w-4 shrink-0" />
                    <span>
                      {exportingStory
                        ? isPt
                          ? 'Gerando...'
                          : 'Generando...'
                        : isPt
                          ? 'Compartilhar Story'
                          : 'Compartir Story'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingStory}
                    onClick={() =>
                      void exportNodeAsStory(
                        workCardRef.current,
                        `story-trabajo-${business.slug}-${todayISO}.png`,
                        'download'
                      )
                    }
                    className="min-h-[44px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    <span>{isPt ? 'Baixar PNG HD' : 'Descargar PNG HD'}</span>
                  </button>
                </div>
              </div>

              {/* Right: Live 9:16 Preview Canvas */}
              <div className="md:col-span-6 flex flex-col items-center">
                <div
                  ref={workCardRef}
                  className="w-[270px] aspect-[9/16] rounded-[24px] overflow-hidden relative shadow-2xl border border-white/15 bg-[#0B0D14] flex flex-col justify-between p-4 text-white"
                >
                  {/* Background Layer */}
                  {workStyle === 'luxe' && (
                    <>
                      <div className="absolute inset-0">
                        {renderPhotoOrPlaceholder(workPhotoAfter, false)}
                      </div>
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(8,10,16,0.72) 0%, rgba(8,10,16,0.06) 35%, rgba(8,10,16,0.18) 58%, rgba(8,10,16,0.94) 100%)',
                        }}
                      />
                    </>
                  )}

                  {workStyle === 'polaroid' && (
                    <div
                      className="absolute inset-0"
                      style={{
                        background: `radial-gradient(circle at 80% 10%, ${workAccent}30, transparent 52%), linear-gradient(160deg, #0D1017 0%, #171C2A 100%)`,
                      }}
                    />
                  )}

                  {workStyle === 'split' && (
                    <>
                      <div className="absolute inset-0 grid grid-rows-2">
                        <div
                          className="relative overflow-hidden border-b-2"
                          style={{ borderColor: workAccent }}
                        >
                          {renderPhotoOrPlaceholder(workPhotoBefore, true)}
                          <span className="absolute left-3 bottom-2 px-2 py-0.5 rounded-md bg-black/75 text-[10px] font-bold text-white/90 uppercase tracking-wider">
                            Antes
                          </span>
                        </div>
                        <div className="relative overflow-hidden">
                          {renderPhotoOrPlaceholder(workPhotoAfter, false)}
                          <span
                            className="absolute left-3 top-2 px-2 py-0.5 rounded-md text-[10px] font-bold text-slate-950 uppercase tracking-wider"
                            style={{ backgroundColor: workAccent }}
                          >
                            {isPt ? 'Depois' : 'Después'}
                          </span>
                        </div>
                      </div>
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(8,10,16,0.72) 0%, transparent 24%, transparent 62%, rgba(8,10,16,0.95) 100%)',
                        }}
                      />
                    </>
                  )}

                  {/* Top Brand Pill + Live Slots */}
                  <div className="relative z-10 flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-2 px-2 py-1 rounded-full bg-black/60 border border-white/15 min-w-0">
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-extrabold text-slate-950 shrink-0"
                        style={{ backgroundColor: workAccent }}
                      >
                        {initials}
                      </div>
                      <div className="leading-tight pr-1 min-w-0">
                        <div className="text-[11px] font-bold text-white truncate max-w-[105px]">
                          {business.name}
                        </div>
                        {showWorkIg && instagramHandle && (
                          <div className="text-[9px] text-white/75 truncate">{instagramHandle}</div>
                        )}
                      </div>
                    </div>
                    {showWorkSlots && (
                      <div
                        className="px-2 py-1 rounded-full text-[9px] font-extrabold text-slate-950 shrink-0 shadow"
                        style={{ backgroundColor: workAccent }}
                      >
                        {workSlotsBadge}
                      </div>
                    )}
                  </div>

                  {/* Polaroid Middle Card */}
                  {workStyle === 'polaroid' && (
                    <div className="relative z-10 my-2 rounded-2xl bg-white p-2 pb-3 shadow-2xl -rotate-1">
                      <div className="w-full aspect-[4/5] rounded-xl overflow-hidden bg-zinc-900">
                        {renderPhotoOrPlaceholder(workPhotoAfter, false)}
                      </div>
                      <div className="mt-2 px-1 flex items-center justify-between gap-2 text-zinc-900">
                        <span className="text-[11px] font-bold truncate">{workServiceName}</span>
                        {showWorkPrice && workPriceText && (
                          <span className="text-[11px] font-mono font-extrabold shrink-0">
                            {workPriceText}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Bottom Service + CTA */}
                  <div className="relative z-10 space-y-2">
                    {workStyle !== 'polaroid' && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-black/55 border border-white/15 text-[11px] font-bold text-white truncate">
                            {workServiceName}
                          </span>
                          {showWorkPrice && workPriceText && (
                            <span
                              className="px-2 py-1 rounded-lg font-mono text-[11px] font-extrabold text-slate-950 shrink-0"
                              style={{ backgroundColor: workAccent }}
                            >
                              {workPriceText}
                            </span>
                          )}
                        </div>
                        {workTagline.trim() && (
                          <p className="text-[11px] font-medium text-white/90 leading-snug">
                            {workTagline}
                          </p>
                        )}
                      </div>
                    )}

                    {workStyle === 'polaroid' && workTagline.trim() && (
                      <p className="text-[11px] text-center text-white/85 leading-snug">
                        {workTagline}
                      </p>
                    )}

                    <div
                      className="rounded-2xl p-2.5 text-center text-slate-950 shadow-lg"
                      style={{ backgroundColor: workAccent }}
                    >
                      <div className="text-[11px] font-extrabold uppercase tracking-wide">
                        {isPt ? 'Reserve em 30 segundos' : 'Reserva en 30 segundos'}
                      </div>
                      <div className="text-[10px] font-mono font-semibold truncate opacity-85">
                        {cleanPublicUrl}
                      </div>
                    </div>
                  </div>
                </div>
                <span className="mt-2 text-[10px] text-zinc-400 font-mono">
                  1080 × 1920 px · PNG HD
                </span>
              </div>
            </div>
          ) : tab === 'qr' ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 p-5">
                <div className="rounded-2xl bg-white p-4 shadow-xl text-center">
                  <div ref={qrContainerRef} className="mx-auto flex justify-center" />
                  <p className="mt-2 text-xs font-bold text-slate-900">{business.name}</p>
                  <p className="text-[10px] font-medium text-slate-500">
                    {isPt
                      ? 'Escaneie e agende seu próximo horário'
                      : 'Escanea y agenda tu próximo turno'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-zinc-400 mr-1">
                    {isPt ? 'Cor:' : 'Color:'}
                  </span>
                  {ACCENT_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setQrColor(c)}
                      style={{ backgroundColor: c }}
                      className={`h-6 w-6 rounded-full border-2 cursor-pointer transition-transform ${
                        qrColor === c ? 'border-white scale-110' : 'border-white/25'
                      }`}
                      aria-label={c}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  {(['rounded', 'dots', 'classy-rounded'] as const).map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setQrDotsStyle(style)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                        qrDotsStyle === style
                          ? 'bg-white text-slate-950 border-white'
                          : 'bg-white/[0.04] text-zinc-300 border-white/10 hover:text-white'
                      }`}
                    >
                      {style === 'rounded' ? 'Rounded' : style === 'dots' ? 'Dots' : 'Luxe'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleDownloadQr('png')}
                  className="min-h-[44px] rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[#090A0F] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{isPt ? 'Baixar PNG' : 'Descargar PNG'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadQr('svg')}
                  className="min-h-[44px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{isPt ? 'Baixar SVG (Impressão)' : 'Descargar SVG (Imprenta)'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-black/40 border border-white/10 p-1">
                  <button
                    type="button"
                    onClick={() => setStoryDayOffset(0)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      storyDayOffset === 0
                        ? 'bg-white text-slate-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {isPt ? 'Hoje' : 'Hoy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStoryDayOffset(1)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      storyDayOffset === 1
                        ? 'bg-white text-slate-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {isPt ? 'Amanhã' : 'Mañana'}
                  </button>
                </div>
                <span className="text-[11px] text-zinc-400 font-mono">1080 × 1920 px</span>
              </div>

              {/* 9:16 Instagram Story Canvas Preview */}
              <div className="flex justify-center">
                <div
                  ref={storyCardRef}
                  className="w-[270px] sm:w-[300px] aspect-[9/16] rounded-[24px] p-5 flex flex-col justify-between text-white relative overflow-hidden border border-white/15 shadow-2xl"
                  style={{
                    background:
                      'radial-gradient(circle at 80% 10%, rgba(229,185,111,0.32), transparent 52%), linear-gradient(160deg, #0D1017 0%, #161B29 55%, #090B10 100%)',
                  }}
                >
                  <div className="space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-300/35 text-amber-200 text-[10px] font-bold uppercase tracking-wider">
                      <Calendar className="h-3 w-3" />
                      <span>{formatHumanDate(targetDateISO, language)}</span>
                    </div>
                    <h3 className="text-xl font-extrabold leading-tight tracking-tight text-white">
                      {isPt ? 'Horários livres!' : '¡Horarios disponibles!'}
                    </h3>
                    <p className="text-xs text-zinc-300 font-medium">{business.name}</p>
                  </div>

                  {/* Slots Grid */}
                  <div className="my-3">
                    {openSlots.length === 0 ? (
                      <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 text-center text-xs text-zinc-300">
                        {isPt
                          ? 'Agenda lotada neste dia! Veja amanhã.'
                          : '¡Agenda llena este día! Prueba mañana.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {openSlots.slice(0, 12).map((slot) => (
                          <div
                            key={slot}
                            className="py-2 rounded-xl bg-white/[0.08] border border-amber-300/30 text-center font-mono text-xs font-bold text-amber-200"
                          >
                            {slot}
                          </div>
                        ))}
                      </div>
                    )}
                    {openSlots.length > 12 && (
                      <p className="mt-2 text-center text-[10px] text-zinc-400">
                        +{openSlots.length - 12} {isPt ? 'mais horários' : 'horarios más'}
                      </p>
                    )}
                  </div>

                  {/* Footer CTA */}
                  <div className="rounded-2xl bg-amber-400 text-slate-950 p-3 text-center space-y-0.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wide">
                      {isPt ? 'Reserve em 30 segundos' : 'Reserva en 30 segundos'}
                    </div>
                    <div className="text-[10px] font-mono font-semibold truncate opacity-85">
                      {cleanPublicUrl}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    void exportNodeAsStory(
                      storyCardRef.current,
                      `story-horarios-${business.slug}-${targetDateISO}.png`,
                      'share'
                    )
                  }
                  disabled={exportingStory}
                  className="min-h-[46px] rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[#090A0F] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <Share2 className="h-4 w-4" />
                  <span>
                    {exportingStory
                      ? isPt
                        ? 'Gerando HD...'
                        : 'Generando HD...'
                      : isPt
                        ? 'Compartilhar Story'
                        : 'Compartir Story'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void exportNodeAsStory(
                      storyCardRef.current,
                      `story-horarios-${business.slug}-${targetDateISO}.png`,
                      'download'
                    )
                  }
                  disabled={exportingStory}
                  className="min-h-[46px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{isPt ? 'Baixar PNG (1080×1920)' : 'Descargar PNG (1080×1920)'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

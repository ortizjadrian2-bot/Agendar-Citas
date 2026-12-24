import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Globe,
  ImagePlus,
  KeyRound,
  LocateFixed,
  Palette,
  RotateCcw,
} from 'lucide-react';
import { getNicheConfig, NICHE_LIST } from '../config/niches';
import {
  ALL_TIMEZONE_OPTIONS,
  detectBrowserTimezone,
  getTimezoneCurrentTimeLabel,
  getTimezoneOffsetLabel,
  getTimezoneOptionLabel,
  TIMEZONE_GROUPS,
} from '../config/timezones';
import { useApp } from '../context/AppContext';
import { BusinessNiche } from '../types';
import { LanguageSwitcher } from './LanguageSwitcher';
import { NicheGlyphIcon } from './NicheAtmosphereEffects';

interface AdminSettingsTabProps {
  onSaved: (message: string) => void;
}

/**
 * Reads an uploaded image file and optimizes large smartphone photos to a clean
 * max-1600px JPEG data URL so the booking hero renders crisply and fast.
 */
function readAndOptimizeHeroImage(file: File): Promise<string> {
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
        const maxWidth = 1600;
        if (img.width <= maxWidth) {
          resolve(rawDataUrl);
          return;
        }
        const scale = maxWidth / img.width;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function AdminSettingsTab({ onSaved }: AdminSettingsTabProps) {
  const { language, t, business, updateBusinessProfile } = useApp();

  // Hero photo upload
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [heroUploadError, setHeroUploadError] = useState<string | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);

  // Business profile & PIN draft
  const [nameDraft, setNameDraft] = useState(business.name);
  const [addressDraft, setAddressDraft] = useState(business.address);
  const [timezoneDraft, setTimezoneDraft] = useState(business.timezone);
  const [pinDraft, setPinDraft] = useState(business.pin);
  const [profileError, setProfileError] = useState<string | null>(null);

  const defaultNicheCover = getNicheConfig(business.niche).coverImage;
  const hasCustomCover = business.coverImage !== defaultNicheCover;

  useEffect(() => {
    setNameDraft(business.name);
    setAddressDraft(business.address);
    setTimezoneDraft(business.timezone);
    setPinDraft(business.pin);
  }, [business.name, business.address, business.timezone, business.pin]);

  const tzMeta = getTimezoneOptionLabel(timezoneDraft, language);
  const tzClock = getTimezoneCurrentTimeLabel(timezoneDraft, language);
  const tzOffset = getTimezoneOffsetLabel(timezoneDraft);
  const isCustomTz = !ALL_TIMEZONE_OPTIONS.some((z) => z.iana === timezoneDraft);

  const handleSelectNiche = (nicheId: BusinessNiche) => {
    setHeroUploadError(null);
    updateBusinessProfile({ niche: nicheId });
    onSaved(t.admin.toasts.nicheUpdated);
  };

  const handleHeroFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Allow re-uploading the same filename later
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setHeroUploadError(t.admin.settingsHeroInvalidFile);
      return;
    }

    setHeroUploadError(null);
    setIsProcessingPhoto(true);
    try {
      const optimizedUrl = await readAndOptimizeHeroImage(file);
      updateBusinessProfile({
        coverImage: optimizedUrl,
        detailImage: optimizedUrl,
      });
      onSaved(t.admin.toasts.heroImageUpdated);
    } catch {
      setHeroUploadError(t.admin.settingsHeroInvalidFile);
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleRestoreNicheCover = () => {
    const cfg = getNicheConfig(business.niche);
    setHeroUploadError(null);
    updateBusinessProfile({
      coverImage: cfg.coverImage,
      detailImage: cfg.detailImage,
    });
    onSaved(t.admin.toasts.heroImageRestored);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinDraft)) {
      setProfileError(t.admin.settingsPinInvalid);
      return;
    }
    if (business.professionals.some((p) => p.pin === pinDraft)) {
      setProfileError(t.admin.proPanel.pinCollisionError);
      return;
    }
    if (nameDraft.trim().length < 2) {
      setProfileError(t.create.errors.nameRequired);
      return;
    }
    setProfileError(null);
    updateBusinessProfile({
      name: nameDraft.trim(),
      address: addressDraft.trim() || business.address,
      timezone: timezoneDraft,
      pin: pinDraft,
    });
    onSaved(t.admin.toasts.profileUpdated);
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left column: Appearance & Hero Photo */}
      <div className="lg:col-span-7 space-y-5">
        {/* Niche, Visual Appearance & Custom Hero Photo */}
        <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <Palette
              className="h-5 w-5 text-[var(--niche-accent)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2 className="niche-display text-base sm:text-lg font-semibold text-white">
                {t.admin.settingsAppearanceTitle}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                {t.admin.settingsAppearanceDesc}
              </p>
            </div>
          </div>

          {/* Custom Hero Cover Photo Uploader */}
          <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4 space-y-3.5">
            <div>
              <div className="text-xs font-semibold text-white">
                {t.admin.settingsHeroPhotoLabel}
              </div>
              <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                {t.admin.settingsHeroPhotoHint}
              </p>
            </div>

            {/* Live Hero Preview */}
            <div className="relative aspect-[16/8] w-full rounded-2xl overflow-hidden border border-white/12 bg-black/50">
              <img
                src={business.coverImage}
                alt={business.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="niche-hero-fade absolute inset-0" />
              <div className="absolute inset-x-0 bottom-0 p-3.5 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[var(--niche-accent)] truncate">
                    {business.category}
                  </div>
                  <div className="niche-display text-base sm:text-lg font-semibold text-white truncate">
                    {business.name}
                  </div>
                </div>
                {hasCustomCover && (
                  <span className="text-[10px] font-medium text-emerald-200 bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 rounded-lg whitespace-nowrap shrink-0">
                    {t.admin.settingsHeroCustomBadge}
                  </span>
                )}
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleHeroFileChange}
              className="hidden"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isProcessingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] disabled:opacity-70 text-[var(--niche-accent-fg)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {hasCustomCover ? t.admin.settingsHeroChangeBtn : t.admin.settingsHeroUploadBtn}
                </span>
              </button>

              {hasCustomCover && (
                <button
                  type="button"
                  onClick={handleRestoreNicheCover}
                  className="min-h-[46px] px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.admin.settingsHeroRestoreBtn}</span>
                </button>
              )}
            </div>

            {heroUploadError && (
              <p role="alert" className="text-xs text-rose-300">
                {heroUploadError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {NICHE_LIST.map((nicheId) => {
              const cfg = getNicheConfig(nicheId);
              const isActive = business.niche === nicheId;
              return (
                <button
                  key={nicheId}
                  type="button"
                  data-niche={nicheId}
                  aria-pressed={isActive}
                  onClick={() => handleSelectNiche(nicheId)}
                  className={`niche-canvas niche-admin-dark min-h-[62px] rounded-2xl px-3 py-2.5 text-left transition-all duration-150 active:scale-[0.98] border flex items-center gap-2.5 ${
                    isActive
                      ? 'border-[var(--niche-accent-border)] bg-[var(--niche-accent-soft)] text-white shadow-[0_6px_18px_var(--niche-accent-shadow)]'
                      : 'border-white/[0.09] bg-black/30 text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span
                    className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 border ${
                      isActive
                        ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] border-[var(--niche-accent)]'
                        : 'bg-white/[0.05] text-[var(--niche-accent)] border-white/10'
                    }`}
                  >
                    <NicheGlyphIcon niche={nicheId} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="niche-display text-xs sm:text-sm font-semibold leading-tight truncate">
                      {cfg.label[language]}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-zinc-400 truncate">
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center -space-x-0.5 shrink-0"
                      >
                        <span
                          className="w-2 h-2 rounded-full border border-white/30"
                          style={{ backgroundColor: cfg.bgHex }}
                        />
                        <span
                          className="w-2 h-2 rounded-full border border-white/30"
                          style={{ backgroundColor: cfg.accentHex }}
                        />
                      </span>
                      <span className="truncate">{cfg.styleSummary[language]}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right column: Profile & 4-Digit PIN */}
      <form
        onSubmit={handleSaveProfile}
        className="lg:col-span-5 glass-surface rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <KeyRound
            className="h-5 w-5 text-[var(--niche-accent)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <h2 className="niche-display text-base sm:text-lg font-semibold text-white">
              {t.admin.settingsProfileTitle}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
              {t.admin.settingsProfileDesc}
            </p>
          </div>
        </div>

        {profileError && (
          <div className="rounded-xl bg-rose-500/12 border border-rose-400/25 px-3.5 py-2.5 text-xs text-rose-200">
            {profileError}
          </div>
        )}

        {/* Bilingual Interface Switcher (ES / PT-BR) */}
        <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white">
              {language === 'pt-BR' ? 'Idioma do painel (ES / PT)' : 'Idioma del panel (ES / PT)'}
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-400 leading-snug">
              {language === 'pt-BR'
                ? 'Clientes também podem alternar entre Português e Espanhol ao agendar.'
                : 'Tus clientes también pueden cambiar entre Español y Portugués al agendar.'}
            </p>
          </div>
          <LanguageSwitcher variant="dark" className="shrink-0" />
        </div>

        <div>
          <label
            htmlFor="admin-biz-name"
            className="block text-xs font-medium text-zinc-300 mb-1.5"
          >
            {t.create.businessNameLabel}
          </label>
          <input
            id="admin-biz-name"
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            className="w-full min-h-[46px] rounded-xl bg-black/40 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
          />
        </div>

        <div>
          <label
            htmlFor="admin-biz-addr"
            className="block text-xs font-medium text-zinc-300 mb-1.5"
          >
            {t.create.addressLabel}
          </label>
          <input
            id="admin-biz-addr"
            type="text"
            value={addressDraft}
            onChange={(e) => setAddressDraft(e.target.value)}
            className="w-full min-h-[46px] rounded-xl bg-black/40 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="admin-biz-tz"
              className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
            >
              <Globe className="h-3.5 w-3.5 text-[var(--niche-accent)]" aria-hidden="true" />
              <span>{t.admin.settingsTimezoneLabel}</span>
            </label>
            <button
              type="button"
              onClick={() => setTimezoneDraft(detectBrowserTimezone(language))}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--niche-accent)] hover:underline"
            >
              <LocateFixed className="h-3 w-3" aria-hidden="true" />
              <span>{t.create.timezoneDetectBtn}</span>
            </button>
          </div>
          <select
            id="admin-biz-tz"
            value={timezoneDraft}
            onChange={(e) => setTimezoneDraft(e.target.value)}
            className="w-full min-h-[46px] rounded-xl bg-black/40 border border-white/12 px-3.5 text-xs sm:text-sm text-white focus:outline-none focus:border-[var(--niche-accent)]"
          >
            {isCustomTz && (
              <option value={timezoneDraft} className="bg-[#11131B]">
                {tzMeta.region} ({tzOffset})
              </option>
            )}
            {TIMEZONE_GROUPS.map((group) => (
              <optgroup
                key={group.id}
                label={language === 'pt-BR' ? group.labelPt : group.labelEs}
                className="bg-[#11131B] text-zinc-300"
              >
                {group.zones.map((z) => (
                  <option key={z.iana} value={z.iana} className="bg-[#11131B] text-white">
                    {language === 'pt-BR' ? z.regionPt : z.regionEs} (
                    {getTimezoneOffsetLabel(z.iana)})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {tzClock && (
            <p className="mt-1.5 text-[11px] text-zinc-400 tabular-nums flex items-center gap-1.5">
              <Clock className="h-3 w-3 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
              <span>{t.create.timezoneCurrentTime(tzClock, tzOffset)}</span>
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="admin-biz-pin"
            className="block text-xs font-medium text-zinc-300 mb-1.5"
          >
            {t.admin.settingsPinLabel}
          </label>
          <input
            id="admin-biz-pin"
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={pinDraft}
            onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
            className="w-full min-h-[48px] rounded-xl bg-black/40 border border-white/12 px-4 font-mono text-lg tracking-[0.4em] text-white focus:outline-none focus:border-[var(--niche-accent)]"
          />
        </div>

        <button
          type="submit"
          className="w-full min-h-[50px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
        >
          <Check className="h-4 w-4" />
          <span>{t.admin.settingsSaveProfileBtn}</span>
        </button>
      </form>
    </section>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Dumbbell,
  Flower2,
  ImagePlus,
  KeyRound,
  Palette,
  PenTool,
  RotateCcw,
  Scissors,
  Sparkles,
  Stethoscope,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getNicheConfig, NICHE_LIST } from '../config/niches';
import { useApp } from '../context/AppContext';
import { BusinessNiche } from '../types';

interface AdminSettingsTabProps {
  onSaved: (message: string) => void;
}

function SettingsNicheIcon({ niche, className }: { niche: BusinessNiche; className?: string }) {
  switch (niche) {
    case 'barberia':
      return <Scissors className={className} aria-hidden="true" />;
    case 'salon_belleza':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'spa_estetica':
      return <Flower2 className={className} aria-hidden="true" />;
    case 'clinica_salud':
      return <Stethoscope className={className} aria-hidden="true" />;
    case 'fitness_entrenamiento':
      return <Dumbbell className={className} aria-hidden="true" />;
    case 'tatuajes_arte':
      return <PenTool className={className} aria-hidden="true" />;
  }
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
  const { language, t, business, updateTeam, updateBusinessProfile } = useApp();

  // Team draft
  const [newProName, setNewProName] = useState('');

  // Hero photo upload
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [heroUploadError, setHeroUploadError] = useState<string | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);

  // Business profile & PIN draft
  const [nameDraft, setNameDraft] = useState(business.name);
  const [addressDraft, setAddressDraft] = useState(business.address);
  const [pinDraft, setPinDraft] = useState(business.pin);
  const [profileError, setProfileError] = useState<string | null>(null);

  const defaultNicheCover = getNicheConfig(business.niche).coverImage;
  const hasCustomCover = business.coverImage !== defaultNicheCover;

  useEffect(() => {
    setNameDraft(business.name);
    setAddressDraft(business.address);
    setPinDraft(business.pin);
  }, [business.name, business.address, business.pin]);

  const handleToggleProfessionals = () => {
    if (business.hasProfessionals) {
      updateTeam(false, business.professionals);
      onSaved(t.admin.toasts.teamUpdated);
      return;
    }
    if (business.professionals.length > 0) {
      updateTeam(true, business.professionals);
      onSaved(t.admin.toasts.teamUpdated);
    } else {
      const sample = getNicheConfig(business.niche).sampleProfessionals[language][0];
      updateTeam(true, [{ id: `pro-${Date.now()}`, name: sample }]);
      onSaved(t.admin.toasts.teamUpdated);
    }
  };

  const handleAddPro = () => {
    const clean = newProName.trim();
    if (!clean) return;
    const next = [...business.professionals, { id: `pro-${Date.now()}`, name: clean }];
    updateTeam(true, next);
    setNewProName('');
    onSaved(t.admin.toasts.teamUpdated);
  };

  const handleRemovePro = (id: string) => {
    const next = business.professionals.filter((p) => p.id !== id);
    updateTeam(next.length > 0, next);
    onSaved(t.admin.toasts.teamUpdated);
  };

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
    if (nameDraft.trim().length < 2) {
      setProfileError(t.create.errors.nameRequired);
      return;
    }
    setProfileError(null);
    updateBusinessProfile({
      name: nameDraft.trim(),
      address: addressDraft.trim() || business.address,
      pin: pinDraft,
    });
    onSaved(t.admin.toasts.profileUpdated);
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left column: Team + Appearance & Hero Photo */}
      <div className="lg:col-span-7 space-y-5">
        {/* Team Management */}
        <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <button
            type="button"
            role="switch"
            aria-checked={business.hasProfessionals}
            onClick={handleToggleProfessionals}
            className="w-full flex items-start justify-between gap-3 text-left"
          >
            <div className="flex items-start gap-3 min-w-0">
              <Users
                className="h-5 w-5 text-[var(--niche-accent)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h2 className="niche-display text-base sm:text-lg font-semibold text-white">
                  {t.admin.settingsTeamTitle}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                  {t.admin.settingsTeamDesc}
                </p>
              </div>
            </div>
            <span
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors mt-0.5 ${
                business.hasProfessionals ? 'bg-[var(--niche-accent)]' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  business.hasProfessionals
                    ? 'translate-x-6 bg-[var(--niche-accent-fg)]'
                    : 'translate-x-1 bg-zinc-300'
                }`}
              />
            </span>
          </button>

          {business.hasProfessionals && (
            <div className="space-y-3 pt-1">
              <div className="flex items-stretch gap-2">
                <input
                  type="text"
                  value={newProName}
                  onChange={(e) => setNewProName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPro();
                    }
                  }}
                  placeholder={t.create.professionalNamePlaceholder}
                  className="flex-1 min-w-0 min-h-[46px] rounded-xl bg-black/40 border border-white/12 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
                />
                <button
                  type="button"
                  onClick={handleAddPro}
                  className="min-h-[46px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-xs sm:text-sm font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <UserPlus className="h-4 w-4 text-[var(--niche-accent)]" />
                  <span>{t.create.addProfessionalBtn}</span>
                </button>
              </div>

              {business.professionals.length > 0 && (
                <div className="divide-y divide-white/[0.07] rounded-2xl bg-black/25 border border-white/[0.08] px-3.5">
                  {business.professionals.map((pro, idx) => (
                    <div key={pro.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs text-zinc-500 tabular-nums">
                          0{idx + 1}
                        </span>
                        <span className="text-sm font-medium text-white truncate">{pro.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePro(pro.id)}
                        aria-label={`Eliminar ${pro.name}`}
                        className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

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

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
                  className={`niche-canvas min-h-[58px] rounded-2xl px-3 py-2.5 text-left transition-all duration-150 active:scale-[0.98] border flex items-center gap-2.5 ${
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
                    <SettingsNicheIcon niche={nicheId} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="niche-display text-xs sm:text-sm font-semibold leading-tight truncate">
                      {cfg.label[language]}
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                      {cfg.fontLabel.split(' · ')[0]}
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

import { ChangeEvent, useRef, useState } from 'react';
import {
  CalendarDays,
  Camera,
  ExternalLink,
  ImagePlus,
  KeyRound,
  Percent,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getNicheConfig } from '../config/niches';
import { useApp } from '../context/AppContext';
import { ProfessionalItem } from '../types';
import { readAndOptimizeImage } from '../utils/imageUpload';
import {
  calculateTenureDays,
  formatJoinDate,
  generateUniqueProfessionalPin,
  getLocalDateISO,
} from '../utils/scheduling';

interface AdminTeamTabProps {
  onSaved: (message: string) => void;
}

export function AdminTeamTab({ onSaved }: AdminTeamTabProps) {
  const { language, t, business, updateTeam, setPanelSession } = useApp();

  const [newProName, setNewProName] = useState('');
  const [newProCommission, setNewProCommission] = useState('40');
  const [newProAvatar, setNewProAvatar] = useState<string | undefined>(undefined);
  const [proPhotoError, setProPhotoError] = useState<string | null>(null);
  const [pinErrorMap, setPinErrorMap] = useState<Record<string, string>>({});
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const proPhotoInputRef = useRef<HTMLInputElement>(null);
  const proPhotoTargetRef = useRef<'new' | string | null>(null);

  const todayISO = getLocalDateISO(0, business.timezone);

  const openProPhotoPicker = (target: 'new' | string) => {
    setProPhotoError(null);
    proPhotoTargetRef.current = target;
    proPhotoInputRef.current?.click();
  };

  const handleProPhotoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = proPhotoTargetRef.current;
    e.target.value = '';
    if (!file || !target) return;

    try {
      const dataUrl = await readAndOptimizeImage(file, 420, 0.82);
      setProPhotoError(null);
      if (target === 'new') {
        setNewProAvatar(dataUrl);
      } else {
        const next = business.professionals.map((p) =>
          p.id === target ? { ...p, avatar: dataUrl } : p
        );
        updateTeam(business.hasProfessionals, next);
        onSaved(t.admin.proPanel.proPhotoUpdatedToast);
      }
    } catch {
      setProPhotoError(t.admin.servicePhotoInvalid);
    }
  };

  const handleRemoveProPhoto = (proId: string) => {
    const next = business.professionals.map((p) =>
      p.id === proId ? { ...p, avatar: undefined } : p
    );
    updateTeam(business.hasProfessionals, next);
    onSaved(t.admin.proPanel.proPhotoRemovedToast);
  };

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
      updateTeam(true, [
        {
          id: `pro-${Date.now()}`,
          name: sample,
          pin: generateUniqueProfessionalPin(business.pin, []),
          commissionPercent: 40,
          addedAt: todayISO,
        },
      ]);
      onSaved(t.admin.toasts.teamUpdated);
    }
  };

  const handleAddPro = () => {
    const clean = newProName.trim();
    if (!clean) return;
    if (business.professionals.some((p) => p.name.trim().toLowerCase() === clean.toLowerCase())) {
      setProPhotoError(
        language === 'pt-BR'
          ? 'Já existe um profissional com esse nome. Use nome e sobrenome.'
          : 'Ya existe un profesional con ese nombre. Usa nombre y apellido.'
      );
      return;
    }
    setProPhotoError(null);
    const pctNum = Math.min(100, Math.max(0, Math.round(Number(newProCommission) || 40)));
    const next = [
      ...business.professionals,
      {
        id: `pro-${Date.now()}`,
        name: clean,
        pin: generateUniqueProfessionalPin(business.pin, business.professionals),
        commissionPercent: pctNum,
        addedAt: todayISO,
        avatar: newProAvatar,
      },
    ];
    updateTeam(true, next);
    setNewProName('');
    setNewProCommission('40');
    setNewProAvatar(undefined);
    onSaved(t.admin.toasts.teamUpdated);
  };

  const handleRemovePro = (pro: ProfessionalItem) => {
    const next = business.professionals.filter((p) => p.id !== pro.id);
    updateTeam(next.length > 0, next);
    setConfirmRemoveId(null);
    onSaved(t.admin.proPanel.proRemovedToast(pro.name));
  };

  const handleCommissionChange = (id: string, raw: string) => {
    const cleaned = raw.replace(/\D/g, '').slice(0, 3);
    const pct = Math.min(100, Math.max(0, cleaned === '' ? 0 : Number(cleaned)));
    const next = business.professionals.map((p) =>
      p.id === id ? { ...p, commissionPercent: pct } : p
    );
    updateTeam(business.hasProfessionals, next);
  };

  const handlePinChange = (id: string, raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    const collidesWithOwner = digits.length === 4 && digits === business.pin;
    const collidesWithOther =
      digits.length === 4 &&
      business.professionals.some((p) => p.id !== id && p.pin === digits);

    if (collidesWithOwner || collidesWithOther) {
      setPinErrorMap((prev) => ({ ...prev, [id]: t.admin.proPanel.pinCollisionError }));
      return;
    }

    if (digits.length > 0 && digits.length < 4) {
      setPinErrorMap((prev) => ({ ...prev, [id]: t.admin.proPanel.pinFormatError }));
    } else {
      setPinErrorMap((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
    }

    const next = business.professionals.map((p) => (p.id === id ? { ...p, pin: digits } : p));
    updateTeam(business.hasProfessionals, next);
  };

  return (
    <section className="space-y-4">
      <input
        ref={proPhotoInputRef}
        type="file"
        accept="image/*"
        onChange={handleProPhotoFileChange}
        className="hidden"
      />

      {/* Team Toggle & Add Professional */}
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
          <div className="space-y-2.5 pt-3 border-t border-white/[0.08]">
            <div className="flex flex-col sm:flex-row items-stretch gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => openProPhotoPicker('new')}
                    aria-label={t.admin.proPanel.proPhotoUploadBtn}
                    title={t.admin.proPanel.proPhotoUploadBtn}
                    className={`h-[46px] w-[46px] rounded-xl overflow-hidden flex items-center justify-center transition-colors ${
                      newProAvatar
                        ? 'border border-[var(--niche-accent-border)] bg-black/40'
                        : 'border border-dashed border-white/20 bg-black/35 text-zinc-400 hover:text-white hover:border-[var(--niche-accent)]'
                    }`}
                  >
                    {newProAvatar ? (
                      <img
                        src={newProAvatar}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                  {newProAvatar && (
                    <button
                      type="button"
                      onClick={() => setNewProAvatar(undefined)}
                      aria-label={t.admin.proPanel.proPhotoRemoveBtn}
                      className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-black/90 border border-white/20 text-zinc-200 hover:text-rose-300 flex items-center justify-center"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>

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
              </div>

              <div className="flex items-stretch gap-2">
                <div className="relative w-24 shrink-0">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    aria-label={t.admin.proPanel.commissionLabel}
                    value={newProCommission}
                    onChange={(e) => setNewProCommission(e.target.value.slice(0, 3))}
                    className="w-full min-h-[46px] rounded-xl bg-black/40 border border-white/12 pl-3 pr-7 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[var(--niche-accent)]"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                    %
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAddPro}
                  className="flex-1 sm:flex-initial min-h-[46px] px-4 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98]"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{t.create.addProfessionalBtn}</span>
                </button>
              </div>
            </div>

            {proPhotoError && (
              <p role="alert" className="text-xs text-rose-300">
                {proPhotoError}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Team Members Directory: Photo, Join Date, Commission %, Personal PIN, Panel Access & Remove */}
      {business.hasProfessionals && business.professionals.length > 0 && (
        <div className="glass-surface rounded-3xl divide-y divide-white/[0.08] overflow-hidden">
          {business.professionals.map((pro) => {
            const pinErr = pinErrorMap[pro.id];
            const tenureDays = calculateTenureDays(pro.addedAt, todayISO);
            const joinedDateText = formatJoinDate(pro.addedAt || todayISO, language);
            const isConfirmingRemove = confirmRemoveId === pro.id;

            return (
              <div key={pro.id} className="p-4 sm:p-5 space-y-3.5">
                {/* Member Identity, Profile Photo & Automatic Join Date */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => openProPhotoPicker(pro.id)}
                      aria-label={
                        pro.avatar
                          ? `${t.admin.proPanel.proPhotoChangeBtn} — ${pro.name}`
                          : `${t.admin.proPanel.proPhotoUploadBtn} — ${pro.name}`
                      }
                      className={`group relative h-14 w-14 rounded-2xl overflow-hidden shrink-0 flex items-center justify-center transition-colors ${
                        pro.avatar
                          ? 'border border-[var(--niche-accent-border-subtle)] bg-black/40'
                          : 'border border-dashed border-white/20 bg-black/35 text-zinc-400 hover:text-white hover:border-[var(--niche-accent)]'
                      }`}
                    >
                      {pro.avatar ? (
                        <>
                          <img
                            src={pro.avatar}
                            alt={pro.name}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <Camera className="h-4 w-4 text-white" aria-hidden="true" />
                          </span>
                        </>
                      ) : (
                        <ImagePlus className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>

                    <div className="min-w-0">
                      <div className="text-base font-semibold text-white truncate">{pro.name}</div>
                      <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
                        <CalendarDays
                          className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0"
                          aria-hidden="true"
                        />
                        <span>{t.admin.proPanel.joinedDateMeta(joinedDateText, tenureDays)}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => openProPhotoPicker(pro.id)}
                          className="inline-flex items-center gap-1 font-medium text-[var(--niche-accent)] hover:underline"
                        >
                          <Camera className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>
                            {pro.avatar
                              ? t.admin.proPanel.proPhotoChangeBtn
                              : t.admin.proPanel.proPhotoUploadBtn}
                          </span>
                        </button>
                        {pro.avatar && (
                          <button
                            type="button"
                            onClick={() => handleRemoveProPhoto(pro.id)}
                            className="font-medium text-zinc-400 hover:text-rose-300 transition-colors"
                          >
                            {t.admin.proPanel.proPhotoRemoveBtn}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[var(--niche-accent)] tabular-nums shrink-0">
                    {t.admin.proPanel.commissionTag(pro.commissionPercent)}
                  </span>
                </div>

                {/* Controls Row: Commission % + Personal PIN + Open Their Panel + Remove */}
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end pt-1">
                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`pro-pct-${pro.id}`}
                      className="flex items-center gap-1 text-[11px] font-medium text-zinc-400 mb-1"
                    >
                      <Percent className="h-3 w-3 text-[var(--niche-accent)]" aria-hidden="true" />
                      <span>{t.admin.proPanel.commissionLabel}</span>
                    </label>
                    <div className="relative">
                      <input
                        id={`pro-pct-${pro.id}`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        value={pro.commissionPercent}
                        onChange={(e) => handleCommissionChange(pro.id, e.target.value)}
                        className="w-full min-h-[42px] rounded-xl bg-black/40 border border-white/12 pl-3 pr-7 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[var(--niche-accent)]"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                        %
                      </span>
                    </div>
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`pro-pin-${pro.id}`}
                      className="flex items-center gap-1 text-[11px] font-medium text-zinc-400 mb-1"
                    >
                      <KeyRound className="h-3 w-3 text-[var(--niche-accent)]" aria-hidden="true" />
                      <span>{t.admin.proPanel.pinLabel}</span>
                    </label>
                    <input
                      id={`pro-pin-${pro.id}`}
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={pro.pin}
                      onChange={(e) => handlePinChange(pro.id, e.target.value)}
                      className={`w-full min-h-[42px] rounded-xl bg-black/40 border px-3 font-mono text-sm tracking-[0.25em] text-white tabular-nums focus:outline-none ${
                        pinErr
                          ? 'border-rose-400/60 focus:border-rose-400'
                          : 'border-white/12 focus:border-[var(--niche-accent)]'
                      }`}
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-6 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPanelSession({ role: 'professional', professionalId: pro.id })
                      }
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" />
                      <span>{t.admin.proPanel.openProPanelBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmRemoveId(isConfirmingRemove ? null : pro.id)
                      }
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        isConfirmingRemove
                          ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                          : 'bg-white/[0.03] hover:bg-rose-500/15 border-white/[0.08] text-zinc-300 hover:text-rose-200'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{t.admin.proPanel.removeProBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Inline 2-step Safe Confirmation to Remove Professional */}
                {isConfirmingRemove && (
                  <div className="rounded-2xl bg-rose-500/10 border border-rose-400/25 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                    <span className="text-xs font-medium text-rose-100">
                      {t.admin.proPanel.removeProConfirmPrompt(pro.name)}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(null)}
                        className="min-h-[36px] px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-zinc-200 transition-colors"
                      >
                        {t.common.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePro(pro)}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold transition-colors active:scale-[0.98]"
                      >
                        {t.admin.proPanel.removeProConfirmYes}
                      </button>
                    </div>
                  </div>
                )}

                {pinErr && (
                  <p role="alert" className="text-xs text-rose-300">
                    {pinErr}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

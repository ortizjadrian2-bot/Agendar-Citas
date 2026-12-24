import { MapPin, ShieldCheck } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { getNicheConfig, resolveLocalizedNicheCategory } from '../config/niches';
import { PAYMENT_POLICY_META } from '../i18n/translations';
import type { AppLanguage, BusinessConfig } from '../types';
import {
  NICHE_MOTION_PROFILES,
  NicheGlyphIcon,
  NicheHeroAtmosphere,
} from './NicheAtmosphereEffects';

interface NicheBookingHeroProps {
  business: BusinessConfig;
  language: AppLanguage;
  cancelPolicyText: string;
  coverImgFailed: boolean;
  onCoverImgError: () => void;
}

/**
 * Distinct architectural hero layouts per business niche.
 * Ensures a Nail Studio, Lash Atelier, Spa, Clinic, Barbershop, Fitness Lab, or Tattoo Studio
 * looks unmistakably bespoke in polarity, framing, typography, and motion.
 */
export function NicheBookingHero({
  business,
  language,
  cancelPolicyText,
  coverImgFailed,
  onCoverImgError,
}: NicheBookingHeroProps) {
  const prefersReducedMotion = useReducedMotion();
  const nicheCfg = getNicheConfig(business.niche);
  const localizedCategory = resolveLocalizedNicheCategory(business.niche, business.category, language);
  const voice = nicheCfg.copy[language];
  const motionProfile = NICHE_MOTION_PROFILES[business.niche];
  const isPtLang = language === 'pt-BR';
  const paymentShort =
    business.payment.policy === 'percent_deposit'
      ? isPtLang
        ? `Sinal de ${business.payment.percentAmount}%`
        : `Anticipo del ${business.payment.percentAmount}%`
      : business.payment.policy !== 'none'
        ? PAYMENT_POLICY_META[language][business.payment.policy].short
        : null;

  const isLight = nicheCfg.themeMode === 'light';

  // --- LAYOUT A: LIGHT BOUTIQUE EDITORIAL (Salón de Uñas, Estética & Pestañas, Salón de Belleza) ---
  if (
    nicheCfg.heroVariant === 'boutique_arch_light' ||
    nicheCfg.heroVariant === 'magazine_frame_light'
  ) {
    const isNails = business.niche === 'salon_unas';
    const isLashes = business.niche === 'estetica_pestanas';

    return (
      <section className="relative overflow-hidden border-b border-[var(--niche-border)] bg-[var(--niche-bg)]">
        <NicheHeroAtmosphere niche={business.niche} />
        <div className="relative mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
            {/* Editorial Copy Column */}
            <div className="lg:col-span-7 flex flex-col justify-center space-y-3.5 py-1">
              <motion.div
                key={`cat-${business.niche}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: motionProfile.heroRevealDuration, ease: motionProfile.ease }}
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--niche-accent)]"
              >
                <NicheGlyphIcon niche={business.niche} className="h-4 w-4 shrink-0" />
                <span className={isNails || isLashes ? 'italic tracking-wide' : 'tracking-wide'}>
                  {localizedCategory}
                </span>
              </motion.div>

              <motion.h1
                key={`title-${business.niche}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: motionProfile.heroRevealDuration,
                  delay: prefersReducedMotion ? 0 : 0.05,
                  ease: motionProfile.ease,
                }}
                className={`niche-display font-semibold tracking-tight text-[var(--niche-text)] leading-[1.06] ${
                  isNails
                    ? 'text-4xl sm:text-5xl lg:text-[3.5rem]'
                    : isLashes
                      ? 'text-3xl sm:text-5xl lg:text-[3.25rem]'
                      : 'text-3xl sm:text-4xl lg:text-5xl'
                }`}
              >
                {business.name}
              </motion.h1>

              <motion.p
                key={`tag-${business.niche}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: motionProfile.heroRevealDuration,
                  delay: prefersReducedMotion ? 0 : 0.1,
                  ease: motionProfile.ease,
                }}
                className="text-sm sm:text-base text-[var(--niche-text-secondary)] max-w-xl leading-relaxed"
              >
                {voice.heroTagline}
              </motion.p>

              {/* Clean unboxed editorial metadata strip */}
              <motion.div
                key={`meta-${business.niche}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: motionProfile.heroRevealDuration,
                  delay: prefersReducedMotion ? 0 : 0.14,
                  ease: motionProfile.ease,
                }}
                className="pt-3 border-t border-[var(--niche-border)] flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-[var(--niche-text-muted)]"
              >
                <span className="inline-flex items-center gap-1.5 text-[var(--niche-text-secondary)]">
                  <MapPin className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
                  <span>{business.address}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>{cancelPolicyText}</span>
                {paymentShort && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[var(--niche-accent)]">{paymentShort}</span>
                  </>
                )}
              </motion.div>
            </div>

            {/* Framed Editorial Studio Photography Column */}
            <motion.div
              key={`photo-${business.niche}`}
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: motionProfile.heroRevealDuration + 0.08, ease: motionProfile.ease }}
              className="lg:col-span-5 flex items-stretch"
            >
              <div
                className={`relative w-full min-h-[210px] sm:min-h-[245px] lg:h-full overflow-hidden border border-[var(--niche-border-strong)] bg-[var(--niche-surface)] shadow-[var(--niche-shadow-card)] ${
                  isNails
                    ? 'rounded-t-[110px] rounded-b-[28px] p-2'
                    : isLashes
                      ? 'rounded-2xl p-2'
                      : 'rounded-2xl p-1.5'
                }`}
              >
                <div
                  className={`relative h-full w-full overflow-hidden bg-[var(--niche-surface-subtle)] ${
                    isNails ? 'rounded-t-[102px] rounded-b-[22px]' : 'rounded-xl'
                  }`}
                >
                  {!coverImgFailed ? (
                    <img
                      src={business.coverImage}
                      alt={business.name}
                      referrerPolicy="no-referrer"
                      onError={onCoverImgError}
                      className={`h-full w-full object-cover object-center ${
                        prefersReducedMotion ? '' : 'niche-hero-kenburns'
                      }`}
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-[var(--niche-accent)]">
                      <NicheGlyphIcon niche={business.niche} className="h-10 w-10 opacity-40" />
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    );
  }

  // --- LAYOUT B: ORGANIC BOTANICAL SANCTUARY (Spa & Bienestar) ---
  if (nicheCfg.heroVariant === 'sanctuary_light') {
    return (
      <section className="relative pt-5 pb-2 px-4 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="relative overflow-hidden rounded-[28px] border border-[var(--niche-border)] bg-[var(--niche-surface)] shadow-[var(--niche-shadow-card)]">
            <div className="relative h-60 sm:h-72 w-full overflow-hidden">
              {!coverImgFailed ? (
                <img
                  src={business.coverImage}
                  alt={business.name}
                  referrerPolicy="no-referrer"
                  onError={onCoverImgError}
                  className={`h-full w-full object-cover object-center ${
                    prefersReducedMotion ? '' : 'niche-hero-kenburns'
                  }`}
                />
              ) : (
                <div className="h-full w-full bg-[var(--niche-surface-subtle)]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#102018]/85 via-[#102018]/38 to-transparent" />
              <NicheHeroAtmosphere niche={business.niche} />

              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 flex flex-col justify-end">
                <motion.p
                  key={`cat-${business.niche}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: motionProfile.heroRevealDuration, ease: motionProfile.ease }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-[#B7E4CE]"
                >
                  <NicheGlyphIcon niche={business.niche} className="h-3.5 w-3.5" />
                  <span>{localizedCategory}</span>
                </motion.p>
                <motion.h1
                  key={`title-${business.niche}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: motionProfile.heroRevealDuration,
                    delay: prefersReducedMotion ? 0 : 0.06,
                    ease: motionProfile.ease,
                  }}
                  className="mt-1 niche-display text-3xl sm:text-4xl lg:text-5xl font-medium tracking-tight text-white"
                >
                  {business.name}
                </motion.h1>
                <motion.p
                  key={`tag-${business.niche}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: motionProfile.heroRevealDuration,
                    delay: prefersReducedMotion ? 0 : 0.12,
                    ease: motionProfile.ease,
                  }}
                  className="mt-1.5 text-xs sm:text-sm text-emerald-50/85 max-w-xl"
                >
                  {voice.heroTagline}
                </motion.p>
              </div>
            </div>

            {/* Calm sunlit metadata footer inside sanctuary card */}
            <div className="px-5 py-3.5 sm:px-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs sm:text-sm text-[var(--niche-text-muted)] bg-[var(--niche-surface)]">
              <span className="inline-flex items-center gap-1.5 text-[var(--niche-text-secondary)]">
                <MapPin className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
                <span>{business.address}</span>
              </span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>{cancelPolicyText}</span>
                {paymentShort && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[var(--niche-accent)]">{paymentShort}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // --- LAYOUT C: CLINICAL PRECISION HEADER (Clínica & Salud) ---
  if (nicheCfg.heroVariant === 'clinical_light') {
    return (
      <section className="relative overflow-hidden border-b border-[var(--niche-border)] bg-[var(--niche-surface)]">
        <NicheHeroAtmosphere niche={business.niche} />
        <div className="relative mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-8 flex flex-col justify-center space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--niche-accent)]">
                <NicheGlyphIcon niche={business.niche} className="h-4 w-4 shrink-0" />
                <span>{localizedCategory}</span>
              </div>

              <h1 className="niche-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--niche-text)]">
                {business.name}
              </h1>

              <p className="text-sm sm:text-base text-[var(--niche-text-secondary)] max-w-2xl leading-relaxed">
                {voice.heroTagline}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-[var(--niche-text-muted)]">
                <span className="inline-flex items-center gap-1.5 text-[var(--niche-text)] font-medium">
                  <MapPin className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
                  <span>{business.address}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
                  <span>{cancelPolicyText}</span>
                </span>
                {paymentShort && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[var(--niche-accent)]">{paymentShort}</span>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="relative h-44 sm:h-48 lg:h-full w-full overflow-hidden rounded-xl border border-[var(--niche-border)] bg-[var(--niche-surface-subtle)]">
                {!coverImgFailed ? (
                  <img
                    src={business.coverImage}
                    alt={business.name}
                    referrerPolicy="no-referrer"
                    onError={onCoverImgError}
                    className="h-full w-full object-cover object-center"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-[var(--niche-accent)]">
                    <NicheGlyphIcon niche={business.niche} className="h-9 w-9 opacity-35" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // --- LAYOUT D: DARK ARCHITECTURAL / KINETIC / GALLERY (Barbería, Fitness, Tatuajes) ---
  const isFitness = nicheCfg.heroVariant === 'kinetic_dark';
  const isTattoo = nicheCfg.heroVariant === 'gallery_dark';

  return (
    <section
      className={`relative overflow-hidden border-b ${
        isTattoo ? 'border-[var(--niche-border-strong)]' : 'border-[var(--niche-border)]'
      }`}
    >
      {/* Top kinetic accent strip for Fitness */}
      {isFitness && (
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[var(--niche-accent)] via-[var(--niche-accent)]/60 to-transparent"
        />
      )}

      <div className="relative h-60 sm:h-68 lg:h-80 w-full bg-[var(--niche-bg)] overflow-hidden">
        {!coverImgFailed ? (
          <img
            src={business.coverImage}
            alt={business.name}
            referrerPolicy="no-referrer"
            onError={onCoverImgError}
            className={`h-full w-full object-cover object-center ${
              isTattoo ? 'opacity-65 contrast-110' : 'opacity-72'
            } ${prefersReducedMotion ? '' : 'niche-hero-kenburns'}`}
          />
        ) : (
          <div className="h-full w-full bg-[var(--niche-surface)]" />
        )}
        <div className="absolute inset-0 niche-hero-fade" />
        <NicheHeroAtmosphere niche={business.niche} />

        <div className="absolute inset-x-0 bottom-0 px-4 pb-5 sm:px-6 lg:pb-8">
          <div className="mx-auto max-w-6xl">
            <motion.div
              key={`cat-${business.niche}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: motionProfile.heroRevealDuration, ease: motionProfile.ease }}
              className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[var(--niche-accent)]"
            >
              <NicheGlyphIcon niche={business.niche} className="h-3.5 w-3.5 shrink-0" />
              <span>{localizedCategory}</span>
            </motion.div>

            <motion.h1
              key={`title-${business.niche}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: motionProfile.heroRevealDuration,
                delay: prefersReducedMotion ? 0 : 0.05,
                ease: motionProfile.ease,
              }}
              className={`mt-1 niche-display font-bold tracking-tight ${
                isLight ? 'text-[var(--niche-text)]' : 'text-white'
              } ${
                isFitness
                  ? 'text-4xl sm:text-5xl lg:text-6xl uppercase tracking-normal'
                  : isTattoo
                    ? 'text-3xl sm:text-5xl tracking-tight'
                    : 'text-4xl sm:text-5xl uppercase tracking-wide'
              }`}
            >
              {business.name}
            </motion.h1>

            <motion.p
              key={`tag-${business.niche}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: motionProfile.heroRevealDuration,
                delay: prefersReducedMotion ? 0 : 0.09,
                ease: motionProfile.ease,
              }}
              className="mt-1.5 text-xs sm:text-sm text-[var(--niche-text-secondary)] max-w-xl"
            >
              {voice.heroTagline}
            </motion.p>

            <motion.div
              key={`meta-${business.niche}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: motionProfile.heroRevealDuration,
                delay: prefersReducedMotion ? 0 : 0.13,
                ease: motionProfile.ease,
              }}
              className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[var(--niche-text-muted)]"
            >
              <span className="inline-flex items-center gap-1.5 text-[var(--niche-text-secondary)]">
                <MapPin className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
                <span>{business.address}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>{cancelPolicyText}</span>
              {paymentShort && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--niche-accent)]">{paymentShort}</span>
                </>
              )}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

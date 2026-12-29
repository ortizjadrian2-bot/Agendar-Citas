import { type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  Check,
  ChevronDown,
  Clock,
  Globe,
  KeyRound,
  MessageCircle,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { LandingInteractiveDemo } from '../components/LandingInteractiveDemo';
import { LandingRoiCalculator } from '../components/LandingRoiCalculator';
import { LandingTemplatesShowcase } from '../components/LandingTemplatesShowcase';
import { LegalModal, type LegalDocType } from '../components/LegalModals';
import {
  AnimatedGradientText,
  BorderBeam,
  Marquee,
} from '../components/MagicUiPrimitives';
import { getNicheConfig, NICHE_LIST } from '../config/niches';
import {
  BILLING_PLANS,
  calculatePlanPricing,
  formatPlanMoney,
  TRIAL_DAYS,
} from '../config/pricing';
import { useApp } from '../context/AppContext';
import { useShowcaseChoreography } from '../hooks/useTurnoMotion';
import type { BillingCycleId, BusinessInvite, BusinessNiche } from '../types';

const HERO_STUDIO_IMAGE = '/src/assets/images/landing_flagship_studio_1797004634832.webp';

interface LandingShowcaseScreenProps {
  /** Optional invite token when rendered as the pre-form gateway on /crear?invite=... */
  inviteToken?: string;
  inviteStatus?: 'checking' | 'valid' | 'admin_bypass' | 'not_found' | 'used' | 'revoked' | 'expired';
  inviteRecord?: BusinessInvite | null;
  utmSource?: string;
  /** Called when an invited owner or Super Admin clicks to enter the 4-step wizard */
  onProceedToWizard?: (selectedPlan: BillingCycleId) => void;
}

function cleanDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

/** Interactive cursor-tracked spotlight surface for Bento & Pricing cards */
function SpotlightCard({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: 0.32, delay, ease: [0.16, 1, 0.3, 1] }}
      className={`spotlight-card transition-colors duration-150 hover:border-white/18 ${className}`}
    >
      {children}
    </motion.div>
  );
}

/** Minimalist animated vector micro-visuals for each Bento capability */
function CapabilityVisual({ index }: { index: number }) {
  const prefersReducedMotion = useReducedMotion();

  if (index === 0) {
    // 24/7 Orbital Precision Dial
    return (
      <div className="relative w-12 h-12 shrink-0 flex items-center justify-center" aria-hidden="true">
        <svg viewBox="0 0 48 48" className="w-12 h-12">
          <circle cx="24" cy="24" r="20" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="1.25" />
          <circle cx="24" cy="24" r="14" fill="none" stroke="rgba(229,185,111,0.22)" strokeDasharray="3 4" strokeWidth="1" />
        </svg>
        <motion.div
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-0 flex items-start justify-center pt-1"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#E5B96F] shadow-[0_0_10px_#E5B96F]" />
        </motion.div>
        <span className="absolute font-mono text-[10px] font-semibold text-[#E5B96F]">24h</span>
      </div>
    );
  }

  if (index === 1) {
    // AI Optical Scanner Micro-Frame
    return (
      <div
        className="relative w-12 h-12 shrink-0 rounded-lg border border-white/15 bg-[#07090F] overflow-hidden flex items-center justify-center"
        aria-hidden="true"
      >
        <span className="absolute top-1 left-1 w-2 h-2 border-t border-l border-[#E5B96F]/80" />
        <span className="absolute bottom-1 right-1 w-2 h-2 border-b border-r border-[#E5B96F]/80" />
        <ScanLine className="w-4 h-4 text-[#E5B96F]/85" />
        {!prefersReducedMotion && (
          <motion.div
            animate={{ y: [-18, 20, -18] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-x-1 h-[1.5px] bg-[#FFF2D4] shadow-[0_0_8px_#E5B96F]"
          />
        )}
      </div>
    );
  }

  if (index === 2) {
    // Live Commission Bar Trio
    return (
      <div className="w-12 h-12 shrink-0 flex items-end justify-center gap-1.5 pb-1.5" aria-hidden="true">
        {[0.45, 0.78, 1].map((scale, i) => (
          <motion.span
            key={i}
            initial={prefersReducedMotion ? false : { scaleY: 0.35 }}
            animate={prefersReducedMotion ? undefined : { scaleY: [scale * 0.65, scale, scale * 0.72] }}
            transition={{ duration: 2.8, delay: i * 0.25, repeat: Infinity, ease: 'easeInOut' }}
            className="w-2 h-9 origin-bottom rounded-t bg-gradient-to-t from-[#E5B96F]/30 to-[#E5B96F]"
          />
        ))}
      </div>
    );
  }

  if (index === 3) {
    // 6-Niche Spectrum Adaptive Bars
    const nicheColors = ['#E5B96F', '#E8A7B8', '#86C5A7', '#7CC4FA', '#C8E85A', '#E87A5D'];
    return (
      <div className="w-12 h-12 shrink-0 grid grid-cols-3 gap-1.5 p-1.5 rounded-lg border border-white/10 bg-[#07090F]" aria-hidden="true">
        {nicheColors.map((hex, i) => (
          <motion.span
            key={hex}
            animate={prefersReducedMotion ? undefined : { opacity: [0.45, 1, 0.45], scale: [0.92, 1, 0.92] }}
            transition={{ duration: 3, delay: i * 0.22, repeat: Infinity, ease: 'easeInOut' }}
            className="rounded-sm"
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
    );
  }

  if (index === 4) {
    // Client CRM + 1-Tap WhatsApp Pulse Micro-Visual
    return (
      <div
        className="relative w-12 h-12 shrink-0 rounded-lg border border-emerald-500/25 bg-[#07090F] flex items-center justify-center"
        aria-hidden="true"
      >
        {!prefersReducedMotion && (
          <motion.span
            animate={{ scale: [0.85, 1.28, 0.85], opacity: [0.45, 0, 0.45] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeOut' }}
            className="absolute inset-2 rounded-full border border-emerald-400/50"
          />
        )}
        <MessageCircle className="w-4 h-4 text-emerald-400 relative z-10" />
        <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-md bg-[#0D1019] border border-white/15 flex items-center justify-center">
          <Users className="w-2.5 h-2.5 text-[#E5B96F]" />
        </span>
      </div>
    );
  }

  // index === 5: Product Catalog + Auto-Estudio 4:3 Frame Micro-Visual
  return (
    <div
      className="relative w-12 h-12 shrink-0 rounded-lg border border-[#E5B96F]/30 bg-gradient-to-br from-[#181B29] to-[#07090F] flex items-center justify-center overflow-hidden"
      aria-hidden="true"
    >
      <span className="absolute top-1 left-1 w-2 h-2 border-t border-l border-[#E5B96F]/70" />
      <span className="absolute top-1 right-1 w-2 h-2 border-t border-r border-[#E5B96F]/70" />
      <span className="absolute bottom-1 left-1 w-2 h-2 border-b border-l border-[#E5B96F]/70" />
      <span className="absolute bottom-1 right-1 w-2 h-2 border-b border-r border-[#E5B96F]/70" />
      <ShoppingBag className="w-4 h-4 text-[#E5B96F]" />
      <motion.span
        animate={prefersReducedMotion ? undefined : { opacity: [0.35, 1, 0.35], scale: [0.85, 1.15, 0.85] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-1.5 right-1.5"
      >
        <Sparkles className="w-2.5 h-2.5 text-[#FFF2D4]" />
      </motion.span>
    </div>
  );
}

/** Interactive 3D Mouse-Tilt Futuristic Product Holocard in the Hero */
function HeroAutomationStage({
  isPt,
  heroImgFailed,
  onHeroImgError,
}: {
  isPt: boolean;
  heroImgFailed: boolean;
  onHeroImgError: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [stageIdx, setStageIdx] = useState<0 | 1 | 2 | 3>(0);
  const [userPaused, setUserPaused] = useState(false);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [7, -7]), { stiffness: 180, damping: 24 });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-8, 8]), { stiffness: 180, damping: 24 });

  useEffect(() => {
    if (prefersReducedMotion || userPaused) return;
    const timer = window.setInterval(() => {
      setStageIdx((prev) => ((prev + 1) % 4) as 0 | 1 | 2 | 3);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, userPaused]);

  const handlePointerMove = (e: MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(x);
    mouseY.set(y);
    e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const stages = useMemo(
    () =>
      isPt
        ? [
            {
              short: '1. Reserva',
              eyebrow: 'Fluxo automático · Passo 01',
              title: 'Horário retido por 10 min',
              subtitle: 'Corte & Barba · 14:30 · Sinal R$ 25,00',
              icon: Clock,
            },
            {
              short: '2. Pix + IA',
              eyebrow: 'Fluxo automático · Passo 02',
              title: 'IA valida o Pix em 1,4s',
              subtitle: 'Valor exato · Destinatário · Antifraude',
              icon: ScanLine,
            },
            {
              short: '3. +Produto',
              eyebrow: 'Fluxo automático · Passo 03',
              title: 'Produto separado no local',
              subtitle: 'Pomada Matte 4:3 · +R$ 65 · Estoque atualizado',
              icon: ShoppingBag,
            },
            {
              short: '4. Passe + WA',
              eyebrow: 'Fluxo automático · Passo 04',
              title: 'Passe mágico + CRM salvo',
              subtitle: 'Histórico gravado e WhatsApp em 1 toque pronto',
              icon: CalendarCheck2,
            },
          ]
        : [
            {
              short: '1. Reserva',
              eyebrow: 'Flujo automático · Paso 01',
              title: 'Espacio retenido 10 min',
              subtitle: 'Corte & Barba · 14:30 · Anticipo $15',
              icon: Clock,
            },
            {
              short: '2. Pago + IA',
              eyebrow: 'Flujo automático · Paso 02',
              title: 'La IA valida el pago en 1.4s',
              subtitle: 'Monto exacto · Destinatario · Antifraude',
              icon: ScanLine,
            },
            {
              short: '3. +Producto',
              eyebrow: 'Flujo automático · Paso 03',
              title: 'Producto reservado para retiro',
              subtitle: 'Pomada Matte 4:3 · +$22 · Stock descontado',
              icon: ShoppingBag,
            },
            {
              short: '4. Pase + WA',
              eyebrow: 'Flujo automático · Paso 04',
              title: 'Pase mágico + CRM guardado',
              subtitle: 'Historial registrado y WhatsApp en 1 toque listo',
              icon: CalendarCheck2,
            },
          ],
    [isPt]
  );

  const activeStage = stages[stageIdx];

  return (
    <div style={{ perspective: 1100 }} className="w-full">
      <motion.div
        onMouseMove={handlePointerMove}
        onMouseLeave={handlePointerLeave}
        style={prefersReducedMotion ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className="landing-beam-shell shadow-[0_32px_90px_-28px_rgba(0,0,0,0.9)]"
      >
        <div className="landing-beam-rotor" aria-hidden="true" />

        <div className="spotlight-card relative rounded-[1.18rem] bg-[#0B0E17] overflow-hidden">
          {/* Upper architectural studio visual with measured scrim */}
          <div className="relative h-44 sm:h-48 overflow-hidden border-b border-white/10">
            {!heroImgFailed ? (
              <img
                src={HERO_STUDIO_IMAGE}
                alt={
                  isPt
                    ? 'Estúdio moderno de serviços locais com iluminação âmbar'
                    : 'Estudio moderno de servicios locales con iluminación cálida'
                }
                referrerPolicy="no-referrer"
                onError={onHeroImgError}
                className="w-full h-full object-cover object-center niche-hero-kenburns opacity-80"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#1C2133] via-[#10131F] to-[#08090F]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E17] via-[#0B0E17]/40 to-transparent" />

            {/* Moving optical scan line on Stage 2 */}
            {stageIdx === 1 && !prefersReducedMotion && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-transparent via-[#E5B96F]/40 to-transparent border-b border-[#FFF0CF] landing-laser-beam"
              />
            )}

            <div className="absolute bottom-3.5 left-5 right-5 flex items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] text-[#E5B96F]">{activeStage.eyebrow}</p>
                <p className="font-display text-lg font-semibold text-white">Atelier Brava</p>
              </div>
              <span className="font-mono text-xs text-slate-300 tabular-nums">14:30</span>
            </div>
          </div>

          {/* Dynamic kinetic stage content */}
          <div className="p-5 space-y-5">
            <div className="min-h-[126px] flex flex-col justify-between">
              <AnimatePresence mode="wait">
                <motion.div
                  key={stageIdx}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
                        {activeStage.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-300">{activeStage.subtitle}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#E5B96F]/12 border border-[#E5B96F]/35 flex items-center justify-center shrink-0">
                      <activeStage.icon className="w-5 h-5 text-[#E5B96F]" aria-hidden="true" />
                    </div>
                  </div>

                  {/* Stage-specific live micro-visualization */}
                  {stageIdx === 0 && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
                        <span>{isPt ? 'Bloqueio temporário ativo' : 'Retención temporal activa'}</span>
                        <span className="text-[#E5B96F]">09:58</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 1 }}
                          animate={{ scaleX: 0.72 }}
                          transition={{ duration: 3.2, ease: 'linear' }}
                          className="h-full origin-left bg-gradient-to-r from-[#E5B96F] to-[#FFF0CF]"
                        />
                      </div>
                    </div>
                  )}

                  {stageIdx === 1 && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {(isPt
                        ? ['Valor ✓', 'Conta ✓', 'Único ✓']
                        : ['Monto ✓', 'Cuenta ✓', 'Único ✓']
                      ).map((label, i) => (
                        <motion.div
                          key={label}
                          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.92 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.2, delay: i * 0.12 }}
                          className="py-1.5 px-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 font-mono text-[11px] text-emerald-300 text-center"
                        >
                          {label}
                        </motion.div>
                      ))}
                    </div>
                  )}

                  {stageIdx === 2 && (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[#E5B96F]/10 border border-[#E5B96F]/30 px-3.5 py-2.5">
                      <div className="flex items-center gap-2 text-xs text-[#FFF0CF] min-w-0">
                        <Sparkles className="w-4 h-4 text-[#E5B96F] shrink-0" />
                        <span className="truncate">
                          {isPt
                            ? 'Foto Auto-Estúdio 4:3 · Ticket +38% na visita'
                            : 'Foto Auto-Estudio 4:3 · Ticket +38% en la visita'}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#E5B96F] shrink-0 tabular-nums">
                        {isPt ? '+R$ 65' : '+$22'}
                      </span>
                    </div>
                  )}

                  {stageIdx === 3 && (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5">
                      <div className="flex items-center gap-2 text-xs text-emerald-200 min-w-0">
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span className="truncate">
                          {isPt
                            ? 'Cita confirmada · Histórico + WhatsApp pronto'
                            : 'Cita confirmada · Historial + WhatsApp listo'}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-emerald-300 shrink-0 tabular-nums">
                        100%
                      </span>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Interactive 4-step selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-[#070910] border border-white/10">
              {stages.map((st, idx) => {
                const active = stageIdx === idx;
                return (
                  <button
                    key={st.short}
                    type="button"
                    onClick={() => {
                      setUserPaused(true);
                      setStageIdx(idx as 0 | 1 | 2 | 3);
                    }}
                    className={`relative h-8 px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'text-[#090A0F] font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="hero-stage-tab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-[#E5B96F]"
                      />
                    )}
                    <span className="relative z-10">{st.short}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export function LandingShowcaseScreen({
  inviteToken,
  inviteStatus,
  inviteRecord,
  utmSource,
  onProceedToWizard,
}: LandingShowcaseScreenProps) {
  const {
    language,
    setLanguage,
    navigate,
    business,
    salesWhatsapp,
    selfServiceSignup,
    platformBilling,
    systemToken,
    logSystemEvent,
  } = useApp();

  const prefersReducedMotion = useReducedMotion();
  const [selectedNiche, setSelectedNiche] = useState<BusinessNiche>('barberia');
  const [selectedCycle, setSelectedCycle] = useState<BillingCycleId>('annual');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(() => {
    if (typeof window === 'undefined') return null;
    const p = window.location.pathname.toLowerCase();
    const q = new URLSearchParams(window.location.search).get('legal');
    if (p.includes('privac') || q === 'privacy') return 'privacy';
    if (p.includes('termin') || p.includes('termos') || q === 'terms') return 'terms';
    return null;
  });
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const utmLoggedRef = useRef<string | null>(null);
  const landingRootRef = useRef<HTMLDivElement | null>(null);

  useShowcaseChoreography(landingRootRef, [language]);

  // Smooth scroll progress rail (compositor scaleX only)
  const { scrollYProgress } = useScroll();
  const scrollScaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  const isPt = language === 'pt-BR';
  const customMonthlyBase = isPt
    ? platformBilling.monthlyPriceBrl
    : platformBilling.monthlyPriceUsd;
  const pricing = useMemo(
    () => calculatePlanPricing(selectedCycle, language, customMonthlyBase),
    [selectedCycle, language, customMonthlyBase]
  );

  const canEnterWizardDirectly = Boolean(
    selfServiceSignup ||
      systemToken ||
      (onProceedToWizard && (inviteStatus === 'valid' || inviteStatus === 'admin_bypass'))
  );

  // Record UTM campaign arrivals once per session for /sistema visibility
  useEffect(() => {
    if (!utmSource || utmLoggedRef.current === utmSource) return;
    utmLoggedRef.current = utmSource;
    logSystemEvent({
      category: 'invite',
      severity: 'info',
      action: 'marketing_visit',
      summary: `Visita a portada comercial desde campaña "${utmSource}".`,
      actor: `Campaña · ${utmSource}`,
    });
  }, [utmSource, logSystemEvent]);

  const nicheLabel = getNicheConfig(selectedNiche).label[language];

  const salesWhatsAppHref = useMemo(() => {
    const digits = cleanDigits(salesWhatsapp);
    const monthlyText = formatPlanMoney(pricing.effectiveMonthly, language);
    const totalText = formatPlanMoney(pricing.periodTotal, language);
    const planLabel = pricing.plan.label[language];
    const discountPart =
      pricing.plan.discountPercent > 0
        ? isPt
          ? ` (${pricing.plan.discountPercent}% de desconto)`
          : ` (${pricing.plan.discountPercent}% de descuento)`
        : '';

    const message = isPt
      ? `Olá! Quero ativar minha prova grátis de ${TRIAL_DAYS} dias no Turno para meu negócio (${nicheLabel}). Tenho interesse no plano de ${planLabel}${discountPart} — ${monthlyText}/mês (total ${totalText}). Pode me enviar meu link único de cadastro?`
      : `Hola! Quiero activar mi prueba gratis de ${TRIAL_DAYS} días en Turno para mi negocio (${nicheLabel}). Me interesa el plan de ${planLabel}${discountPart} — ${monthlyText}/mes (total ${totalText}). ¿Me envías mi enlace único de registro?`;

    const query = `?text=${encodeURIComponent(message)}`;
    return digits ? `https://wa.me/${digits}${query}` : `https://wa.me/${query}`;
  }, [salesWhatsapp, pricing, language, nicheLabel, isPt]);

  const handlePrimaryConversion = () => {
    if (canEnterWizardDirectly) {
      if (!systemToken && inviteStatus !== 'valid') {
        logSystemEvent({
          category: 'invite',
          severity: 'info',
          action: 'self_service_trial_start',
          summary: `Nuevo prospecto abrió el formulario de 14 días gratis (${nicheLabel} · Plan ${pricing.plan.label.es}${utmSource ? ` · UTM: ${utmSource}` : ''}).`,
          actor: utmSource ? `Prospecto (${utmSource})` : 'Prospecto Portada',
        });
      }
      if (onProceedToWizard) {
        onProceedToWizard(selectedCycle);
        return;
      }
      navigate({ screen: 'crear', plan: selectedCycle, skipIntro: true });
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      return;
    }
    logSystemEvent({
      category: 'invite',
      severity: 'info',
      action: 'sales_whatsapp_click',
      summary: `Prospecto solicitó prueba de 7 días por WhatsApp (${nicheLabel} · Plan ${pricing.plan.label.es} · ${formatPlanMoney(pricing.effectiveMonthly, language)}/mes${utmSource ? ` · UTM: ${utmSource}` : ''}).`,
      actor: utmSource ? `Prospecto (${utmSource})` : 'Prospecto Portada',
    });
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const capabilities = useMemo(
    () =>
      isPt
        ? [
            {
              num: '01.',
              span: 'lg:col-span-7',
              title: 'Agenda aberta 24/7 sem responder WhatsApp de madrugada',
              body: 'Seu cliente escolhe o serviço, o profissional e o horário real disponível pelo celular. Ele recebe um passe mágico para reagendar ou cancelar respeitando seu limite de horas.',
              proof: 'Zero mensagens repetitivas perguntando “tem horário hoje?”',
            },
            {
              num: '02.',
              span: 'lg:col-span-5',
              title: 'Sinais verificados por IA e pagamento automático',
              body: 'O horário fica retido por 10 minutos enquanto o cliente paga por Mercado Pago, Pix ou transferência. A IA lê o comprovante, bloqueia prints repetidos e só libera o horário quando o pagamento é real.',
              proof: 'Elimina reservas fantasmas e comprovantes falsos',
            },
            {
              num: '03.',
              span: 'lg:col-span-5',
              title: 'Equipe com PIN próprio e finanças em tempo real',
              body: 'Cada profissional vê sua agenda e comissão acumulada com seu próprio PIN de 4 dígitos, enquanto você acompanha faturamento, lucros e liquidações em gráficos interativos.',
              proof: 'Fechamento semanal de comissões em segundos',
            },
            {
              num: '04.',
              span: 'lg:col-span-7',
              title: 'Pronto em 3 minutos com a identidade do seu segmento',
              body: 'Barbearias, salões, spas, clínicas, estúdios fitness ou tatuagem: a página de reservas adapta cores, tipografia, horários, pausas e serviços ao seu estilo desde o primeiro dia.',
              proof: 'Sem instalar aplicativos nem contratar programador',
            },
            {
              num: '05.',
              span: 'lg:col-span-6',
              title: 'Diretório de clientes com histórico e WhatsApp em 1 toque',
              body: 'Cada agendamento cria o perfil do cliente com histórico de visitas, total gasto e notas privadas. Em qualquer imprevisto ou lembrete, abra o WhatsApp com mensagens prontas e personalizadas.',
              proof: 'Fidelize e resolva atrasos ou reagendamentos em segundos',
            },
            {
              num: '06.',
              span: 'lg:col-span-6',
              title: 'Catálogo de produtos, estoque vivo e fotos Auto-Estúdio 4:3',
              body: 'Venda cremes, séruns ou pomadas no passe mágico ou no link de reserva. Basta enviar uma foto do celular: o Auto-Estúdio enquadra, ilumina e centraliza em formato 4:3 profissional.',
              proof: 'Aumente o ticket médio sem precisar de loja virtual externa',
            },
          ]
        : [
            {
              num: '01.',
              span: 'lg:col-span-7',
              title: 'Agenda abierta 24/7 sin contestar WhatsApp a medianoche',
              body: 'Tu cliente elige servicio, profesional y horario real disponible desde su celular. Recibe un pase mágico para reagendar o cancelar respetando tu límite de horas.',
              proof: 'Cero mensajes repetitivos preguntando “¿tienes espacio hoy?”',
            },
            {
              num: '02.',
              span: 'lg:col-span-5',
              title: 'Anticipos verificados con IA y pasarela automática',
              body: 'El espacio se retiene 10 minutos mientras el cliente paga con Stripe o sube su transferencia. La IA lee el comprobante, bloquea capturas repetidas y solo confirma si el pago es real.',
              proof: 'Elimina citas fantasma y comprobantes falsos',
            },
            {
              num: '03.',
              span: 'lg:col-span-5',
              title: 'Equipo con PIN propio y finanzas claras al instante',
              body: 'Cada profesional consulta sus citas y comisiones con su propio PIN de 4 dígitos, mientras tú controlas ingresos, pagos pendientes y liquidez en gráficas interactivas.',
              proof: 'Cierre de comisiones semanal sin hojas de cálculo',
            },
            {
              num: '04.',
              span: 'lg:col-span-7',
              title: 'Listo en 3 minutos adaptado a tu tipo de negocio',
              body: 'Barberías, salones, spas, clínicas, entrenamiento o tatuajes: tu página de reservas adapta su estética, servicios, descansos y moneda automáticamente desde el primer día.',
              proof: 'Sin instalar apps ni depender de terceros',
            },
            {
              num: '05.',
              span: 'lg:col-span-6',
              title: 'Directorio de clientes con historial y WhatsApp en 1 toque',
              body: 'Cada reserva alimenta la ficha del cliente con historial cronológico de visitas, gasto acumulado y notas privadas. Ante cualquier imprevisto o recordatorio, envía plantillas por WhatsApp en 1 clic.',
              proof: 'Avisa retrasos, confirma asistencia o reactiva clientes en segundos',
            },
            {
              num: '06.',
              span: 'lg:col-span-6',
              title: 'Catálogo de productos, stock en vivo y fotos Auto-Estudio 4:3',
              body: 'Vende tus productos desde el enlace de reserva y en el pase mágico del cliente. Sube cualquier foto de tu celular: Auto-Estudio la encuadra y pule en 4:3 profesional automáticamente.',
              proof: 'Sube tu ticket promedio sin contratar otra tienda online',
            },
          ],
    [isPt]
  );

  const includedItems = useMemo(
    () =>
      isPt
        ? [
            '14 dias grátis completos antes de pagar qualquer valor',
            'Página pública de agendamentos ilimitados 24/7',
            'Verificação automática de comprovantes com IA antifraude',
            'Cobrança de sinal por Mercado Pago, Pix ou transferência',
            'Diretório CRM com histórico de visitas e WhatsApp em 1 toque',
            'Catálogo de produtos, controle de estoque e fotos Auto-Estúdio 4:3',
            'Painel do dono + acesso individual com PIN + finanças em tempo real',
            'Suporte direto pelo WhatsApp quando precisar',
          ]
        : [
            '14 días gratis completos antes de pagar tu membresía',
            'Página pública de reservas ilimitadas 24/7',
            'Verificación de comprobantes con IA antifraude incluida',
            'Cobro de anticipos con Stripe, transferencia o Pix (PT-BR)',
            'Directorio CRM con historial de visitas y WhatsApp en 1 toque',
            'Catálogo de productos, stock en vivo y fotos Auto-Estudio 4:3',
            'Panel de dueño + acceso con PIN para equipo + finanzas en gráficas',
            'Soporte directo por WhatsApp para resolver cualquier detalle',
          ],
    [isPt]
  );

  const faqs = useMemo(
    () =>
      isPt
        ? [
            {
              q: 'Preciso cadastrar cartão para testar os 14 dias grátis?',
              a: 'Não. Você testa o sistema completo durante 14 dias com sua agenda real, serviços e equipe. Só escolhe seu plano de 1, 3, 6 ou 12 meses quando decidir continuar.',
            },
            {
              q: 'Os lembretes automáticos no WhatsApp oficial já vêm incluídos?',
              a: 'O WhatsApp oficial (API da Meta) é opcional e vem desligado por padrão. Se quiser usar envios automáticos oficiais, você mesmo ativa e conecta sua conta da Meta no painel, e a Meta cobra diretamente de você conforme o uso.',
            },
            {
              q: 'Como funciona a verificação de comprovantes por IA?',
              a: 'Quando um cliente envia o comprovante do Pix ou transferência, a IA analisa o valor, destinatário e se a foto já foi usada antes. Se tudo bater, confirma na hora; se houver dúvida, envia para você aprovar ou liberar em 1 clique.',
            },
            {
              q: 'Posso vender meus próprios produtos e acompanhar o histórico de cada cliente?',
              a: 'Sim. Você ativa seu catálogo de produtos no painel — o Auto-Estúdio ajusta qualquer foto do celular em formato 4:3 profissional e controla o estoque automaticamente. Além disso, o diretório salva o histórico completo de visitas e permite enviar mensagens prontas de WhatsApp em 1 clique.',
            },
            {
              q: 'Posso começar no mensal e depois mudar para o anual com 35% de desconto?',
              a: 'Sim. A qualquer momento você pode migrar para 3 meses (-15%), 6 meses (-25%) ou 1 ano (-35%) para travar o menor valor mensal.',
            },
            {
              q: 'Funciona se eu trabalhar sozinho ou com vários profissionais?',
              a: 'Funciona nos dois casos. Se trabalhar sozinho, os clientes agendam direto; se tiver equipe, cada profissional recebe seu próprio PIN e controle automático de comissões.',
            },
            {
              q: 'Como começo a usar minha página hoje?',
              a: selfServiceSignup
                ? 'Clique em qualquer botão de 14 dias grátis para preencher o formulário de 4 passos (tipo de negócio, serviços, horários e pagamentos). Em menos de 3 minutos sua página já fica no ar.'
                : 'Cada novo negócio entra por um link único de 1 uso para manter a plataforma organizada e protegida. Clique em pedir seus 14 dias grátis no WhatsApp e liberamos seu link na hora.',
            },
          ]
        : [
            {
              q: '¿Necesito poner tarjeta para empezar los 14 días gratis?',
              a: 'No. Pruebas el sistema completo durante 14 días con tu agenda real, servicios y equipo. Solo eliges tu plan de 1, 3, 6 o 12 meses cuando decidas continuar.',
            },
            {
              q: '¿Los recordatorios automáticos por WhatsApp oficial vienen incluidos?',
              a: 'El WhatsApp oficial (API de Meta) es opcional y viene apagado por defecto. Si quieres usar envíos automáticos oficiales, lo activas y configuras tú mismo en tu panel, y Meta te cobra directamente según tu consumo.',
            },
            {
              q: '¿Cómo evita el sistema que me manden comprobantes falsos o repetidos?',
              a: 'Al subir la captura del pago, la IA verifica monto, destinatario y huella digital de la imagen. Si todo coincide confirma y bloquea la cita; si detecta una captura usada antes la rechaza automáticamente.',
            },
            {
              q: '¿Puedo vender productos de mi negocio y llevar historial de cada cliente?',
              a: 'Sí. Activas tu catálogo desde el panel: subes una foto desde el celular y Auto-Estudio la encuadra en 4:3 profesional mientras controla tu stock en vivo. Además, cada cliente tiene su ficha con historial de visitas, notas privadas y plantillas de WhatsApp listas para enviar en 1 toque.',
            },
            {
              q: '¿Puedo empezar mensual y pasarme después al plan de 6 meses o 1 año?',
              a: 'Sí. Puedes cambiar de ciclo en cualquier momento para aprovechar el 15%, 25% o 35% de descuento por mes.',
            },
            {
              q: '¿Sirve si trabajo solo o si tengo varios profesionales?',
              a: 'Sirve para ambos. Si trabajas solo, tus clientes reservan directo; si tienes equipo, cada profesional entra con su propio PIN de 4 dígitos y ve sus citas y comisiones.',
            },
            {
              q: '¿Cómo empiezo a crear mi negocio ahora mismo?',
              a: selfServiceSignup
                ? 'Pulsa cualquier botón de prueba gratis de 14 días para abrir el formulario de 4 pasos (giro, servicios, horarios y pagos). En menos de 3 minutos tendrás tu enlace público y tu panel funcionando.'
                : 'Entregamos enlaces únicos de 1 solo uso para mantener soporte rápido y cero cuentas falsas. Pulsa el botón de WhatsApp con tu plan elegido y te enviamos tu enlace de activación al instante.',
            },
          ],
    [isPt, selfServiceSignup]
  );

  const showInviteAlertBanner =
    Boolean(inviteToken) &&
    (inviteStatus === 'used' ||
      inviteStatus === 'expired' ||
      inviteStatus === 'revoked' ||
      inviteStatus === 'not_found');

  const annualCalc = useMemo(
    () => calculatePlanPricing('annual', language, customMonthlyBase),
    [language, customMonthlyBase]
  );
  const annualEffectiveText = formatPlanMoney(annualCalc.effectiveMonthly, language);

  const replacedTools = useMemo(
    () =>
      isPt
        ? [
            { num: '01', old: 'Caderno ou chat', now: 'Agenda 24/7 + Passe' },
            { num: '02', old: 'Prints soltos', now: 'Leitor IA + Pix' },
            { num: '03', old: 'Contatos espalhados', now: 'CRM + WhatsApp 1-clique' },
            { num: '04', old: 'Loja externa', now: 'Catálogo Auto-Estúdio' },
            { num: '05', old: 'Planilhas manuais', now: 'Finanças + PIN equipe' },
          ]
        : [
            { num: '01', old: 'Libreta o chat', now: 'Agenda 24/7 + Pase' },
            { num: '02', old: 'Capturas sueltas', now: 'Escáner IA + Cobro' },
            { num: '03', old: 'Contactos perdidos', now: 'CRM + WhatsApp 1-toque' },
            { num: '04', old: 'Tienda aparte', now: 'Catálogo Auto-Estudio' },
            { num: '05', old: 'Hojas de cálculo', now: 'Finanzas + PIN equipo' },
          ],
    [isPt]
  );

  return (
    <div
      ref={landingRootRef}
      className="min-h-dvh bg-[#0B0C0E] text-[#F4F4F5] selection:bg-[#C9A25B]/25 selection:text-white"
    >
      {/* Strict 3-Zone Top Bar Contract — Solid Architectural Header */}
      <header className="sticky top-0 z-30 bg-[#0B0C0E]/95 border-b border-white/[0.08]">
        <div className="mx-auto max-w-6xl h-16 px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single Wordmark */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })}
            className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Turno
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav
            aria-label={isPt ? 'Navegação principal' : 'Navegación principal'}
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#8E94A0]"
          >
            {[
              { id: 'que-resuelve', label: isPt ? 'O que resolve' : 'Qué resuelve' },
              { id: 'demo-en-vivo', label: isPt ? 'Demo ao vivo' : 'Demo en vivo' },
              { id: 'planes', label: isPt ? 'Planos' : 'Planes' },
              { id: 'preguntas', label: isPt ? 'Perguntas' : 'Preguntas' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="relative py-1 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              data-wow-magnetic
              onClick={canEnterWizardDirectly ? handlePrimaryConversion : () => scrollToSection('planes')}
              className="wow-cta landing-cta-futuristic h-9 px-4 rounded-lg bg-[#C9A25B] hover:bg-[#D6B26E] text-[#0B0C0E] text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPt ? 'Testar 14 dias grátis' : 'Probar 14 días gratis'}
            </button>
          </div>
        </div>
      </header>

      <main className="pb-28">
        {/* Contextual Invite / Direct Access Strip (only when arriving via /crear) */}
        {inviteStatus === 'valid' && inviteRecord && (
          <div className="border-b border-emerald-500/25 bg-emerald-500/10">
            <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-emerald-200">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {isPt ? 'Convite exclusivo pronto para' : 'Invitación exclusiva activa para'}{' '}
                  <strong className="text-white">{inviteRecord.prospectName}</strong> ·{' '}
                  {isPt ? '14 dias grátis incluídos' : '14 días gratis incluidos'}
                </span>
              </div>
              {onProceedToWizard && (
                <button
                  type="button"
                  onClick={() => onProceedToWizard(selectedCycle)}
                  className="text-emerald-300 hover:text-white font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPt ? 'Ir direto para o cadastro' : 'Ir directo al formulario'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {showInviteAlertBanner && (
          <div className="border-b border-amber-500/25 bg-amber-500/10">
            <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm text-amber-200">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {inviteStatus === 'used'
                    ? isPt
                      ? 'Este link de convite já foi utilizado. Solicite um novo link abaixo para ativar seus 14 dias grátis.'
                      : 'Este enlace de invitación ya fue utilizado. Solicita uno nuevo abajo para activar tus 14 días gratis.'
                    : inviteStatus === 'expired'
                      ? isPt
                        ? 'Este link de convite expirou. Peça um novo acesso abaixo pelo WhatsApp.'
                        : 'Este enlace de invitación venció. Pide un nuevo acceso abajo por WhatsApp.'
                      : isPt
                        ? 'Link de convite inválido ou revogado. Solicite um novo acesso pelo WhatsApp.'
                        : 'Enlace de invitación inválido o revocado. Solicita un nuevo acceso por WhatsApp.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('planes')}
                className="text-amber-300 hover:text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPt ? 'Ver planos' : 'Ver planes'}
              </button>
            </div>
          </div>
        )}

        {/* ==================== 1. FUTURISTIC KINETIC HERO SECTION ==================== */}
        <section className="relative overflow-hidden border-b border-white/10">
          {/* Animated architectural coordinate grid + ambient drifting light fields */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div
              className="absolute -inset-y-12 inset-x-0 landing-grid-bg opacity-65"
              style={{
                maskImage: 'radial-gradient(ellipse 75% 65% at 50% 35%, black 20%, transparent 80%)',
                WebkitMaskImage:
                  'radial-gradient(ellipse 75% 65% at 50% 35%, black 20%, transparent 80%)',
              }}
            />
            <div className="absolute -top-28 left-[12%] w-[480px] h-[480px] rounded-full bg-[#E5B96F]/25 blur-[120px] landing-orb-primary" />
            <div className="absolute -bottom-32 right-[6%] w-[440px] h-[440px] rounded-full bg-indigo-400/20 blur-[130px] landing-orb-secondary" />
          </div>

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left 7 cols: Kinetic Proposition & Dominant Action */}
              <div className="lg:col-span-7 space-y-6">
                {/* Quiet metadata line + inline language switcher */}
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-slate-300"
                >
                  <p className="text-xs font-medium tracking-wide uppercase text-[#C9A25B]">
                    {isPt
                      ? 'Agendamento 24/7 · Barbearias, Salões, Spas e Clínicas'
                      : 'Agendamiento 24/7 · Barberías, Salones, Spas y Clínicas'}
                  </p>
                  <div className="inline-flex items-center gap-2 text-xs text-slate-400">
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => setLanguage('es')}
                      className={`transition-colors cursor-pointer ${
                        language === 'es'
                          ? 'text-white font-semibold underline underline-offset-4'
                          : 'hover:text-white'
                      }`}
                    >
                      ES
                    </button>
                    <span aria-hidden="true">/</span>
                    <button
                      type="button"
                      onClick={() => setLanguage('pt-BR')}
                      className={`transition-colors cursor-pointer ${
                        language === 'pt-BR'
                          ? 'text-white font-semibold underline underline-offset-4'
                          : 'hover:text-white'
                      }`}
                    >
                      PT-BR
                    </button>
                  </div>
                </motion.div>

                <motion.h1
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                  className="font-display font-semibold tracking-tight text-white leading-[1.04] [text-wrap:balance]"
                  style={{ fontSize: 'clamp(2.25rem, 4.3vw, 3.75rem)' }}
                >
                  {isPt ? (
                    <>
                      Pare de perder horários por não responder.{' '}
                      <span className="landing-shimmer-text">Seu cliente agenda e paga sinal sozinho.</span>
                    </>
                  ) : (
                    <>
                      Deja de perder citas por no responder.{' '}
                      <span className="landing-shimmer-text">Tu cliente reserva y paga anticipo solo.</span>
                    </>
                  )}
                </motion.h1>

                <motion.p
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.11, ease: [0.16, 1, 0.3, 1] }}
                  className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl"
                >
                  {isPt
                    ? 'Um link para sua bio e seu WhatsApp: serviço, horário e Pix em 3 toques. Você vê tudo confirmado na agenda.'
                    : 'Un link para tu bio y tu WhatsApp: servicio, horario y anticipo en 3 toques. Tú ves todo confirmado en tu agenda.'}
                </motion.p>

                {/* Single Dominant Primary CTA + Secondary Demo Anchor */}
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.17, ease: [0.16, 1, 0.3, 1] }}
                  className="pt-2 flex flex-wrap items-center gap-5"
                >
                  <motion.button
                    type="button"
                    whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.01 }}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                    onClick={
                      canEnterWizardDirectly ? handlePrimaryConversion : () => scrollToSection('planes')
                    }
                    className="landing-cta-futuristic h-12 px-6 rounded-xl bg-[#E5B96F] hover:bg-[#f0ca86] text-[#090A0F] font-semibold text-sm sm:text-base inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>
                      {canEnterWizardDirectly
                        ? isPt
                          ? 'Ativar meus 14 dias grátis agora'
                          : 'Activar mis 14 días gratis ahora'
                        : isPt
                          ? 'Começar prova grátis de 14 dias'
                          : 'Empezar prueba gratis de 14 días'}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => scrollToSection('demo-en-vivo')}
                    className="text-sm font-medium text-slate-200 hover:text-[#E5B96F] underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isPt ? 'Testar demo interativa abaixo' : 'Probar demo interactiva abajo'}
                  </button>
                </motion.div>

                {/* Clean unboxed tabular proof line */}
                <motion.p
                  initial={prefersReducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.45, delay: 0.24 }}
                  className="pt-2 text-xs sm:text-sm text-slate-400 font-mono tabular-nums"
                >
                  {isPt
                    ? `14 dias grátis sem cartão · R$ 49,90/mês · Cancele quando quiser`
                    : `14 días gratis sin tarjeta · US$27.90/mes · Cancela cuando quieras`}
                </motion.p>
              </div>

              {/* Right 5 cols: Interactive 3D Mouse-Tilt Automation Stage */}
              <div className="lg:col-span-5">
                <HeroAutomationStage
                  isPt={isPt}
                  heroImgFailed={heroImgFailed}
                  onHeroImgError={() => setHeroImgFailed(true)}
                />
              </div>
            </div>
          </div>

          {/* Travelling precision horizon light beam along hero bottom edge */}
          {!prefersReducedMotion && (
            <div className="pointer-events-none absolute bottom-0 inset-x-0 h-px overflow-hidden" aria-hidden="true">
              <div className="w-1/3 h-full bg-gradient-to-r from-transparent via-[#E5B96F] to-transparent landing-line-sweep" />
            </div>
          )}
        </section>

        {/* ==================== 1B. REPLACES 5 TOOLS ARCHITECTURAL STRIP ==================== */}
        <section
          aria-label={isPt ? 'Ecossistema completo em um só link' : 'Ecosistema completo en un solo enlace'}
          className="border-b border-white/10 bg-[#080A12]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-7 space-y-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5B96F]">
              {isPt
                ? 'Substitui 5 ferramentas soltas em um único link'
                : 'Reemplaza 5 herramientas sueltas en un solo enlace'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 lg:gap-0 lg:divide-x lg:divide-white/10">
              {replacedTools.map((item, idx) => (
                <div
                  key={item.num}
                  className={`${idx === 0 ? 'lg:pr-5' : idx === replacedTools.length - 1 ? 'lg:pl-5' : 'lg:px-5'} space-y-1`}
                >
                  <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500">
                    <span className="text-[#E5B96F]/80 tabular-nums">{item.num}</span>
                    <span className="line-through truncate">{item.old}</span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-white">{item.now}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 2. CURSOR-SPOTLIGHT ASYMMETRIC BENTO ==================== */}
        <section id="que-resuelve" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24 space-y-10">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-2xl space-y-3"
          >
            <p className="text-xs sm:text-sm font-medium text-[#E5B96F]">
              {isPt ? 'O que o Turno resolve no seu dia a dia' : 'Lo que Turno resuelve en tu negocio'}
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-white [text-wrap:balance]">
              {isPt
                ? 'Menos faltas, zero confusão na agenda e controle total do dinheiro.'
                : 'Menos inasistencias, cero enredos en la agenda y control total del dinero.'}
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {capabilities.map((cap, idx) => (
              <SpotlightCard
                key={cap.num}
                delay={idx * 0.06}
                className={`${cap.span} rounded-2xl bg-[#0D1019] border border-white/10 p-6 sm:p-8 flex flex-col justify-between gap-6`}
              >
                <div className="relative z-10 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <p className="font-mono text-xs text-[#E5B96F] tabular-nums pt-1">{cap.num}</p>
                    <CapabilityVisual index={idx} />
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-semibold text-white leading-snug">
                    {cap.title}
                  </h3>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">{cap.body}</p>
                </div>
                <p className="relative z-10 pt-4 border-t border-white/10 text-xs sm:text-sm text-slate-400">
                  {cap.proof}
                </p>
              </SpotlightCard>
            ))}
          </div>
        </section>

        {/* ==================== 3. LIVE INTERACTIVE DEMO ==================== */}
        <section
          id="demo-en-vivo"
          className="relative border-y border-white/10 bg-[#090C14]/90 py-16 sm:py-24 overflow-hidden"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8 relative z-10">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl space-y-3"
            >
              <p className="text-xs sm:text-sm font-medium text-[#E5B96F]">
                {isPt ? 'Experimente agora sem criar conta' : 'Pruébalo ahora sin crear cuenta'}
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-white [text-wrap:balance]">
                {isPt
                  ? 'Teste os 4 módulos ao vivo: agenda, IA de pagamentos, CRM no WhatsApp e Auto-Estúdio de produtos.'
                  : 'Prueba los 4 módulos en vivo: agenda, pagos con IA, CRM en WhatsApp y Auto-Estudio de productos.'}
              </h2>
            </motion.div>

            <LandingInteractiveDemo
              language={language}
              selectedNiche={selectedNiche}
              onSelectNiche={setSelectedNiche}
              onOpenFullBookingDemo={() => navigate({ screen: 'booking', slug: 'negocio-demo' })}
            />
          </div>
        </section>

        {/* ==================== 1B. MAGIC UI INFINITE 8-NICHE MARQUEE ==================== */}
        <div className="border-b border-white/[0.08] bg-[#080A11]/90 py-3.5">
          <Marquee durationSec={32}>
            {NICHE_LIST.map((nicheId) => {
              const cfg = getNicheConfig(nicheId);
              return (
                <button
                  key={nicheId}
                  type="button"
                  onClick={() => {
                    setSelectedNiche(nicheId);
                    scrollToSection('demo-en-vivo');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-slate-200 hover:text-[#E5B96F] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span
                    className="h-2 w-2 rounded-full bg-[#E5B96F]"
                    aria-hidden="true"
                  />
                  <span>{cfg.label[language]}</span>
                </button>
              );
            })}
          </Marquee>
        </div>

        {/* ==================== 3A. LIVE 6-TEMPLATE × 8-NICHE LANDING SHOWCASE ==================== */}
        <LandingTemplatesShowcase
          language={language}
          selectedNiche={selectedNiche}
          onSelectNiche={setSelectedNiche}
          onStartTrial={
            canEnterWizardDirectly ? handlePrimaryConversion : () => scrollToSection('planes')
          }
        />

        {/* ==================== 3B. INTERACTIVE ROI SAVINGS CALCULATOR ==================== */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 sm:pt-24">
          <LandingRoiCalculator
            language={language}
            monthlyToolCost={annualCalc.effectiveMonthly}
            onStartTrial={
              canEnterWizardDirectly ? handlePrimaryConversion : () => scrollToSection('planes')
            }
          />
        </section>

        {/* ==================== 4. 7-DAY TRIAL + DISCOUNTED MEMBERSHIP PLANS ==================== */}
        <section id="planes" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl space-y-3"
            >
              <p className="text-xs sm:text-sm font-medium text-[#E5B96F]">
                {isPt
                  ? 'Teste grátis de 14 dias + Assinatura simples'
                  : 'Prueba gratis de 14 días + Membresía sin letras chicas'}
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-white [text-wrap:balance]">
                {isPt
                  ? 'Um único plano com tudo incluído. Quanto mais meses escolher, menos você paga.'
                  : 'Un solo plan con todo incluido. Mientras más meses elijas, menos pagas al mes.'}
              </h2>
            </motion.div>

            {/* Interactive 4-Duration Selector */}
            <div
              role="radiogroup"
              aria-label={isPt ? 'Duração da assinatura' : 'Duración de membresía'}
              className="grid grid-cols-2 sm:inline-flex items-center p-1 rounded-xl bg-[#0D1019] border border-white/10 gap-1"
            >
              {BILLING_PLANS.map((plan) => {
                const active = plan.id === selectedCycle;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedCycle(plan.id)}
                    className={`relative h-11 px-3.5 sm:px-4 rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      active ? 'text-[#090A0F] font-semibold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="billing-cycle-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-[#E5B96F] shadow-[0_6px_22px_-6px_rgba(229,185,111,0.65)]"
                      />
                    )}
                    <span className="relative z-10">{plan.label[language]}</span>
                    {plan.discountPercent > 0 && (
                      <span
                        className={`relative z-10 font-mono text-[11px] tabular-nums ${
                          active ? 'text-[#090A0F]/80 font-bold' : 'text-[#E5B96F]'
                        }`}
                      >
                        -{plan.discountPercent}%
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary All-Inclusive Membership Surface with Magic UI Border Beam */}
          <div className="relative rounded-[1.25rem] p-[1.5px] shadow-[0_30px_90px_-28px_rgba(0,0,0,0.85)]">
            <BorderBeam colorFrom="#E5B96F" colorTo="#34D399" />
            <SpotlightCard className="relative z-10 rounded-[1.18rem] bg-[#0C0F18] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              {/* Left: Animated Price Breakdown & CTA */}
              <div className="relative z-10 lg:col-span-6 space-y-6">
                <div className="space-y-1.5">
                  <p className="text-xs sm:text-sm text-emerald-400 font-medium">
                    {isPt
                      ? `Hoje você paga ${formatPlanMoney(0, language)} · ${TRIAL_DAYS} dias de teste completo`
                      : `Hoy pagas ${formatPlanMoney(0, language)} · ${TRIAL_DAYS} días de prueba completa`}
                  </p>
                  <p className="text-xs text-slate-400">
                    {isPt ? 'Depois do período grátis:' : 'Después de tus 14 días gratis:'}
                  </p>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${selectedCycle}-${language}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10, filter: 'blur(4px)' }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-3"
                  >
                    <div className="flex items-baseline gap-3 flex-wrap">
                      <span className="font-mono text-4xl sm:text-5xl font-bold text-white tabular-nums tracking-tight">
                        {formatPlanMoney(pricing.effectiveMonthly, language)}
                      </span>
                      <span className="text-sm text-slate-400">
                        / {isPt ? 'mês' : 'mes'} ({pricing.currencyCode})
                      </span>
                      {pricing.plan.discountPercent > 0 && (
                        <span className="font-mono text-sm text-slate-500 line-through tabular-nums">
                          {formatPlanMoney(pricing.baseMonthly, language)}
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-slate-300">{pricing.plan.billingNote[language]}</p>

                    <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm font-mono tabular-nums text-slate-300">
                      <span>
                        {isPt ? 'Total do ciclo:' : 'Total del periodo:'}{' '}
                        <strong className="text-white">
                          {formatPlanMoney(pricing.periodTotal, language)}
                        </strong>
                      </span>
                      {pricing.totalSavings > 0 && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-[#E5B96F] font-semibold">
                            {isPt
                              ? `Você economiza ${formatPlanMoney(pricing.totalSavings, language)}`
                              : `Ahorras ${formatPlanMoney(pricing.totalSavings, language)}`}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Visual discount progression bar */}
                    <div className="pt-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                        <span>{isPt ? 'Nível de desconto aplicado' : 'Nivel de descuento aplicado'}</span>
                        <span className="text-[#E5B96F] font-semibold">
                          {pricing.plan.discountPercent}% / 35%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <motion.div
                          initial={false}
                          animate={{ scaleX: Math.max(0.06, pricing.plan.discountPercent / 35) }}
                          transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                          className="h-full origin-left rounded-full bg-gradient-to-r from-[#E5B96F] to-[#FFF0CF]"
                        />
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>

                {/* Dynamic Conversion CTA */}
                <div className="pt-2 space-y-3">
                  {canEnterWizardDirectly ? (
                    <>
                      <motion.button
                        type="button"
                        whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.01 }}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                        onClick={handlePrimaryConversion}
                        className="landing-cta-futuristic w-full h-12 px-6 rounded-xl bg-[#E5B96F] hover:bg-[#f0ca86] text-[#090A0F] font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <span>
                          {isPt
                            ? `Criar meu negócio grátis · Plano ${pricing.plan.label[language]}`
                            : `Crear mi negocio gratis · Plan ${pricing.plan.label[language]}`}
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </motion.button>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                        <span>
                          {isPt
                            ? 'Configuração em 4 passos · 14 dias grátis sem cartão.'
                            : 'Configuración en 4 pasos · 14 días gratis sin tarjeta.'}
                        </span>
                        <a
                          href={salesWhatsAppHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-300 hover:text-[#E5B96F] inline-flex items-center gap-1 underline underline-offset-4 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{isPt ? 'Falar no WhatsApp' : 'Dudas por WhatsApp'}</span>
                        </a>
                      </div>
                    </>
                  ) : (
                    <>
                      <motion.a
                        href={salesWhatsAppHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.01 }}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                        onClick={handlePrimaryConversion}
                        className="landing-cta-futuristic w-full h-12 px-6 rounded-xl bg-[#E5B96F] hover:bg-[#f0ca86] text-[#090A0F] font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {isPt
                            ? `Pedir 14 dias grátis no WhatsApp (${pricing.plan.label[language]})`
                            : `Pedir mis 14 días gratis por WhatsApp (${pricing.plan.label[language]})`}
                        </span>
                      </motion.a>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {isPt
                          ? 'Enviamos na hora seu link exclusivo de 1 uso para criar sua página com 14 dias grátis.'
                          : 'Te enviamos al instante tu enlace único de 1 uso para activar tu negocio con 14 días gratis.'}
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Right: All-Inclusive Checklist */}
              <div className="relative z-10 lg:col-span-6 lg:border-l lg:border-white/10 lg:pl-10 space-y-4">
                <p className="text-xs sm:text-sm font-semibold text-white">
                  {isPt
                    ? 'Tudo o que está incluído desde o dia 1:'
                    : 'Todo lo que incluye tu membresía desde el día 1:'}
                </p>
                <ul className="space-y-3">
                  {includedItems.map((item, idx) => (
                    <motion.li
                      key={item}
                      initial={prefersReducedMotion ? false : { opacity: 0, x: 8 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.28, delay: idx * 0.04 }}
                      className="flex items-start gap-3 text-sm text-slate-300"
                    >
                      <Check className="w-4 h-4 text-[#E5B96F] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{item}</span>
                    </motion.li>
                  ))}
                </ul>
              </div>
            </SpotlightCard>
          </div>

          {/* 4-Duration Quick Comparison Row with animated active highlight */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {BILLING_PLANS.map((plan) => {
              const calc = calculatePlanPricing(plan.id, language, customMonthlyBase);
              const active = plan.id === selectedCycle;
              return (
                <motion.button
                  key={plan.id}
                  type="button"
                  whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                  onClick={() => setSelectedCycle(plan.id)}
                  className={`relative p-4 rounded-xl border text-left transition-colors cursor-pointer space-y-2 ${
                    active
                      ? 'bg-[#E5B96F]/10 border-[#E5B96F]/70 shadow-[0_14px_34px_-18px_rgba(229,185,111,0.65)]'
                      : 'bg-[#0D1019] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">{plan.label[language]}</span>
                    {plan.discountPercent > 0 ? (
                      <span className="font-mono text-[#E5B96F] font-semibold tabular-nums">
                        -{plan.discountPercent}%
                      </span>
                    ) : (
                      <span className="text-slate-500">Base</span>
                    )}
                  </div>
                  <p className="font-mono text-xl font-bold text-white tabular-nums">
                    {formatPlanMoney(calc.effectiveMonthly, language)}
                    <span className="text-xs font-normal text-slate-400">
                      /{isPt ? 'mês' : 'mes'}
                    </span>
                  </p>
                  <p className="text-xs text-slate-400 font-mono tabular-nums">
                    {calc.totalSavings > 0
                      ? isPt
                        ? `Economia ${formatPlanMoney(calc.totalSavings, language)}`
                        : `Ahorras ${formatPlanMoney(calc.totalSavings, language)}`
                      : isPt
                        ? 'Sem fidelidade'
                        : 'Sin permanencia'}
                  </p>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* ==================== 5. FAQ ACCORDION ==================== */}
        <section id="preguntas" className="border-t border-white/10 py-16 sm:py-24">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 space-y-8">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.35 }}
              className="space-y-2"
            >
              <p className="text-xs sm:text-sm font-medium text-[#E5B96F]">
                {isPt ? 'Dúvidas frequentes' : 'Preguntas frecuentes'}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                {isPt
                  ? 'Respostas diretas antes de ativar seus 14 dias grátis.'
                  : 'Respuestas claras antes de activar tus 14 días gratis.'}
              </h2>
            </motion.div>

            <div className="divide-y divide-white/10 border-y border-white/10">
              {faqs.map((item, idx) => {
                const open = openFaqIdx === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(open ? null : idx)}
                      aria-expanded={open}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                    >
                      <span
                        className={`text-sm sm:text-base font-medium transition-colors ${
                          open ? 'text-[#E5B96F]' : 'text-white group-hover:text-[#E5B96F]'
                        }`}
                      >
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                          open ? 'rotate-180 text-[#E5B96F]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div
                          initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="pb-5 pr-8 text-sm text-slate-300 leading-relaxed"
                        >
                          {item.a}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ==================== 6. QUIET FOOTER (Meta / Google Ads + LGPD Ready) ==================== */}
        <footer className="border-t border-white/[0.08]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col gap-5 text-xs text-[#8E94A0]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="font-display text-sm font-semibold text-white">Turno</span>
                <span aria-hidden="true">·</span>
                <span>
                  {isPt
                    ? 'Reservas automáticas para negócios locais'
                    : 'Reservas automáticas para negocios locales'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => navigate({ screen: 'booking', slug: business.slug })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {isPt ? 'Ver demo de cliente' : 'Ver demo de cliente'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ screen: 'admin', slug: business.slug })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {isPt ? 'Painel de negócio' : 'Panel de negocio'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ screen: 'sistema' })}
                  className="inline-flex items-center gap-1 hover:text-[#C9A25B] transition-colors cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>/sistema</span>
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-[#8E94A0]">
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => setLegalDoc('privacy')}
                  className="hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
                >
                  {isPt ? 'Política de Privacidade (LGPD)' : 'Política de Privacidad (LGPD)'}
                </button>
                <button
                  type="button"
                  onClick={() => setLegalDoc('terms')}
                  className="hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
                >
                  {isPt ? 'Termos de Uso' : 'Términos de Uso'}
                </button>
                {cleanDigits(salesWhatsapp) && (
                  <a
                    href={salesWhatsAppHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#C9A25B] hover:underline"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isPt ? 'Suporte via WhatsApp' : 'Soporte por WhatsApp'}</span>
                  </a>
                )}
              </div>
              <span className="font-mono text-[11px] text-[#6B7280]">
                © {new Date().getFullYear()} Turno · agenda.sorocuba.com.br
              </span>
            </div>
          </div>
        </footer>
      </main>

      <LegalModal
        doc={legalDoc}
        language={language}
        supportWhatsappHref={cleanDigits(salesWhatsapp) ? salesWhatsAppHref : undefined}
        onClose={() => setLegalDoc(null)}
      />
    </div>
  );
}

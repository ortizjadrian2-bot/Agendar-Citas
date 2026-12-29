import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  Landmark,
  Loader2,
  MessageCircle,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  BILLING_PLANS,
  calculatePlanPricing,
  formatPlanMoney,
  getTrialDaysRemaining,
} from '../config/pricing';
import { useApp } from '../context/AppContext';
import type { BillingCycleId, SubscriptionPaymentMethod } from '../types';
import { copyToClipboard } from '../utils/scheduling';
import { parseValidStripePaymentLink } from '../utils/stripeValidation';

interface OwnerSubscriptionBillingCardProps {
  onSuccessToast?: (msg: string) => void;
}

async function compressReceiptToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen inválido.'));
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        resolve(compressed);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function formatReadableDate(iso: string | undefined, isPt: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(isPt ? 'pt-BR' : 'es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function OwnerSubscriptionBillingCard({
  onSuccessToast,
}: OwnerSubscriptionBillingCardProps) {
  const {
    business,
    language,
    platformBilling,
    salesWhatsapp,
    subscriptionPayments,
    submitSubscriptionPayment,
    completeVerifiedStripeSubscription,
  } = useApp();

  const isPt = language === 'pt-BR';
  const [selectedCycle, setSelectedCycle] = useState<BillingCycleId>(
    business.billingCycle ?? 'annual'
  );
  const [stripeServerLive, setStripeServerLive] = useState<boolean | null>(null);
  const [stripeBusy, setStripeBusy] = useState(false);
  const [stripeChecking, setStripeChecking] = useState(false);
  const [stripeSession, setStripeSession] = useState<{
    sessionId: string;
    checkoutUrl: string;
    cycle: BillingCycleId;
    amount: number;
    currencyCode: 'USD' | 'BRL';
  } | null>(null);
  const [stripeError, setStripeError] = useState<string | null>(null);

  // Direct transfer / Pix receipt submission state
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [referenceNote, setReferenceNote] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const baseMonthly = isPt ? platformBilling.monthlyPriceBrl : platformBilling.monthlyPriceUsd;
  const pricing = useMemo(
    () => calculatePlanPricing(selectedCycle, language, baseMonthly),
    [selectedCycle, language, baseMonthly]
  );

  const myPayments = useMemo(
    () => subscriptionPayments.filter((p) => p.businessId === business.id),
    [subscriptionPayments, business.id]
  );
  const hasPendingReview = myPayments.some((p) => p.status === 'pending_review');
  const trialDaysLeft = getTrialDaysRemaining(business.trialEndsAt);

  const stripeLinkForCycle = useMemo(() => {
    const map = isPt ? platformBilling.stripeLinksPt : platformBilling.stripeLinksEs;
    return parseValidStripePaymentLink(map?.[selectedCycle]);
  }, [isPt, platformBilling.stripeLinksEs, platformBilling.stripeLinksPt, selectedCycle]);

  const directAccount = isPt
    ? {
        configured: Boolean(platformBilling.pixPt?.pixKey?.trim()),
        bankName: platformBilling.pixPt?.bankName || 'Pix',
        holder: platformBilling.pixPt?.accountHolder || '',
        identifierLabel: 'Chave Pix',
        identifierValue: platformBilling.pixPt?.pixKey || '',
        instructions: platformBilling.pixPt?.instructions || '',
        method: 'pix' as SubscriptionPaymentMethod,
      }
    : {
        configured: Boolean(platformBilling.bankEs?.accountIdentifier?.trim()),
        bankName: platformBilling.bankEs?.bankName || 'Transferencia bancaria',
        holder: platformBilling.bankEs?.accountHolder || '',
        identifierLabel: 'Cuenta / Zelle / Alias',
        identifierValue: platformBilling.bankEs?.accountIdentifier || '',
        instructions: platformBilling.bankEs?.instructions || '',
        method: 'bank_transfer' as SubscriptionPaymentMethod,
      };

  // Probe server Stripe live status
  useEffect(() => {
    let active = true;
    fetch('/api/payments/stripe/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { liveMode?: boolean } | null) => {
        if (active) setStripeServerLive(Boolean(data?.liveMode));
      })
      .catch(() => {
        if (active) setStripeServerLive(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-verify if redirected back from Stripe Checkout with ?sub_stripe_status=success&sub_stripe_session_id=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('sub_stripe_status');
    const sessionId = params.get('sub_stripe_session_id');
    if (status !== 'success' || !sessionId) return;

    let cancelled = false;
    setStripeChecking(true);
    fetch(`/api/subscriptions/stripe/status/${encodeURIComponent(sessionId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            paid?: boolean;
            gatewayRef?: string;
            businessId?: string;
            billingCycle?: BillingCycleId;
          } | null
        ) => {
          if (cancelled || !data?.paid) return;
          const verifiedCycle: BillingCycleId =
            data.billingCycle === 'monthly' ||
            data.billingCycle === 'quarterly' ||
            data.billingCycle === 'semiannual' ||
            data.billingCycle === 'annual'
              ? data.billingCycle
              : selectedCycle;
          const verifiedPricing = calculatePlanPricing(verifiedCycle, language, baseMonthly);
          completeVerifiedStripeSubscription({
            businessId: business.id,
            billingCycle: verifiedCycle,
            language,
            amount: verifiedPricing.periodTotal,
            currencyCode: isPt ? 'BRL' : 'USD',
            stripeSessionId: sessionId,
            gatewayRef: data.gatewayRef || 'STR-SUB',
          });
          onSuccessToast?.(
            isPt
              ? 'Pagamento confirmado pelo Stripe! Seu plano já está ativo.'
              : '¡Pago confirmado por Stripe! Tu plan ya está activo.'
          );
          // Clean query params from URL without reloading
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.delete('sub_stripe_status');
          nextUrl.searchParams.delete('sub_stripe_session_id');
          window.history.replaceState({}, '', nextUrl.toString());
        }
      )
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setStripeChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    business.id,
    language,
    baseMonthly,
    isPt,
    selectedCycle,
    completeVerifiedStripeSubscription,
    onSuccessToast,
  ]);

  const handleCopy = async (key: string, text: string) => {
    await copyToClipboard(text);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1800);
  };

  const handleCreateStripeCheckout = async () => {
    setStripeBusy(true);
    setStripeError(null);
    try {
      const resp = await fetch('/api/subscriptions/stripe/checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: business.id,
          businessSlug: business.slug,
          businessName: business.name,
          billingCycle: selectedCycle,
          language,
        }),
      });
      const data = (await resp.json().catch(() => null)) as {
        liveMode?: boolean;
        sessionId?: string;
        checkoutUrl?: string;
        amount?: number;
        currencyCode?: 'USD' | 'BRL';
        error?: string;
      } | null;

      if (!resp.ok) {
        throw new Error(
          data?.error ||
            (isPt
              ? 'Não foi possível iniciar o pagamento no Stripe.'
              : 'No pudimos iniciar el pago con tarjeta en Stripe.')
        );
      }

      if (!data?.liveMode || !data.checkoutUrl || !data.sessionId) {
        throw new Error(
          isPt
            ? 'O pagamento automático por cartão ainda não está ativo. Use o Pix abaixo.'
            : 'El pago automático con tarjeta aún no está activo. Usa transferencia o el enlace de pago.'
        );
      }

      setStripeSession({
        sessionId: data.sessionId,
        checkoutUrl: data.checkoutUrl,
        cycle: selectedCycle,
        amount: data.amount ?? pricing.periodTotal,
        currencyCode: data.currencyCode ?? (isPt ? 'BRL' : 'USD'),
      });
    } catch (err) {
      setStripeError(err instanceof Error ? err.message : 'Error iniciando Stripe.');
    } finally {
      setStripeBusy(false);
    }
  };

  const handleVerifyActiveStripeSession = async () => {
    if (!stripeSession) return;
    setStripeChecking(true);
    setStripeError(null);
    try {
      const resp = await fetch(
        `/api/subscriptions/stripe/status/${encodeURIComponent(stripeSession.sessionId)}`
      );
      const data = (await resp.json().catch(() => null)) as {
        paid?: boolean;
        gatewayRef?: string;
        error?: string;
      } | null;

      if (!resp.ok) {
        throw new Error(data?.error || 'Error consultando Stripe.');
      }

      if (!data?.paid) {
        setStripeError(
          isPt
            ? 'Ainda não recebemos a confirmação do Stripe. Finalize o pagamento na aba aberta e clique novamente.'
            : 'Todavía no recibimos la confirmación de Stripe. Completa el pago en la pestaña abierta y vuelve a pulsar.'
        );
        return;
      }

      completeVerifiedStripeSubscription({
        businessId: business.id,
        billingCycle: stripeSession.cycle,
        language,
        amount: stripeSession.amount,
        currencyCode: stripeSession.currencyCode,
        stripeSessionId: stripeSession.sessionId,
        gatewayRef: data.gatewayRef || 'STR-SUB',
      });
      setStripeSession(null);
      onSuccessToast?.(
        isPt
          ? 'Assinatura confirmada pelo Stripe e ativada!'
          : '¡Suscripción confirmada por Stripe y activada!'
      );
    } catch (err) {
      setStripeError(err instanceof Error ? err.message : 'Error verificando pago.');
    } finally {
      setStripeChecking(false);
    }
  };

  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const dataUrl = await compressReceiptToDataUrl(file);
      setReceiptDataUrl(dataUrl);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : isPt
            ? 'Erro ao carregar a imagem.'
            : 'Error al cargar la imagen.'
      );
    }
  };

  const handleSubmitManualPayment = (method: SubscriptionPaymentMethod) => {
    submitSubscriptionPayment({
      businessId: business.id,
      billingCycle: selectedCycle,
      language,
      amount: pricing.periodTotal,
      currencyCode: isPt ? 'BRL' : 'USD',
      method,
      referenceNote: referenceNote.trim() || undefined,
      receiptImage: receiptDataUrl ?? undefined,
    });
    setReceiptDataUrl(null);
    setReferenceNote('');
    onSuccessToast?.(
      isPt
        ? 'Comprovante enviado! Avisamos o administrador para ativar seu plano.'
        : '¡Comprobante enviado! Avisamos al administrador para activar tu plan.'
    );
  };

  const salesDigits = salesWhatsapp.replace(/\D/g, '');
  const waReceiptHref = salesDigits
    ? `https://wa.me/${salesDigits}?text=${encodeURIComponent(
        isPt
          ? `Olá! Acabei de pagar minha assinatura do Turno para "${business.name}" (${pricing.plan.label['pt-BR']} — ${formatPlanMoney(pricing.periodTotal, 'pt-BR')}). Segue o comprovante.`
          : `Hola, acabo de pagar mi suscripción de Turno para "${business.name}" (${pricing.plan.label.es} — ${formatPlanMoney(pricing.periodTotal, 'es')}). Te comparto mi comprobante.`
      )}`
    : null;

  return (
    <div className="space-y-4">
      {/* Current Subscription Status Card */}
      <div className="glass-surface rounded-3xl p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)] flex items-center justify-center shrink-0">
              <Crown className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                {isPt ? 'Meu Plano e Assinatura' : 'Mi Plan y Suscripción'}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {business.subscriptionStatus === 'active'
                  ? isPt
                    ? `Plano ativo · Vigente até ${formatReadableDate(business.subscriptionPaidUntil, true)}`
                    : `Plan activo · Vigente hasta el ${formatReadableDate(business.subscriptionPaidUntil, false)}`
                  : trialDaysLeft !== null && trialDaysLeft > 0
                    ? isPt
                      ? `Período grátis de 14 dias · Restam ${trialDaysLeft} dia(s)`
                      : `Prueba gratis de 14 días · Quedan ${trialDaysLeft} día(s)`
                    : isPt
                      ? 'Período de teste encerrado · Escolha um plano para manter sua agenda ativa'
                      : 'Prueba gratuita finalizada · Elige un plan para mantener tu agenda activa'}
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-semibold shrink-0 ${
              business.subscriptionStatus === 'active'
                ? 'text-emerald-400'
                : trialDaysLeft !== null && trialDaysLeft <= 0
                  ? 'text-rose-400'
                  : 'text-[var(--niche-accent)]'
            }`}
          >
            {business.subscriptionStatus === 'active'
              ? isPt
                ? 'Ativo'
                : 'Activo'
              : trialDaysLeft !== null && trialDaysLeft <= 0
                ? isPt
                  ? 'Vencido'
                  : 'Vencido'
                : isPt
                  ? 'Em teste'
                  : 'En prueba'}
          </span>
        </div>

        {hasPendingReview && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/25 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-200">
            <Clock className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              {isPt
                ? 'Recebemos seu comprovante. Seu plano será liberado assim que o suporte confirmar.'
                : 'Recibimos tu comprobante. Tu plan se activará en cuanto soporte lo valide.'}
            </span>
          </div>
        )}
      </div>

      {/* Plan Cycle Selector */}
      <div className="glass-surface rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">
            {isPt ? '1. Escolha o período do seu plano' : '1. Elige el período de tu plan'}
          </h3>
          <span className="text-xs font-mono text-zinc-400 tabular-nums">
            {pricing.currencyCode}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {BILLING_PLANS.map((plan) => {
            const calc = calculatePlanPricing(plan.id, language, baseMonthly);
            const active = selectedCycle === plan.id;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => {
                  setSelectedCycle(plan.id);
                  setStripeSession(null);
                  setStripeError(null);
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1 ${
                  active
                    ? 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border)] text-white'
                    : 'bg-white/[0.02] border-white/10 text-zinc-300 hover:bg-white/[0.05]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold">{plan.label[language]}</span>
                  {plan.discountPercent > 0 && (
                    <span className="text-[11px] font-mono text-emerald-400 font-semibold">
                      -{plan.discountPercent}%
                    </span>
                  )}
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-white">
                  {formatPlanMoney(calc.periodTotal, language)}
                </div>
                <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                  {formatPlanMoney(calc.effectiveMonthly, language)}/{isPt ? 'mês' : 'mes'}
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between text-xs">
          <span className="text-zinc-400">{pricing.plan.billingNote[language]}</span>
          {pricing.totalSavings > 0 && (
            <span className="text-emerald-400 font-mono font-semibold tabular-nums shrink-0 ml-2">
              {isPt ? 'Economia:' : 'Ahorras:'} {formatPlanMoney(pricing.totalSavings, language)}
            </span>
          )}
        </div>
      </div>

      {/* Payment Method 1: Card (Stripe Checkout or Stripe Payment Link) */}
      {platformBilling.enableStripeCheckout && (stripeServerLive || stripeLinkForCycle) && (
        <div className="glass-surface rounded-3xl p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[var(--niche-accent)]" />
            <h3 className="text-sm font-semibold text-white">
              {isPt
                ? '2. Pagar com Cartão (Stripe)'
                : '2. Pagar con Tarjeta (Stripe)'}
            </h3>
          </div>

          {stripeLinkForCycle ? (
            <div className="space-y-2.5">
              <p className="text-xs text-zinc-400">
                {isPt
                  ? 'Clique abaixo para assinar com cartão diretamente no checkout oficial do Stripe.'
                  : 'Haz clic abajo para suscribirte con tarjeta en el checkout oficial de Stripe.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <a
                  href={stripeLinkForCycle}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>
                    {isPt
                      ? `Assinar ${pricing.plan.label['pt-BR']} (${formatPlanMoney(pricing.periodTotal, 'pt-BR')})`
                      : `Pagar ${pricing.plan.label.es} (${formatPlanMoney(pricing.periodTotal, 'es')})`}
                  </span>
                </a>
                <button
                  type="button"
                  onClick={() => handleSubmitManualPayment('stripe_link')}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-zinc-200 whitespace-nowrap cursor-pointer"
                >
                  {isPt ? 'Já paguei, avisar suporte' : 'Ya pagué, avisar soporte'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-zinc-400">
                {isPt
                  ? 'Ativação instantânea após a confirmação do pagamento no Stripe.'
                  : 'Activación automática e inmediata en cuanto se confirme el pago en Stripe.'}
              </p>

              {!stripeSession ? (
                <button
                  type="button"
                  disabled={stripeBusy}
                  onClick={() => void handleCreateStripeCheckout()}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {stripeBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CreditCard className="h-4 w-4" />
                  )}
                  <span>
                    {isPt
                      ? `Pagar ${formatPlanMoney(pricing.periodTotal, 'pt-BR')} com cartão`
                      : `Pagar ${formatPlanMoney(pricing.periodTotal, 'es')} con tarjeta`}
                  </span>
                </button>
              ) : (
                <div className="space-y-2.5 rounded-2xl bg-white/[0.03] border border-white/10 p-3.5">
                  <p className="text-xs text-zinc-200 font-medium">
                    {isPt
                      ? 'Checkout Stripe pronto. Abra o link para pagar e depois clique em verificar:'
                      : 'Checkout de Stripe listo. Abre el enlace para pagar y luego pulsa verificar:'}
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <a
                      href={stripeSession.checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{isPt ? 'Abrir Stripe Checkout' : 'Abrir Stripe Checkout'}</span>
                    </a>
                    <button
                      type="button"
                      disabled={stripeChecking}
                      onClick={() => void handleVerifyActiveStripeSession()}
                      className="min-h-[40px] px-3.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-xs font-semibold text-emerald-200 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {stripeChecking ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      <span>{isPt ? 'Já paguei, ativar' : 'Ya pagué, activar'}</span>
                    </button>
                  </div>
                </div>
              )}

              {stripeError && (
                <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                  {stripeError}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Payment Method 2: Direct Bank Transfer / Zelle (ES) or Pix (PT-BR) */}
      <div className="glass-surface rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          {isPt ? (
            <Building2 className="h-4 w-4 text-emerald-400" />
          ) : (
            <Landmark className="h-4 w-4 text-[var(--niche-accent)]" />
          )}
          <h3 className="text-sm font-semibold text-white">
            {isPt
              ? 'Pagar via Pix (sem taxa de cartão)'
              : 'Pagar por Transferencia / Zelle (sin comisión)'}
          </h3>
        </div>

        {directAccount.configured ? (
          <div className="rounded-2xl bg-black/30 border border-white/10 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">{isPt ? 'Banco' : 'Banco / App'}</span>
              <span className="text-white font-medium">{directAccount.bankName}</span>
            </div>
            {directAccount.holder && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">{isPt ? 'Titular' : 'Titular'}</span>
                <span className="text-white font-medium">{directAccount.holder}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.07]">
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-400">{directAccount.identifierLabel}</div>
                <div className="font-mono text-white text-xs truncate mt-0.5">
                  {directAccount.identifierValue}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy('direct-id', directAccount.identifierValue)}
                className="min-h-[34px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedKey === 'direct-id' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === 'direct-id' ? (isPt ? 'Copiado' : 'Copiado') : (isPt ? 'Copiar' : 'Copiar')}</span>
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.07]">
              <span className="text-zinc-400">{isPt ? 'Valor exato' : 'Monto exacto'}</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {formatPlanMoney(pricing.periodTotal, language)} {pricing.currencyCode}
              </span>
            </div>
            {directAccount.instructions && (
              <p className="text-[11px] text-zinc-400 pt-1">{directAccount.instructions}</p>
            )}
          </div>
        ) : (
          <p className="text-xs text-zinc-400">
            {isPt
              ? 'Solicite os dados de pagamento pelo WhatsApp de suporte ou aguarde a configuração da conta.'
              : 'Pide los datos bancarios por WhatsApp de soporte o paga cuando el administrador publique su cuenta.'}
          </p>
        )}

        {/* Receipt upload + submit */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <label className="flex-1 min-h-[40px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-dashed border-white/20 text-xs text-zinc-200 flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <Upload className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
              <span>
                {receiptDataUrl
                  ? isPt
                    ? 'Comprovante anexado (trocar foto)'
                    : 'Comprobante adjunto (cambiar foto)'
                  : isPt
                    ? 'Anexar foto do comprovante (opcional)'
                    : 'Subir foto del comprobante (opcional)'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handleReceiptFileChange(e)}
                className="sr-only"
              />
            </label>
          </div>

          {receiptDataUrl && (
            <div className="overflow-hidden rounded-xl border border-white/10 bg-black/40 p-2">
              <img
                src={receiptDataUrl}
                alt="Comprobante de suscripción"
                className="max-h-40 mx-auto object-contain rounded"
              />
            </div>
          )}

          {uploadError && <p className="text-xs text-rose-300">{uploadError}</p>}

          <input
            type="text"
            value={referenceNote}
            onChange={(e) => setReferenceNote(e.target.value)}
            maxLength={200}
            placeholder={
              isPt
                ? 'Número da referência ou nome de quem pagou (opcional)'
                : 'Número de referencia o nombre de quien pagó (opcional)'
            }
            className="w-full h-10 px-3.5 rounded-xl bg-black/30 border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent-border)]"
          />

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => handleSubmitManualPayment(directAccount.method)}
              className="flex-1 min-h-[42px] px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-xs font-semibold text-emerald-100 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              <span>
                {isPt ? 'Enviar comprovante de pagamento' : 'Enviar comprobante de pago'}
              </span>
            </button>

            {waReceiptHref && (
              <a
                href={waReceiptHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                <span>{isPt ? 'Avisar no WhatsApp' : 'Avisar por WhatsApp'}</span>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Payment History for this business */}
      {myPayments.length > 0 && (
        <div className="glass-surface rounded-3xl p-5 space-y-3">
          <h3 className="text-xs font-semibold text-zinc-400">
            {isPt ? 'Histórico de pagamentos da assinatura' : 'Historial de pagos de tu suscripción'}
          </h3>
          <div className="divide-y divide-white/[0.07]">
            {myPayments.slice(0, 8).map((pay) => (
              <div
                key={pay.id}
                className="py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="text-white font-medium font-mono tabular-nums">
                    {formatPlanMoney(pay.amount, pay.language)} {pay.currencyCode}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {formatReadableDate(pay.createdAt, isPt)} · {pay.billingCycle}
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    pay.status === 'approved'
                      ? 'text-emerald-400'
                      : pay.status === 'rejected'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                  }`}
                >
                  {pay.status === 'approved'
                    ? isPt
                      ? 'Aprovado'
                      : 'Aprobado'
                    : pay.status === 'rejected'
                      ? isPt
                        ? 'Recusado'
                        : 'Rechazado'
                      : isPt
                        ? 'Em revisão'
                        : 'En revisión'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

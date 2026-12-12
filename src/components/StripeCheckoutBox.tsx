import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { AppLanguage } from '../types';
import { formatCurrency } from '../utils/scheduling';
import {
  parseValidStripeConnectAccountId,
  parseValidStripePaymentLink,
} from '../utils/stripeValidation';

export type StripeCardMode = 'loading' | 'live_checkout' | 'payment_link' | 'demo';

interface StripeCheckoutBoxProps {
  amount: number;
  language: AppLanguage;
  businessName: string;
  businessSlug: string;
  description: string;
  customerName: string;
  holdId?: string;
  stripePaymentLink?: string;
  stripeConnectAccountId?: string;
  isHoldExpired: boolean;
  themeMode?: 'light' | 'dark';
  cardSimulatedLabel: string;
  gatewayTitle: string;
  gatewayDesc: string;
  gatewaySecurityBadge: string;
  gatewayError?: string | null;
  onModeChange: (mode: StripeCardMode) => void;
  onAutoApproved: (gatewayRef: string) => void;
}

export function StripeCheckoutBox({
  amount,
  language,
  businessName,
  businessSlug,
  description,
  customerName,
  holdId,
  stripePaymentLink,
  stripeConnectAccountId,
  isHoldExpired,
  themeMode = 'dark',
  cardSimulatedLabel,
  gatewayTitle,
  gatewayDesc,
  gatewaySecurityBadge,
  gatewayError,
  onModeChange,
  onAutoApproved,
}: StripeCheckoutBoxProps) {
  const isLight = themeMode === 'light';
  const isPt = language === 'pt-BR';
  const currency = isPt ? 'brl' : 'usd';
  const validOwnerLink = parseValidStripePaymentLink(stripePaymentLink);
  const validConnectId = parseValidStripeConnectAccountId(stripeConnectAccountId);

  const [mode, setMode] = useState<StripeCardMode>('loading');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [connectedRouted, setConnectedRouted] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [isApproved, setIsApproved] = useState(false);

  const approvedRef = useRef(false);
  const onAutoApprovedRef = useRef(onAutoApproved);
  const onModeChangeRef = useRef(onModeChange);
  onAutoApprovedRef.current = onAutoApproved;
  onModeChangeRef.current = onModeChange;

  useEffect(() => {
    approvedRef.current = false;
    setIsApproved(false);
    setSessionId(null);
    setCheckoutUrl(null);
    setConnectedRouted(false);
    setStatusError(null);

    if (isHoldExpired) {
      const fallback: StripeCardMode = validOwnerLink ? 'payment_link' : 'demo';
      setMode(fallback);
      onModeChangeRef.current(fallback);
      return;
    }

    let cancelled = false;
    setMode('loading');
    onModeChangeRef.current('loading');

    fetch('/api/payments/stripe/checkout-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount,
        currency,
        description,
        businessName,
        businessSlug,
        customerName,
        holdId,
        stripeConnectAccountId: validConnectId ?? undefined,
      }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as {
          liveMode?: boolean;
          sessionId?: string;
          checkoutUrl?: string;
          connectedAccountRouted?: boolean;
          error?: string;
        } | null;

        if (cancelled) return;

        if (res.ok && data?.liveMode && data.sessionId && data.checkoutUrl?.startsWith('https://')) {
          setSessionId(data.sessionId);
          setCheckoutUrl(data.checkoutUrl);
          setConnectedRouted(Boolean(data.connectedAccountRouted));
          setMode('live_checkout');
          onModeChangeRef.current('live_checkout');
          return;
        }

        if (!res.ok && data?.error && !validOwnerLink) {
          setStatusError(data.error);
        }

        const fallback: StripeCardMode = validOwnerLink ? 'payment_link' : 'demo';
        setMode(fallback);
        onModeChangeRef.current(fallback);
      })
      .catch(() => {
        if (cancelled) return;
        const fallback: StripeCardMode = validOwnerLink ? 'payment_link' : 'demo';
        setMode(fallback);
        onModeChangeRef.current(fallback);
      });

    return () => {
      cancelled = true;
    };
  }, [
    amount,
    currency,
    description,
    businessName,
    businessSlug,
    customerName,
    holdId,
    validOwnerLink,
    validConnectId,
    isHoldExpired,
  ]);

  const checkSessionStatus = useCallback(
    async (manual = false) => {
      if (!sessionId || approvedRef.current || isHoldExpired) return;
      if (manual) setIsCheckingStatus(true);
      try {
        const res = await fetch(`/api/payments/stripe/status/${encodeURIComponent(sessionId)}`);
        const data = (await res.json().catch(() => null)) as {
          paid?: boolean;
          gatewayRef?: string;
          error?: string;
        } | null;

        if (res.ok && data?.paid && data.gatewayRef && !approvedRef.current) {
          approvedRef.current = true;
          setIsApproved(true);
          onAutoApprovedRef.current(data.gatewayRef);
        } else if (manual && !res.ok && data?.error) {
          setStatusError(data.error);
        }
      } catch {
        if (manual) {
          setStatusError(
            isPt
              ? 'Não foi possível verificar o status agora. Tente novamente.'
              : 'No pudimos verificar el estado ahora. Intenta de nuevo.'
          );
        }
      } finally {
        if (manual) setIsCheckingStatus(false);
      }
    },
    [sessionId, isHoldExpired, isPt]
  );

  // Automatic authoritative polling while waiting for Stripe Checkout completion
  useEffect(() => {
    if (mode !== 'live_checkout' || !sessionId || isHoldExpired || isApproved) return;
    const interval = window.setInterval(() => {
      void checkSessionStatus(false);
    }, 3500);
    return () => window.clearInterval(interval);
  }, [mode, sessionId, isHoldExpired, isApproved, checkSessionStatus]);

  const formattedAmount = formatCurrency(amount, language);

  if (mode === 'loading') {
    return (
      <div className="niche-subcard niche-inner-radius p-5 flex items-center justify-center gap-2.5 text-xs text-[var(--niche-text-muted)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--niche-accent)] shrink-0" />
        <span>
          {isPt
            ? 'Preparando pagamento seguro com Stripe...'
            : 'Preparando pago seguro con Stripe...'}
        </span>
      </div>
    );
  }

  // MODE 1: REAL SERVER-SIDE STRIPE CHECKOUT SESSION (AUTO-CONFIRM VIA WEBHOOK/POLLING)
  if (mode === 'live_checkout' && checkoutUrl) {
    return (
      <div className="niche-subcard niche-inner-radius p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--niche-text)]">
              <Zap className="h-4 w-4 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
              <span>
                {isPt
                  ? 'Stripe Checkout · Confirmação Automática'
                  : 'Stripe Checkout · Confirmación Automática'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--niche-text-muted)] leading-relaxed">
              {connectedRouted
                ? isPt
                  ? 'Pague com cartão na página oficial do Stripe direto para este negócio. Sua reserva confirma sozinha em segundos.'
                  : 'Paga con tarjeta en la página oficial de Stripe directo a este negocio. Tu cita se confirma sola en segundos.'
                : isPt
                  ? 'Finalize o pagamento na página oficial do Stripe. Assim que aprovado, sua vaga é confirmada automaticamente.'
                  : 'Completa tu pago en la página oficial de Stripe. Al aprobarse, tu horario se confirma automáticamente.'}
            </p>
          </div>
        </div>

        {isApproved ? (
          <div
            className={`niche-inner-radius border px-3.5 py-3 flex items-center gap-2.5 text-xs font-semibold ${
              isLight
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-emerald-500/12 border-emerald-400/30 text-emerald-200'
            }`}
          >
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-300'}`}
            />
            <span>
              {isPt ? 'Pagamento Stripe aprovado! Confirmando reserva...' : '¡Pago Stripe aprobado! Confirmando cita...'}
            </span>
          </div>
        ) : (
          <>
            <a
              href={checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[50px] px-4 niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-[0_8px_22px_-8px_var(--niche-accent-shadow)]"
            >
              <CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isPt
                  ? `Pagar ${formattedAmount} no Stripe`
                  : `Pagar ${formattedAmount} en Stripe`}
              </span>
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            </a>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--niche-text-muted)]">
                <Lock className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
                <span>
                  {isPt ? 'Verificação automática ativa' : 'Verificación automática activa'}
                </span>
              </span>
              <button
                type="button"
                disabled={isCheckingStatus}
                onClick={() => void checkSessionStatus(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--niche-accent)] hover:underline disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isCheckingStatus ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isPt ? 'Já paguei · verificar' : 'Ya pagué · verificar'}</span>
              </button>
            </div>
          </>
        )}

        {statusError && (
          <div
            className={`niche-inner-radius border px-3 py-2 text-xs ${
              isLight
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-500/12 border-rose-400/30 text-rose-200'
            }`}
          >
            {statusError}
          </div>
        )}
      </div>
    );
  }

  // MODE 2: OWNER'S OWN PUBLIC STRIPE PAYMENT LINK (https://buy.stripe.com/...) + AI RECEIPT VERIFICATION
  if (mode === 'payment_link' && validOwnerLink) {
    return (
      <div className="niche-subcard niche-inner-radius p-4 space-y-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--niche-text)]">
            <CreditCard className="h-4 w-4 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
            <span>
              {isPt
                ? '1. Pague com cartão no Stripe do negócio'
                : '1. Paga con tarjeta en el Stripe del negocio'}
            </span>
          </div>
          <p className="text-[11px] text-[var(--niche-text-muted)] leading-relaxed">
            {isPt
              ? `Abra o link oficial do Stripe para pagar o sinal de ${formattedAmount}. Depois, envie o print do comprovante abaixo para confirmar automaticamente.`
              : `Abre el enlace oficial de Stripe para pagar el anticipo de ${formattedAmount}. Al finalizar, sube la captura del comprobante aquí abajo para confirmar tu cita.`}
          </p>
        </div>

        <a
          href={validOwnerLink}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[48px] px-4 niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          <CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {isPt
              ? `Abrir Stripe · ${formattedAmount}`
              : `Pagar ${formattedAmount} en Stripe`}
          </span>
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>

        <div
          className={`flex items-center gap-1.5 text-[11px] ${
            isLight ? 'text-emerald-700' : 'text-emerald-300/90'
          }`}
        >
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {isPt
              ? 'Link verificado em buy.stripe.com · Pagamento direto ao negócio'
              : 'Enlace verificado en buy.stripe.com · Pago directo al negocio'}
          </span>
        </div>
      </div>
    );
  }

  // MODE 3: PREVIEW / DEMO CARD MODE (when neither server STRIPE_SECRET_KEY nor owner Payment Link is set)
  return (
    <div className="niche-subcard niche-inner-radius p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--niche-text)]">
            <CreditCard className="h-4 w-4 text-[var(--niche-accent)]" />
            <span>{gatewayTitle}</span>
          </div>
          <p className="text-[11px] text-[var(--niche-text-muted)] leading-relaxed">
            {gatewayDesc}
          </p>
        </div>
      </div>
      <div className="niche-inner-radius bg-[var(--niche-surface)] border border-[var(--niche-border)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[var(--niche-text)]">
        <span className="inline-flex items-center gap-2">
          <ShieldCheck
            className={`h-4 w-4 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-300'}`}
          />
          <span>{cardSimulatedLabel}</span>
        </span>
        <span className="font-mono text-[11px] text-[var(--niche-text-muted)]">12/28</span>
      </div>
      <div
        className={`flex items-center gap-1.5 text-[11px] ${
          isLight ? 'text-emerald-700' : 'text-emerald-300/90'
        }`}
      >
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{gatewaySecurityBadge}</span>
      </div>
      {(gatewayError || statusError) && (
        <div
          className={`niche-inner-radius border px-3 py-2 text-xs ${
            isLight
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-500/12 border-rose-400/30 text-rose-200'
          }`}
        >
          {gatewayError || statusError}
        </div>
      )}
    </div>
  );
}

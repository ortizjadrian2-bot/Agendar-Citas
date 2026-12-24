import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Eye,
  Landmark,
  MessageCircle,
  Save,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  BASE_MONTHLY_PRICE,
  BILLING_PLANS,
  calculatePlanPricing,
  formatPlanMoney,
  getTrialDaysRemaining,
} from '../config/pricing';
import { useApp } from '../context/AppContext';
import type { BillingCycleId, SubscriptionPaymentMethod } from '../types';
import { parseValidStripePaymentLink } from '../utils/stripeValidation';

interface PlatformBillingConsoleProps {
  showToast: (msg: string) => void;
}

const METHOD_LABELS: Record<SubscriptionPaymentMethod, string> = {
  stripe_checkout: 'Tarjeta (Stripe automático)',
  stripe_link: 'Enlace Stripe',
  bank_transfer: 'Transferencia / Zelle',
  pix: 'Pix Brasil',
};

const CYCLE_LABELS: Record<BillingCycleId, string> = {
  monthly: '1 Mes',
  quarterly: '3 Meses (-15%)',
  semiannual: '6 Meses (-25%)',
  annual: '1 Año (-35%)',
};

function sanitizeWhatsAppDigits(phone?: string): string {
  return (phone ?? '').replace(/\D/g, '');
}

function formatDateShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PlatformBillingConsole({ showToast }: PlatformBillingConsoleProps) {
  const {
    businesses,
    platformBilling,
    updatePlatformBilling,
    subscriptionPayments,
    approveSubscriptionPayment,
    rejectSubscriptionPayment,
  } = useApp();

  const [stripeServerLive, setStripeServerLive] = useState<boolean | null>(null);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);
  const [paymentFilter, setPaymentFilter] = useState<'pending' | 'all'>('pending');
  const [stripeLinksTab, setStripeLinksTab] = useState<'es' | 'pt-BR'>('es');
  const [linkWarning, setLinkWarning] = useState<string | null>(null);

  // Local form drafts synced with platformBilling
  const [monthlyPriceUsd, setMonthlyPriceUsd] = useState(String(platformBilling.monthlyPriceUsd));
  const [monthlyPriceBrl, setMonthlyPriceBrl] = useState(String(platformBilling.monthlyPriceBrl));
  const [enableStripeCheckout, setEnableStripeCheckout] = useState(
    platformBilling.enableStripeCheckout
  );
  const [stripeLinksEs, setStripeLinksEs] = useState<Partial<Record<BillingCycleId, string>>>(
    platformBilling.stripeLinksEs ?? {}
  );
  const [stripeLinksPt, setStripeLinksPt] = useState<Partial<Record<BillingCycleId, string>>>(
    platformBilling.stripeLinksPt ?? {}
  );
  const [bankEs, setBankEs] = useState(platformBilling.bankEs);
  const [pixPt, setPixPt] = useState(platformBilling.pixPt);

  useEffect(() => {
    setMonthlyPriceUsd(String(platformBilling.monthlyPriceUsd));
    setMonthlyPriceBrl(String(platformBilling.monthlyPriceBrl));
    setEnableStripeCheckout(platformBilling.enableStripeCheckout);
    setStripeLinksEs(platformBilling.stripeLinksEs ?? {});
    setStripeLinksPt(platformBilling.stripeLinksPt ?? {});
    setBankEs(platformBilling.bankEs);
    setPixPt(platformBilling.pixPt);
  }, [platformBilling]);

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

  const stats = useMemo(() => {
    const nowMs = Date.now();
    let activePaid = 0;
    let activeTrial = 0;
    let expiredOrDue = 0;
    for (const biz of businesses) {
      if (biz.subscriptionStatus === 'active') {
        activePaid += 1;
      } else {
        const days = getTrialDaysRemaining(biz.trialEndsAt, nowMs);
        if (days !== null && days <= 0) {
          expiredOrDue += 1;
        } else {
          activeTrial += 1;
        }
      }
    }
    const pendingApprovals = subscriptionPayments.filter((p) => p.status === 'pending_review').length;
    return { activePaid, activeTrial, expiredOrDue, pendingApprovals };
  }, [businesses, subscriptionPayments]);

  const visiblePayments = useMemo(() => {
    if (paymentFilter === 'pending') {
      return subscriptionPayments.filter((p) => p.status === 'pending_review');
    }
    return subscriptionPayments;
  }, [subscriptionPayments, paymentFilter]);

  const parsedUsd = Math.max(1, Number(monthlyPriceUsd) || BASE_MONTHLY_PRICE.es.amount);
  const parsedBrl = Math.max(1, Number(monthlyPriceBrl) || BASE_MONTHLY_PRICE['pt-BR'].amount);

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setLinkWarning(null);

    // Validate any non-empty Stripe Payment Link before saving
    const checkMap = (map: Partial<Record<BillingCycleId, string>>): string | null => {
      for (const cycle of ['monthly', 'quarterly', 'semiannual', 'annual'] as const) {
        const val = map[cycle]?.trim();
        if (val && !parseValidStripePaymentLink(val)) {
          return `El enlace de Stripe para "${CYCLE_LABELS[cycle]}" debe empezar con https://buy.stripe.com/`;
        }
      }
      return null;
    };

    const errEs = checkMap(stripeLinksEs);
    if (errEs) {
      setStripeLinksTab('es');
      setLinkWarning(errEs);
      return;
    }
    const errPt = checkMap(stripeLinksPt);
    if (errPt) {
      setStripeLinksTab('pt-BR');
      setLinkWarning(errPt);
      return;
    }

    updatePlatformBilling({
      monthlyPriceUsd: parsedUsd,
      monthlyPriceBrl: parsedBrl,
      enableStripeCheckout,
      stripeLinksEs,
      stripeLinksPt,
      bankEs,
      pixPt,
    });
    showToast('Tus cuentas y tarifas de cobro SaaS se guardaron correctamente.');
  };

  return (
    <section className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#11141D] border border-white/10 p-4 space-y-1">
          <p className="text-xs text-slate-400">Membresías activas</p>
          <p className="text-2xl font-semibold text-emerald-400 font-mono tabular-nums">
            {stats.activePaid}
          </p>
        </div>
        <div className="rounded-xl bg-[#11141D] border border-white/10 p-4 space-y-1">
          <p className="text-xs text-slate-400">En prueba de 7 días</p>
          <p className="text-2xl font-semibold text-white font-mono tabular-nums">
            {stats.activeTrial}
          </p>
        </div>
        <div className="rounded-xl bg-[#11141D] border border-white/10 p-4 space-y-1">
          <p className="text-xs text-slate-400">Prueba vencida</p>
          <p className="text-2xl font-semibold text-red-400 font-mono tabular-nums">
            {stats.expiredOrDue}
          </p>
        </div>
        <div className="rounded-xl bg-[#11141D] border border-white/10 p-4 space-y-1">
          <p className="text-xs text-slate-400">Pagos por aprobar</p>
          <p
            className={`text-2xl font-semibold font-mono tabular-nums ${
              stats.pendingApprovals > 0 ? 'text-amber-400' : 'text-slate-300'
            }`}
          >
            {stats.pendingApprovals}
          </p>
        </div>
      </div>

      {/* Block A: Incoming Membership Payments & Approvals */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Pagos de membresía recibidos de dueños de negocio
            </h2>
            <p className="text-xs text-slate-400">
              Cuando un negocio paga por transferencia, Pix o enlace Stripe, aparece aquí para activar su plan en 1 clic.
            </p>
          </div>
          <div className="flex items-center rounded-lg bg-[#11141D] border border-white/10 p-0.5 text-xs self-start">
            <button
              type="button"
              onClick={() => setPaymentFilter('pending')}
              className={`h-8 px-3 rounded-md whitespace-nowrap cursor-pointer ${
                paymentFilter === 'pending'
                  ? 'bg-white/15 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Pendientes ({stats.pendingApprovals})
            </button>
            <button
              type="button"
              onClick={() => setPaymentFilter('all')}
              className={`h-8 px-3 rounded-md whitespace-nowrap cursor-pointer ${
                paymentFilter === 'all'
                  ? 'bg-white/15 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Todos ({subscriptionPayments.length})
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-[#11141D] border border-white/10 divide-y divide-white/10 overflow-hidden">
          {visiblePayments.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              {paymentFilter === 'pending'
                ? 'No hay comprobantes de membresía pendientes de aprobar.'
                : 'Aún no se han registrado pagos de membresía de negocios.'}
            </div>
          ) : (
            visiblePayments.map((pay) => {
              const showImg = expandedReceiptId === pay.id;
              const biz = businesses.find((b) => b.id === pay.businessId);
              const digits = sanitizeWhatsAppDigits(pay.businessWhatsapp ?? biz?.whatsapp);
              const waConfirmText =
                pay.language === 'pt-BR'
                  ? `Olá ${pay.businessName}! Confirmamos o pagamento do seu plano (${CYCLE_LABELS[pay.billingCycle]}). Sua assinatura do Turno já está ativa até ${formatDateShort(biz?.subscriptionPaidUntil)}.`
                  : `Hola ${pay.businessName}, confirmamos tu pago del plan ${CYCLE_LABELS[pay.billingCycle]}. Tu suscripción en Turno ya está activa hasta el ${formatDateShort(biz?.subscriptionPaidUntil)}.`;

              return (
                <div key={pay.id} className="p-4 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-white">{pay.businessName}</span>
                        <span className="text-slate-600">·</span>
                        <span className="text-xs font-mono text-[#E5B96F] tabular-nums">
                          {formatPlanMoney(pay.amount, pay.language)} {pay.currencyCode}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-xs text-slate-300">
                          {CYCLE_LABELS[pay.billingCycle]}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span
                          className={`text-xs font-medium ${
                            pay.status === 'approved'
                              ? 'text-emerald-400'
                              : pay.status === 'rejected'
                                ? 'text-red-400'
                                : 'text-amber-400'
                          }`}
                        >
                          {pay.status === 'approved'
                            ? 'Aprobado'
                            : pay.status === 'rejected'
                              ? 'Rechazado'
                              : 'Pendiente de revisión'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span>{METHOD_LABELS[pay.method]}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          {formatDateTimeShort(pay.createdAt)}
                        </span>
                        {pay.gatewayRef && (
                          <>
                            <span>·</span>
                            <span className="font-mono text-slate-300">Ref: {pay.gatewayRef}</span>
                          </>
                        )}
                        {pay.referenceNote && (
                          <>
                            <span>·</span>
                            <span className="text-slate-300">{pay.referenceNote}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {pay.receiptImage && (
                        <button
                          type="button"
                          onClick={() => setExpandedReceiptId(showImg ? null : pay.id)}
                          className="h-8 px-2.5 rounded-md border border-white/15 bg-white/[0.04] hover:bg-white/10 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {showImg ? 'Ocultar comprobante' : 'Ver comprobante'}
                        </button>
                      )}

                      {pay.status === 'pending_review' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              approveSubscriptionPayment(pay.id);
                              showToast(
                                `Membresía de ${pay.businessName} activada (${CYCLE_LABELS[pay.billingCycle]}).`
                              );
                            }}
                            className="h-8 px-3 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Aprobar y activar plan
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              rejectSubscriptionPayment(pay.id);
                              showToast(`Pago de ${pay.businessName} rechazado.`);
                            }}
                            className="h-8 px-3 rounded-md bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Rechazar
                          </button>
                        </>
                      )}

                      {pay.status === 'approved' && digits && (
                        <a
                          href={`https://wa.me/${digits}?text=${encodeURIComponent(waConfirmText)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-3 rounded-md bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                          Confirmar por WhatsApp
                        </a>
                      )}
                    </div>
                  </div>

                  {showImg && pay.receiptImage && (
                    <div className="pt-2 border-t border-white/10">
                      <img
                        src={pay.receiptImage}
                        alt={`Comprobante de suscripción de ${pay.businessName}`}
                        className="max-h-72 rounded-lg border border-white/10 object-contain bg-black/40"
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Block B: Your Platform Billing Accounts & Pricing Form */}
      <form onSubmit={handleSaveConfig} className="space-y-5">
        <div className="rounded-xl bg-[#11141D] border border-white/10 p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Tus tarifas de suscripción (lo que te paga cada negocio)
              </h2>
              <p className="text-xs text-slate-400">
                Los descuentos de 3, 6 y 12 meses (-15%, -25%, -35%) se calculan solos sobre tu tarifa mensual base.
              </p>
            </div>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#E5B96F] hover:bg-[#efc884] text-[#090A0F] font-semibold text-xs flex items-center gap-1.5 self-start cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Guardar mi configuración de cobros
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* USD Base */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                Precio mensual base — Negocios en Español (USD)
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-slate-400">$</span>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  step="0.01"
                  value={monthlyPriceUsd}
                  onChange={(e) => setMonthlyPriceUsd(e.target.value)}
                  className="w-32 h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#E5B96F]"
                />
                <span className="text-xs text-slate-400">USD / mes</span>
              </div>
              <div className="text-[11px] font-mono text-slate-400 tabular-nums flex flex-wrap gap-x-3 gap-y-1 pt-1">
                {BILLING_PLANS.map((p) => {
                  const calc = calculatePlanPricing(p.id, 'es', parsedUsd);
                  return (
                    <span key={p.id}>
                      {p.label.es}: <strong className="text-slate-200">{formatPlanMoney(calc.periodTotal, 'es')}</strong>
                    </span>
                  );
                })}
              </div>
            </div>

            {/* BRL Base */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                Precio mensual base — Negocios en Brasil (BRL)
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-slate-400">R$</span>
                <input
                  type="number"
                  min={1}
                  max={50000}
                  step="0.1"
                  value={monthlyPriceBrl}
                  onChange={(e) => setMonthlyPriceBrl(e.target.value)}
                  className="w-32 h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-[#E5B96F]"
                />
                <span className="text-xs text-slate-400">BRL / mês</span>
              </div>
              <div className="text-[11px] font-mono text-slate-400 tabular-nums flex flex-wrap gap-x-3 gap-y-1 pt-1">
                {BILLING_PLANS.map((p) => {
                  const calc = calculatePlanPricing(p.id, 'pt-BR', parsedBrl);
                  return (
                    <span key={p.id}>
                      {p.label['pt-BR']}: <strong className="text-slate-200">{formatPlanMoney(calc.periodTotal, 'pt-BR')}</strong>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Option 1: Automatic Card Billing via Stripe */}
        <div className="rounded-xl bg-[#11141D] border border-white/10 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#E5B96F]" />
                <h3 className="text-sm font-semibold text-white">
                  1. Cobro con Tarjeta (Stripe directo a TU cuenta)
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                {stripeServerLive
                  ? 'Tu llave STRIPE_SECRET_KEY está activa en el servidor: los dueños pueden pagar con tarjeta y su plan se activa solo al instante.'
                  : 'Puedes cobrar con tarjeta pegando abajo tus Stripe Payment Links (buy.stripe.com) para suscripción recurrente, o conectar STRIPE_SECRET_KEY en los secretos del servidor para activación automática.'}
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={enableStripeCheckout}
                onChange={(e) => setEnableStripeCheckout(e.target.checked)}
                className="accent-[#E5B96F] w-4 h-4"
              />
              <span>Mostrar pago con tarjeta</span>
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-white/10">
            <span className="text-xs text-slate-300 font-medium">
              Tus Stripe Payment Links opcionales por plan (suscripción recurrente en Stripe)
            </span>
            <div className="flex items-center rounded-lg bg-[#0B0D14] border border-white/10 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setStripeLinksTab('es')}
                className={`h-7 px-2.5 rounded-md cursor-pointer ${
                  stripeLinksTab === 'es' ? 'bg-white/15 text-white font-medium' : 'text-slate-400'
                }`}
              >
                Español (USD)
              </button>
              <button
                type="button"
                onClick={() => setStripeLinksTab('pt-BR')}
                className={`h-7 px-2.5 rounded-md cursor-pointer ${
                  stripeLinksTab === 'pt-BR' ? 'bg-white/15 text-white font-medium' : 'text-slate-400'
                }`}
              >
                Brasil (BRL)
              </button>
            </div>
          </div>

          {linkWarning && (
            <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {linkWarning}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BILLING_PLANS.map((plan) => {
              const currentMap = stripeLinksTab === 'es' ? stripeLinksEs : stripeLinksPt;
              const value = currentMap[plan.id] ?? '';
              const setMap = stripeLinksTab === 'es' ? setStripeLinksEs : setStripeLinksPt;
              const calc = calculatePlanPricing(
                plan.id,
                stripeLinksTab,
                stripeLinksTab === 'es' ? parsedUsd : parsedBrl
              );
              const isValid = value.trim() === '' || Boolean(parseValidStripePaymentLink(value));
              return (
                <div key={plan.id} className="space-y-1">
                  <label className="text-xs text-slate-400 flex items-center justify-between">
                    <span>
                      {CYCLE_LABELS[plan.id]} · {formatPlanMoney(calc.periodTotal, stripeLinksTab)}
                    </span>
                    {value.trim() && isValid && (
                      <span className="text-emerald-400 inline-flex items-center gap-1">
                        <Check className="w-3 h-3" /> Válido
                      </span>
                    )}
                  </label>
                  <input
                    type="url"
                    value={value}
                    onChange={(e) =>
                      setMap((prev) => ({
                        ...prev,
                        [plan.id]: e.target.value,
                      }))
                    }
                    placeholder="https://buy.stripe.com/..."
                    className={`w-full h-9 px-3 rounded-lg bg-[#0B0D14] border text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none ${
                      isValid
                        ? 'border-white/15 focus:border-[#E5B96F]'
                        : 'border-red-500/50 focus:border-red-400'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Option 2: Direct Zero-Commission Transfer (ES) + Pix (PT-BR) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Spanish Bank / Zelle */}
          <div className="rounded-xl bg-[#11141D] border border-white/10 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#E5B96F]" />
              <h3 className="text-sm font-semibold text-white">
                2. Tu cuenta para negocios en Español (0% comisión)
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              Zelle, transferencia bancaria, CLABE, IBAN o cuenta USD donde recibes pagos de clientes hispanos.
            </p>
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label className="text-xs text-slate-400">Banco o app (ej: Zelle / Mercury / BBVA)</label>
                <input
                  type="text"
                  value={bankEs.bankName}
                  onChange={(e) => setBankEs((prev) => ({ ...prev, bankName: e.target.value }))}
                  placeholder="Ej: Zelle / Bank of America"
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-[#E5B96F]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-400">Titular de la cuenta</label>
                <input
                  type="text"
                  value={bankEs.accountHolder}
                  onChange={(e) =>
                    setBankEs((prev) => ({ ...prev, accountHolder: e.target.value }))
                  }
                  placeholder="Tu nombre o nombre de tu empresa"
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-[#E5B96F]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-400">
                  Correo Zelle, cuenta, CLABE o alias
                </label>
                <input
                  type="text"
                  value={bankEs.accountIdentifier}
                  onChange={(e) =>
                    setBankEs((prev) => ({ ...prev, accountIdentifier: e.target.value }))
                  }
                  placeholder="Ej: pagos@tunegocio.com o 01218000..."
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-[#E5B96F]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-400">Nota para el dueño</label>
                <input
                  type="text"
                  value={bankEs.instructions}
                  onChange={(e) =>
                    setBankEs((prev) => ({ ...prev, instructions: e.target.value }))
                  }
                  placeholder="Ej: Pon el nombre de tu negocio en el concepto."
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-[#E5B96F]"
                />
              </div>
            </div>
          </div>

          {/* Brazilian Pix */}
          <div className="rounded-xl bg-[#11141D] border border-white/10 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">
                3. Tu cuenta Pix para negocios en Brasil (0% comisión)
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              Si atiendes negocios en Brasil, los dueños ven esta Chave Pix en su panel para pagarte su mensualidad al instante.
            </p>
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label className="text-xs text-slate-400">Banco / Instituição</label>
                <input
                  type="text"
                  value={pixPt.bankName}
                  onChange={(e) => setPixPt((prev) => ({ ...prev, bankName: e.target.value }))}
                  placeholder="Ej: Nubank / Inter / Wise BRL"
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-[#E5B96F]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-400">Nome do titular</label>
                <input
                  type="text"
                  value={pixPt.accountHolder}
                  onChange={(e) => setPixPt((prev) => ({ ...prev, accountHolder: e.target.value }))}
                  placeholder="Seu nome ou CNPJ"
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-[#E5B96F]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-400">Chave Pix (CPF, CNPJ, E-mail, Telefone ou Aleatória)</label>
                <input
                  type="text"
                  value={pixPt.pixKey}
                  onChange={(e) => setPixPt((prev) => ({ ...prev, pixKey: e.target.value }))}
                  placeholder="Ej: financeiro@turno.app"
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-[#E5B96F]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-400">Instrução para o dono</label>
                <input
                  type="text"
                  value={pixPt.instructions}
                  onChange={(e) => setPixPt((prev) => ({ ...prev, instructions: e.target.value }))}
                  placeholder="Ej: Envie o comprovante para liberar seu plano na hora."
                  className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-white/15 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-[#E5B96F]"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#11141D] border border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Tus llaves secretas de Stripe nunca se muestran aquí; lo que guardes arriba se publica al instante en el apartado “Mi Plan” de cada negocio.
            </span>
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-[#E5B96F] hover:bg-[#efc884] text-[#090A0F] font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            Guardar cambios
          </button>
        </div>
      </form>
    </section>
  );
}

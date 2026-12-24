import { useEffect, useState } from 'react';
import { Check, CreditCard, ExternalLink, Landmark, QrCode, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAYMENT_VERIFICATION_META } from '../i18n/translations';
import { PaymentBankDetails, PaymentVerificationMode } from '../types';
import { detectPixKeyTypeLabel } from '../utils/pixBrCode';
import { isBrazilBusiness } from '../utils/scheduling';
import {
  parseValidStripeConnectAccountId,
  parseValidStripePaymentLink,
} from '../utils/stripeValidation';

const VERIFICATION_MODES: PaymentVerificationMode[] = ['hybrid', 'ai_receipt', 'gateway_auto'];

interface HybridPaymentConfigCardProps {
  verificationMode: PaymentVerificationMode;
  aiAutoApprove: boolean;
  bankDetails: PaymentBankDetails;
  accentVariant?: 'gold' | 'niche';
  onModeChange: (mode: PaymentVerificationMode) => void;
  onAiAutoApproveChange: (enabled: boolean) => void;
  onBankDetailsChange: (next: PaymentBankDetails) => void;
  onSaveAccounts?: () => void;
}

export function HybridPaymentConfigCard({
  verificationMode,
  aiAutoApprove,
  bankDetails,
  accentVariant = 'niche',
  onModeChange,
  onAiAutoApproveChange,
  onBankDetailsChange,
  onSaveAccounts,
}: HybridPaymentConfigCardProps) {
  const { language, t, business } = useApp();
  const pv = t.admin.paymentVerify;
  const isPt = language === 'pt-BR';
  const showBrazilPix = isPt || isBrazilBusiness(business);
  const usesReceipts = verificationMode === 'hybrid' || verificationMode === 'ai_receipt';
  const usesCardGateway = verificationMode === 'hybrid' || verificationMode === 'gateway_auto';
  const detectedPixType =
    showBrazilPix ? detectPixKeyTypeLabel(bankDetails.accountIdentifier) : null;

  const [stripeServerLive, setStripeServerLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/payments/stripe/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { liveMode?: boolean } | null) => {
        if (!cancelled && data?.liveMode) {
          setStripeServerLive(true);
        }
      })
      .catch(() => {
        // Ignore network errors
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const rawStripeLink = bankDetails.stripePaymentLink ?? '';
  const validStripeLink = parseValidStripePaymentLink(rawStripeLink);
  const rawConnectId = bankDetails.stripeConnectAccountId ?? '';
  const validConnectId = parseValidStripeConnectAccountId(rawConnectId);

  const activeCardClass =
    accentVariant === 'gold'
      ? 'bg-[#E5B96F]/[0.10] border-[#E5B96F]/55'
      : 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border)]';
  const activeRadioClass =
    accentVariant === 'gold'
      ? 'border-[#E5B96F] bg-[#E5B96F] text-[#090A0F]'
      : 'border-[var(--niche-accent)] bg-[var(--niche-accent)] text-[var(--niche-accent-fg)]';
  const activeTagClass =
    accentVariant === 'gold' ? 'text-[#E5B96F]' : 'text-[var(--niche-accent)]';
  const activeSwitchBg =
    accentVariant === 'gold' ? 'bg-[#E5B96F]' : 'bg-[var(--niche-accent)]';
  const activeSwitchKnob =
    accentVariant === 'gold' ? 'bg-[#090A0F]' : 'bg-[var(--niche-accent-fg)]';
  const focusBorder =
    accentVariant === 'gold' ? 'focus:border-[#E5B96F]' : 'focus:border-[var(--niche-accent)]';

  const getModeIcon = (mode: PaymentVerificationMode) => {
    if (mode === 'hybrid') return <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />;
    if (mode === 'ai_receipt') return <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />;
    return <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />;
  };

  return (
    <div className="space-y-4">
      {/* Verification Mode Selector */}
      <div className="space-y-2.5">
        <div>
          <h3 className="text-sm font-semibold text-white">{pv.modeTitle}</h3>
          <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">{pv.modeHint}</p>
        </div>

        <div className="space-y-2">
          {VERIFICATION_MODES.map((mode) => {
            const active = verificationMode === mode;
            const meta = PAYMENT_VERIFICATION_META[language][mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onModeChange(mode)}
                className={`w-full text-left rounded-2xl p-3.5 transition-all border ${
                  active
                    ? activeCardClass
                    : 'bg-black/25 border-white/[0.08] hover:bg-white/[0.05]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className={`mt-0.5 ${active ? activeTagClass : 'text-zinc-400'}`}>
                      {getModeIcon(mode)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-white">
                          {meta.title}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${activeTagClass}`}
                        >
                          · {meta.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-400 leading-relaxed">{meta.desc}</p>
                    </div>
                  </div>
                  <span
                    className={`mt-0.5 h-5 w-5 rounded-full border flex items-center justify-center shrink-0 ${
                      active ? activeRadioClass : 'border-white/25'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* AI Auto-Approve Toggle + Bank Transfer Details */}
      {usesReceipts && (
        <div className="space-y-4 pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            role="switch"
            aria-checked={aiAutoApprove}
            onClick={() => onAiAutoApproveChange(!aiAutoApprove)}
            className="w-full rounded-2xl bg-black/30 border border-white/[0.08] p-3.5 flex items-start justify-between gap-3 text-left hover:bg-black/40 transition-colors"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Sparkles className={`h-4 w-4 shrink-0 mt-0.5 ${activeTagClass}`} aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-white">
                  {pv.aiAutoApproveTitle}
                </div>
                <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                  {aiAutoApprove ? pv.aiAutoApproveDesc : pv.aiManualOnlyDesc}
                </p>
              </div>
            </div>
            <span
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors mt-0.5 ${
                aiAutoApprove ? activeSwitchBg : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  aiAutoApprove ? `translate-x-6 ${activeSwitchKnob}` : 'translate-x-1 bg-zinc-300'
                }`}
              />
            </span>
          </button>

          {/* Bank / Transfer Destination Details */}
          <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white">
              <Landmark className={`h-4 w-4 shrink-0 ${activeTagClass}`} aria-hidden="true" />
              <span>{pv.bankDetailsTitle}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  {pv.bankNameLabel}
                </label>
                <input
                  type="text"
                  value={bankDetails.bankName}
                  onChange={(e) =>
                    onBankDetailsChange({ ...bankDetails, bankName: e.target.value })
                  }
                  placeholder={pv.bankNamePlaceholder}
                  className={`w-full min-h-[44px] rounded-xl bg-black/45 border border-white/12 px-3 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none ${focusBorder}`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  {pv.accountHolderLabel}
                </label>
                <input
                  type="text"
                  value={bankDetails.accountHolder}
                  onChange={(e) =>
                    onBankDetailsChange({ ...bankDetails, accountHolder: e.target.value })
                  }
                  placeholder={pv.accountHolderPlaceholder}
                  className={`w-full min-h-[44px] rounded-xl bg-black/45 border border-white/12 px-3 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none ${focusBorder}`}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {pv.accountIdLabel}
              </label>
              <input
                type="text"
                value={bankDetails.accountIdentifier}
                onChange={(e) =>
                  onBankDetailsChange({ ...bankDetails, accountIdentifier: e.target.value })
                }
                placeholder={pv.accountIdPlaceholder}
                className={`w-full min-h-[44px] rounded-xl bg-black/45 border border-white/12 px-3 font-mono text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none ${focusBorder}`}
              />
              {showBrazilPix && (
                <div className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed">
                  <QrCode
                    className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                      detectedPixType ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className={detectedPixType ? 'text-emerald-300/90' : 'text-zinc-400'}>
                    {detectedPixType
                      ? isPt
                        ? `${detectedPixType} detectada — QR Code Pix (Banco Central) com valor exato e validação antifraude de ID E2E ativados.`
                        : `${detectedPixType} detectada — Código QR Pix (Banco Central) con monto exacto y validación antifraude de ID E2E activados.`
                      : isPt
                        ? 'Informe CPF, CNPJ, e-mail, celular (+55) ou chave aleatória para gerar o QR Code Pix automático.'
                        : 'Ingresa CPF, CNPJ, correo, celular (+55) o clave aleatoria para generar el código QR Pix automático.'}
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {pv.instructionsLabel}
              </label>
              <input
                type="text"
                value={bankDetails.instructions ?? ''}
                onChange={(e) =>
                  onBankDetailsChange({ ...bankDetails, instructions: e.target.value })
                }
                placeholder={pv.instructionsPlaceholder}
                className={`w-full min-h-[42px] rounded-xl bg-black/45 border border-white/12 px-3 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none ${focusBorder}`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Owner Stripe Card Connection (Payment Link + Optional Stripe Connect Account ID — ZERO secret keys) */}
      {usesCardGateway && (
        <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <CreditCard className={`h-4 w-4 shrink-0 mt-0.5 ${activeTagClass}`} aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-white">
                  {isPt
                    ? 'Stripe do Negócio (Cartão de Crédito/Débito)'
                    : 'Stripe del Negocio (Cobros con Tarjeta)'}
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-400 leading-relaxed">
                  {stripeServerLive
                    ? isPt
                      ? 'Stripe Checkout automático está ativo no servidor. Opcionalmente, adicione seu ID Stripe Connect (acct_...) ou link de pagamento.'
                      : 'Stripe Checkout automático ya está activo en el servidor. Opcionalmente vincula tu ID Stripe Connect (acct_...) o enlace de pago.'
                    : isPt
                      ? 'Cole o link de pagamento da sua conta Stripe (buy.stripe.com) para receber cartões direto na sua conta com auditoria IA.'
                      : 'Pega tu enlace de pago de Stripe (buy.stripe.com) para cobrar con tarjeta directo a tu cuenta y verificar el comprobante con IA.'}
                </p>
              </div>
            </div>
            {stripeServerLive && (
              <span className="text-[10px] font-semibold text-emerald-300 whitespace-nowrap shrink-0">
                {isPt ? 'Stripe Ativo' : 'Stripe Activo'}
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[11px] font-medium text-zinc-400">
                  {isPt
                    ? 'Link de Pagamento Stripe (opcional)'
                    : 'Enlace de Pago de Stripe (opcional)'}
                </label>
                <a
                  href="https://dashboard.stripe.com/payment-links"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1 text-[10px] font-medium hover:underline ${activeTagClass}`}
                >
                  <span>{isPt ? 'Criar no Stripe' : 'Crear en Stripe'}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
              <input
                type="url"
                value={rawStripeLink}
                onChange={(e) =>
                  onBankDetailsChange({
                    ...bankDetails,
                    stripePaymentLink: e.target.value,
                  })
                }
                placeholder="https://buy.stripe.com/..."
                className={`w-full min-h-[44px] rounded-xl bg-black/45 border border-white/12 px-3 font-mono text-xs text-white placeholder:text-zinc-500 focus:outline-none ${focusBorder}`}
              />
              {rawStripeLink.trim().length > 0 && (
                <p
                  className={`mt-1 text-[11px] ${
                    validStripeLink ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {validStripeLink
                    ? isPt
                      ? 'Link Stripe válido — clientes pagarão com cartão direto na sua conta Stripe.'
                      : 'Enlace Stripe válido — tus clientes pagarán con tarjeta directo en tu cuenta Stripe.'
                    : isPt
                      ? 'Use um link oficial começando com https://buy.stripe.com/...'
                      : 'Ingresa un enlace oficial de Stripe que comience con https://buy.stripe.com/...'}
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt
                  ? 'ID Stripe Connect (opcional · para repasse automático)'
                  : 'ID de cuenta Stripe Connect (opcional · cobro automático)'}
              </label>
              <input
                type="text"
                value={rawConnectId}
                onChange={(e) =>
                  onBankDetailsChange({
                    ...bankDetails,
                    stripeConnectAccountId: e.target.value,
                  })
                }
                placeholder="acct_1Nxxxxxxxxxxxxxx"
                className={`w-full min-h-[42px] rounded-xl bg-black/45 border border-white/12 px-3 font-mono text-xs text-white placeholder:text-zinc-500 focus:outline-none ${focusBorder}`}
              />
              {rawConnectId.trim().length > 0 && (
                <p
                  className={`mt-1 text-[11px] ${
                    validConnectId ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {validConnectId
                    ? isPt
                      ? 'ID Stripe Connect válido — pagamentos do Stripe Checkout irão direto para esta conta.'
                      : 'ID Stripe Connect válido — los pagos de Stripe Checkout se enviarán directo a esta cuenta.'
                    : isPt
                      ? 'Formato esperado: acct_... (nunca insira chaves secretas sk_...).'
                      : 'Formato esperado: acct_... (nunca ingreses llaves secretas sk_...).'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Brazil Mercado Pago Automatic Pix readiness note */}
      {showBrazilPix && usesCardGateway && (
        <div className="rounded-2xl bg-emerald-500/[0.06] border border-emerald-400/20 p-3.5 flex items-start gap-2.5 text-xs text-emerald-200/90 leading-relaxed">
          <Zap className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-emerald-100">
              {isPt
                ? 'Pix Dinâmico Automático (Mercado Pago) + Plano B Inteligente'
                : 'Pix Dinámico Automático (Mercado Pago) + Plan B Inteligente'}
            </p>
            <p className="text-[11px] text-emerald-200/75 mt-0.5">
              {isPt
                ? 'Quando conectado no servidor, o Pix confirma a reserva sozinho via webhook em segundos. Sem gateway ativo, o cliente paga pelo QR Code da sua Chave Pix com auditoria IA e bloqueio de comprovante duplicado.'
                : 'Cuando está conectado en el servidor, Pix confirma la cita solo vía webhook en segundos. Sin pasarela activa, el cliente paga con el QR de tu Clave Pix con auditoría IA y bloqueo de comprobante duplicado.'}
            </p>
          </div>
        </div>
      )}
      {/* Explicit Save Confirmation Button for Owner Panel */}
      {onSaveAccounts && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onSaveAccounts}
            className={`w-full min-h-[50px] rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
              accentVariant === 'gold'
                ? 'bg-[#E5B96F] hover:bg-[#efc884] text-[#090A0F]'
                : 'bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] shadow-[0_8px_22px_-8px_var(--niche-accent-shadow)]'
            }`}
          >
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {isPt ? 'Salvar minhas contas de recebimento' : 'Guardar mis cuentas de cobro'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

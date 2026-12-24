import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHOD_LABELS } from '../i18n/translations';
import { formatCurrency, formatShortDate, formatTimeRange } from '../utils/scheduling';

interface AdminPendingPaymentsBannerProps {
  onSaved: (message: string) => void;
}

export function AdminPendingPaymentsBanner({ onSaved }: AdminPendingPaymentsBannerProps) {
  const {
    language,
    t,
    business,
    appointments,
    approvePendingPayment,
    rejectPendingPayment,
  } = useApp();

  const [openReceiptIds, setOpenReceiptIds] = useState<Record<string, boolean>>({});
  const pv = t.admin.paymentVerify;

  const pendingPayments = appointments.filter(
    (a) => a.businessSlug === business.slug && a.status === 'pendiente_pago'
  );

  if (pendingPayments.length === 0) return null;

  const toggleReceipt = (id: string) => {
    setOpenReceiptIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      aria-label={pv.queueTitle(pendingPayments.length)}
      className="rounded-3xl bg-amber-500/[0.08] border border-amber-400/30 p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
          <Clock className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="niche-display text-sm sm:text-base font-semibold text-amber-100">
            {pv.queueTitle(pendingPayments.length)}
          </h2>
          <p className="text-xs text-amber-200/80 mt-0.5 leading-relaxed">
            {pendingPayments.some((a) => a.receiptVerification || a.receiptImage)
              ? pv.queueSubtitle
              : pv.queueSubtitleUnpaid}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {pendingPayments.map((apt) => {
          const audit = apt.receiptVerification;
          const isReceiptVisible = openReceiptIds[apt.id] ?? true;

          return (
            <div
              key={apt.id}
              className="rounded-2xl bg-black/45 border border-white/10 p-4 space-y-3"
            >
              {/* Header row: Client + Deposit Amount */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-semibold text-white truncate">
                    {apt.clientName}
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                    {apt.serviceName} · {formatShortDate(apt.dateISO, language)} (
                    {formatTimeRange(apt.time, apt.endTime)})
                  </div>
                </div>
                {apt.paidAmount !== undefined && (
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm sm:text-base font-bold text-amber-300 tabular-nums">
                      {formatCurrency(apt.paidAmount, language)}
                    </div>
                    {apt.paymentMethod && (
                      <div className="text-[11px] text-zinc-400">
                        {PAYMENT_METHOD_LABELS[language][apt.paymentMethod]}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* AI Audit Summary */}
              {audit && (
                <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        audit.verdict === 'verified' ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {audit.verdict === 'verified'
                          ? pv.aiVerifiedTag(audit.confidence)
                          : pv.aiReviewTag(audit.confidence)}
                      </span>
                    </span>
                    {apt.receiptImage && (
                      <button
                        type="button"
                        onClick={() => toggleReceipt(apt.id)}
                        className="text-xs font-medium text-[var(--niche-accent)] hover:underline inline-flex items-center gap-1"
                      >
                        {isReceiptVisible ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{pv.hideReceiptBtn}</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{pv.viewReceiptBtn}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-zinc-200 leading-relaxed">{audit.reason}</p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                    {audit.detectedAmount !== null && (
                      <div className="rounded-lg bg-black/35 px-2.5 py-1.5">
                        <div className="text-zinc-500">{pv.detectedAmountLabel}</div>
                        <div className="font-mono font-semibold text-white tabular-nums">
                          {formatCurrency(audit.detectedAmount, language)}
                        </div>
                      </div>
                    )}
                    {audit.detectedBankOrApp && (
                      <div className="rounded-lg bg-black/35 px-2.5 py-1.5">
                        <div className="text-zinc-500">{pv.detectedBankLabel}</div>
                        <div className="font-medium text-zinc-200 truncate">
                          {audit.detectedBankOrApp}
                        </div>
                      </div>
                    )}
                    {audit.detectedRecipient && (
                      <div className="rounded-lg bg-black/35 px-2.5 py-1.5">
                        <div className="text-zinc-500">{pv.detectedRecipientLabel}</div>
                        <div className="font-medium text-zinc-200 truncate">
                          {audit.detectedRecipient}
                        </div>
                      </div>
                    )}
                    {audit.detectedReference && (
                      <div className="rounded-lg bg-black/35 px-2.5 py-1.5">
                        <div className="text-zinc-500">{pv.detectedRefLabel}</div>
                        <div className="font-mono text-zinc-200 truncate">
                          {audit.detectedReference}
                        </div>
                      </div>
                    )}
                  </div>

                  {audit.redFlags.length > 0 && (
                    <div className="flex items-start gap-1.5 text-[11px] text-amber-200/90 pt-1">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-300" />
                      <span>{audit.redFlags.join(' · ')}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Receipt Screenshot Preview */}
              {apt.receiptImage && isReceiptVisible && (
                <div className="rounded-xl overflow-hidden border border-white/10 bg-black/60 max-h-72 flex items-center justify-center">
                  <img
                    src={apt.receiptImage}
                    alt={`${pv.viewReceiptBtn} — ${apt.clientName}`}
                    className="max-h-72 w-auto object-contain"
                  />
                </div>
              )}

              {/* 1-Tap Approve / Reject Actions */}
              <div className="flex flex-col sm:flex-row items-stretch gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    approvePendingPayment(apt.token);
                    onSaved(t.admin.toasts.paymentApproved);
                  }}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#090A0F] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{pv.approveBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    rejectPendingPayment(apt.token);
                    onSaved(t.admin.toasts.paymentRejected);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{pv.rejectBtn}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
        <ShieldAlert className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
        <span>{pv.modeHint}</span>
      </div>
    </section>
  );
}

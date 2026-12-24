import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import QRCode from 'qrcode';
import type { AppLanguage } from '../types';
import { buildPixBrCode, detectPixKeyTypeLabel } from '../utils/pixBrCode';
import { copyToClipboard, formatCurrency } from '../utils/scheduling';

export interface PixQrCodeBoxProps {
  /** Active UI language for bilingual ES / PT-BR clients */
  language?: AppLanguage;
  /** Business Pix Key (Chave Pix) configured in bankDetails.accountIdentifier */
  pixKey: string;
  /** Account holder or business name */
  merchantName: string;
  /** Exact deposit amount in BRL */
  amount: number;
  /** Short service description */
  description: string;
  /** Payer name for Mercado Pago dynamic Pix */
  payerName: string;
  /** Temporary hold ID tying this Pix to the 10-minute slot hold */
  holdId?: string;
  /** Business verification mode: 'hybrid' | 'ai_receipt' | 'gateway_auto' */
  verificationMode: 'hybrid' | 'ai_receipt' | 'gateway_auto';
  /** Whether the 10-minute slot hold already expired */
  isHoldExpired: boolean;
  /** Called immediately when Mercado Pago confirms status === 'approved' (zero screenshot needed!) */
  onAutoApproved: (gatewayRef: string) => void;
  /** Notifies parent whether Mercado Pago Live Dynamic Pix is active (so parent knows if receipt upload is optional) */
  onDynamicModeChange?: (isLiveDynamic: boolean) => void;
  /** Polarity of the active niche theme so colors maintain WCAG AA contrast */
  themeMode?: 'light' | 'dark';
}

interface MpDynamicState {
  loading: boolean;
  liveMode: boolean;
  paymentId?: string;
  qrCode?: string;
  qrCodeBase64?: string;
  gatewayRef?: string;
  approved: boolean;
  error?: string;
}

export function PixQrCodeBox({
  language = 'pt-BR',
  pixKey,
  merchantName,
  amount,
  description,
  payerName,
  holdId,
  verificationMode,
  isHoldExpired,
  onAutoApproved,
  onDynamicModeChange,
  themeMode = 'dark',
}: PixQrCodeBoxProps) {
  const isPt = language === 'pt-BR';
  const isLight = themeMode === 'light';
  const allowDynamicMp = verificationMode === 'hybrid' || verificationMode === 'gateway_auto';

  const [mpState, setMpState] = useState<MpDynamicState>({
    loading: allowDynamicMp,
    liveMode: false,
    approved: false,
  });
  const [staticQrDataUrl, setStaticQrDataUrl] = useState<string | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [checkingNow, setCheckingNow] = useState(false);
  const approvedFiredRef = useRef(false);
  const onAutoApprovedRef = useRef(onAutoApproved);
  const onDynamicModeChangeRef = useRef(onDynamicModeChange);

  useEffect(() => {
    onAutoApprovedRef.current = onAutoApproved;
    onDynamicModeChangeRef.current = onDynamicModeChange;
  }, [onAutoApproved, onDynamicModeChange]);

  // Build real Banco Central EMVCo BR Code from the owner's Chave Pix
  const staticBrCode = useMemo(() => {
    const cleanTxid = holdId ? `TRN${holdId.replace(/[^A-Za-z0-9]/g, '').slice(-14)}` : 'TURNOPIX';
    return buildPixBrCode({
      pixKey,
      merchantName,
      amount,
      txid: cleanTxid,
      description,
    });
  }, [pixKey, merchantName, amount, holdId, description]);

  const pixKeyTypeLabel = useMemo(() => detectPixKeyTypeLabel(pixKey), [pixKey]);

  // Render crisp scannable QR image for Static Pix BR Code via qrcode library
  useEffect(() => {
    let active = true;
    if (!staticBrCode) {
      setStaticQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(staticBrCode, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 224,
      color: {
        dark: '#090A0F',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setStaticQrDataUrl(url);
      })
      .catch(() => {
        if (active) setStaticQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [staticBrCode]);

  // Attempt Mercado Pago Live Dynamic Pix creation when server MERCADOPAGO_ACCESS_TOKEN is configured
  useEffect(() => {
    approvedFiredRef.current = false;
    if (!allowDynamicMp || isHoldExpired) {
      setMpState({ loading: false, liveMode: false, approved: false });
      onDynamicModeChangeRef.current?.(false);
      return;
    }

    let cancelled = false;
    setMpState({ loading: true, liveMode: false, approved: false });

    fetch('/api/payments/mercadopago/pix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount,
        description,
        payerName: payerName || 'Cliente',
        holdId,
      }),
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (ok && data?.liveMode && data?.paymentId && (data?.qrCode || data?.qrCodeBase64)) {
          setMpState({
            loading: false,
            liveMode: true,
            paymentId: String(data.paymentId),
            qrCode: typeof data.qrCode === 'string' ? data.qrCode : undefined,
            qrCodeBase64: typeof data.qrCodeBase64 === 'string' ? data.qrCodeBase64 : undefined,
            gatewayRef:
              typeof data.gatewayRef === 'string' ? data.gatewayRef : `MP-PIX-${data.paymentId}`,
            approved: data.status === 'approved',
          });
          onDynamicModeChangeRef.current?.(true);
          if (data.status === 'approved' && !approvedFiredRef.current) {
            approvedFiredRef.current = true;
            onAutoApprovedRef.current(
              typeof data.gatewayRef === 'string' ? data.gatewayRef : `MP-PIX-${data.paymentId}`
            );
          }
        } else {
          // Graceful fallback to Static Chave Pix EMV QR + AI Verification
          setMpState({
            loading: false,
            liveMode: false,
            approved: false,
            error: !ok && data?.error ? String(data.error) : undefined,
          });
          onDynamicModeChangeRef.current?.(false);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setMpState({ loading: false, liveMode: false, approved: false });
        onDynamicModeChangeRef.current?.(false);
      });

    return () => {
      cancelled = true;
    };
  }, [allowDynamicMp, amount, description, payerName, holdId, isHoldExpired]);

  // Poll authoritative Mercado Pago payment status every 3.5 seconds while Live Dynamic Pix is pending
  const checkMpStatusOnce = async () => {
    if (!mpState.liveMode || !mpState.paymentId || mpState.approved || isHoldExpired) return;
    setCheckingNow(true);
    try {
      const res = await fetch(
        `/api/payments/mercadopago/status/${encodeURIComponent(mpState.paymentId)}`
      );
      const data = (await res.json().catch(() => null)) as {
        approved?: boolean;
        gatewayRef?: string;
      } | null;
      if (res.ok && data?.approved && !approvedFiredRef.current) {
        approvedFiredRef.current = true;
        const ref = data.gatewayRef || mpState.gatewayRef || `MP-PIX-${mpState.paymentId}`;
        setMpState((prev) => ({ ...prev, approved: true, gatewayRef: ref }));
        onAutoApprovedRef.current(ref);
      }
    } catch {
      // Silent retry on next poll tick
    } finally {
      setCheckingNow(false);
    }
  };

  useEffect(() => {
    if (!mpState.liveMode || !mpState.paymentId || mpState.approved || isHoldExpired) return;
    const interval = window.setInterval(() => {
      void checkMpStatusOnce();
    }, 3500);
    return () => window.clearInterval(interval);
  }, [mpState.liveMode, mpState.paymentId, mpState.approved, isHoldExpired]);

  const activeCopyCode = mpState.liveMode ? mpState.qrCode || '' : staticBrCode || pixKey;
  const activeQrSrc =
    mpState.liveMode && mpState.qrCodeBase64
      ? `data:image/png;base64,${mpState.qrCodeBase64}`
      : staticQrDataUrl;

  const handleCopyPayload = async () => {
    if (!activeCopyCode) return;
    await copyToClipboard(activeCopyCode);
    setCopiedPayload(true);
    window.setTimeout(() => setCopiedPayload(false), 2400);
  };

  const handleCopyRawKey = async () => {
    if (!pixKey.trim()) return;
    await copyToClipboard(pixKey.trim());
    setCopiedKey(true);
    window.setTimeout(() => setCopiedKey(false), 2400);
  };

  return (
    <div className="niche-subcard niche-inner-radius p-4 space-y-3.5">
      {/* Header describing active Brazil Pix verification engine */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--niche-text)]">
            {mpState.liveMode ? (
              <Zap
                className={`h-4 w-4 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`}
                aria-hidden="true"
              />
            ) : (
              <QrCode className="h-4 w-4 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
            )}
            <span>
              {mpState.liveMode
                ? isPt
                  ? 'Pix Dinâmico · Confirmação automática'
                  : 'Pix Dinámico · Confirmación automática'
                : isPt
                  ? 'Pix QR Code (Banco Central) + Verificação IA'
                  : 'Código QR Pix (Banco Central) + Verificación IA'}
            </span>
          </div>
          <p className="text-[11px] text-[var(--niche-text-muted)] leading-relaxed">
            {mpState.liveMode
              ? isPt
                ? 'Pague pelo app do seu banco. A agenda confirma sozinha em segundos, sem enviar print.'
                : 'Paga desde la app de tu banco. La cita se confirma sola en segundos, sin subir comprobante.'
              : isPt
                ? 'Escaneie o QR Code ou copie o código Pix com o valor exato. Depois envie o comprovante abaixo.'
                : 'Escanea el código QR o copia el código Pix con el monto exacto. Luego sube el comprobante abajo.'}
          </p>
        </div>
        <span className="font-mono text-xs font-semibold text-[var(--niche-text)] tabular-nums shrink-0">
          {formatCurrency(amount, 'pt-BR')}
        </span>
      </div>

      {/* Loading Mercado Pago Dynamic Pix */}
      {mpState.loading && (
        <div className="py-6 flex flex-col items-center justify-center gap-2 text-center">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--niche-accent)]" />
          <span className="text-xs text-[var(--niche-text-secondary)]">
            {isPt ? 'Gerando QR Code Pix...' : 'Generando código QR Pix...'}
          </span>
        </div>
      )}

      {/* Approved state (Mercado Pago Live Webhook / Poll) */}
      {!mpState.loading && mpState.liveMode && mpState.approved && (
        <div
          className={`niche-inner-radius border p-3.5 flex items-center gap-2.5 text-xs ${
            isLight
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
          }`}
        >
          <CheckCircle2
            className={`h-5 w-5 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`}
          />
          <div>
            <p className={`font-semibold ${isLight ? 'text-emerald-900' : 'text-emerald-100'}`}>
              {isPt ? 'Pix aprovado pelo Mercado Pago!' : '¡Pix aprobado por Mercado Pago!'}
            </p>
            <p className={`text-[11px] ${isLight ? 'text-emerald-700' : 'text-emerald-200/80'}`}>
              {isPt
                ? 'Confirmando e bloqueando seu horário automaticamente...'
                : 'Confirmando y bloqueando tu horario automáticamente...'}
            </p>
          </div>
        </div>
      )}

      {/* QR Code Visual + Copia e Cola */}
      {!mpState.loading && !mpState.approved && (
        <div className="space-y-3">
          {activeQrSrc ? (
            <div className="flex flex-col sm:flex-row items-center gap-4 niche-inner-radius bg-[var(--niche-surface)] border border-[var(--niche-border)] p-3.5">
              <div className="rounded-xl bg-white p-2 shrink-0 border border-black/10 shadow-sm">
                <img
                  src={activeQrSrc}
                  alt="QR Code Pix"
                  className="w-36 h-36 sm:w-32 sm:h-32 object-contain"
                />
              </div>

              <div className="flex-1 min-w-0 w-full space-y-2.5 text-xs">
                <div className="space-y-1">
                  <p className="text-[11px] text-[var(--niche-text-muted)]">
                    {isPt ? 'Favorecido' : 'Beneficiario'}
                  </p>
                  <p className="font-semibold text-[var(--niche-text)] truncate">{merchantName}</p>
                  {!mpState.liveMode && pixKey.trim() && (
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-0.5">
                      <span className="font-mono text-[11px] text-[var(--niche-text-secondary)] break-all leading-snug">
                        {pixKeyTypeLabel ? `${pixKeyTypeLabel}: ` : ''}
                        {pixKey.trim()}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyRawKey}
                        className="text-[11px] font-medium text-[var(--niche-accent)] hover:underline shrink-0 cursor-pointer"
                      >
                        {copiedKey
                          ? isPt
                            ? 'Copiada!'
                            : '¡Copiada!'
                          : isPt
                            ? 'Copiar chave'
                            : 'Copiar clave'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Primary 1-Tap "Pix Copia e Cola" Button */}
                <button
                  type="button"
                  onClick={handleCopyPayload}
                  className="w-full min-h-[42px] px-3.5 niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {copiedPayload ? (
                    <>
                      <Check className="h-4 w-4 shrink-0" />
                      <span>
                        {isPt
                          ? 'Código Pix Copia e Cola copiado!'
                          : '¡Código Pix Copia y Pega copiado!'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 shrink-0" />
                      <span>
                        {isPt ? 'Copiar Pix Copia e Cola' : 'Copiar código Pix (Copia y Pega)'}
                      </span>
                    </>
                  )}
                </button>

                {/* Live status bar for Mercado Pago Dynamic Pix */}
                {mpState.liveMode ? (
                  <div
                    className={`flex items-center justify-between gap-2 pt-1 text-[11px] ${
                      isLight ? 'text-emerald-700' : 'text-emerald-300'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {isPt
                          ? 'Aguardando pagamento automático...'
                          : 'Esperando pago automático...'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void checkMpStatusOnce()}
                      disabled={checkingNow}
                      className="inline-flex items-center gap-1 text-[var(--niche-text-secondary)] hover:text-[var(--niche-text)] underline underline-offset-2 shrink-0 cursor-pointer"
                    >
                      <RefreshCw className={`h-3 w-3 ${checkingNow ? 'animate-spin' : ''}`} />
                      <span>{isPt ? 'Já paguei' : 'Ya pagué'}</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--niche-text-muted)] inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" />
                    <span>
                      {isPt
                        ? 'Valor já incluso · Envie o comprovante logo abaixo'
                        : 'Monto incluido · Sube el comprobante justo abajo'}
                    </span>
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div
              className={`niche-inner-radius border p-3 text-xs leading-relaxed ${
                isLight
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-500/10 border-amber-400/25 text-amber-200'
              }`}
            >
              {isPt
                ? 'O estabelecimento ainda não cadastrou uma Chave Pix válida. Você pode pagar usando os dados bancários abaixo ou escolher Cartão.'
                : 'El negocio aún no registró una Clave Pix válida. Puedes pagar con los datos bancarios de abajo o elegir Tarjeta.'}
            </div>
          )}

          {mpState.error && !mpState.liveMode && (
            <p className={`text-[11px] ${isLight ? 'text-amber-700' : 'text-amber-300/90'}`}>
              {mpState.error} —{' '}
              {isPt
                ? 'usando Chave Pix + verificação IA como alternativa imediata.'
                : 'usando Clave Pix + verificación IA como alternativa inmediata.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

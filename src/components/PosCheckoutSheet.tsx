import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Landmark,
  Maximize2,
  MessageCircle,
  Minus,
  Package,
  Plus,
  QrCode,
  Scissors,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHOD_LABELS } from '../i18n/translations';
import { Appointment, PaymentMethodId, ProductItem, ServiceItem } from '../types';
import { buildPixBrCode, detectPixKeyTypeLabel } from '../utils/pixBrCode';
import {
  copyToClipboard,
  formatCurrency,
  isBrazilBusiness,
} from '../utils/scheduling';

export interface PosCheckoutSheetProps {
  open: boolean;
  /** When provided, settles this appointment; when omitted, runs in Quick Walk-In Sale mode */
  appointment?: Appointment | null;
  actorRole: 'owner' | 'professional';
  actorName: string;
  /** Locked professional name when opened inside ProfessionalPanelView */
  lockedProfessionalName?: string;
  onClose: () => void;
  onSettled?: (apt: Appointment, message: string) => void;
}

export function PosCheckoutSheet({
  open,
  appointment,
  actorRole,
  actorName,
  lockedProfessionalName,
  onClose,
  onSettled,
}: PosCheckoutSheetProps) {
  const {
    language,
    business,
    settleAppointmentPayment,
    recordQuickWalkInSale,
  } = useApp();

  const isPt = language === 'pt-BR';
  const isQuickSale = !appointment;
  const businessInBrazil = isBrazilBusiness(business);
  const currencyLang = businessInBrazil ? 'pt-BR' : language;

  const ownerPixKey = (business.payment.bankDetails?.accountIdentifier || '')
    .split(' · ')[0]
    .trim();
  const ownerAccountHolder =
    business.payment.bankDetails?.accountHolder?.trim() || business.name;
  const detectedPixType = ownerPixKey ? detectPixKeyTypeLabel(ownerPixKey) : null;

  const availableMethods: PaymentMethodId[] = useMemo(() => {
    const base: PaymentMethodId[] = businessInBrazil
      ? ['pix', 'card', 'cash', 'transfer']
      : ['card', 'cash', 'transfer'];
    return base;
  }, [businessInBrazil]);

  // Quick-sale specific state
  const [clientName, setClientName] = useState('');
  const [clientWhatsapp, setClientWhatsapp] = useState('');
  const [selectedProName, setSelectedProName] = useState<string>(
    lockedProfessionalName ||
      (business.hasProfessionals ? business.professionals[0]?.name || '' : '')
  );
  const [quickServiceIds, setQuickServiceIds] = useState<string[]>([]);

  // Shared checkout state
  const [extraServiceIds, setExtraServiceIds] = useState<string[]>([]);
  const [productQtyMap, setProductQtyMap] = useState<Record<string, number>>({});
  const [discountInput, setDiscountInput] = useState('');
  const [tipInput, setTipInput] = useState('');
  const [cashGivenInput, setCashGivenInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(
    businessInBrazil && ownerPixKey ? 'pix' : 'cash'
  );
  const [showExtrasSection, setShowExtrasSection] = useState(false);
  const [showProductsSection, setShowProductsSection] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [fullscreenQr, setFullscreenQr] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullscreenQr) setFullscreenQr(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, fullscreenQr, onClose]);
  const [copiedPix, setCopiedPix] = useState(false);
  const [settledApt, setSettledApt] = useState<Appointment | null>(null);

  // Reset cleanly whenever sheet opens or switches target appointment
  useEffect(() => {
    if (!open) return;
    setClientName('');
    setClientWhatsapp('');
    setSelectedProName(
      lockedProfessionalName ||
        (business.hasProfessionals ? business.professionals[0]?.name || '' : '')
    );
    setQuickServiceIds(
      !appointment && business.services[0] ? [business.services[0].id] : []
    );
    setExtraServiceIds([]);
    setProductQtyMap({});
    setDiscountInput('');
    setTipInput('');
    setCashGivenInput('');
    setPaymentMethod(businessInBrazil && ownerPixKey ? 'pix' : 'cash');
    setShowExtrasSection(false);
    setShowProductsSection(false);
    setFullscreenQr(false);
    setCopiedPix(false);
    setSettledApt(null);
  }, [
    open,
    appointment?.token,
    lockedProfessionalName,
    business.hasProfessionals,
    business.professionals,
    business.services,
    businessInBrazil,
    ownerPixKey,
  ]);

  const activeProducts = useMemo(
    () => (business.products ?? []).filter((p) => p.active && p.stock > 0),
    [business.products]
  );

  const selectedQuickServices: ServiceItem[] = useMemo(
    () =>
      quickServiceIds
        .map((id) => business.services.find((s) => s.id === id))
        .filter((s): s is ServiceItem => Boolean(s)),
    [quickServiceIds, business.services]
  );

  const selectedExtraServices: ServiceItem[] = useMemo(
    () =>
      extraServiceIds
        .map((id) => business.services.find((s) => s.id === id))
        .filter((s): s is ServiceItem => Boolean(s)),
    [extraServiceIds, business.services]
  );

  const addedProductsList: Array<{ product: ProductItem; quantity: number }> = useMemo(() => {
    const list: Array<{ product: ProductItem; quantity: number }> = [];
    for (const prod of activeProducts) {
      const qty = Math.min(prod.stock, productQtyMap[prod.id] ?? 0);
      if (qty > 0) list.push({ product: prod, quantity: qty });
    }
    return list;
  }, [activeProducts, productQtyMap]);

  // Financial math
  const round2 = (n: number) => Math.max(0, Math.round(n * 100) / 100);
  const baseServicesSubtotal = appointment
    ? round2(appointment.price)
    : round2(selectedQuickServices.reduce((sum, s) => sum + s.price, 0));
  const extraServicesSubtotal = round2(
    selectedExtraServices.reduce((sum, s) => sum + s.price, 0)
  );
  const existingProductsSubtotal = appointment ? round2(appointment.productsTotal ?? 0) : 0;
  const addedProductsSubtotal = round2(
    addedProductsList.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  );

  const parsedDiscount =
    actorRole === 'owner'
      ? round2(Math.min(baseServicesSubtotal + extraServicesSubtotal, Number(discountInput) || 0))
      : 0;
  const parsedTip = round2(Number(tipInput) || 0);

  const grandTotal = round2(
    Math.max(
      0,
      baseServicesSubtotal +
        extraServicesSubtotal -
        parsedDiscount +
        existingProductsSubtotal +
        addedProductsSubtotal +
        parsedTip
    )
  );

  const alreadyPaid = appointment
    ? appointment.paymentStatus === 'deposit_paid' || appointment.paymentStatus === 'paid_in_full'
      ? round2(appointment.paidAmount ?? 0)
      : 0
    : 0;

  const amountDueNow = round2(Math.max(0, grandTotal - alreadyPaid));
  const cashGiven = round2(Number(cashGivenInput) || 0);
  const cashChange = cashGiven > amountDueNow ? round2(cashGiven - amountDueNow) : 0;

  // Build real Banco Central Pix BR Code always routed to the BUSINESS OWNER'S Pix key
  const pixBrCode = useMemo(() => {
    if (!ownerPixKey || amountDueNow <= 0) return '';
    const refTag = appointment
      ? `POS${appointment.token.replace(/[^A-Za-z0-9]/g, '').slice(-12)}`
      : `POS${Date.now().toString(36).toUpperCase().slice(-10)}`;
    const desc = appointment
      ? appointment.serviceName
      : selectedQuickServices.map((s) => s.name).join(' + ') || business.name;
    return buildPixBrCode({
      pixKey: ownerPixKey,
      merchantName: ownerAccountHolder,
      amount: amountDueNow,
      txid: refTag,
      description: desc,
    });
  }, [ownerPixKey, ownerAccountHolder, amountDueNow, appointment, selectedQuickServices, business.name]);

  useEffect(() => {
    let active = true;
    if (!open || paymentMethod !== 'pix' || !pixBrCode) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(pixBrCode, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 280,
      color: { dark: '#090A0F', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [open, paymentMethod, pixBrCode]);

  if (!open) return null;

  const canSubmit = isQuickSale
    ? selectedQuickServices.length > 0 || addedProductsList.length > 0
    : true;

  const toggleQuickService = (id: string) => {
    setQuickServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleExtraService = (id: string) => {
    setExtraServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const adjustProductQty = (productId: string, delta: number, maxStock: number) => {
    setProductQtyMap((prev) => {
      const next = Math.min(maxStock, Math.max(0, (prev[productId] ?? 0) + delta));
      return { ...prev, [productId]: next };
    });
  };

  const handleCopyPix = async () => {
    const code = pixBrCode || ownerPixKey;
    if (!code) return;
    await copyToClipboard(code);
    setCopiedPix(true);
    window.setTimeout(() => setCopiedPix(false), 2200);
  };

  const clientDigits = (appointment?.clientWhatsapp || clientWhatsapp || '').replace(/\D/g, '');
  const pixWhatsappChargeHref = pixBrCode
    ? `https://wa.me/${clientDigits}?text=${encodeURIComponent(
        isPt
          ? `Olá${appointment?.clientName ? ` ${appointment.clientName}` : ''}! Segue o Pix do seu atendimento em ${business.name} no valor de ${formatCurrency(amountDueNow, currencyLang)}.\n\nPix Copia e Cola:\n${pixBrCode}`
          : `¡Hola${appointment?.clientName ? ` ${appointment.clientName}` : ''}! Aquí tienes el Pix de tu servicio en ${business.name} por ${formatCurrency(amountDueNow, currencyLang)}.\n\nPix Copia y Pega:\n${pixBrCode}`
      )}`
    : undefined;

  const handleConfirmPayment = () => {
    if (!canSubmit) return;
    if (appointment) {
      const res = settleAppointmentPayment({
        token: appointment.token,
        paymentMethod,
        extraServices: selectedExtraServices,
        addedProducts: addedProductsList,
        discountAmount: parsedDiscount,
        tipAmount: parsedTip,
        actorRole,
        actorName,
      });
      if (res) {
        setSettledApt(res);
        setFullscreenQr(false);
        onSettled?.(
          res,
          isPt
            ? `Recebimento confirmado · ${formatCurrency(amountDueNow, currencyLang)}`
            : `Cobro confirmado · ${formatCurrency(amountDueNow, currencyLang)}`
        );
      }
    } else {
      const created = recordQuickWalkInSale({
        clientName: clientName.trim(),
        clientWhatsapp: clientWhatsapp.trim() || undefined,
        services: selectedQuickServices,
        products: addedProductsList,
        professionalName: lockedProfessionalName || selectedProName || undefined,
        paymentMethod,
        discountAmount: parsedDiscount,
        tipAmount: parsedTip,
        actorRole,
        actorName,
      });
      setSettledApt(created);
      setFullscreenQr(false);
      onSettled?.(
        created,
        isPt
          ? `Venda registrada · ${formatCurrency(amountDueNow, currencyLang)}`
          : `Cobro rápido registrado · ${formatCurrency(amountDueNow, currencyLang)}`
      );
    }
  };

  const receiptWhatsappHref = settledApt
    ? `https://wa.me/${(settledApt.clientWhatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(
        isPt
          ? `Recibo · ${business.name}\nCliente: ${settledApt.clientName}\nServiço: ${settledApt.serviceName}${
              settledApt.reservedProducts?.length
                ? `\nProdutos: ${settledApt.reservedProducts.map((p) => `${p.quantity}x ${p.name}`).join(', ')}`
                : ''
            }\nTotal pago: ${formatCurrency(settledApt.paidAmount ?? amountDueNow, currencyLang)} (${PAYMENT_METHOD_LABELS['pt-BR'][paymentMethod]})\nObrigado pela preferência!`
          : `Recibo · ${business.name}\nCliente: ${settledApt.clientName}\nServicio: ${settledApt.serviceName}${
              settledApt.reservedProducts?.length
                ? `\nProductos: ${settledApt.reservedProducts.map((p) => `${p.quantity}x ${p.name}`).join(', ')}`
                : ''
            }\nTotal pagado: ${formatCurrency(settledApt.paidAmount ?? amountDueNow, currencyLang)} (${PAYMENT_METHOD_LABELS.es[paymentMethod]})\n¡Gracias por tu visita!`
      )}`
    : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isPt ? 'Cobrar atendimento' : 'Cobrar servicio'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Fullscreen Tilt-to-Client Pix QR Overlay */}
      {fullscreenQr && qrDataUrl && (
        <div className="fixed inset-0 z-60 bg-[#090A0F]/95 backdrop-blur-md flex items-center justify-center p-5">
          <div className="w-full max-w-sm rounded-3xl bg-white text-zinc-950 p-6 text-center shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                <QrCode className="h-3.5 w-3.5" />
                <span>Pix · {business.name}</span>
              </span>
              <button
                type="button"
                onClick={() => setFullscreenQr(false)}
                aria-label={isPt ? 'Fechar QR grande' : 'Cerrar QR grande'}
                className="h-8 w-8 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-700 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <p className="text-xs text-zinc-500">
                {isPt ? 'Escaneie para pagar' : 'Escanea para pagar'}
              </p>
              <div className="mt-0.5 font-mono text-3xl font-bold text-zinc-950 tabular-nums">
                {formatCurrency(amountDueNow, currencyLang)}
              </div>
              <p className="mt-1 text-xs text-zinc-600 truncate">
                {ownerAccountHolder}
              </p>
            </div>

            <div className="mx-auto w-60 h-60 rounded-2xl border-2 border-zinc-200 p-2 bg-white flex items-center justify-center">
              <img src={qrDataUrl} alt="QR Code Pix" className="w-full h-full object-contain" />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyPix}
                className="min-h-[44px] rounded-xl border border-zinc-300 bg-zinc-50 hover:bg-zinc-100 text-zinc-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedPix ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                <span>{copiedPix ? (isPt ? 'Copiado!' : '¡Copiado!') : 'Copia e Cola'}</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmPayment}
                className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isPt ? 'Pago recebido' : 'Pago recibido'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Sheet Container */}
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#11131B] border border-white/12 text-white shadow-2xl">
        {/* Sticky Sheet Header */}
        <div className="sticky top-0 z-10 bg-[#11131B]/95 backdrop-blur-md border-b border-white/10 px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {isQuickSale
                  ? isPt
                    ? 'Cobrança avulsa · Caixa no celular'
                    : 'Cobro rápido · Caja en el teléfono'
                  : isPt
                    ? 'Receber na cadeira'
                    : 'Cobrar en la silla'}
              </span>
            </div>
            <h2 className="niche-display text-lg font-semibold text-white truncate mt-0.5">
              {appointment
                ? appointment.clientName
                : isPt
                  ? 'Novo recebimento rápido'
                  : 'Nuevo cobro sin cita'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isPt ? 'Fechar' : 'Cerrar'}
            className="h-9 w-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Success Receipt View */}
        {settledApt ? (
          <div className="p-6 text-center space-y-5">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <h3 className="niche-display text-2xl font-bold text-white">
                {isPt ? 'Recebimento confirmado!' : '¡Cobro confirmado!'}
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                {isPt
                  ? 'Financeiro, estoque e comissões atualizados automaticamente.'
                  : 'Finanzas, stock y comisiones actualizados automáticamente.'}
              </p>
            </div>

            <div className="rounded-2xl bg-black/35 border border-white/10 p-4 text-left space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">{isPt ? 'Cliente' : 'Cliente'}</span>
                <span className="font-semibold text-white">{settledApt.clientName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">{isPt ? 'Serviços' : 'Servicios'}</span>
                <span className="text-zinc-200 text-right truncate max-w-[65%]">
                  {settledApt.serviceName}
                </span>
              </div>
              {settledApt.reservedProducts && settledApt.reservedProducts.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">{isPt ? 'Produtos' : 'Productos'}</span>
                  <span className="text-zinc-200 text-right">
                    {settledApt.reservedProducts
                      .map((p) => `${p.quantity}x ${p.name}`)
                      .join(', ')}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">{isPt ? 'Método' : 'Método'}</span>
                <span className="font-medium text-emerald-300">
                  {PAYMENT_METHOD_LABELS[language][paymentMethod]}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">{isPt ? 'Recebido por' : 'Cobrado por'}</span>
                <span className="text-zinc-200">{actorName}</span>
              </div>
              <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                <span className="font-semibold text-white">
                  {isPt ? 'Valor cobrado agora' : 'Cobrado ahora'}
                </span>
                <span className="font-mono text-lg font-bold text-emerald-300 tabular-nums">
                  {formatCurrency(settledApt.settlementAmount ?? amountDueNow, currencyLang)}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {receiptWhatsappHref && (
                <a
                  href={receiptWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>
                    {isPt ? 'Enviar recibo no WhatsApp' : 'Enviar recibo por WhatsApp'}
                  </span>
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[46px] rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 font-semibold text-sm cursor-pointer"
              >
                {isPt ? 'Concluir' : 'Listo'}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-5">
            {/* QUICK SALE: Client + Services + Professional picker */}
            {isQuickSale && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                      {isPt ? 'Nome do cliente (opcional)' : 'Nombre del cliente (opcional)'}
                    </label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder={isPt ? 'Cliente avulso' : 'Cliente en local'}
                      className="w-full min-h-[42px] rounded-xl bg-black/45 border border-white/12 px-3 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400/50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                      {isPt ? 'WhatsApp p/ recibo (opcional)' : 'WhatsApp p/ recibo (opcional)'}
                    </label>
                    <input
                      type="tel"
                      value={clientWhatsapp}
                      onChange={(e) => setClientWhatsapp(e.target.value)}
                      placeholder="+55 15 99999-9999"
                      className="w-full min-h-[42px] rounded-xl bg-black/45 border border-white/12 px-3 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400/50"
                    />
                  </div>
                </div>

                {/* Professional selector for owner walk-in */}
                {business.hasProfessionals &&
                  business.professionals.length > 0 &&
                  !lockedProfessionalName && (
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">
                        {isPt ? 'Profissional que atendeu' : 'Profesional que atendió'}
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {business.professionals.map((pro) => {
                          const active = selectedProName === pro.name;
                          return (
                            <button
                              key={pro.id}
                              type="button"
                              onClick={() => setSelectedProName(pro.name)}
                              className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[var(--niche-accent-soft-strong)] border-[var(--niche-accent)] text-white'
                                  : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                              }`}
                            >
                              <User className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                              <span>{pro.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {/* Services picker for Quick Sale */}
                <div>
                  <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">
                    {isPt ? 'Serviços realizados' : 'Servicios realizados'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {business.services.map((srv) => {
                      const active = quickServiceIds.includes(srv.id);
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => toggleQuickService(srv.id)}
                          className={`rounded-xl border px-3 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-500/12 border-emerald-400/50 text-white'
                              : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                          }`}
                        >
                          <span className="text-xs font-medium truncate">{srv.name}</span>
                          <span className="font-mono text-xs font-semibold text-emerald-300 shrink-0 tabular-nums">
                            {formatCurrency(srv.price, currencyLang)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* EXISTING APPOINTMENT SUMMARY */}
            {appointment && (
              <div className="rounded-2xl bg-black/35 border border-white/10 p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-zinc-400">
                      {isPt ? 'Serviço agendado' : 'Servicio agendado'}
                    </div>
                    <div className="font-semibold text-white">{appointment.serviceName}</div>
                    {appointment.professionalName && (
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        {appointment.professionalName}
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-sm font-semibold text-white tabular-nums shrink-0">
                    {formatCurrency(appointment.price, currencyLang)}
                  </span>
                </div>

                {appointment.reservedProducts && appointment.reservedProducts.length > 0 && (
                  <div className="pt-2 border-t border-white/[0.08] space-y-1">
                    {appointment.reservedProducts.map((rp) => (
                      <div key={rp.productId} className="flex items-center justify-between text-[11px] text-zinc-300">
                        <span>
                          {rp.quantity}x {rp.name}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatCurrency(rp.price * rp.quantity, currencyLang)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {alreadyPaid > 0 && (
                  <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between text-emerald-300 font-medium">
                    <span>{isPt ? 'Sinal já pago online' : 'Anticipo ya pagado'}</span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(alreadyPaid, currencyLang)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* OPTIONAL UPSELLS: Extra services & Stock Products */}
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {!isQuickSale && business.services.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowExtrasSection((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      showExtrasSection || selectedExtraServices.length > 0
                        ? 'bg-[var(--niche-accent-soft-strong)] border-[var(--niche-accent-border)] text-white'
                        : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    <Scissors className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                    <span>
                      {isPt ? '+ Serviço extra' : '+ Servicio extra'}
                      {selectedExtraServices.length > 0 ? ` (${selectedExtraServices.length})` : ''}
                    </span>
                  </button>
                )}

                {activeProducts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowProductsSection((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      showProductsSection || addedProductsList.length > 0
                        ? 'bg-emerald-500/12 border-emerald-400/40 text-emerald-100'
                        : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    <Package className="h-3.5 w-3.5 text-emerald-400" />
                    <span>
                      {isPt ? '+ Produto do estoque' : '+ Producto del stock'}
                      {addedProductsList.length > 0 ? ` (${addedProductsList.length})` : ''}
                    </span>
                  </button>
                )}
              </div>

              {/* Extra services chips */}
              {!isQuickSale && showExtrasSection && (
                <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {business.services.map((srv) => {
                    const active = extraServiceIds.includes(srv.id);
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => toggleExtraService(srv.id)}
                        className={`rounded-xl border px-2.5 py-2 text-left flex items-center justify-between gap-2 text-xs cursor-pointer ${
                          active
                            ? 'bg-[var(--niche-accent-soft-strong)] border-[var(--niche-accent)] text-white'
                            : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.07]'
                        }`}
                      >
                        <span className="truncate">{srv.name}</span>
                        <span className="font-mono text-[11px] text-[var(--niche-accent)] shrink-0 tabular-nums">
                          +{formatCurrency(srv.price, currencyLang)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Stock products selector */}
              {showProductsSection && activeProducts.length > 0 && (
                <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-3 space-y-2">
                  {activeProducts.map((prod) => {
                    const qty = productQtyMap[prod.id] ?? 0;
                    return (
                      <div
                        key={prod.id}
                        className="flex items-center justify-between gap-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07] p-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {prod.image && (
                            <img
                              src={prod.image}
                              alt={prod.name}
                              className="h-9 w-9 rounded-lg object-cover shrink-0 border border-white/10"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-white truncate">{prod.name}</p>
                            <p className="text-[10px] text-zinc-400">
                              {formatCurrency(prod.price, currencyLang)} ·{' '}
                              {isPt ? `Estoque: ${prod.stock}` : `Stock: ${prod.stock}`}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => adjustProductQty(prod.id, -1, prod.stock)}
                            disabled={qty <= 0}
                            className="h-7 w-7 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center font-mono text-xs font-semibold tabular-nums">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustProductQty(prod.id, 1, prod.stock)}
                            disabled={qty >= prod.stock}
                            className="h-7 w-7 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/30 text-emerald-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* OPTIONAL DISCOUNT (OWNER ONLY) & TIP */}
            <div className={`grid ${actorRole === 'owner' ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
              {actorRole === 'owner' && (
                <div>
                  <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                    {isPt ? 'Desconto (opcional)' : 'Descuento (opcional)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[40px] rounded-xl bg-black/45 border border-white/12 px-3 font-mono text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400/50"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                  {isPt ? 'Gorjeta / Extra (opcional)' : 'Propina / Extra (opcional)'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={tipInput}
                  onChange={(e) => setTipInput(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[40px] rounded-xl bg-black/45 border border-white/12 px-3 font-mono text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400/50"
                />
              </div>
            </div>

            {/* AMOUNT DUE BANNER */}
            <div className="rounded-2xl bg-gradient-to-br from-emerald-500/15 via-emerald-500/[0.06] to-transparent border border-emerald-400/30 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  {isPt ? 'Saldo a receber agora' : 'Total a cobrar ahora'}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  {alreadyPaid > 0
                    ? isPt
                      ? `Total ${formatCurrency(grandTotal, currencyLang)} − sinal ${formatCurrency(alreadyPaid, currencyLang)}`
                      : `Total ${formatCurrency(grandTotal, currencyLang)} − anticipo ${formatCurrency(alreadyPaid, currencyLang)}`
                    : isPt
                      ? 'Valor integral do atendimento'
                      : 'Monto total del servicio'}
                </div>
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums shrink-0">
                {formatCurrency(amountDueNow, currencyLang)}
              </div>
            </div>

            {/* PAYMENT METHOD SELECTOR */}
            <div>
              <div className="text-[11px] font-medium text-zinc-400 mb-2">
                {isPt ? 'Forma de pagamento' : 'Forma de pago'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {availableMethods.map((method) => {
                  const active = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100'
                          : 'bg-white/[0.03] border-white/10 text-zinc-300 hover:bg-white/[0.08]'
                      }`}
                    >
                      {method === 'pix' && <QrCode className="h-3.5 w-3.5 shrink-0" />}
                      {method === 'card' && <CreditCard className="h-3.5 w-3.5 shrink-0" />}
                      {method === 'cash' && <Banknote className="h-3.5 w-3.5 shrink-0" />}
                      {method === 'transfer' && <Landmark className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate">
                        {method === 'card'
                          ? isPt
                            ? 'Cartão'
                            : 'Tarjeta'
                          : method === 'cash'
                            ? isPt
                              ? 'Dinheiro'
                              : 'Efectivo'
                            : PAYMENT_METHOD_LABELS[language][method]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* LIVE PIX QR BOX (ALWAYS ROUTED TO BUSINESS OWNER'S PIX KEY) */}
            {paymentMethod === 'pix' && amountDueNow > 0 && (
              <div className="rounded-2xl bg-black/40 border border-white/12 p-4 space-y-3">
                {qrDataUrl ? (
                  <>
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <div className="rounded-2xl bg-white p-2 shrink-0 border border-white/20 shadow-md">
                        <img
                          src={qrDataUrl}
                          alt="QR Code Pix"
                          className="w-36 h-36 sm:w-32 sm:h-32 object-contain"
                        />
                      </div>
                      <div className="flex-1 min-w-0 w-full space-y-2 text-xs">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {isPt
                              ? `Pix oficial do negócio · ${ownerAccountHolder}`
                              : `Pix oficial del negocio · ${ownerAccountHolder}`}
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-zinc-400 break-all">
                          {detectedPixType ? `${detectedPixType}: ` : ''}
                          {ownerPixKey}
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setFullscreenQr(true)}
                            className="min-h-[38px] px-2.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-100 font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                            <span>{isPt ? 'QR grande' : 'QR grande'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleCopyPix}
                            className="min-h-[38px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-white font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            {copiedPix ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{copiedPix ? (isPt ? 'Copiado!' : '¡Copiado!') : 'Copia e Cola'}</span>
                          </button>
                        </div>
                        {pixWhatsappChargeHref && (
                          <a
                            href={pixWhatsappChargeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full min-h-[36px] px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 font-medium text-[11px] inline-flex items-center justify-center gap-1.5"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>
                              {isPt ? 'Enviar Pix no WhatsApp' : 'Enviar Pix por WhatsApp'}
                            </span>
                          </a>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-amber-200/90 leading-relaxed">
                    {isPt
                      ? 'Configure a Chave Pix do negócio em Negócio → Pagamentos para gerar o QR Code automático aqui.'
                      : 'Configura la Clave Pix del negocio en Negocio → Pagos para generar el código QR automático aquí.'}
                  </p>
                )}
              </div>
            )}

            {/* CASH CHANGE CALCULATOR */}
            {paymentMethod === 'cash' && amountDueNow > 0 && (
              <div className="rounded-2xl bg-black/35 border border-white/10 p-3.5 flex items-center justify-between gap-3">
                <div className="flex-1">
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    {isPt ? 'Valor entregue pelo cliente (troco)' : 'Efectivo entregado (vuelto)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={cashGivenInput}
                    onChange={(e) => setCashGivenInput(e.target.value)}
                    placeholder={String(amountDueNow)}
                    className="w-full min-h-[38px] rounded-xl bg-black/50 border border-white/12 px-3 font-mono text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400/50"
                  />
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-zinc-400">{isPt ? 'Troco' : 'Vuelto'}</div>
                  <div className="font-mono text-base font-bold text-emerald-300 tabular-nums">
                    {formatCurrency(cashChange, currencyLang)}
                  </div>
                </div>
              </div>
            )}

            {/* PRIMARY CONFIRM BUTTON */}
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleConfirmPayment}
              className="w-full min-h-[52px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {isPt
                  ? `Confirmar recebimento · ${formatCurrency(amountDueNow, currencyLang)}`
                  : `Confirmar cobro · ${formatCurrency(amountDueNow, currencyLang)}`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

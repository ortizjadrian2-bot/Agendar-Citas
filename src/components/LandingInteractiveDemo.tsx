import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  MessageCircle,
  Package,
  Plus,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserRound,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getNicheConfig, getPresetServicesForNiche, NICHE_LIST } from '../config/niches';
import type { AppLanguage, BusinessNiche } from '../types';
import { formatProductStudioImage } from '../utils/imageUpload';
import { formatCurrency } from '../utils/scheduling';
import { NicheCardSheen, NicheGlyphIcon } from './NicheAtmosphereEffects';

type DemoMode = 'booking' | 'ai_receipt' | 'crm_whatsapp' | 'products_studio';
type AiScenarioId = 'valid' | 'review' | 'duplicate';
type DemoWaPresetId = 'reminder' | 'urgent' | 'miss_you' | 'ready';

interface LandingInteractiveDemoProps {
  language: AppLanguage;
  selectedNiche: BusinessNiche;
  onSelectNiche: (niche: BusinessNiche) => void;
  onOpenFullBookingDemo: () => void;
}

const DEMO_SLOTS = ['10:30', '12:00', '14:30', '16:00', '17:30'];

function formatCountdown(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function LandingInteractiveDemo({
  language,
  selectedNiche,
  onSelectNiche,
  onOpenFullBookingDemo,
}: LandingInteractiveDemoProps) {
  const prefersReducedMotion = useReducedMotion();
  const [mode, setMode] = useState<DemoMode>('booking');
  const [selectedServiceIdx, setSelectedServiceIdx] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<string>('12:00');
  const [bookingLocked, setBookingLocked] = useState(false);
  const [holdSeconds, setHoldSeconds] = useState(600);
  const [imgFailed, setImgFailed] = useState(false);

  // AI Receipt Simulator state
  const [aiScenario, setAiScenario] = useState<AiScenarioId>('valid');
  const [isScanning, setIsScanning] = useState(false);
  const [scanDoneKey, setScanDoneKey] = useState(0);

  // CRM + WhatsApp Simulator state
  const [selectedDemoClientIdx, setSelectedDemoClientIdx] = useState(0);
  const [selectedWaPreset, setSelectedWaPreset] = useState<DemoWaPresetId>('reminder');
  const [waSentToast, setWaSentToast] = useState(false);

  // Products + Auto-Studio Simulator state
  const [studioOptimized, setStudioOptimized] = useState(true);
  const [customStudioImage, setCustomStudioImage] = useState<string | null>(null);
  const [customRawImage, setCustomRawImage] = useState<string | null>(null);
  const [isFormattingDemoPhoto, setIsFormattingDemoPhoto] = useState(false);
  const [demoProductsStock, setDemoProductsStock] = useState<Record<string, number>>({
    'demo-prd-1': 7,
    'demo-prd-2': 3,
  });
  const [demoReservedCart, setDemoReservedCart] = useState<Record<string, number>>({});

  const nicheCfg = useMemo(() => getNicheConfig(selectedNiche), [selectedNiche]);
  const nicheServices = useMemo(
    () => getPresetServicesForNiche(selectedNiche, language).slice(0, 3),
    [selectedNiche, language]
  );

  const activeService = nicheServices[selectedServiceIdx] ?? nicheServices[0];
  const depositAmount = Math.max(5, Math.round((activeService?.price ?? 30) * 0.3));

  useEffect(() => {
    setSelectedServiceIdx(0);
    setBookingLocked(false);
    setHoldSeconds(600);
    setImgFailed(false);
  }, [selectedNiche]);

  // Live ticking countdown when simulated slot lock is active
  useEffect(() => {
    if (!bookingLocked) return;
    setHoldSeconds(600);
    const interval = window.setInterval(() => {
      setHoldSeconds((prev) => (prev > 1 ? prev - 1 : 600));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [bookingLocked]);

  const runAiScenario = (next: AiScenarioId) => {
    setAiScenario(next);
    setIsScanning(true);
    const delay = prefersReducedMotion ? 120 : 680;
    window.setTimeout(() => {
      setIsScanning(false);
      setScanDoneKey((k) => k + 1);
    }, delay);
  };

  const aiScenarioMeta = useMemo(() => {
    const isPt = language === 'pt-BR';
    const expectedText = formatCurrency(depositAmount, language);
    const partialText = formatCurrency(Math.max(1, Math.round(depositAmount * 0.6)), language);

    const map: Record<
      AiScenarioId,
      {
        tabLabel: string;
        receiptTitle: string;
        bankLabel: string;
        reference: string;
        amountShown: string;
        verdictLabel: string;
        confidence: string;
        tone: 'emerald' | 'amber' | 'red';
        headline: string;
        detail: string;
        ownerResult: string;
        checks: { label: string; ok: boolean }[];
      }
    > = {
      valid: {
        tabLabel: isPt ? 'Comprovante válido' : 'Comprobante válido',
        receiptTitle: isPt ? 'Transferência Pix concluída' : 'Transferencia completada',
        bankLabel: isPt ? 'Nubank · Pix instantâneo' : 'Zelle / Banca Móvil',
        reference: 'REF-8942-OK',
        amountShown: expectedText,
        verdictLabel: isPt ? 'Verificado pela IA' : 'Verificado por IA',
        confidence: '98%',
        tone: 'emerald',
        headline: isPt
          ? 'Pagamento confirmado e horário bloqueado automaticamente'
          : 'Pago confirmado y horario bloqueado al instante',
        detail: isPt
          ? `Valor ${expectedText} exato, destinatário confirmado e comprovante inédito.`
          : `Monto ${expectedText} exacto, destinatario verificado y comprobante único.`,
        ownerResult: isPt
          ? 'O cliente recebe o passe mágico e você recebe alerta de cita confirmada.'
          : 'El cliente recibe su pase mágico y tú recibes aviso de cita confirmada.',
        checks: [
          { label: isPt ? `Valor exato (${expectedText})` : `Monto exacto (${expectedText})`, ok: true },
          { label: isPt ? 'Destinatário coincide' : 'Destinatario coincide', ok: true },
          { label: isPt ? 'Imagem inédita (antifraude)' : 'Imagen única (antifraude)', ok: true },
        ],
      },
      review: {
        tabLabel: isPt ? 'Valor divergente' : 'Monto incompleto',
        receiptTitle: isPt ? 'Comprovante parcial' : 'Transferencia parcial',
        bankLabel: isPt ? 'Banco Inter · Pix' : 'Transferencia SPEI / Zelle',
        reference: 'REF-4410-REV',
        amountShown: partialText,
        verdictLabel: isPt ? 'Revisão em 1 clique' : 'Revisión en 1 clic',
        confidence: '64%',
        tone: 'amber',
        headline: isPt
          ? 'Espaço retido aguardando sua aprovação rápida'
          : 'Espacio retenido esperando tu aprobación rápida',
        detail: isPt
          ? `Detectado ${partialText} em vez de ${expectedText}. A IA evita aprovação cega.`
          : `Detectado ${partialText} en lugar de ${expectedText}. La IA frena la confirmación automática.`,
        ownerResult: isPt
          ? 'No seu painel aparece a foto para Aprovar ou Liberar o horário em 1 toque.'
          : 'En tu panel aparece la captura para Aprobar o Liberar el horario en 1 toque.',
        checks: [
          { label: isPt ? `Detectado ${partialText} de ${expectedText}` : `Detectado ${partialText} de ${expectedText}`, ok: false },
          { label: isPt ? 'Destinatário coincide' : 'Destinatario coincide', ok: true },
          { label: isPt ? 'Imagem inédita' : 'Imagen única', ok: true },
        ],
      },
      duplicate: {
        tabLabel: isPt ? 'Print repetido' : 'Captura repetida',
        receiptTitle: isPt ? 'Comprovante reutilizado' : 'Comprobante ya usado',
        bankLabel: isPt ? 'Mesma imagem enviada ontem' : 'Misma imagen usada ayer',
        reference: 'HASH-DUP-01',
        amountShown: expectedText,
        verdictLabel: isPt ? 'Bloqueado automaticamente' : 'Rechazado automáticamente',
        confidence: '99%',
        tone: 'red',
        headline: isPt
          ? 'Fraude bloqueada antes de ocupar sua agenda'
          : 'Intento duplicado bloqueado antes de ocupar tu agenda',
        detail: isPt
          ? 'A impressão digital desta foto já foi usada em outra reserva anterior.'
          : 'La huella digital de esta imagen ya fue utilizada en una cita anterior.',
        ownerResult: isPt
          ? 'A agenda segue livre para um cliente real sem você perder tempo.'
          : 'Tu horario sigue disponible para un cliente real sin perder tu tiempo.',
        checks: [
          { label: isPt ? `Valor visível (${expectedText})` : `Monto visible (${expectedText})`, ok: true },
          { label: isPt ? 'Destinatário coincide' : 'Destinatario coincide', ok: true },
          { label: isPt ? 'Impressão digital duplicada' : 'Huella digital duplicada', ok: false },
        ],
      },
    };
    return map[aiScenario];
  }, [aiScenario, depositAmount, language]);

  const isPt = language === 'pt-BR';

  const demoClients = useMemo(
    () =>
      isPt
        ? [
            {
              id: 'cli-1',
              name: 'Sofia Mendes',
              tag: 'Frequente · 8 visitas',
              phone: '+55 11 98412-3044',
              spent: 720,
              note: 'Prefere atendimento à tarde e chá verde. Compra óleo capilar todo mês.',
              visits: [
                { date: 'Hoje · 16:00', service: 'Hidratação + Escova', status: 'Confirmada' },
                { date: '18 Nov', service: 'Corte + Finalização', status: 'Concluída' },
                { date: '29 Out', service: 'Coloração Premium', status: 'Concluída' },
              ],
            },
            {
              id: 'cli-2',
              name: 'Mateus Oliveira',
              tag: 'Inativo +34 dias',
              phone: '+55 11 99120-8815',
              spent: 380,
              note: 'Degradê baixo na lateral e barba com toalha quente.',
              visits: [
                { date: '08 Nov', service: 'Ritual Corte + Barba', status: 'Concluída' },
                { date: '14 Out', service: 'Corte de Autor', status: 'Concluída' },
                { date: '19 Set', service: 'Corte de Autor', status: 'Concluída' },
              ],
            },
            {
              id: 'cli-3',
              name: 'Camila Rocha',
              tag: 'Com 1 falta anterior',
              phone: '+55 11 97305-1192',
              spent: 260,
              note: 'Sempre confirmar com 2h de antecedência pelo WhatsApp.',
              visits: [
                { date: 'Amanhã · 11:00', service: 'Design + Manutenção', status: 'Confirmada' },
                { date: '22 Nov', service: 'Design + Manutenção', status: 'Faltou' },
                { date: '01 Nov', service: 'Aplicação Completa', status: 'Concluída' },
              ],
            },
          ]
        : [
            {
              id: 'cli-1',
              name: 'Sofía Mendoza',
              tag: 'Frecuente · 8 visitas',
              phone: '+1 305 555 0194',
              spent: 420,
              note: 'Prefiere horarios por la tarde. Suele apartar aceite capilar al agendar.',
              visits: [
                { date: 'Hoy · 16:00', service: 'Corte + Hidratación', status: 'Confirmada' },
                { date: '18 Nov', service: 'Color + Brushing', status: 'Completada' },
                { date: '29 Oct', service: 'Corte de Autor', status: 'Completada' },
              ],
            },
            {
              id: 'cli-2',
              name: 'Mateo Valdivia',
              tag: 'Inactivo +34 días',
              phone: '+1 305 555 0142',
              spent: 285,
              note: 'Degradado bajo a tijera arriba y toalla caliente en barba.',
              visits: [
                { date: '08 Nov', service: 'Ritual Corte + Barba', status: 'Completada' },
                { date: '14 Oct', service: 'Corte de Autor', status: 'Completada' },
                { date: '19 Sep', service: 'Corte de Autor', status: 'Completada' },
              ],
            },
            {
              id: 'cli-3',
              name: 'Camila Torres',
              tag: '1 falta registrada',
              phone: '+1 305 555 0177',
              spent: 195,
              note: 'Siempre enviar recordatorio rápido 2 horas antes.',
              visits: [
                { date: 'Mañana · 11:00', service: 'Retoque + Diseño', status: 'Confirmada' },
                { date: '22 Nov', service: 'Retoque + Diseño', status: 'No asistió' },
                { date: '01 Nov', service: 'Set Completo', status: 'Completada' },
              ],
            },
          ],
    [isPt]
  );

  const activeDemoClient = demoClients[selectedDemoClientIdx] ?? demoClients[0];

  const demoWaPresets = useMemo(() => {
    const first = activeDemoClient.name.split(' ')[0];
    const bizName = nicheCfg.sampleName[language];
    return isPt
      ? [
          {
            id: 'reminder' as const,
            label: 'Lembrete',
            text: `Olá ${first}! Passando para lembrar da sua visita em ${bizName}. Já deixamos tudo preparado para você.`,
          },
          {
            id: 'urgent' as const,
            label: 'Imprevisto',
            text: `Olá ${first}, tivemos um pequeno ajuste de agenda hoje em ${bizName}. Podemos mover sua visita 20 minutinhos?`,
          },
          {
            id: 'miss_you' as const,
            label: 'Volte logo',
            text: `Oi ${first}! Faz um tempinho desde sua última visita em ${bizName}. Quer que eu reserve um horário especial esta semana?`,
          },
          {
            id: 'ready' as const,
            label: 'Pronto',
            text: `Oi ${first}! Seu atendimento e produto reservado já estão prontos te esperando aqui em ${bizName}.`,
          },
        ]
      : [
          {
            id: 'reminder' as const,
            label: 'Recordatorio',
            text: `¡Hola ${first}! Te recordamos tu cita en ${bizName}. Ya tenemos todo listo para recibirte.`,
          },
          {
            id: 'urgent' as const,
            label: 'Urgencia',
            text: `Hola ${first}, tuvimos un pequeño imprevisto hoy en ${bizName}. ¿Te queda bien mover tu cita 20 minutos?`,
          },
          {
            id: 'miss_you' as const,
            label: 'Te extrañamos',
            text: `¡Hola ${first}! Hace días que no te vemos por ${bizName}. ¿Te aparto un espacio esta semana?`,
          },
          {
            id: 'ready' as const,
            label: 'Todo listo',
            text: `¡Hola ${first}! Tu cita y tu producto apartado ya están listos esperándote en ${bizName}.`,
          },
        ];
  }, [activeDemoClient.name, isPt, language, nicheCfg.sampleName]);

  const activeWaPreset =
    demoWaPresets.find((p) => p.id === selectedWaPreset) ?? demoWaPresets[0];

  const demoProducts = useMemo(
    () =>
      isPt
        ? [
            {
              id: 'demo-prd-1',
              name: 'Pomada Matte Fixação Forte',
              subtitle: 'Acabamento seco natural · 100g',
              price: 58,
            },
            {
              id: 'demo-prd-2',
              name: 'Óleo Reparador Cedro & Argan',
              subtitle: 'Brilho leve e hidratação · 50ml',
              price: 72,
            },
          ]
        : [
            {
              id: 'demo-prd-1',
              name: 'Pomada Mate Fijación Fuerte',
              subtitle: 'Acabado natural sin brillo · 100 g',
              price: 18,
            },
            {
              id: 'demo-prd-2',
              name: 'Aceite Reparador Cedro & Argán',
              subtitle: 'Hidratación ligera diaria · 50 ml',
              price: 22,
            },
          ],
    [isPt]
  );

  const handleDemoPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsFormattingDemoPhoto(true);
    try {
      const { formattedUrl, rawPreviewUrl } = await formatProductStudioImage(file, 'studio');
      setCustomStudioImage(formattedUrl);
      setCustomRawImage(rawPreviewUrl);
      setStudioOptimized(true);
    } catch {
      // Ignore invalid image files in landing demo
    } finally {
      setIsFormattingDemoPhoto(false);
    }
  };

  const handleDemoReserveProduct = (productId: string) => {
    const currentStock = demoProductsStock[productId] ?? 0;
    if (currentStock <= 0) return;
    setDemoProductsStock((prev) => ({
      ...prev,
      [productId]: Math.max(0, (prev[productId] ?? 0) - 1),
    }));
    setDemoReservedCart((prev) => ({
      ...prev,
      [productId]: (prev[productId] ?? 0) + 1,
    }));
  };

  const totalDemoReservedUnits = Object.values(demoReservedCart).reduce((s, q) => s + q, 0);

  return (
    <div className="space-y-6">
      {/* Top interactive mode switcher (4 touchable ecosystem demos) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label={isPt ? 'Modos da demonstração' : 'Modos de demostración'}
          className="flex items-center gap-1 p-1 rounded-xl bg-[#0D1019]/90 border border-white/10 backdrop-blur-md overflow-x-auto no-scrollbar max-w-full"
        >
          {(
            [
              {
                id: 'booking' as const,
                label: isPt ? '1. Agenda por nicho' : '1. Agenda por giro',
                icon: Calendar,
              },
              {
                id: 'ai_receipt' as const,
                label: isPt ? '2. Pagos com IA' : '2. Pagos con IA',
                icon: ScanLine,
              },
              {
                id: 'crm_whatsapp' as const,
                label: isPt ? '3. Clientes + WhatsApp' : '3. Clientes + WhatsApp',
                icon: MessageCircle,
              },
              {
                id: 'products_studio' as const,
                label: isPt ? '4. Produtos + Auto-Estúdio' : '4. Productos + Auto-Estudio',
                icon: ShoppingBag,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(tab.id)}
                className={`relative h-10 px-3.5 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-[#090A0F] font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="demo-mode-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#E5B96F] shadow-[0_6px_22px_-6px_rgba(229,185,111,0.7)]"
                  />
                )}
                <Icon className="w-4 h-4 relative z-10 shrink-0" aria-hidden="true" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <motion.button
          type="button"
          whileHover={prefersReducedMotion ? undefined : { x: 2 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
          onClick={onOpenFullBookingDemo}
          className="text-xs sm:text-sm text-slate-300 hover:text-[#E5B96F] inline-flex items-center gap-1.5 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{isPt ? 'Abrir página de reservas completa' : 'Abrir página de reservas completa'}</span>
          <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </motion.button>
      </div>

      {/* Main Demo Stage wrapped in rotating precision border beam */}
      <div className="landing-beam-shell shadow-[0_28px_80px_-28px_rgba(0,0,0,0.85)]">
        <div className="landing-beam-rotor" aria-hidden="true" />
        <div className="relative rounded-[1.18rem] bg-[#0C0F18] overflow-hidden">
          {/* Dynamic niche-colored ambient top aura */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[220px] rounded-full blur-3xl opacity-20 transition-colors duration-500"
            style={{ backgroundColor: nicheCfg.accentHex }}
          />

          <AnimatePresence mode="wait">
            {mode === 'booking' ? (
              <motion.div
                key="booking-sim"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 p-5 sm:p-7 space-y-6"
              >
                {/* Niche selector strip with animated active spring highlight */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    {NICHE_LIST.map((nicheId) => {
                      const item = getNicheConfig(nicheId);
                      const active = item.id === selectedNiche;
                      const activeTextClass =
                        item.themeMode === 'light'
                          ? 'border-transparent text-white font-semibold'
                          : 'border-transparent text-[#090A0F] font-semibold';
                      return (
                        <motion.button
                          key={item.id}
                          type="button"
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                          onClick={() => onSelectNiche(item.id)}
                          className={`relative h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? activeTextClass
                              : 'bg-[#080A11] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="demo-niche-pill"
                              transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                              className="absolute inset-0 rounded-lg"
                              style={{ backgroundColor: item.accentHex }}
                            />
                          )}
                          {!active && (
                            <span
                              aria-hidden="true"
                              className="w-2.5 h-2.5 rounded-full border shrink-0 relative z-10"
                              style={{
                                backgroundColor: item.bgHex,
                                borderColor: item.accentHex,
                              }}
                            />
                          )}
                          <NicheGlyphIcon
                            niche={item.id}
                            className="w-3.5 h-3.5 relative z-10 shrink-0"
                          />
                          <span className="relative z-10">{item.label[language]}</span>
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Active theme personality summary line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center -space-x-1"
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/25"
                          style={{ backgroundColor: nicheCfg.bgHex }}
                        />
                        <span
                          className="w-3 h-3 rounded-full border border-white/25"
                          style={{ backgroundColor: nicheCfg.accentHex }}
                        />
                      </span>
                      <span className="text-slate-200 font-medium">
                        {nicheCfg.styleSummary[language]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{nicheCfg.fontLabel.split(' · ')[0]}</span>
                    </span>
                    <span className="text-slate-400">
                      {nicheCfg.themeMode === 'light'
                        ? isPt
                          ? 'Experiência Luminosa'
                          : 'Diseño Luminoso'
                        : isPt
                          ? 'Experiência Noturna'
                          : 'Diseño Nocturno'}
                    </span>
                  </div>
                </div>

                {/* Live Niche-Adaptive Canvas Preview (flips Light vs Dark, typography & corner geometry) */}
                <div
                  data-niche={selectedNiche}
                  className="niche-canvas niche-card-radius border border-[var(--niche-border)] p-4 sm:p-5 transition-colors duration-300"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                    {/* Left: Niche-authentic studio card (Editorial split for Light niches, Full-bleed moody for Dark niches) */}
                    {nicheCfg.themeMode === 'light' ? (
                      <div className="lg:col-span-5 niche-surface-strong niche-inner-radius overflow-hidden flex flex-col justify-between min-h-[278px]">
                        <div className="relative h-40 overflow-hidden bg-[var(--niche-bg)]">
                          <AnimatePresence mode="wait">
                            <motion.div
                              key={selectedNiche}
                              initial={prefersReducedMotion ? false : { opacity: 0, scale: 1.04 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                              className="absolute inset-0"
                            >
                              {!imgFailed ? (
                                <img
                                  src={nicheCfg.coverImage}
                                  alt={nicheCfg.sampleName[language]}
                                  referrerPolicy="no-referrer"
                                  onError={() => setImgFailed(true)}
                                  className="w-full h-full object-cover niche-hero-kenburns"
                                />
                              ) : (
                                <div className="w-full h-full bg-[var(--niche-accent-soft)]" />
                              )}
                            </motion.div>
                          </AnimatePresence>
                          <div
                            aria-hidden="true"
                            className="absolute bottom-0 inset-x-0 h-10 bg-gradient-to-t from-[var(--niche-surface-strong)] to-transparent"
                          />
                        </div>

                        <div className="p-4 sm:p-5 space-y-2 flex-1 flex flex-col justify-between">
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold text-[var(--niche-accent)] tracking-wide">
                              {nicheCfg.category[language]}
                            </p>
                            <h3 className="niche-display text-xl sm:text-2xl font-semibold text-[var(--niche-text)] leading-tight">
                              {nicheCfg.sampleName[language]}
                            </h3>
                            <p className="text-xs text-[var(--niche-text-muted)] leading-relaxed">
                              {nicheCfg.copy[language].heroTagline}
                            </p>
                          </div>

                          <div className="pt-2.5 border-t border-[var(--niche-border)] flex items-center justify-between text-xs text-[var(--niche-text-muted)]">
                            <span>{isPt ? 'Sinal automático (30%)' : 'Anticipo automático (30%)'}</span>
                            <span className="font-mono font-semibold text-[var(--niche-text)] tabular-nums">
                              {formatCurrency(depositAmount, language)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="lg:col-span-5 relative niche-inner-radius overflow-hidden border border-[var(--niche-border)] min-h-[278px] flex flex-col justify-end bg-[#080A11]">
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={selectedNiche}
                            initial={prefersReducedMotion ? false : { opacity: 0, scale: 1.04 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                            className="absolute inset-0"
                          >
                            {!imgFailed ? (
                              <img
                                src={nicheCfg.coverImage}
                                alt={nicheCfg.sampleName[language]}
                                referrerPolicy="no-referrer"
                                onError={() => setImgFailed(true)}
                                className="w-full h-full object-cover niche-hero-kenburns"
                              />
                            ) : (
                              <div className="w-full h-full bg-gradient-to-br from-[#1B1F2E] via-[#11141D] to-[#090A0F]" />
                            )}
                          </motion.div>
                        </AnimatePresence>
                        <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/48 to-black/15" />

                        {/* Top specular hairline tinted to active niche */}
                        <div
                          aria-hidden="true"
                          className="absolute top-0 inset-x-0 h-[2px] opacity-85 transition-colors duration-300"
                          style={{
                            background: `linear-gradient(90deg, transparent, ${nicheCfg.accentHex}, transparent)`,
                          }}
                        />

                        <div className="relative z-10 p-5 space-y-2">
                          <p
                            className="text-xs font-medium transition-colors duration-300"
                            style={{ color: nicheCfg.accentHex }}
                          >
                            {nicheCfg.category[language]}
                          </p>
                          <h3 className="niche-display text-xl sm:text-2xl font-semibold text-white">
                            {nicheCfg.sampleName[language]}
                          </h3>
                          <p className="text-xs text-slate-300">
                            {nicheCfg.copy[language].heroTagline}
                          </p>
                          <div className="pt-2.5 border-t border-white/15 flex items-center justify-between text-xs text-slate-300">
                            <span>{isPt ? 'Sinal automático (30%)' : 'Anticipo automático (30%)'}</span>
                            <span className="font-mono font-semibold text-white tabular-nums">
                              {formatCurrency(depositAmount, language)}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Right: Interactive Service + Slot + Instant Hold styled by active niche */}
                    <div className="lg:col-span-7 flex flex-col justify-between gap-5">
                      <div className="space-y-4">
                        {/* Service picker */}
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-[var(--niche-text-muted)]">
                            01. {nicheCfg.copy[language].serviceStepTitle}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {nicheServices.map((srv, idx) => {
                              const active = idx === selectedServiceIdx;
                              return (
                                <motion.button
                                  key={srv.id}
                                  type="button"
                                  whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                                  whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                                  onClick={() => {
                                    setSelectedServiceIdx(idx);
                                    setBookingLocked(false);
                                  }}
                                  className={`relative overflow-hidden p-3 niche-inner-radius border text-left transition-all cursor-pointer ${
                                    active
                                      ? 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border)] text-[var(--niche-text)] shadow-[0_10px_28px_-14px_var(--niche-accent-shadow)]'
                                      : 'niche-subcard text-[var(--niche-text)] hover:border-[var(--niche-accent-border-subtle)]'
                                  }`}
                                >
                                  <NicheCardSheen active={active} niche={selectedNiche} />
                                  <p className="relative z-10 text-xs font-semibold truncate">
                                    {srv.name}
                                  </p>
                                  <div className="relative z-10 mt-1.5 flex items-center justify-between text-xs text-[var(--niche-text-muted)] font-mono tabular-nums">
                                    <span>{srv.durationMin}m</span>
                                    <span
                                      className={
                                        active
                                          ? 'text-[var(--niche-accent)] font-semibold'
                                          : 'text-[var(--niche-text)]'
                                      }
                                    >
                                      {formatCurrency(srv.price, language)}
                                    </span>
                                  </div>
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Time slot picker */}
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-[var(--niche-text-muted)]">
                            02. {nicheCfg.copy[language].slotPromptHint}
                          </p>
                          <div className="grid grid-cols-5 gap-2">
                            {DEMO_SLOTS.map((slot) => {
                              const active = slot === selectedSlot;
                              return (
                                <motion.button
                                  key={slot}
                                  type="button"
                                  whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                                  whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                                  onClick={() => {
                                    setSelectedSlot(slot);
                                    setBookingLocked(false);
                                  }}
                                  className={`relative h-10 niche-slot-radius border font-mono text-xs tabular-nums transition-all cursor-pointer ${
                                    active
                                      ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] border-[var(--niche-accent)] font-semibold shadow-[0_6px_18px_-6px_var(--niche-accent-shadow)]'
                                      : 'niche-subcard text-[var(--niche-text)] hover:border-[var(--niche-accent-border-subtle)]'
                                  }`}
                                >
                                  {slot}
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Interactive Result Bar with live countdown */}
                      <div className="pt-4 border-t border-[var(--niche-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <AnimatePresence mode="wait">
                          {bookingLocked ? (
                            <motion.div
                              key="locked"
                              initial={prefersReducedMotion ? false : { opacity: 0, y: 6, scale: 0.98 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                              className={`flex-1 niche-inner-radius border px-4 py-3 space-y-2.5 ${
                                nicheCfg.themeMode === 'light'
                                  ? 'bg-emerald-50 border-emerald-200'
                                  : 'bg-emerald-500/10 border-emerald-500/35'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <CheckCircle2
                                    className={`w-5 h-5 shrink-0 ${
                                      nicheCfg.themeMode === 'light'
                                        ? 'text-emerald-600'
                                        : 'text-emerald-400'
                                    }`}
                                  />
                                  <div className="min-w-0">
                                    <p
                                      className={`text-xs sm:text-sm font-semibold truncate font-mono tabular-nums ${
                                        nicheCfg.themeMode === 'light'
                                          ? 'text-emerald-800'
                                          : 'text-emerald-300'
                                      }`}
                                    >
                                      {isPt
                                        ? `Horário ${selectedSlot} retido · ${formatCountdown(holdSeconds)}`
                                        : `Horario ${selectedSlot} retenido · ${formatCountdown(holdSeconds)}`}
                                    </p>
                                    <p className="text-xs text-[var(--niche-text-muted)] truncate">
                                      {activeService?.name} ·{' '}
                                      {isPt
                                        ? `Aguardando sinal de ${formatCurrency(depositAmount, language)}`
                                        : `Esperando anticipo de ${formatCurrency(depositAmount, language)}`}
                                    </p>
                                  </div>
                                </div>
                                <motion.button
                                  type="button"
                                  whileHover={prefersReducedMotion ? undefined : { scale: 1.03 }}
                                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                                  onClick={() => {
                                    setMode('ai_receipt');
                                    runAiScenario('valid');
                                  }}
                                  className="h-8 px-3 niche-btn-radius bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {isPt ? 'Validar com IA' : 'Probar pago IA'}
                                </motion.button>
                              </div>
                              {/* Animated depleting timer rail */}
                              <div
                                className={`h-1 w-full rounded-full overflow-hidden ${
                                  nicheCfg.themeMode === 'light'
                                    ? 'bg-emerald-200'
                                    : 'bg-emerald-950/80'
                                }`}
                              >
                                <motion.div
                                  className={`h-full origin-left ${
                                    nicheCfg.themeMode === 'light'
                                      ? 'bg-emerald-600'
                                      : 'bg-emerald-400'
                                  }`}
                                  animate={{ scaleX: holdSeconds / 600 }}
                                  transition={{ duration: 0.9, ease: 'linear' }}
                                />
                              </div>
                            </motion.div>
                          ) : (
                            <motion.div
                              key="unlocked"
                              initial={prefersReducedMotion ? false : { opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                              className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="text-xs text-[var(--niche-text-muted)] space-y-0.5">
                                <p className="text-[var(--niche-text)] font-semibold">
                                  {activeService?.name} ·{' '}
                                  <span className="font-mono tabular-nums">{selectedSlot}</span>
                                </p>
                                <p className="font-mono tabular-nums">
                                  {isPt
                                    ? `Total ${formatCurrency(activeService?.price ?? 0, language)} · Sinal ${formatCurrency(depositAmount, language)}`
                                    : `Total ${formatCurrency(activeService?.price ?? 0, language)} · Anticipo ${formatCurrency(depositAmount, language)}`}
                                </p>
                              </div>
                              <motion.button
                                type="button"
                                whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                                onClick={() => setBookingLocked(true)}
                                className="h-10 px-5 niche-btn-radius bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow-[0_8px_22px_-8px_var(--niche-accent-shadow)] cursor-pointer"
                              >
                                <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>
                                  {isPt ? 'Simular bloqueio de horário' : 'Simular retención de horario'}
                                </span>
                              </motion.button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : mode === 'ai_receipt' ? (
              <motion.div
                key="ai-sim"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 p-5 sm:p-7 space-y-6"
              >
                {/* Scenario selector buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {(['valid', 'review', 'duplicate'] as const).map((id) => {
                    const active = aiScenario === id;
                    const label =
                      id === 'valid'
                        ? isPt
                          ? 'Comprovante válido'
                          : 'Comprobante válido'
                        : id === 'review'
                          ? isPt
                            ? 'Valor incompleto'
                            : 'Monto incompleto'
                          : isPt
                            ? 'Print repetido'
                            : 'Captura repetida';
                    return (
                      <motion.button
                        key={id}
                        type="button"
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                        onClick={() => runAiScenario(id)}
                        className={`relative h-9 px-3.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border-transparent text-[#090A0F] font-semibold'
                            : 'bg-[#080A11] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="demo-ai-scenario-pill"
                            transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-[#E5B96F]"
                          />
                        )}
                        <span className="relative z-10">{label}</span>
                      </motion.button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                  {/* Left: Futuristic Optical Scanner Receipt Card */}
                  <div className="lg:col-span-5 relative rounded-xl bg-[#07090F] border border-white/10 p-5 overflow-hidden flex flex-col justify-between min-h-[268px]">
                    {/* Precision optical corner reticles */}
                    <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 w-3.5 h-3.5 border-t border-l border-[#E5B96F]/60" />
                    <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2.5 w-3.5 h-3.5 border-t border-r border-[#E5B96F]/60" />
                    <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-b border-l border-[#E5B96F]/60" />
                    <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-b border-r border-[#E5B96F]/60" />

                    <div className="space-y-4 relative z-10">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-[#E5B96F]" />
                          {aiScenarioMeta.bankLabel}
                        </span>
                        <span className="font-mono text-slate-300">{aiScenarioMeta.reference}</span>
                      </div>

                      <div className="py-4 border-y border-white/10 space-y-1">
                        <p className="text-xs text-slate-400">{aiScenarioMeta.receiptTitle}</p>
                        <p className="font-mono text-3xl font-semibold text-white tabular-nums">
                          {aiScenarioMeta.amountShown}
                        </p>
                        <p className="text-xs text-slate-400">
                          Para: {nicheCfg.sampleName[language]}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 flex items-center justify-between text-xs text-slate-400 relative z-10">
                      <span>{isPt ? 'Sinal esperado' : 'Anticipo esperado'}</span>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {formatCurrency(depositAmount, language)}
                      </span>
                    </div>

                    {/* Ambient subtle continuous laser or rapid active scan */}
                    {!prefersReducedMotion && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-x-0 top-0 h-16 ${
                          isScanning
                            ? 'bg-gradient-to-b from-transparent via-[#E5B96F]/40 to-transparent border-b-2 border-[#FFF1D1]'
                            : 'bg-gradient-to-b from-transparent via-[#E5B96F]/14 to-transparent border-b border-[#E5B96F]/45'
                        } landing-laser-beam`}
                      />
                    )}
                  </div>

                  {/* Right: Structured AI Verdict with Staggered Check Rows */}
                  <div className="lg:col-span-7 flex flex-col justify-between gap-4 rounded-xl bg-[#07090F] border border-white/10 p-5">
                    {isScanning ? (
                      <div className="flex-1 flex flex-col items-center justify-center py-10 gap-3 text-center">
                        <motion.div
                          animate={prefersReducedMotion ? undefined : { scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
                          transition={{ duration: 0.9, repeat: Infinity }}
                        >
                          <ScanLine className="w-8 h-8 text-[#E5B96F]" />
                        </motion.div>
                        <p className="text-sm font-medium text-white">
                          {isPt
                            ? 'Analisando valor, destinatário e autenticidade...'
                            : 'Analizando monto, destinatario y autenticidad...'}
                        </p>
                        <p className="text-xs text-slate-400">
                          {isPt
                            ? 'Verificando impressão digital contra duplicidades'
                            : 'Comprobando huella digital contra comprobantes repetidos'}
                        </p>
                      </div>
                    ) : (
                      <motion.div
                        key={scanDoneKey}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        className="space-y-4 flex-1 flex flex-col justify-between"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className={`inline-flex items-center gap-1.5 font-semibold ${
                                aiScenarioMeta.tone === 'emerald'
                                  ? 'text-emerald-400'
                                  : aiScenarioMeta.tone === 'amber'
                                    ? 'text-amber-400'
                                    : 'text-red-400'
                              }`}
                            >
                              {aiScenarioMeta.tone === 'emerald' ? (
                                <ShieldCheck className="w-4 h-4 shrink-0" />
                              ) : aiScenarioMeta.tone === 'amber' ? (
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                              ) : (
                                <XCircle className="w-4 h-4 shrink-0" />
                              )}
                              {aiScenarioMeta.verdictLabel}
                            </span>
                            <span className="font-mono text-slate-400 tabular-nums">
                              {isPt ? 'Confiança:' : 'Confianza:'} {aiScenarioMeta.confidence}
                            </span>
                          </div>

                          <h3 className="font-display text-lg sm:text-xl font-semibold text-white leading-snug">
                            {aiScenarioMeta.headline}
                          </h3>
                          <p className="text-sm text-slate-300 leading-relaxed">
                            {aiScenarioMeta.detail}
                          </p>

                          {/* Sequential optical audit rows */}
                          <div className="pt-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {aiScenarioMeta.checks.map((chk, idx) => (
                              <motion.div
                                key={chk.label}
                                initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ duration: 0.2, delay: idx * 0.07 }}
                                className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                                  chk.ok
                                    ? 'bg-emerald-500/8 border-emerald-500/25 text-emerald-200'
                                    : 'bg-red-500/8 border-red-500/25 text-red-200'
                                }`}
                              >
                                {chk.ok ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                ) : (
                                  <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                                )}
                                <span className="truncate">{chk.label}</span>
                              </motion.div>
                            ))}
                          </div>
                        </div>

                        <div className="pt-4 border-t border-white/10 space-y-2">
                          <p className="text-xs text-slate-300 flex items-center gap-2">
                            <ShieldAlert className="w-4 h-4 text-[#E5B96F] shrink-0" />
                            <span>{aiScenarioMeta.ownerResult}</span>
                          </p>
                          <div className="flex items-center gap-4 text-xs text-slate-400 pt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              {isPt ? 'Mercado Pago + Pix' : 'Stripe + Transferencia'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{isPt ? 'Zero agendamento sem pagamento' : 'Cero citas sin verificar'}</span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </div>
              </motion.div>
            ) : mode === 'crm_whatsapp' ? (
              <motion.div
                key="crm-sim"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
              >
                {/* Left: Clickable Client Directory List */}
                <div className="lg:col-span-5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-medium text-slate-200">
                      {isPt ? 'Diretório automático de clientes' : 'Directorio automático de clientes'}
                    </span>
                    <span className="font-mono tabular-nums">{demoClients.length}</span>
                  </div>
                  <div className="space-y-2">
                    {demoClients.map((cli, idx) => {
                      const active = idx === selectedDemoClientIdx;
                      return (
                        <button
                          key={cli.id}
                          type="button"
                          onClick={() => {
                            setSelectedDemoClientIdx(idx);
                            setWaSentToast(false);
                          }}
                          className={`w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                            active
                              ? 'bg-[#E5B96F]/12 border-[#E5B96F]/55 text-white'
                              : 'bg-[#07090F] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                                active
                                  ? 'bg-[#E5B96F] text-[#090A0F]'
                                  : 'bg-white/[0.06] text-slate-300'
                              }`}
                            >
                              <UserRound className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-white truncate">{cli.name}</p>
                              <p className="text-[11px] text-slate-400 truncate">{cli.tag}</p>
                            </div>
                          </div>
                          <span className="font-mono text-xs text-[#E5B96F] tabular-nums shrink-0">
                            {formatCurrency(cli.spent, language)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Selected Client Visit History + 1-Click Preset WhatsApp Composer */}
                <div className="lg:col-span-7 rounded-xl bg-[#07090F] border border-white/10 p-5 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/10">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-white">
                          {activeDemoClient.name}
                        </h3>
                        <p className="font-mono text-xs text-slate-400 tabular-nums">
                          {activeDemoClient.phone}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-[#E5B96F]">
                        {activeDemoClient.tag}
                      </span>
                    </div>

                    {/* Visit History */}
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-slate-400">
                        {isPt ? 'Histórico recente de visitas' : 'Historial reciente de visitas'}
                      </p>
                      <div className="divide-y divide-white/[0.07] rounded-xl bg-white/[0.02] border border-white/[0.07]">
                        {activeDemoClient.visits.map((v) => (
                          <div
                            key={`${v.date}-${v.service}`}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-slate-200 truncate">{v.service}</span>
                            <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                              {v.date} · <span className="text-emerald-300">{v.status}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-400 italic pt-1">
                        {isPt ? 'Nota privada:' : 'Nota privada:'} “{activeDemoClient.note}”
                      </p>
                    </div>

                    {/* Preset WhatsApp Messages */}
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-medium text-slate-400">
                        {isPt
                          ? 'Escolha uma mensagem pronta para enviar no WhatsApp:'
                          : 'Elige un mensaje predeterminado listo para WhatsApp:'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {demoWaPresets.map((preset) => {
                          const active = preset.id === activeWaPreset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setSelectedWaPreset(preset.id);
                                setWaSentToast(false);
                              }}
                              className={`h-8 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 font-semibold'
                                  : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/25 p-3.5 text-xs sm:text-sm text-emerald-100 leading-relaxed">
                        {activeWaPreset.text}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                    <span className="text-xs text-slate-400">
                      {waSentToast
                        ? isPt
                          ? 'WhatsApp aberto com texto preenchido em 1 clique!'
                          : '¡Mensaje listo para enviarse por WhatsApp en 1 toque!'
                        : isPt
                          ? 'Zero digitação repetitiva no dia a dia'
                          : 'Sin escribir lo mismo una y otra vez'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setWaSentToast(true)}
                      className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>
                        {waSentToast
                          ? isPt
                            ? 'Mensagem pronta!'
                            : '¡Mensaje listo!'
                          : isPt
                            ? 'Simular envio no WhatsApp'
                            : 'Probar botón de WhatsApp'}
                      </span>
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="products-sim"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
              >
                {/* Left: Live Auto-Studio 4:3 Photo Framing Playground (works with user's OWN photo!) */}
                <div className="lg:col-span-5 rounded-xl bg-[#07090F] border border-white/10 p-4 sm:p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E5B96F]">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isPt ? 'Auto-Estúdio 4:3 automático' : 'Auto-Estudio 4:3 automático'}
                        </span>
                      </span>

                      <div className="inline-flex rounded-lg bg-white/[0.05] border border-white/10 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setStudioOptimized(false)}
                          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                            !studioOptimized
                              ? 'bg-white/15 text-white font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {isPt ? 'Foto crua' : 'Foto normal'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setStudioOptimized(true)}
                          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                            studioOptimized
                              ? 'bg-[#E5B96F] text-[#090A0F] font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {isPt ? 'Auto-Estúdio' : 'Auto-Estudio'}
                        </button>
                      </div>
                    </div>

                    {/* 4:3 Interactive Before / After Frame */}
                    <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden border border-white/10 bg-[#121520]">
                      {customStudioImage ? (
                        <img
                          src={studioOptimized ? customStudioImage : (customRawImage ?? customStudioImage)}
                          alt="Product preview"
                          className={`w-full h-full transition-all duration-300 ${
                            studioOptimized ? 'object-cover' : 'object-contain rotate-2 scale-90 opacity-85'
                          }`}
                        />
                      ) : (
                        <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                          {studioOptimized ? (
                            <>
                              <img
                                src={nicheCfg.coverImage}
                                alt="Studio backdrop"
                                className="absolute inset-0 w-full h-full object-cover scale-125 blur-xl opacity-45"
                              />
                              <div className="absolute inset-0 bg-gradient-to-b from-white/[0.06] via-transparent to-black/60" />
                              <div className="relative z-10 h-[82%] aspect-[3/4] rounded-xl overflow-hidden border border-white/20 shadow-[0_18px_36px_rgba(0,0,0,0.65)] bg-gradient-to-b from-[#2a2f42] to-[#11141e] flex flex-col items-center justify-center p-4 text-center">
                                <Package className="w-8 h-8 text-[#E5B96F] mb-2" />
                                <span className="font-display text-xs font-semibold text-white">
                                  {demoProducts[0].name}
                                </span>
                                <span className="mt-1 font-mono text-[10px] text-[#E5B96F]">
                                  4:3 STUDIO FIT
                                </span>
                              </div>
                            </>
                          ) : (
                            <div className="w-full h-full bg-[#1a1d26] flex items-center justify-center p-4">
                              <div className="h-[72%] aspect-[9/16] -rotate-3 rounded-md border border-dashed border-white/20 bg-black/50 flex flex-col items-center justify-center p-2 text-center opacity-75">
                                <Package className="w-6 h-6 text-slate-400 mb-1" />
                                <span className="text-[10px] text-slate-400">
                                  {isPt ? 'Foto vertical de celular' : 'Foto vertical de celular'}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {isPt
                        ? 'Qualquer foto tirada com o celular vira automaticamente um card uniforme de catálogo 4:3 sem cortar frascos ou embalagens.'
                        : 'Cualquier foto tomada con tu celular se convierte sola en una tarjeta uniforme 4:3 de catálogo sin recortar frascos ni botellas.'}
                    </p>
                  </div>

                  <label className="w-full h-10 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer">
                    <Camera className="w-4 h-4 text-[#E5B96F] shrink-0" />
                    <span>
                      {isFormattingDemoPhoto
                        ? isPt
                          ? 'Ajustando sua foto...'
                          : 'Ajustando tu foto...'
                        : isPt
                          ? 'Testar agora com uma foto sua'
                          : 'Probar ahora con una foto tuya'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleDemoPhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Right: Interactive Reserve-for-Pickup Product Cards + Stock Deduction */}
                <div className="lg:col-span-7 rounded-xl bg-[#07090F] border border-white/10 p-5 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-white">
                          {isPt
                            ? 'Venda produtos junto com a visita'
                            : 'Vende productos junto a cada cita'}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {isPt
                            ? 'Toque em “Reservar” para ver o estoque diminuir na hora e aparecer no passe mágico.'
                            : 'Toca “Apartar” para ver cómo baja el stock al instante y aparece en el pase mágico.'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {demoProducts.map((prod) => {
                        const stockLeft = demoProductsStock[prod.id] ?? 0;
                        const reservedQty = demoReservedCart[prod.id] ?? 0;
                        return (
                          <div
                            key={prod.id}
                            className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                              reservedQty > 0
                                ? 'bg-[#E5B96F]/10 border-[#E5B96F]/45'
                                : 'bg-white/[0.02] border-white/10'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-sm font-semibold text-white leading-snug">
                                  {prod.name}
                                </p>
                                <span className="font-mono text-sm font-bold text-[#E5B96F] tabular-nums shrink-0">
                                  {formatCurrency(prod.price, language)}
                                </span>
                              </div>
                              <p className="text-xs text-slate-400">{prod.subtitle}</p>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                              <span
                                className={`font-mono text-xs tabular-nums ${
                                  stockLeft === 0
                                    ? 'text-rose-300'
                                    : stockLeft <= 2
                                      ? 'text-amber-300'
                                      : 'text-emerald-300'
                                }`}
                              >
                                {stockLeft === 0
                                  ? isPt
                                    ? 'Esgotado'
                                    : 'Agotado'
                                  : isPt
                                    ? `${stockLeft} em estoque`
                                    : `${stockLeft} en stock`}
                              </span>
                              <button
                                type="button"
                                disabled={stockLeft === 0}
                                onClick={() => handleDemoReserveProduct(prod.id)}
                                className="h-8 px-3 rounded-lg bg-[#E5B96F] hover:bg-[#f0ca86] disabled:opacity-35 text-[#090A0F] text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>
                                  {reservedQty > 0
                                    ? isPt
                                      ? `Reservado (${reservedQty})`
                                      : `Apartado (${reservedQty})`
                                    : isPt
                                      ? 'Reservar'
                                      : 'Apartar'}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-emerald-200 inline-flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>
                        {totalDemoReservedUnits > 0
                          ? isPt
                            ? `${totalDemoReservedUnits} produto(s) reservado(s) para retirar na visita · Estoque atualizado!`
                            : `${totalDemoReservedUnits} producto(s) apartado(s) para recoger en la cita · ¡Stock descontado!`
                          : isPt
                            ? 'Se o cliente cancelar a cita, o estoque volta automaticamente.'
                            : 'Si el cliente cancela la cita, el stock se repone automáticamente.'}
                      </span>
                    </span>
                    <span className="font-mono text-emerald-300 font-semibold">
                      {isPt ? '+ Venda balcão em 1 toque' : '+ Venta mostrador en 1 toque'}
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  KeyRound,
  Mail,
  MessageSquare,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Webhook,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  AutomationDeliveryChannel,
  AutomationDeliveryLog,
  AutomationFlowId,
  BusinessAutomationConfig,
} from '../types';

interface AdminAutomationsCardProps {
  onSaved: (message: string) => void;
}

function createDefaultAutomations(googleMapsUrl?: string, lang?: string): BusinessAutomationConfig {
  return {
    flows: {
      whatsapp_meta: {
        enabled: false,
        phoneNumberId: '',
        accessToken: '',
        templateConfirmation: 'turno_confirmacion',
        templateReminder: 'turno_recordatorio',
        templateCancellation: 'turno_cancelacion',
        templateLanguageCode: lang === 'pt-BR' ? 'pt_BR' : 'es',
        sendOnCreated: true,
        sendReminder2h: true,
        sendOnCancelled: false,
      },
      email_resend: {
        enabled: false,
        apiKey: '',
        fromEmail: '',
        fromName: '',
        sendOnCreated: true,
        sendOnRescheduled: true,
        sendOnCancelled: true,
        sendReminder2h: true,
      },
      google_review: {
        enabled: false,
        googleReviewUrl: googleMapsUrl || '',
        delayMinutes: 60,
        channel: 'whatsapp_meta',
        customMessage: '',
      },
      client_reactivation: {
        enabled: false,
        inactiveDays: 30,
        channel: 'whatsapp_meta',
        customMessage: '',
      },
      custom_webhook: {
        enabled: false,
        url: '',
        secret: '',
        events: {
          'appointment.created': true,
          'appointment.rescheduled': true,
          'appointment.cancelled': true,
          'appointment.completed': true,
          'appointment.reminder_2h': true,
        },
      },
    },
  };
}

function mergeWithDefaults(
  saved: BusinessAutomationConfig | undefined,
  googleMapsUrl?: string,
  lang?: string
): BusinessAutomationConfig {
  const base = createDefaultAutomations(googleMapsUrl, lang);
  const f = saved?.flows ?? {};
  return {
    updatedAt: saved?.updatedAt,
    flows: {
      whatsapp_meta: { ...base.flows.whatsapp_meta!, ...(f.whatsapp_meta ?? {}) },
      email_resend: { ...base.flows.email_resend!, ...(f.email_resend ?? {}) },
      google_review: {
        ...base.flows.google_review!,
        ...(f.google_review ?? {}),
        googleReviewUrl: f.google_review?.googleReviewUrl || googleMapsUrl || '',
      },
      client_reactivation: { ...base.flows.client_reactivation!, ...(f.client_reactivation ?? {}) },
      custom_webhook: {
        ...base.flows.custom_webhook!,
        ...(f.custom_webhook ?? {}),
        events: {
          ...base.flows.custom_webhook!.events,
          ...(f.custom_webhook?.events ?? {}),
        },
      },
    },
  };
}

export function AdminAutomationsCard({ onSaved }: AdminAutomationsCardProps) {
  const { language, business, updateBusinessProfile } = useApp();
  const isPt = language === 'pt-BR';

  const [draft, setDraft] = useState<BusinessAutomationConfig>(() =>
    mergeWithDefaults(business.automations, business.landingPage?.googleMapsUrl, business.language)
  );
  const [expandedFlow, setExpandedFlow] = useState<AutomationFlowId | null>(null);
  const [flowError, setFlowError] = useState<Partial<Record<AutomationFlowId, string>>>({});
  const [flowFeedback, setFlowFeedback] = useState<
    Partial<Record<AutomationFlowId, { ok: boolean; text: string }>>
  >({});
  const [busyFlow, setBusyFlow] = useState<AutomationFlowId | null>(null);
  const [logs, setLogs] = useState<AutomationDeliveryLog[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [testEmailTarget, setTestEmailTarget] = useState('');
  const [testWaTarget, setTestWaTarget] = useState(business.whatsapp || '');

  useEffect(() => {
    setDraft(
      mergeWithDefaults(business.automations, business.landingPage?.googleMapsUrl, business.language)
    );
  }, [business.automations, business.landingPage?.googleMapsUrl, business.language]);

  useEffect(() => {
    if (!business.slug || business.id === 'biz-demo') return;
    let cancelled = false;
    void fetch(`/api/public/businesses/${encodeURIComponent(business.slug)}/automations/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: business.pin }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.logs)) setLogs(data.logs);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [business.id, business.slug, business.pin]);

  const persistAutomations = (next: BusinessAutomationConfig, toastMsg: string) => {
    setDraft(next);
    updateBusinessProfile({ automations: next });
    onSaved(toastMsg);
  };

  const validateFlowBeforeEnable = (flowId: AutomationFlowId, cfg: BusinessAutomationConfig): string | null => {
    const f = cfg.flows;
    if (flowId === 'whatsapp_meta') {
      const wa = f.whatsapp_meta;
      const hasToken = Boolean(wa?.accessToken?.trim() || wa?.hasAccessToken);
      if (!wa?.phoneNumberId?.trim() || !hasToken) {
        return isPt
          ? 'Preencha o ID do número e a Chave da Meta antes de ligar.'
          : 'Escribe el ID de tu número y tu Clave de Meta antes de encenderlo.';
      }
    }
    if (flowId === 'email_resend') {
      const em = f.email_resend;
      const hasKey = Boolean(em?.apiKey?.trim() || em?.hasApiKey);
      if (!hasKey || !em?.fromEmail?.trim()) {
        return isPt
          ? 'Preencha a chave do Resend e o seu e-mail de envio antes de ligar.'
          : 'Escribe la clave de tu cuenta Resend y tu correo de envío antes de encenderlo.';
      }
    }
    if (flowId === 'google_review') {
      const rev = f.google_review;
      if (!rev?.googleReviewUrl?.trim()) {
        return isPt
          ? 'Cole o link de avaliações do seu negócio no Google Maps.'
          : 'Pega el enlace de reseñas de tu negocio en Google Maps.';
      }
      const ch = rev.channel ?? 'whatsapp_meta';
      if (ch === 'whatsapp_meta' && !f.whatsapp_meta?.enabled) {
        return isPt
          ? 'Ligue primeiro o WhatsApp Automático Oficial (acima) ou escolha enviar por E-mail.'
          : 'Enciende primero el WhatsApp Automático Oficial (arriba) o elige enviarlo por Correo.';
      }
      if (ch === 'email_resend' && !f.email_resend?.enabled) {
        return isPt
          ? 'Ligue primeiro os E-mails Automáticos (acima) ou escolha enviar por WhatsApp.'
          : 'Enciende primero los Correos Automáticos (arriba) o elige enviarlo por WhatsApp.';
      }
    }
    if (flowId === 'client_reactivation') {
      const react = f.client_reactivation;
      const ch = react?.channel ?? 'whatsapp_meta';
      if (ch === 'whatsapp_meta' && !f.whatsapp_meta?.enabled) {
        return isPt
          ? 'Ligue primeiro o WhatsApp Automático Oficial (acima) ou escolha enviar por E-mail.'
          : 'Enciende primero el WhatsApp Automático Oficial (arriba) o elige enviarlo por Correo.';
      }
      if (ch === 'email_resend' && !f.email_resend?.enabled) {
        return isPt
          ? 'Ligue primeiro os E-mails Automáticos (acima) ou escolha enviar por WhatsApp.'
          : 'Enciende primero los Correos Automáticos (arriba) o elige enviarlo por WhatsApp.';
      }
    }
    if (flowId === 'custom_webhook') {
      const url = f.custom_webhook?.url?.trim() || '';
      if (!/^https?:\/\//i.test(url)) {
        return isPt
          ? 'Cole um endereço válido começando com https://.'
          : 'Pega un enlace válido que empiece con https://.';
      }
    }
    return null;
  };

  const handleToggleSwitch = (flowId: AutomationFlowId) => {
    const current = draft.flows[flowId];
    const isCurrentlyEnabled = Boolean(current?.enabled);
    setFlowError((prev) => ({ ...prev, [flowId]: undefined }));

    if (isCurrentlyEnabled) {
      const next: BusinessAutomationConfig = {
        ...draft,
        flows: {
          ...draft.flows,
          [flowId]: { ...current, enabled: false },
        },
      };
      persistAutomations(
        next,
        isPt ? 'Opção desligada.' : 'Opción apagada.'
      );
      return;
    }

    const err = validateFlowBeforeEnable(flowId, draft);
    if (err) {
      setExpandedFlow(flowId);
      setFlowError((prev) => ({ ...prev, [flowId]: err }));
      return;
    }

    const next: BusinessAutomationConfig = {
      ...draft,
      flows: {
        ...draft.flows,
        [flowId]: { ...current, enabled: true },
      },
    };
    persistAutomations(
      next,
      isPt ? 'Ativado com sucesso!' : '¡Activado correctamente!'
    );
  };

  const handleSaveAndActivate = (flowId: AutomationFlowId) => {
    const err = validateFlowBeforeEnable(flowId, draft);
    if (err) {
      setFlowError((prev) => ({ ...prev, [flowId]: err }));
      return;
    }
    setFlowError((prev) => ({ ...prev, [flowId]: undefined }));
    const current = draft.flows[flowId];
    const next: BusinessAutomationConfig = {
      ...draft,
      flows: {
        ...draft.flows,
        [flowId]: { ...current, enabled: true },
      },
    };
    persistAutomations(
      next,
      isPt ? 'Dados salvos e opção ativada!' : '¡Datos guardados y opción activada!'
    );
  };

  const handleSaveDraftOnly = (flowId: AutomationFlowId) => {
    setFlowError((prev) => ({ ...prev, [flowId]: undefined }));
    persistAutomations(
      draft,
      isPt ? 'Dados salvos.' : 'Datos guardados.'
    );
  };

  const handleTestFlow = async (flowId: AutomationFlowId) => {
    setBusyFlow(flowId);
    setFlowFeedback((prev) => ({ ...prev, [flowId]: undefined }));
    try {
      updateBusinessProfile({ automations: draft });
      await new Promise((r) => setTimeout(r, 350));

      const res = await fetch(
        `/api/public/businesses/${encodeURIComponent(business.slug)}/automations/test`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pin: business.pin,
            flowId,
            testTarget: {
              clientWhatsapp: testWaTarget,
              clientEmail: testEmailTarget,
            },
          }),
        }
      );
      const data = await res.json();
      if (Array.isArray(data.logs)) setLogs(data.logs);
      setFlowFeedback((prev) => ({
        ...prev,
        [flowId]: {
          ok: Boolean(data.ok),
          text: data.message || (data.ok ? 'OK' : 'Error'),
        },
      }));
    } catch {
      setFlowFeedback((prev) => ({
        ...prev,
        [flowId]: {
          ok: false,
          text: isPt ? 'Não foi possível testar agora. Tente novamente.' : 'No se pudo probar ahora. Intenta de nuevo.',
        },
      }));
    } finally {
      setBusyFlow(null);
    }
  };

  const handleRunReactivationNow = async () => {
    setBusyFlow('client_reactivation');
    setFlowFeedback((prev) => ({ ...prev, client_reactivation: undefined }));
    try {
      const res = await fetch(
        `/api/public/businesses/${encodeURIComponent(business.slug)}/automations/reactivation-run`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: business.pin }),
        }
      );
      const data = await res.json();
      if (Array.isArray(data.logs)) setLogs(data.logs);
      setFlowFeedback((prev) => ({
        ...prev,
        client_reactivation: {
          ok: Boolean(data.ok),
          text: data.message || 'Completado.',
        },
      }));
    } catch {
      setFlowFeedback((prev) => ({
        ...prev,
        client_reactivation: {
          ok: false,
          text: isPt ? 'Erro ao enviar campanha.' : 'Error enviando los mensajes.',
        },
      }));
    } finally {
      setBusyFlow(null);
    }
  };

  const wa = draft.flows.whatsapp_meta!;
  const em = draft.flows.email_resend!;
  const rev = draft.flows.google_review!;
  const react = draft.flows.client_reactivation!;
  const wh = draft.flows.custom_webhook!;

  const mainCards: Array<{
    id: AutomationFlowId;
    title: string;
    subtitle: string;
    costBadge: string;
    costTone: 'paid' | 'freemium' | 'free';
    Icon: typeof MessageSquare;
    enabled: boolean;
  }> = [
    {
      id: 'whatsapp_meta',
      title: isPt ? 'WhatsApp Automático Oficial' : 'WhatsApp Automático Oficial',
      subtitle: isPt
        ? 'Confirma a cita e lembra o cliente 2 horas antes direto no WhatsApp.'
        : 'Confirma la cita y le recuerda al cliente 2 horas antes directo a su WhatsApp.',
      costBadge: isPt ? 'Conta da Meta (pago por uso)' : 'Cuenta de Meta (de pago)',
      costTone: 'paid',
      Icon: MessageSquare,
      enabled: wa.enabled,
    },
    {
      id: 'email_resend',
      title: isPt ? 'Correios Automáticos + Calendário' : 'Correos Automáticos + Calendario',
      subtitle: isPt
        ? 'Manda confirmação e lembrete por e-mail com botão para salvar no calendário.'
        : 'Manda confirmación y recordatorio por correo con botón para guardar en el calendario.',
      costBadge: isPt ? 'Grátis até 3.000/mês' : 'Gratis hasta 3,000/mes',
      costTone: 'freemium',
      Icon: Mail,
      enabled: em.enabled,
    },
    {
      id: 'google_review',
      title: isPt ? 'Pedir Avaliação 5 Estrelas no Google' : 'Pedir Reseñas 5 Estrellas en Google',
      subtitle: isPt
        ? 'Após cada atendimento concluído, convida o cliente a avaliar seu negócio no Google Maps.'
        : 'Después de cada cita completada, invita al cliente a dejarte una reseña en Google Maps.',
      costBadge: isPt ? 'Usa seu WhatsApp ou E-mail' : 'Usa tu WhatsApp o Correo',
      costTone: 'free',
      Icon: Star,
      enabled: rev.enabled,
    },
    {
      id: 'client_reactivation',
      title: isPt ? 'Recuperar Clientes que não Voltam' : 'Recuperar Clientes que no Vuelven',
      subtitle: isPt
        ? 'Envia um convite de "Sentimos sua falta!" para clientes que estão há semanas sem agendar.'
        : 'Envía un mensaje de "¡Te extrañamos!" a clientes que llevan semanas sin reservar.',
      costBadge: isPt ? 'Usa seu WhatsApp ou E-mail' : 'Usa tu WhatsApp o Correo',
      costTone: 'free',
      Icon: Sparkles,
      enabled: react.enabled,
    },
  ];

  const renderBadgeClass = (tone: 'paid' | 'freemium' | 'free') => {
    if (tone === 'paid') return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    if (tone === 'freemium') return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  };

  const renderFlowGuide = (flowId: AutomationFlowId) => {
    if (flowId === 'whatsapp_meta') {
      return (
        <div className="space-y-4">
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3.5 text-xs text-amber-200 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
            <div className="space-y-1">
              <div className="font-semibold">
                {isPt
                  ? 'Importante: este serviço é pago direto à Meta (WhatsApp Oficial)'
                  : 'Importante: este servicio se paga directo a Meta (WhatsApp Oficial)'}
              </div>
              <p className="text-amber-100/80 leading-relaxed">
                {isPt
                  ? 'Só usamos o WhatsApp oficial para nunca bloquear seu número. Você conecta sua própria conta e a Meta cobra apenas alguns centavos por mensagem enviada.'
                  : 'Solo usamos el WhatsApp oficial para que nunca te bloqueen el número. Conectas tu propia cuenta y Meta te cobra solo centavos por mensaje enviado.'}
              </p>
            </div>
          </div>

          <ol className="text-xs text-zinc-300 space-y-1.5 list-decimal list-inside bg-black/25 rounded-2xl p-3.5 border border-white/[0.06]">
            <li>
              {isPt ? 'Entre na sua conta em ' : 'Entra a tu cuenta en '}
              <a
                href="https://developers.facebook.com/apps/"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--niche-accent)] underline inline-flex items-center gap-0.5"
              >
                Meta Business <ExternalLink className="h-3 w-3" />
              </a>
              {isPt ? ' e ative o WhatsApp.' : ' y activa WhatsApp.'}
            </li>
            <li>
              {isPt
                ? 'Copie o "ID do número" e a "Chave de acesso" e cole nos campos abaixo.'
                : 'Copia tu "ID del número" y tu "Clave de acceso" y pégalos abajo.'}
            </li>
            <li>
              {isPt
                ? 'Clique em "Salvar e Ativar" e faça um envio de teste.'
                : 'Pulsa "Guardar y Activar" y haz una prueba.'}
            </li>
          </ol>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt ? 'ID do seu número na Meta *' : 'ID de tu número en Meta *'}
              </label>
              <input
                type="text"
                value={wa.phoneNumberId ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      whatsapp_meta: { ...prev.flows.whatsapp_meta!, phoneNumberId: e.target.value },
                    },
                  }))
                }
                placeholder="Ej: 109876543210987"
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1 flex items-center justify-between">
                <span>{isPt ? 'Chave de acesso da Meta *' : 'Clave de acceso de Meta *'}</span>
                {wa.hasAccessToken && (
                  <span className="text-[10px] text-emerald-300 flex items-center gap-1">
                    <KeyRound className="h-3 w-3" />
                    {isPt ? 'Salva' : 'Guardada'}
                  </span>
                )}
              </label>
              <input
                type="password"
                value={wa.accessToken ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      whatsapp_meta: { ...prev.flows.whatsapp_meta!, accessToken: e.target.value },
                    },
                  }))
                }
                placeholder="EAAG..."
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt ? 'Nome da mensagem de confirmação' : 'Nombre del mensaje de confirmación'}
              </label>
              <input
                type="text"
                value={wa.templateConfirmation ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      whatsapp_meta: {
                        ...prev.flows.whatsapp_meta!,
                        templateConfirmation: e.target.value,
                      },
                    },
                  }))
                }
                placeholder="turno_confirmacion"
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt ? 'Nome do lembrete (2h antes)' : 'Nombre del recordatorio (2h antes)'}
              </label>
              <input
                type="text"
                value={wa.templateReminder ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      whatsapp_meta: {
                        ...prev.flows.whatsapp_meta!,
                        templateReminder: e.target.value,
                      },
                    },
                  }))
                }
                placeholder="turno_recordatorio"
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="tel"
              value={testWaTarget}
              onChange={(e) => setTestWaTarget(e.target.value)}
              placeholder="+55 11 99999 9999"
              className="flex-1 min-w-[160px] rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs text-zinc-200"
            />
            <button
              type="button"
              disabled={busyFlow === 'whatsapp_meta'}
              onClick={() => void handleTestFlow('whatsapp_meta')}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {isPt ? 'Fazer teste' : 'Probar envío'}
            </button>
          </div>
        </div>
      );
    }

    if (flowId === 'email_resend') {
      return (
        <div className="space-y-4">
          <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 p-3.5 text-xs text-sky-200 flex items-start gap-2.5">
            <Mail className="h-4 w-4 shrink-0 mt-0.5 text-sky-300" />
            <div>
              <div className="font-semibold">
                {isPt
                  ? 'Grátis até 3.000 e-mails por mês com sua conta Resend'
                  : 'Gratis hasta 3,000 correos al mes con tu cuenta Resend'}
              </div>
              <p className="text-sky-100/80 mt-0.5 leading-relaxed">
                {isPt
                  ? 'Quando você ativa esta opção, sua página de reserva passa a pedir o e-mail opcional do cliente para enviar a confirmação.'
                  : 'Cuando activas esta opción, tu página de reserva pide el correo opcional del cliente para mandarle su confirmación.'}
              </p>
            </div>
          </div>

          <ol className="text-xs text-zinc-300 space-y-1.5 list-decimal list-inside bg-black/25 rounded-2xl p-3.5 border border-white/[0.06]">
            <li>
              {isPt ? 'Crie sua conta grátis em ' : 'Crea tu cuenta gratis en '}
              <a
                href="https://resend.com/api-keys"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--niche-accent)] underline inline-flex items-center gap-0.5"
              >
                resend.com <ExternalLink className="h-3 w-3" />
              </a>
              .
            </li>
            <li>
              {isPt
                ? 'Crie uma chave (começa com re_...) e cole aqui embaixo.'
                : 'Crea una clave (empieza con re_...) y pégala abajo.'}
            </li>
            <li>
              {isPt
                ? 'Escreva o e-mail que vai aparecer como remetente (ex: agenda@seunegocio.com).'
                : 'Escribe el correo desde el que se enviarán los mensajes (ej: citas@tunegocio.com).'}
            </li>
          </ol>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1 flex items-center justify-between">
                <span>{isPt ? 'Chave da sua conta Resend *' : 'Clave de tu cuenta Resend *'}</span>
                {em.hasApiKey && (
                  <span className="text-[10px] text-emerald-300 flex items-center gap-1">
                    <KeyRound className="h-3 w-3" />
                    {isPt ? 'Salva' : 'Guardada'}
                  </span>
                )}
              </label>
              <input
                type="password"
                value={em.apiKey ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      email_resend: { ...prev.flows.email_resend!, apiKey: e.target.value },
                    },
                  }))
                }
                placeholder="re_xxxxxxxx..."
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt ? 'Seu e-mail de envio *' : 'Tu correo de envío *'}
              </label>
              <input
                type="email"
                value={em.fromEmail ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      email_resend: { ...prev.flows.email_resend!, fromEmail: e.target.value },
                    },
                  }))
                }
                placeholder="citas@tunegocio.com"
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="email"
              value={testEmailTarget}
              onChange={(e) => setTestEmailTarget(e.target.value)}
              placeholder={isPt ? 'Seu e-mail para receber o teste...' : 'Tu correo para recibir la prueba...'}
              className="flex-1 min-w-[180px] rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs text-zinc-200"
            />
            <button
              type="button"
              disabled={busyFlow === 'email_resend'}
              onClick={() => void handleTestFlow('email_resend')}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {isPt ? 'Enviar teste' : 'Enviar prueba'}
            </button>
          </div>
        </div>
      );
    }

    if (flowId === 'google_review') {
      return (
        <div className="space-y-4">
          <p className="text-xs text-zinc-300 bg-black/25 rounded-2xl p-3.5 border border-white/[0.06] leading-relaxed">
            {isPt
              ? 'Quando você marcar um atendimento como Concluído, o sistema espera os minutos escolhidos e pede automaticamente uma avaliação no Google Maps.'
              : 'Cuando marques una cita como Completada, el sistema espera los minutos que elijas y le pide automáticamente una reseña en Google Maps.'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt ? 'Link de avaliações do Google Maps *' : 'Enlace de reseñas en Google Maps *'}
              </label>
              <input
                type="url"
                value={rev.googleReviewUrl ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      google_review: {
                        ...prev.flows.google_review!,
                        googleReviewUrl: e.target.value,
                      },
                    },
                  }))
                }
                placeholder="https://g.page/r/..."
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt ? 'Esperar quantos minutos?' : '¿Esperar cuántos minutos?'}
              </label>
              <input
                type="number"
                min={5}
                max={1440}
                value={rev.delayMinutes ?? 60}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      google_review: {
                        ...prev.flows.google_review!,
                        delayMinutes: Number(e.target.value) || 60,
                      },
                    },
                  }))
                }
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt ? 'Enviar por onde?' : '¿Por dónde enviarlo?'}
              </label>
              <select
                value={rev.channel ?? 'whatsapp_meta'}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      google_review: {
                        ...prev.flows.google_review!,
                        channel: e.target.value as AutomationDeliveryChannel,
                      },
                    },
                  }))
                }
                className="w-full rounded-xl bg-[#14161f] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              >
                <option value="whatsapp_meta">WhatsApp Oficial</option>
                <option value="email_resend">{isPt ? 'E-mail' : 'Correo electrónico'}</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={busyFlow === 'google_review'}
              onClick={() => void handleTestFlow('google_review')}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {isPt ? 'Fazer teste' : 'Probar envío'}
            </button>
          </div>
        </div>
      );
    }

    if (flowId === 'client_reactivation') {
      return (
        <div className="space-y-4">
          <p className="text-xs text-zinc-300 bg-black/25 rounded-2xl p-3.5 border border-white/[0.06] leading-relaxed">
            {isPt
              ? 'Encontra clientes que não voltam há algum tempo (e não têm horário marcado) para convidá-los a agendar de novo.'
              : 'Encuentra clientes que llevan tiempo sin volver (y no tienen cita futura) para invitarlos a reservar de nuevo.'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt ? 'Clientes sem voltar há:' : 'Clientes sin volver hace:'}
              </label>
              <select
                value={react.inactiveDays ?? 30}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      client_reactivation: {
                        ...prev.flows.client_reactivation!,
                        inactiveDays: Number(e.target.value),
                      },
                    },
                  }))
                }
                className="w-full rounded-xl bg-[#14161f] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              >
                <option value={15}>15 {isPt ? 'dias' : 'días'}</option>
                <option value={30}>30 {isPt ? 'dias' : 'días'}</option>
                <option value={45}>45 {isPt ? 'dias' : 'días'}</option>
                <option value={60}>60 {isPt ? 'dias' : 'días'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt ? 'Enviar por onde?' : '¿Por dónde enviarlo?'}
              </label>
              <select
                value={react.channel ?? 'whatsapp_meta'}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      client_reactivation: {
                        ...prev.flows.client_reactivation!,
                        channel: e.target.value as AutomationDeliveryChannel,
                      },
                    },
                  }))
                }
                className="w-full rounded-xl bg-[#14161f] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              >
                <option value="whatsapp_meta">WhatsApp Oficial</option>
                <option value="email_resend">{isPt ? 'E-mail' : 'Correo electrónico'}</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {isPt ? 'Mensagem (opcional)' : 'Mensaje (opcional)'}
              </label>
              <input
                type="text"
                value={react.customMessage ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    flows: {
                      ...prev.flows,
                      client_reactivation: {
                        ...prev.flows.client_reactivation!,
                        customMessage: e.target.value,
                      },
                    },
                  }))
                }
                placeholder={
                  isPt
                    ? 'Sentimos sua falta! Garanta seu horário desta semana.'
                    : '¡Te extrañamos! Reserva tu horario esta semana en 1 clic.'
                }
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
              />
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={busyFlow === 'client_reactivation'}
              onClick={() => void handleTestFlow('client_reactivation')}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {isPt ? 'Fazer teste' : 'Probar'}
            </button>
            {react.enabled && (
              <button
                type="button"
                disabled={busyFlow === 'client_reactivation'}
                onClick={() => void handleRunReactivationNow()}
                className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-emerald-200 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {isPt ? 'Enviar convites agora' : 'Enviar invitaciones ahora'}
              </button>
            )}
          </div>
        </div>
      );
    }

    // custom_webhook (advanced)
    return (
      <div className="space-y-4">
        <p className="text-xs text-zinc-300 bg-black/25 rounded-2xl p-3.5 border border-white/[0.06] leading-relaxed">
          {isPt
            ? 'Para agências ou sistemas externos: cole o endereço onde deseja receber os avisos automáticos de cada agendamento.'
            : 'Para agencias o sistemas externos: pega el enlace donde quieres recibir los avisos automáticos de cada cita.'}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-zinc-400 mb-1">
              {isPt ? 'Endereço de destino (https://...) *' : 'Enlace de destino (https://...) *'}
            </label>
            <input
              type="url"
              value={wh.url ?? ''}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  flows: {
                    ...prev.flows,
                    custom_webhook: { ...prev.flows.custom_webhook!, url: e.target.value },
                  },
                }))
              }
              placeholder="https://..."
              className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-zinc-400 mb-1 flex items-center justify-between">
              <span>{isPt ? 'Senha de segurança (opcional)' : 'Contraseña de seguridad (opcional)'}</span>
              {wh.hasSecret && (
                <span className="text-[10px] text-emerald-300 flex items-center gap-1">
                  <KeyRound className="h-3 w-3" />
                  {isPt ? 'Salva' : 'Guardada'}
                </span>
              )}
            </label>
            <input
              type="password"
              value={wh.secret ?? ''}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  flows: {
                    ...prev.flows,
                    custom_webhook: { ...prev.flows.custom_webhook!, secret: e.target.value },
                  },
                }))
              }
              placeholder="Opcional"
              className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--niche-accent)]"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={busyFlow === 'custom_webhook'}
            onClick={() => void handleTestFlow('custom_webhook')}
            className="rounded-xl px-3.5 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 text-white inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {isPt ? 'Testar conexão' : 'Probar conexión'}
          </button>
        </div>
      </div>
    );
  };

  const renderCard = (card: {
    id: AutomationFlowId;
    title: string;
    subtitle: string;
    costBadge: string;
    costTone: 'paid' | 'freemium' | 'free';
    Icon: typeof MessageSquare;
    enabled: boolean;
  }) => {
    const { id, title, subtitle, costBadge, costTone, Icon, enabled } = card;
    const isOpen = expandedFlow === id;
    const err = flowError[id];
    const fb = flowFeedback[id];
    return (
      <div
        key={id}
        className={`rounded-2xl border transition-colors ${
          enabled
            ? 'bg-black/35 border-[var(--niche-accent-border)]'
            : 'bg-black/20 border-white/[0.08]'
        }`}
      >
        <div className="p-4 flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => setExpandedFlow(isOpen ? null : id)}
            className="flex items-start gap-3 text-left min-w-0 flex-1"
          >
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                enabled
                  ? 'bg-[var(--niche-accent-soft)] text-[var(--niche-accent)]'
                  : 'bg-white/5 text-zinc-400'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-white">{title}</span>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${renderBadgeClass(
                    costTone
                  )}`}
                >
                  {costBadge}
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{subtitle}</p>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--niche-accent)] mt-1.5">
                {isOpen
                  ? isPt
                    ? 'Fechar passos'
                    : 'Cerrar pasos'
                  : isPt
                    ? 'Ver como ativar'
                    : 'Ver cómo activar'}
                {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </span>
            </div>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label={title}
            onClick={() => handleToggleSwitch(id)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors mt-1 ${
              enabled ? 'bg-[var(--niche-accent)]' : 'bg-white/15'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                enabled
                  ? 'translate-x-6 bg-[var(--niche-accent-fg)]'
                  : 'translate-x-1 bg-zinc-300'
              }`}
            />
          </button>
        </div>

        {isOpen && (
          <div className="px-4 pb-4 pt-2 border-t border-white/[0.07] space-y-3">
            {renderFlowGuide(id)}

            {err && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
                <XCircle className="h-4 w-4 shrink-0" />
                <span>{err}</span>
              </div>
            )}

            {fb && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs flex items-center gap-2 ${
                  fb.ok
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                }`}
              >
                {fb.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{fb.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => handleSaveDraftOnly(id)}
                className="rounded-xl px-3.5 py-2 text-xs font-medium bg-white/5 hover:bg-white/10 text-zinc-200"
              >
                {isPt ? 'Só salvar' : 'Solo guardar'}
              </button>
              <button
                type="button"
                onClick={() => handleSaveAndActivate(id)}
                className="rounded-xl px-4 py-2 text-xs font-semibold bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)]"
              >
                {enabled
                  ? isPt
                    ? 'Salvar alterações'
                    : 'Guardar cambios'
                  : isPt
                    ? 'Salvar e Ativar'
                    : 'Guardar y Activar'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
      {/* Simple Friendly Header */}
      <div className="flex items-start gap-3">
        <div className="h-11 w-11 rounded-2xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)] flex items-center justify-center shrink-0">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="niche-display text-base sm:text-lg font-semibold text-white">
            {isPt ? 'Mensagens Automáticas (Opcional)' : 'Mensajes Automáticos (Opcional)'}
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
            {isPt
              ? 'Tudo vem desligado por padrão para proteger seu WhatsApp. Ligue apenas o que você quiser usar.'
              : 'Todo viene apagado por defecto para cuidar tu WhatsApp. Enciende solo lo que quieras usar.'}
          </p>
        </div>
      </div>

      {/* 4 Main Everyday Cards */}
      <div className="space-y-3">
        {mainCards.map((card) => renderCard(card))}
      </div>

      {/* Collapsible Advanced Option + Recent History */}
      <div className="border-t border-white/[0.08] pt-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs font-medium text-zinc-400 hover:text-white inline-flex items-center gap-1.5"
          >
            <Webhook className="h-3.5 w-3.5" />
            <span>
              {isPt ? 'Conectar outro sistema (Avançado)' : 'Conectar otro sistema (Avanzado)'}
            </span>
            {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowLogs((v) => !v)}
            className="text-xs font-medium text-zinc-400 hover:text-white inline-flex items-center gap-1.5"
          >
            <Activity className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
            <span>
              {isPt ? `Histórico de envios (${logs.length})` : `Historial de envíos (${logs.length})`}
            </span>
            {showLogs ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {showAdvanced &&
          renderCard({
            id: 'custom_webhook',
            title: isPt ? 'Conectar ferramenta externa' : 'Conectar herramienta externa',
            subtitle: isPt
              ? 'Para agências ou técnicos que querem enviar os dados das citas para outro sistema.'
              : 'Para agencias o técnicos que quieran enviar los datos de las citas a otro sistema.',
            costBadge: isPt ? 'Grátis · Avançado' : 'Gratis · Avanzado',
            costTone: 'free',
            Icon: Webhook,
            enabled: wh.enabled,
          })}

        {showLogs && (
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {logs.length === 0 ? (
              <p className="text-xs text-zinc-500">
                {isPt
                  ? 'Nenhum envio registrado ainda.'
                  : 'Todavía no hay envíos registrados.'}
              </p>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl bg-black/30 border border-white/[0.06] px-3 py-2 text-[11px] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-white">{log.flowId}</span>
                    <span className="text-zinc-500"> · </span>
                    <span className={log.ok ? 'text-emerald-300' : 'text-rose-300'}>
                      {log.message}
                    </span>
                  </div>
                  <span className="text-zinc-500 font-mono shrink-0">
                    {new Date(log.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

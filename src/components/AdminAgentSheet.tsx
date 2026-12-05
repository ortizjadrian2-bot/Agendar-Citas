import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  AgentBusinessSnapshot,
  AgentChatRequest,
  AgentChatResponse,
  AgentPendingAction,
  AgentToolTrace,
  AgentWhatsappDraft,
} from '../types/agent';
import { copyToClipboard, getLocalDateISO } from '../utils/scheduling';

interface AdminAgentSheetProps {
  open: boolean;
  onClose: () => void;
  onActionExecuted: (message: string) => void;
}

type ActionState = 'pending' | 'executed' | 'discarded';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actions?: AgentPendingAction[];
  whatsappDrafts?: AgentWhatsappDraft[];
  toolsUsed?: AgentToolTrace[];
  isError?: boolean;
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((segment, idx) => {
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {segment.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{segment}</span>;
  });
}

function SafeMessageText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed text-zinc-100">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={i} className="flex items-start gap-2 pl-0.5">
              <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[var(--niche-accent)] shrink-0" />
              <span>{renderInlineBold(bulletMatch[1])}</span>
            </div>
          );
        }
        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={i} className="flex items-start gap-2 pl-0.5">
              <span className="font-mono text-xs font-semibold text-[var(--niche-accent)] mt-0.5 shrink-0">
                {numMatch[1]}
              </span>
              <span>{renderInlineBold(numMatch[2])}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineBold(trimmed)}</p>;
      })}
    </div>
  );
}

export function AdminAgentSheet({ open, onClose, onActionExecuted }: AdminAgentSheetProps) {
  const {
    language,
    t,
    business,
    appointments,
    unreadNotificationCount,
    validateSlotAvailability,
    createAppointment,
    rescheduleAppointment,
    updateAppointmentStatus,
    markAppointmentNoShow,
    addBlockedSlot,
    removeBlockedSlot,
    updateServices,
    updateHours,
    updatePayment,
  } = useApp();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [actionStates, setActionStates] = useState<Record<string, ActionState>>({});
  const [copiedDraftId, setCopiedDraftId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        scrollRef.current?.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: 'smooth',
        });
      }, 60);
    }
  }, [open, messages, isLoading]);

  if (!open) return null;

  const buildSnapshot = (): AgentBusinessSnapshot => ({
    name: business.name,
    category: business.category,
    slug: business.slug,
    address: business.address,
    whatsapp: business.whatsapp,
    whatsappCountryCode: business.whatsappCountryCode,
    cancelLimitHours: business.cancelLimitHours,
    hasProfessionals: business.hasProfessionals,
    professionals: business.professionals,
    services: business.services,
    schedule: business.hours,
    hasBreak: business.hasBreak,
    breaks: business.breaks,
    blockedSlots: business.blockedSlots,
    payment: business.payment,
    appointments,
    unreadNotificationsCount: unreadNotificationCount,
  });

  const handleSend = async (overrideText?: string) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) setInput('');
    setIsLoading(true);

    const now = new Date();
    const currentTimeHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const payload: AgentChatRequest = {
      language,
      todayISO: getLocalDateISO(0),
      currentTimeHHMM,
      messages: nextHistory
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, content: m.content })),
      snapshot: buildSnapshot(),
    };

    try {
      const res = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as Partial<AgentChatResponse> & { error?: string };

      if (!res.ok) {
        throw new Error(data.error || 'Error al consultar el agente.');
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply || '',
        actions: data.actions ?? [],
        whatsappDrafts: data.whatsappDrafts ?? [],
        toolsUsed: data.toolsUsed ?? [],
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : language === 'pt-BR'
            ? 'Não foi possível conectar ao agente de IA.'
            : 'No pudimos conectar con el agente de IA.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: message,
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const executePendingAction = (action: AgentPendingAction) => {
    switch (action.type) {
      case 'create_appointment': {
        const matchedServices = business.services.filter((s) =>
          action.payload.serviceIds.includes(s.id)
        );
        const servicesToBook =
          matchedServices.length > 0
            ? matchedServices
            : business.services[0]
              ? [business.services[0]]
              : [];
        if (servicesToBook.length === 0) return;
        const durationMin = servicesToBook.reduce((s, item) => s + item.durationMin, 0);
        const check = validateSlotAvailability({
          dateISO: action.payload.dateISO,
          time: action.payload.time,
          durationMin,
          professionalName: action.payload.professionalName,
          isManual: true,
        });
        if (!check.ok) {
          onActionExecuted(t.booking.errors[check.reason]);
          return;
        }
        createAppointment({
          services: servicesToBook,
          dateISO: action.payload.dateISO,
          time: action.payload.time,
          clientName: action.payload.clientName,
          clientWhatsapp: action.payload.clientWhatsapp,
          professionalName: action.payload.professionalName,
          paymentStatus: 'none',
          isManual: true,
          bookedBy: { role: 'owner' },
        });
        break;
      }

      case 'update_appointment_status': {
        if (action.payload.status === 'no_show') {
          markAppointmentNoShow(action.payload.token);
        } else {
          updateAppointmentStatus(action.payload.token, action.payload.status);
        }
        break;
      }

      case 'reschedule_appointment': {
        const existing = appointments.find((a) => a.token === action.payload.token);
        const matchedServices = business.services.filter((s) =>
          action.payload.serviceIds.includes(s.id)
        );
        const servicesToUse =
          matchedServices.length > 0
            ? matchedServices
            : business.services[0]
              ? [business.services[0]]
              : [];
        if (!existing || servicesToUse.length === 0) return;
        const durationMin = servicesToUse.reduce((s, item) => s + item.durationMin, 0);
        const check = validateSlotAvailability({
          dateISO: action.payload.dateISO,
          time: action.payload.time,
          durationMin,
          professionalName: action.payload.professionalName,
          ignoreToken: action.payload.token,
          isManual: true,
        });
        if (!check.ok) {
          onActionExecuted(t.booking.errors[check.reason]);
          return;
        }
        rescheduleAppointment(action.payload.token, {
          services: servicesToUse,
          dateISO: action.payload.dateISO,
          time: action.payload.time,
          clientName: existing.clientName,
          clientWhatsapp: existing.clientWhatsapp,
          professionalName: action.payload.professionalName,
        });
        break;
      }

      case 'block_slot': {
        addBlockedSlot({
          dateISO: action.payload.dateISO,
          start: action.payload.startTime,
          end: action.payload.endTime,
          reason: action.payload.reason,
        });
        break;
      }

      case 'remove_block_slot': {
        removeBlockedSlot(action.payload.blockId);
        break;
      }

      case 'update_service': {
        if (action.payload.mode === 'update' && action.payload.serviceId) {
          const next = business.services.map((s) =>
            s.id === action.payload.serviceId
              ? { ...s, price: action.payload.price, durationMin: action.payload.durationMin }
              : s
          );
          updateServices(next);
        } else {
          updateServices([
            ...business.services,
            {
              id: `svc-ai-${Date.now().toString(36)}`,
              name: action.payload.name,
              description: '',
              durationMin: action.payload.durationMin,
              price: action.payload.price,
            },
          ]);
        }
        break;
      }

      case 'update_cancel_limit': {
        updateHours(business.hours, action.payload.cancelLimitHours);
        break;
      }

      case 'update_payment_policy': {
        const isNoShow = action.payload.policy === 'no_show_fee';
        updatePayment({
          ...business.payment,
          policy: action.payload.policy,
          fixedAmount:
            !isNoShow && action.payload.fixedAmount !== undefined
              ? action.payload.fixedAmount
              : business.payment.fixedAmount,
          noShowFeeAmount:
            isNoShow && action.payload.fixedAmount !== undefined
              ? action.payload.fixedAmount
              : business.payment.noShowFeeAmount,
          percentAmount: action.payload.percent ?? business.payment.percentAmount,
        });
        break;
      }
    }

    setActionStates((prev) => ({ ...prev, [action.id]: 'executed' }));
    onActionExecuted(t.admin.agent.toastExecuted(action.title));
  };

  const handleCopyDraft = async (draft: AgentWhatsappDraft) => {
    await copyToClipboard(draft.message);
    setCopiedDraftId(draft.id);
    window.setTimeout(() => setCopiedDraftId(null), 1800);
  };

  const handleResetChat = () => {
    setMessages([]);
    setActionStates({});
    setInput('');
    inputRef.current?.focus();
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-stretch sm:justify-end bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="boss-agent-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-[440px] h-[90dvh] sm:h-dvh rounded-t-3xl sm:rounded-none sm:rounded-l-3xl bg-[#0e1015] border-t sm:border-t-0 sm:border-l border-white/12 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <header className="shrink-0 px-5 pt-4 pb-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3 bg-[#11141c]/90">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-2xl bg-[var(--niche-accent-soft-strong)] border border-[var(--niche-accent-border)] text-[var(--niche-accent)] flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="boss-agent-title"
                className="text-sm sm:text-base font-semibold text-white truncate"
              >
                {t.admin.agent.title}
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">{t.admin.agent.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleResetChat}
                title={t.admin.agent.clearBtn}
                aria-label={t.admin.agent.clearBtn}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition-colors"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.cancel}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Scrollable Conversation Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-4 pt-2">
              <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Bot className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
                  <span>{t.admin.agent.welcomeTitle}</span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {t.admin.agent.welcomeDesc}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {t.admin.agent.quickPrompts.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleSend(item.prompt)}
                    className="w-full text-left rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-[var(--niche-accent-border-subtle)] px-4 py-3 transition-all active:scale-[0.99]"
                  >
                    <div className="text-xs font-semibold text-white">{item.label}</div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">{item.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col gap-2 ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[86%] rounded-2xl rounded-br-md bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] px-4 py-2.5 text-[13.5px] font-medium leading-relaxed">
                    {msg.content}
                  </div>
                ) : (
                  <div className="w-full space-y-2.5">
                    {/* Subtle Tool Trace */}
                    {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 px-1">
                        <Wrench className="h-3 w-3 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {msg.toolsUsed.map((tr) => tr.label).join(' · ')}
                        </span>
                      </div>
                    )}

                    {/* Assistant Text Bubble */}
                    <div
                      className={`rounded-2xl rounded-bl-md px-4 py-3 border ${
                        msg.isError
                          ? 'bg-rose-500/12 border-rose-400/30 text-rose-200'
                          : 'bg-white/[0.045] border-white/[0.09]'
                      }`}
                    >
                      {msg.isError ? (
                        <div className="flex items-start gap-2 text-xs leading-relaxed">
                          <AlertTriangle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
                          <span>{msg.content}</span>
                        </div>
                      ) : (
                        <SafeMessageText text={msg.content} />
                      )}
                    </div>

                    {/* Pending Executable Action Cards */}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="space-y-2">
                        {msg.actions.map((action) => {
                          const state: ActionState = actionStates[action.id] ?? 'pending';
                          const isCaution = action.severity === 'caution';
                          return (
                            <div
                              key={action.id}
                              className={`rounded-2xl p-3.5 border space-y-2.5 transition-colors ${
                                state === 'executed'
                                  ? 'bg-emerald-500/10 border-emerald-400/30'
                                  : state === 'discarded'
                                    ? 'bg-white/[0.02] border-white/[0.07] opacity-60'
                                    : isCaution
                                      ? 'bg-amber-500/10 border-amber-400/30'
                                      : 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border-subtle)]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-[11px] font-medium">
                                    {state === 'executed' ? (
                                      <>
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                                        <span className="text-emerald-200">
                                          {t.admin.agent.executedBadge}
                                        </span>
                                      </>
                                    ) : state === 'discarded' ? (
                                      <span className="text-zinc-400">
                                        {t.admin.agent.discardedBadge}
                                      </span>
                                    ) : isCaution ? (
                                      <>
                                        <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
                                        <span className="text-amber-200">
                                          {t.admin.agent.cautionLabel}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <Sparkles className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                                        <span className="text-[var(--niche-accent)]">
                                          {t.admin.agent.actionReadyLabel}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  <div className="text-sm font-semibold text-white mt-0.5">
                                    {action.title}
                                  </div>
                                  <div className="text-xs text-zinc-300 mt-0.5 leading-relaxed">
                                    {action.summary}
                                  </div>
                                </div>
                              </div>

                              {state === 'pending' && (
                                <div className="flex items-center gap-2 pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => executePendingAction(action)}
                                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                                  >
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{t.admin.agent.confirmActionBtn}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActionStates((prev) => ({
                                        ...prev,
                                        [action.id]: 'discarded',
                                      }))
                                    }
                                    className="min-h-[40px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-zinc-300 text-xs font-medium transition-colors"
                                  >
                                    {t.admin.agent.discardActionBtn}
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* WhatsApp Draft Cards */}
                    {msg.whatsappDrafts && msg.whatsappDrafts.length > 0 && (
                      <div className="space-y-2">
                        {msg.whatsappDrafts.map((draft) => (
                          <div
                            key={draft.id}
                            className="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-emerald-200 inline-flex items-center gap-1.5">
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {t.admin.agent.whatsappDraftLabel} · {draft.clientName}
                                </span>
                              </span>
                            </div>
                            <p className="text-xs text-zinc-200 whitespace-pre-wrap bg-black/30 rounded-xl p-2.5 border border-white/[0.07] leading-relaxed">
                              {draft.message}
                            </p>
                            <div className="flex items-center gap-2">
                              <a
                                href={draft.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 min-h-[38px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{t.admin.agent.whatsappOpenBtn}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopyDraft(draft)}
                                className="min-h-[38px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5"
                              >
                                {copiedDraftId === draft.id ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                                    <span>{t.admin.agent.copiedBtn}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>{t.admin.agent.copyBtn}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          {isLoading && (
            <div className="flex items-center gap-2.5 text-xs text-zinc-300 bg-white/[0.04] border border-white/[0.08] rounded-2xl px-4 py-3 w-fit">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--niche-accent)]" aria-hidden="true" />
              <span>{t.admin.agent.thinking}</span>
            </div>
          )}
        </div>

        {/* Sticky Composer Footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="shrink-0 border-t border-white/[0.08] bg-[#11141c]/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]"
        >
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={t.admin.agent.placeholder}
              disabled={isLoading}
              className="flex-1 max-h-28 min-h-[44px] resize-none rounded-2xl bg-white/[0.06] border border-white/12 focus:border-[var(--niche-accent)] focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              aria-label={t.admin.agent.sendAria}
              className="h-[44px] w-[44px] shrink-0 rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--niche-accent-fg)] flex items-center justify-center transition-all active:scale-[0.96]"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

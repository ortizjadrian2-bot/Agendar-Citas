import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  Headphones,
  MessageSquare,
  Search,
  UserRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Appointment, ChatThread } from '../types';
import {
  buildClientThreadId,
  buildSupportThreadId,
  subscribeBusinessChatThreads,
} from '../services/chatService';
import { formatCompact12h, formatShortDate } from '../utils/scheduling';
import { ChatQuickReply, ChatThreadView } from './ChatThreadView';

export type InitialAdminChatTarget =
  | { mode: 'support' }
  | {
      mode: 'client';
      appointmentToken: string;
      clientName: string;
      clientWhatsapp?: string;
    };

interface AdminChatTabProps {
  initialTarget?: InitialAdminChatTarget | null;
  onUnreadChange?: (count: number) => void;
}

interface ClientChatContact {
  clientKey: string;
  name: string;
  whatsapp: string;
  appointmentToken: string;
  threadId: string;
  latestAppointment: Appointment;
  thread?: ChatThread;
  unreadCount: number;
}

function normalizeClientKey(name: string, whatsapp: string): string {
  const cleanName = (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const digits = (whatsapp || '').replace(/\D/g, '');
  if (cleanName && digits.length >= 6) return `${cleanName}|${digits}`;
  if (cleanName) return `name:${cleanName}`;
  if (digits.length >= 6) return digits;
  return 'unknown';
}

export function AdminChatTab({ initialTarget, onUnreadChange }: AdminChatTabProps) {
  const { business, appointments, language, systemToken } = useApp();
  const isPt = language === 'pt-BR';

  const supportThreadId = useMemo(
    () => buildSupportThreadId(business.id),
    [business.id]
  );

  // Deduplicate clients and pick each client's most relevant appointment token (upcoming first, else most recent)
  const baseContacts = useMemo(() => {
    const grouped = new Map<string, Appointment[]>();
    for (const apt of appointments) {
      const key = normalizeClientKey(apt.clientName, apt.clientWhatsapp);
      const list = grouped.get(key) ?? [];
      list.push(apt);
      grouped.set(key, list);
    }

    const result: Array<{
      clientKey: string;
      name: string;
      whatsapp: string;
      appointmentToken: string;
      threadId: string;
      latestAppointment: Appointment;
    }> = [];

    for (const [key, list] of grouped.entries()) {
      const sorted = [...list].sort((a, b) =>
        `${b.dateISO} ${b.time}`.localeCompare(`${a.dateISO} ${a.time}`)
      );
      const activeUpcoming = sorted.find(
        (a) => a.status === 'confirmada' || a.status === 'reagendada' || a.status === 'pendiente_pago'
      );
      const primary = activeUpcoming ?? sorted[0];
      result.push({
        clientKey: key,
        name: primary.clientName,
        whatsapp: primary.clientWhatsapp,
        appointmentToken: primary.token,
        threadId: buildClientThreadId(primary.token),
        latestAppointment: primary,
      });
    }
    return result;
  }, [appointments]);

  const trackedTokens = useMemo(() => {
    const tokens = baseContacts.map((c) => c.appointmentToken);
    if (initialTarget?.mode === 'client' && initialTarget.appointmentToken) {
      tokens.unshift(initialTarget.appointmentToken);
    }
    return Array.from(new Set(tokens));
  }, [baseContacts, initialTarget]);

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [filter, setFilter] = useState<'all' | 'clients' | 'support'>('all');
  const [search, setSearch] = useState('');
  const [selectedMode, setSelectedMode] = useState<'support' | 'client'>('support');
  const [selectedClientThreadId, setSelectedClientThreadId] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  // Subscribe to support thread + all client threads for this business
  useEffect(() => {
    const unsub = subscribeBusinessChatThreads(
      business.id,
      trackedTokens,
      (nextThreads) => {
        setThreads(nextThreads);
      },
      { businessId: business.id, businessPin: business.pin, systemToken }
    );
    return unsub;
  }, [business.id, business.pin, systemToken, trackedTokens.join(',')]);

  // Apply external jump target (e.g. clicking "Chat interno" on a client or appointment)
  useEffect(() => {
    if (!initialTarget) return;
    if (initialTarget.mode === 'support') {
      setSelectedMode('support');
      setSelectedClientThreadId(null);
      setMobileShowThread(true);
    } else if (initialTarget.appointmentToken) {
      setSelectedMode('client');
      setSelectedClientThreadId(buildClientThreadId(initialTarget.appointmentToken));
      setMobileShowThread(true);
    }
  }, [initialTarget]);

  const threadById = useMemo(() => {
    const map = new Map<string, ChatThread>();
    for (const t of threads) map.set(t.id, t);
    return map;
  }, [threads]);

  const supportThread = threadById.get(supportThreadId);
  const supportUnread = supportThread?.unreadByOwner ?? 0;

  const clientContacts = useMemo<ClientChatContact[]>(() => {
    const list: ClientChatContact[] = baseContacts.map((c) => {
      const th = threadById.get(c.threadId);
      return {
        ...c,
        thread: th,
        unreadCount: th?.unreadByOwner ?? 0,
      };
    });

    // Also surface any client thread from Firestore/cache whose appointment token wasn't the primary one
    const knownIds = new Set(list.map((c) => c.threadId));
    for (const th of threads) {
      if (th.channel === 'owner_client' && !knownIds.has(th.id) && th.appointmentToken) {
        const matchedApt = appointments.find((a) => a.token === th.appointmentToken);
        if (matchedApt) {
          list.push({
            clientKey: th.clientKey ?? normalizeClientKey(matchedApt.clientName, matchedApt.clientWhatsapp),
            name: th.clientName ?? matchedApt.clientName,
            whatsapp: th.clientWhatsapp ?? matchedApt.clientWhatsapp,
            appointmentToken: matchedApt.token,
            threadId: th.id,
            latestAppointment: matchedApt,
            thread: th,
            unreadCount: th.unreadByOwner ?? 0,
          });
        }
      }
    }

    return list.sort((a, b) => {
      if (b.unreadCount !== a.unreadCount) return b.unreadCount - a.unreadCount;
      const aTime = a.thread?.lastMessageAt ?? '';
      const bTime = b.thread?.lastMessageAt ?? '';
      if (aTime !== bTime) return bTime.localeCompare(aTime);
      return `${b.latestAppointment.dateISO} ${b.latestAppointment.time}`.localeCompare(
        `${a.latestAppointment.dateISO} ${a.latestAppointment.time}`
      );
    });
  }, [baseContacts, threadById, threads, appointments]);

  const totalUnread = useMemo(() => {
    const clientsUnread = clientContacts.reduce((acc, c) => acc + c.unreadCount, 0);
    return supportUnread + clientsUnread;
  }, [supportUnread, clientContacts]);

  useEffect(() => {
    onUnreadChange?.(totalUnread);
  }, [totalUnread, onUnreadChange]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clientContacts;
    return clientContacts.filter(
      (c) => c.name.toLowerCase().includes(q) || c.whatsapp.toLowerCase().includes(q)
    );
  }, [clientContacts, search]);

  const activeClient =
    selectedMode === 'client'
      ? clientContacts.find((c) => c.threadId === selectedClientThreadId) ?? null
      : null;

  const clientQuickReplies = useMemo<ChatQuickReply[]>(
    () =>
      isPt
        ? [
            {
              id: 'confirm',
              label: 'Tudo confirmado',
              text: 'Olá! Passando para confirmar que seu horário está certinho. Te esperamos!',
            },
            {
              id: 'delay',
              label: 'Atraso 10 min',
              text: 'Olá! Tivemos um pequeno atraso de cerca de 10 minutos na agenda. Agradecemos a compreensão!',
            },
            {
              id: 'product',
              label: 'Produto separado',
              text: 'Seu produto já está separado aqui no balcão para você retirar no atendimento.',
            },
          ]
        : [
            {
              id: 'confirm',
              label: 'Cita confirmada',
              text: '¡Hola! Tu cita sigue confirmada sin problema. ¡Aquí te esperamos!',
            },
            {
              id: 'delay',
              label: 'Retraso 10 min',
              text: 'Hola, tuvimos un pequeño retraso de unos 10 minutos en la agenda. ¡Gracias por tu paciencia!',
            },
            {
              id: 'product',
              label: 'Producto apartado',
              text: 'Tu producto ya está apartado en mostrador listo para que lo recojas en tu cita.',
            },
          ],
    [isPt]
  );

  const supportQuickReplies = useMemo<ChatQuickReply[]>(
    () =>
      isPt
        ? [
            {
              id: 'pay',
              label: 'Ajuda com pagamentos',
              text: 'Olá! Preciso de uma ajuda para configurar meus recebimentos no painel.',
            },
            {
              id: 'plan',
              label: 'Sobre minha assinatura',
              text: 'Olá! Quero tirar uma dúvida sobre a renovação da minha assinatura Turno.',
            },
            {
              id: 'custom',
              label: 'Sugestão de melhoria',
              text: 'Olá! Gostaria de sugerir uma melhoria para o meu negócio na plataforma.',
            },
          ]
        : [
            {
              id: 'pay',
              label: 'Ayuda con cobros',
              text: '¡Hola! Necesito ayuda para configurar los cobros de mis clientes en mi panel.',
            },
            {
              id: 'plan',
              label: 'Sobre mi membresía',
              text: 'Hola, tengo una duda sobre mi plan o la renovación de mi membresía Turno.',
            },
            {
              id: 'custom',
              label: 'Idea o soporte',
              text: 'Hola, me gustaría consultar un detalle técnico de mi negocio en la plataforma.',
            },
          ],
    [isPt]
  );

  const waHref = useMemo(() => {
    if (!activeClient) return '';
    const digits = activeClient.whatsapp.replace(/\D/g, '');
    return digits ? `https://wa.me/${digits}` : '';
  }, [activeClient]);

  return (
    <section className="space-y-4">
      <div className="glass-surface rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
        {/* Left Column: Inbox Thread List */}
        <aside
          className={`lg:col-span-5 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col ${
            mobileShowThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-4 border-b border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="niche-display text-base sm:text-lg font-semibold text-white">
                  {isPt ? 'Mensagens Internas' : 'Mensajes Internos'}
                </h2>
                <p className="text-[11px] text-zinc-400">
                  {isPt
                    ? 'Fale com clientes e com o suporte sem sair do sistema'
                    : 'Habla con clientes y con soporte sin salir de tu panel'}
                </p>
              </div>
              {totalUnread > 0 && (
                <span className="font-mono text-xs font-semibold text-[var(--niche-accent)] tabular-nums">
                  {totalUnread} {isPt ? 'nova(s)' : 'nuevo(s)'}
                </span>
              )}
            </div>

            {/* Channel Filter Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/35 border border-white/[0.08]">
              {(
                [
                  { id: 'all', label: isPt ? 'Todos' : 'Todos' },
                  { id: 'clients', label: isPt ? 'Clientes' : 'Clientes' },
                  { id: 'support', label: isPt ? 'Suporte' : 'Soporte' },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`min-h-[32px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {filter !== 'support' && (
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isPt ? 'Buscar cliente...' : 'Buscar cliente...'}
                  className="w-full min-h-[38px] rounded-xl bg-black/35 border border-white/10 pl-8 pr-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent)]"
                />
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06] max-h-[420px] lg:max-h-[480px]">
            {/* Pinned Platform Support Channel (Owner <-> Super Admin) */}
            {filter !== 'clients' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMode('support');
                  setSelectedClientThreadId(null);
                  setMobileShowThread(true);
                }}
                className={`w-full p-3.5 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                  selectedMode === 'support'
                    ? 'bg-[var(--niche-accent-soft)]'
                    : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="h-10 w-10 rounded-xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)] flex items-center justify-center shrink-0">
                  <Headphones className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-white truncate">
                      {isPt ? 'Suporte Turno (Admin)' : 'Soporte Turno (Admin)'}
                    </span>
                    {supportUnread > 0 && (
                      <span className="font-mono text-[11px] font-bold text-[var(--niche-accent)] tabular-nums shrink-0">
                        {supportUnread}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-400 truncate">
                    {supportThread?.lastMessageText ||
                      (isPt
                        ? 'Canal direto com o administrador da plataforma'
                        : 'Canal directo con el administrador de la plataforma')}
                  </p>
                </div>
              </button>
            )}

            {/* Specific Client Threads */}
            {filter !== 'support' && (
              <>
                {filteredClients.length === 0 ? (
                  <div className="p-6 text-center text-xs text-zinc-500">
                    {isPt
                      ? 'Nenhum cliente encontrado ainda.'
                      : 'Aún no hay clientes con citas registradas.'}
                  </div>
                ) : (
                  filteredClients.map((contact) => {
                    const active =
                      selectedMode === 'client' && selectedClientThreadId === contact.threadId;
                    return (
                      <button
                        key={contact.threadId}
                        type="button"
                        onClick={() => {
                          setSelectedMode('client');
                          setSelectedClientThreadId(contact.threadId);
                          setMobileShowThread(true);
                        }}
                        className={`w-full p-3.5 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                          active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="h-10 w-10 rounded-xl bg-white/[0.06] border border-white/10 text-zinc-200 flex items-center justify-center shrink-0">
                          <UserRound className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-white truncate">
                              {contact.name}
                            </span>
                            {contact.unreadCount > 0 ? (
                              <span className="font-mono text-[11px] font-bold text-[var(--niche-accent)] tabular-nums shrink-0">
                                {contact.unreadCount}
                              </span>
                            ) : (
                              <span className="font-mono text-[10px] text-zinc-500 tabular-nums shrink-0">
                                {formatShortDate(contact.latestAppointment.dateISO, language)}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-zinc-400 truncate">
                            {contact.thread?.lastMessageText ||
                              `${contact.latestAppointment.serviceName} · ${formatCompact12h(
                                contact.latestAppointment.time
                              )}`}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </>
            )}
          </div>
        </aside>

        {/* Right Column: Live Chat Window */}
        <div
          className={`lg:col-span-7 p-4 sm:p-5 flex flex-col ${
            mobileShowThread ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {selectedMode === 'support' ? (
            <>
              <div className="pb-3.5 mb-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label={isPt ? 'Voltar para lista' : 'Volver a la lista'}
                    className="lg:hidden h-9 w-9 rounded-xl bg-white/[0.06] text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="h-9 w-9 rounded-xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)] flex items-center justify-center shrink-0">
                    <Headphones className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {isPt ? 'Soporte Turno · Administrador' : 'Soporte Turno · Administrador'}
                    </h3>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {isPt
                        ? 'Chat direto para dúvidas técnicas, pagamentos ou planos'
                        : 'Chat directo para ayuda con configuración, cobros o tu plan'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex-1 min-h-0">
                <ChatThreadView
                  threadId={supportThreadId}
                  channel="owner_admin"
                  businessId={business.id}
                  businessSlug={business.slug}
                  businessName={business.name}
                  currentRole="owner"
                  currentSenderName={business.name}
                  language={language}
                  quickReplies={supportQuickReplies}
                  emptyTitle={
                    isPt
                      ? 'Fale direto com o administrador'
                      : 'Escribe directo al administrador'
                  }
                  emptyDescription={
                    isPt
                      ? 'Envie sua dúvida aqui e receba resposta em tempo real no seu painel.'
                      : 'Envía cualquier duda o consulta y recibe respuesta en tiempo real aquí mismo.'
                  }
                  placeholder={
                    isPt
                      ? 'Escreva para o suporte da plataforma...'
                      : 'Escribe al administrador de la plataforma...'
                  }
                />
              </div>
            </>
          ) : activeClient ? (
            <>
              <div className="pb-3.5 mb-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label={isPt ? 'Voltar para lista' : 'Volver a la lista'}
                    className="lg:hidden h-9 w-9 rounded-xl bg-white/[0.06] text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="h-9 w-9 rounded-xl bg-white/[0.07] border border-white/10 text-zinc-200 flex items-center justify-center shrink-0">
                    <UserRound className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {activeClient.name}
                    </h3>
                    <p className="text-[11px] text-zinc-400 flex items-center gap-1.5 truncate tabular-nums">
                      <Calendar className="h-3 w-3 shrink-0 text-[var(--niche-accent)]" />
                      <span className="truncate">
                        {formatShortDate(activeClient.latestAppointment.dateISO, language)} ·{' '}
                        {formatCompact12h(activeClient.latestAppointment.time)} ·{' '}
                        {activeClient.latestAppointment.serviceName}
                      </span>
                    </p>
                  </div>
                </div>

                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[34px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <ExternalLink className="h-3 w-3 text-emerald-400" />
                    <span className="hidden sm:inline">WhatsApp</span>
                  </a>
                )}
              </div>

              <div className="flex-1 min-h-0">
                <ChatThreadView
                  threadId={activeClient.threadId}
                  channel="owner_client"
                  businessId={business.id}
                  businessSlug={business.slug}
                  businessName={business.name}
                  appointmentToken={activeClient.appointmentToken}
                  clientKey={activeClient.clientKey}
                  clientName={activeClient.name}
                  clientWhatsapp={activeClient.whatsapp}
                  currentRole="owner"
                  currentSenderName={business.name}
                  language={language}
                  quickReplies={clientQuickReplies}
                  emptyTitle={
                    isPt
                      ? `Chat interno com ${activeClient.name}`
                      : `Chat interno con ${activeClient.name}`
                  }
                  emptyDescription={
                    isPt
                      ? 'Seu cliente verá sua mensagem ao abrir o link mágico do agendamento e poderá responder por lá.'
                      : 'Tu cliente verá este mensaje al abrir su pase mágico y podrá responderte en tiempo real sin usar WhatsApp.'
                  }
                  placeholder={
                    isPt
                      ? `Escreva para ${activeClient.name}...`
                      : `Escribe a ${activeClient.name}...`
                  }
                />
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-2">
              <MessageSquare className="h-7 w-7 text-zinc-500" />
              <p className="text-sm font-medium text-zinc-300">
                {isPt
                  ? 'Selecione uma conversa à esquerda'
                  : 'Selecciona una conversación a la izquierda'}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

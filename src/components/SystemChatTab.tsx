import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  MessageSquare,
  Search,
  Store,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ChatThread } from '../types';
import {
  buildSupportThreadId,
  subscribeSuperAdminSupportThreads,
} from '../services/chatService';
import { ChatQuickReply, ChatThreadView } from './ChatThreadView';

interface SystemChatTabProps {
  onUnreadCountChange?: (count: number) => void;
}

export function SystemChatTab({ onUnreadCountChange }: SystemChatTabProps) {
  const { businesses, systemToken } = useApp();

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [search, setSearch] = useState('');
  const [selectedBizId, setSelectedBizId] = useState<string>(() => businesses[0]?.id ?? '');
  const [mobileShowThread, setMobileShowThread] = useState(false);

  useEffect(() => {
    if (!systemToken) return;
    const unsub = subscribeSuperAdminSupportThreads(
      (nextThreads) => {
        setThreads(nextThreads);
      },
      { systemToken }
    );
    return unsub;
  }, [systemToken]);

  const threadByBizId = useMemo(() => {
    const map = new Map<string, ChatThread>();
    for (const t of threads) {
      map.set(t.businessId, t);
    }
    return map;
  }, [threads]);

  const sortedBusinesses = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = businesses.filter((b) => {
      if (!q) return true;
      return (
        (b.name || '').toLowerCase().includes(q) ||
        (b.slug || '').toLowerCase().includes(q) ||
        (b.whatsapp || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const ta = threadByBizId.get(a.id);
      const tb = threadByBizId.get(b.id);
      const ua = ta?.unreadByAdmin ?? 0;
      const ub = tb?.unreadByAdmin ?? 0;
      if (ub !== ua) return ub - ua;
      const la = ta?.lastMessageAt ?? '';
      const lb = tb?.lastMessageAt ?? '';
      if (la !== lb) return lb.localeCompare(la);
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [businesses, search, threadByBizId]);

  const totalUnread = useMemo(
    () => threads.reduce((sum, t) => sum + (t.unreadByAdmin ?? 0), 0),
    [threads]
  );

  useEffect(() => {
    onUnreadCountChange?.(totalUnread);
  }, [totalUnread, onUnreadCountChange]);

  const activeBiz =
    businesses.find((b) => b.id === selectedBizId) ?? sortedBusinesses[0] ?? null;

  const quickReplies = useMemo<ChatQuickReply[]>(
    () => [
      {
        id: 'welcome',
        label: 'Bienvenida / Ayuda',
        text: '¡Hola! Soy el administrador de Turno. ¿Cómo va todo con tu agenda? Escríbeme aquí si necesitas ayuda configurando tus servicios o cobros.',
      },
      {
        id: 'payment_ok',
        label: 'Membresía activada',
        text: '¡Listo! Ya verifiqué tu pago y activé tu membresía en la plataforma. Cualquier detalle estoy aquí.',
      },
      {
        id: 'setup_tip',
        label: 'Ayuda con pagos',
        text: 'Puedes configurar tus cobros en Mi Negocio → Pagos y Anticipos. Si quieres que revise tu configuración, dime por aquí.',
      },
    ],
    []
  );

  const waHref = useMemo(() => {
    if (!activeBiz) return '';
    const digits = activeBiz.whatsapp.replace(/\D/g, '');
    return digits ? `https://wa.me/${digits}` : '';
  }, [activeBiz]);

  return (
    <div className="rounded-xl bg-[#0F121B] border border-white/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[560px]">
      {/* Left: Business Owners Directory & Support Inbox */}
      <aside
        className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col ${
          mobileShowThread ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">Chat con Dueños</h2>
              <p className="text-[11px] text-slate-400">
                Soporte directo en tiempo real sin depender de WhatsApp
              </p>
            </div>
            {totalUnread > 0 && (
              <span className="font-mono text-xs font-semibold text-[#E5B96F] tabular-nums">
                {totalUnread}
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar negocio..."
              className="w-full h-9 rounded-lg bg-[#090B12] border border-white/10 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#E5B96F]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06] max-h-[460px]">
          {sortedBusinesses.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No hay negocios que coincidan con tu búsqueda.
            </div>
          ) : (
            sortedBusinesses.map((biz) => {
              const thread = threadByBizId.get(biz.id);
              const unread = thread?.unreadByAdmin ?? 0;
              const active = activeBiz?.id === biz.id;

              return (
                <button
                  key={biz.id}
                  type="button"
                  onClick={() => {
                    setSelectedBizId(biz.id);
                    setMobileShowThread(true);
                  }}
                  className={`w-full p-3.5 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                    active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="h-9 w-9 rounded-lg bg-[#E5B96F]/12 border border-[#E5B96F]/30 text-[#E5B96F] flex items-center justify-center shrink-0">
                    <Store className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-white truncate">
                        {biz.name}
                      </span>
                      {unread > 0 && (
                        <span className="font-mono text-[11px] font-bold text-[#E5B96F] tabular-nums shrink-0">
                          {unread}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                      {thread?.lastMessageText || `/${biz.slug} · Sin mensajes aún`}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right: Active Conversation with Selected Business Owner */}
      <div
        className={`lg:col-span-8 p-4 sm:p-5 flex flex-col ${
          mobileShowThread ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {activeBiz ? (
          <>
            <div className="pb-3.5 mb-3.5 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Volver a lista de negocios"
                  className="lg:hidden h-9 w-9 rounded-lg bg-white/[0.06] text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="h-9 w-9 rounded-lg bg-[#E5B96F]/12 border border-[#E5B96F]/30 text-[#E5B96F] flex items-center justify-center shrink-0">
                  <Store className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-white truncate">{activeBiz.name}</h3>
                  <p className="text-[11px] text-slate-400 font-mono truncate">
                    /b/{activeBiz.slug} · {activeBiz.whatsapp}
                  </p>
                </div>
              </div>

              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">WhatsApp</span>
                </a>
              )}
            </div>

            <div className="flex-1 min-h-0">
              <ChatThreadView
                threadId={buildSupportThreadId(activeBiz.id)}
                channel="owner_admin"
                businessId={activeBiz.id}
                businessSlug={activeBiz.slug}
                businessName={activeBiz.name}
                currentRole="super_admin"
                currentSenderName="Soporte Turno"
                language="es"
                quickReplies={quickReplies}
                emptyTitle={`Inicia el chat con ${activeBiz.name}`}
                emptyDescription="El dueño verá tu mensaje al instante dentro de la pestaña Mensajes de su panel de negocio."
                placeholder={`Escribe al dueño de ${activeBiz.name}...`}
              />
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-2">
            <MessageSquare className="h-7 w-7 text-slate-600" />
            <p className="text-sm text-slate-400">
              Selecciona un negocio para iniciar el chat interno.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

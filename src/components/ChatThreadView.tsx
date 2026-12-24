import { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  AppLanguage,
  ChatChannel,
  ChatMessage,
  ChatSenderRole,
} from '../types';
import {
  type ChatAuthContext,
  markChatThreadRead,
  sendChatMessage,
  subscribeChatMessages,
} from '../services/chatService';

export interface ChatQuickReply {
  id: string;
  label: string;
  text: string;
}

interface ChatThreadViewProps {
  threadId: string;
  channel: ChatChannel;
  businessId: string;
  businessSlug: string;
  businessName: string;
  appointmentToken?: string;
  clientKey?: string;
  clientName?: string;
  clientWhatsapp?: string;
  currentRole: ChatSenderRole;
  currentSenderName: string;
  language?: AppLanguage;
  emptyTitle?: string;
  emptyDescription?: string;
  placeholder?: string;
  quickReplies?: ChatQuickReply[];
  /** 'niche' uses niche CSS vars (adapts to light/dark); 'dark' uses obsidian slate (/sistema & /admin) */
  surfaceTheme?: 'niche' | 'dark';
  isLight?: boolean;
  /** Compact height for embedded widgets like MagicPassScreen */
  compactHeight?: boolean;
  onMessageSent?: (msg: ChatMessage) => void;
}

function formatMessageTime(iso: string, language: AppLanguage): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString(language === 'pt-BR' ? 'pt-BR' : 'es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ChatThreadView({
  threadId,
  channel,
  businessId,
  businessSlug,
  businessName,
  appointmentToken,
  clientKey,
  clientName,
  clientWhatsapp,
  currentRole,
  currentSenderName,
  language = 'es',
  emptyTitle,
  emptyDescription,
  placeholder,
  quickReplies = [],
  surfaceTheme = 'dark',
  isLight = false,
  compactHeight = false,
  onMessageSent,
}: ChatThreadViewProps) {
  const isPt = language === 'pt-BR';
  const { business: activeBusiness, systemToken } = useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const chatAuth = useMemo<ChatAuthContext>(() => {
    if (currentRole === 'super_admin') {
      return { systemToken, businessId };
    }
    if (currentRole === 'owner') {
      const ownerPin = activeBusiness.id === businessId ? activeBusiness.pin : undefined;
      return {
        businessId,
        businessPin: ownerPin,
        systemToken,
      };
    }
    return {
      appointmentToken,
    };
  }, [currentRole, systemToken, businessId, activeBusiness.id, activeBusiness.pin, appointmentToken]);

  useEffect(() => {
    if (!threadId) return;
    const unsub = subscribeChatMessages(
      threadId,
      (nextMsgs) => {
        setMessages(nextMsgs);
      },
      chatAuth
    );
    void markChatThreadRead(threadId, currentRole, chatAuth);
    return unsub;
  }, [threadId, currentRole, chatAuth]);

  // Keep read state cleared whenever new incoming messages arrive while thread is open
  useEffect(() => {
    if (!threadId || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (last && last.senderRole !== currentRole) {
      void markChatThreadRead(threadId, currentRole, chatAuth);
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, threadId, currentRole, chatAuth]);

  const handleSend = async (overrideText?: string) => {
    const content = (overrideText ?? draft).trim();
    if (!content || isSending) return;

    setIsSending(true);
    if (!overrideText) setDraft('');
    try {
      const sent = await sendChatMessage({
        threadId,
        channel,
        businessId,
        businessSlug,
        businessName,
        appointmentToken,
        clientKey,
        clientName,
        clientWhatsapp,
        senderRole: currentRole,
        senderName: currentSenderName,
        text: content,
        auth: chatAuth,
      });
      if (sent && onMessageSent) {
        onMessageSent(sent);
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const isLightNiche = surfaceTheme === 'niche' && isLight;

  const containerBg =
    surfaceTheme === 'niche'
      ? 'bg-[var(--niche-surface-subtle)] border-[var(--niche-border)]'
      : 'bg-[#090B12] border-white/10';

  const inputBg =
    surfaceTheme === 'niche'
      ? 'bg-[var(--niche-surface)] border-[var(--niche-border-strong)] text-[var(--niche-text)] placeholder:text-[var(--niche-text-muted)]'
      : 'bg-black/45 border-white/15 text-white placeholder:text-zinc-500';

  const otherBubbleClass =
    surfaceTheme === 'niche'
      ? isLightNiche
        ? 'bg-white border border-slate-200 text-slate-900'
        : 'bg-white/[0.07] border border-white/10 text-[var(--niche-text)]'
      : 'bg-white/[0.07] border border-white/10 text-zinc-100';

  const ownBubbleClass =
    surfaceTheme === 'niche'
      ? 'bg-[var(--niche-accent)] text-[var(--niche-accent-fg)]'
      : 'bg-[#E5B96F] text-[#090A0F]';

  const sendBtnClass =
    surfaceTheme === 'niche'
      ? 'bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)]'
      : 'bg-[#E5B96F] hover:bg-[#f0ca86] text-[#090A0F]';

  return (
    <div className="flex flex-col h-full">
      {/* Messages Scroll Viewport */}
      <div
        className={`flex-1 overflow-y-auto rounded-2xl border p-3.5 sm:p-4 space-y-3 ${containerBg} ${
          compactHeight ? 'min-h-[210px] max-h-[300px]' : 'min-h-[300px] max-h-[460px]'
        }`}
      >
        {messages.length === 0 ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-4 py-6 space-y-2">
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center ${
                isLightNiche
                  ? 'bg-slate-200/80 text-slate-500'
                  : 'bg-white/[0.05] border border-white/10 text-zinc-400'
              }`}
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
            </div>
            <p
              className={`text-xs font-semibold ${
                surfaceTheme === 'niche' ? 'text-[var(--niche-text)]' : 'text-white'
              }`}
            >
              {emptyTitle ||
                (isPt ? 'Inicie a conversa por aqui' : 'Inicia la conversación aquí')}
            </p>
            <p
              className={`text-[11px] max-w-xs leading-relaxed ${
                surfaceTheme === 'niche' ? 'text-[var(--niche-text-muted)]' : 'text-zinc-400'
              }`}
            >
              {emptyDescription ||
                (isPt
                  ? 'As mensagens chegam em tempo real dentro da própria plataforma, sem depender do WhatsApp.'
                  : 'Los mensajes llegan en tiempo real dentro de la propia plataforma, sin depender de WhatsApp.')}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.senderRole === currentRole;
            const roleLabel =
              msg.senderRole === 'super_admin'
                ? isPt
                  ? 'Suporte Turno'
                  : 'Soporte Turno'
                : msg.senderName;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`flex items-center gap-1.5 px-1 mb-1 text-[10px] ${
                    surfaceTheme === 'niche'
                      ? 'text-[var(--niche-text-muted)]'
                      : 'text-zinc-500'
                  }`}
                >
                  <span className="font-medium truncate max-w-[160px]">
                    {isOwn ? (isPt ? 'Você' : 'Tú') : roleLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatMessageTime(msg.createdAt, language)}
                  </span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words ${
                    isOwn
                      ? `${ownBubbleClass} rounded-br-sm font-medium`
                      : `${otherBubbleClass} rounded-bl-sm`
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Optional One-Tap Quick Replies */}
      {quickReplies.length > 0 && (
        <div className="pt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
          {quickReplies.map((qr) => (
            <button
              key={qr.id}
              type="button"
              disabled={isSending}
              onClick={() => void handleSend(qr.text)}
              className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                surfaceTheme === 'niche'
                  ? 'bg-[var(--niche-surface-subtle)] hover:bg-[var(--niche-surface-hover)] border-[var(--niche-border)] text-[var(--niche-text-secondary)]'
                  : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              {qr.label}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="pt-2.5 flex items-end gap-2"
      >
        <textarea
          rows={1}
          maxLength={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            placeholder ||
            (isPt ? 'Escreva sua mensagem...' : 'Escribe tu mensaje...')
          }
          className={`flex-1 min-h-[44px] max-h-[110px] rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm resize-none focus:outline-none focus:border-[var(--niche-accent)] ${inputBg}`}
        />
        <button
          type="submit"
          disabled={isSending || !draft.trim()}
          aria-label={isPt ? 'Enviar mensagem' : 'Enviar mensaje'}
          className={`h-[44px] px-4 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer ${sendBtnClass}`}
        >
          <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{isPt ? 'Enviar' : 'Enviar'}</span>
        </button>
      </form>
    </div>
  );
}

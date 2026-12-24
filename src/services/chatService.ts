import type { ChatChannel, ChatMessage, ChatSenderRole, ChatThread } from '../types';

const THREADS_STORAGE_KEY = 'turno_chat_threads_v1';
const MESSAGES_STORAGE_KEY = 'turno_chat_messages_v1';
const CHAT_EVENT_NAME = 'turno:chat-updated';
const POLL_INTERVAL_MS = 4500;

function sanitizeIdFragment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
}

export function buildSupportThreadId(businessId: string): string {
  return `support_${sanitizeIdFragment(businessId) || 'default'}`;
}

export function buildClientThreadId(appointmentToken: string): string {
  return `apt_${sanitizeIdFragment(appointmentToken) || 'default'}`;
}

function readLocalThreads(): Record<string, ChatThread> {
  try {
    const raw = window.localStorage.getItem(THREADS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ChatThread>) : {};
  } catch {
    return {};
  }
}

function writeLocalThreads(map: Record<string, ChatThread>): void {
  try {
    window.localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalMessagesMap(): Record<string, ChatMessage[]> {
  try {
    const raw = window.localStorage.getItem(MESSAGES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ChatMessage[]>) : {};
  } catch {
    return {};
  }
}

function writeLocalMessagesMap(map: Record<string, ChatMessage[]>): void {
  try {
    window.localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function emitChatUpdated(): void {
  try {
    window.dispatchEvent(new CustomEvent(CHAT_EVENT_NAME));
  } catch {
    // No-op in non-browser contexts
  }
}

function mergeMessagesById(a: ChatMessage[], b: ChatMessage[]): ChatMessage[] {
  const map = new Map<string, ChatMessage>();
  for (const m of a) map.set(m.id, m);
  for (const m of b) map.set(m.id, m);
  return Array.from(map.values()).sort((x, y) => x.createdAt.localeCompare(y.createdAt));
}

export interface ChatAuthContext {
  systemToken?: string | null;
  businessId?: string;
  businessPin?: string;
  appointmentToken?: string;
}

function buildChatAuthHeaders(auth?: ChatAuthContext): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!auth) return headers;
  if (auth.systemToken) {
    headers.Authorization = `Bearer ${auth.systemToken}`;
  }
  if (auth.businessPin) {
    headers['X-Business-Pin'] = auth.businessPin;
  }
  if (auth.businessId) {
    headers['X-Business-Id'] = auth.businessId;
  }
  if (auth.appointmentToken) {
    headers['X-Appointment-Token'] = auth.appointmentToken;
  }
  return headers;
}

export interface SendChatMessageInput {
  threadId: string;
  channel: ChatChannel;
  businessId: string;
  businessSlug: string;
  businessName: string;
  appointmentToken?: string;
  clientKey?: string;
  clientName?: string;
  clientWhatsapp?: string;
  senderRole: ChatSenderRole;
  senderName: string;
  text: string;
  auth?: ChatAuthContext;
}

/**
 * Sends a chat message with instant optimistic local state + persistence
 * directly on the Turno VPS backend (/api/chat/messages).
 */
export async function sendChatMessage(input: SendChatMessageInput): Promise<ChatMessage | null> {
  const cleanText = input.text.trim().slice(0, 1000);
  if (!cleanText) return null;

  const now = new Date().toISOString();
  const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const message: ChatMessage = {
    id: msgId,
    threadId: input.threadId,
    channel: input.channel,
    businessId: input.businessId,
    businessSlug: input.businessSlug,
    appointmentToken: input.appointmentToken,
    clientKey: input.clientKey,
    senderRole: input.senderRole,
    senderName: input.senderName.trim().slice(0, 100) || 'Usuario',
    text: cleanText,
    createdAt: now,
  };

  const localThreads = readLocalThreads();
  const existingLocal = localThreads[input.threadId];

  const nextUnreadOwner =
    input.senderRole === 'owner' ? 0 : Math.min(9999, (existingLocal?.unreadByOwner ?? 0) + 1);
  const nextUnreadClient =
    input.channel === 'owner_client'
      ? input.senderRole === 'client'
        ? 0
        : Math.min(9999, (existingLocal?.unreadByClient ?? 0) + 1)
      : 0;
  const nextUnreadAdmin =
    input.channel === 'owner_admin'
      ? input.senderRole === 'super_admin'
        ? 0
        : Math.min(9999, (existingLocal?.unreadByAdmin ?? 0) + 1)
      : 0;

  const updatedThread: ChatThread = {
    id: input.threadId,
    channel: input.channel,
    businessId: input.businessId,
    businessSlug: input.businessSlug,
    businessName: input.businessName.trim().slice(0, 120) || 'Turno',
    appointmentToken: input.appointmentToken ?? existingLocal?.appointmentToken,
    clientKey: input.clientKey ?? existingLocal?.clientKey,
    clientName: input.clientName?.trim().slice(0, 120) ?? existingLocal?.clientName,
    clientWhatsapp: input.clientWhatsapp?.trim().slice(0, 40) ?? existingLocal?.clientWhatsapp,
    lastMessageText: cleanText.slice(0, 400),
    lastMessageAt: now,
    lastSenderRole: input.senderRole,
    unreadByOwner: nextUnreadOwner,
    unreadByClient: nextUnreadClient,
    unreadByAdmin: nextUnreadAdmin,
    createdAt: existingLocal?.createdAt ?? now,
    updatedAt: now,
  };

  localThreads[input.threadId] = updatedThread;
  writeLocalThreads(localThreads);

  const localMessagesMap = readLocalMessagesMap();
  const prevMsgs = localMessagesMap[input.threadId] ?? [];
  localMessagesMap[input.threadId] = mergeMessagesById(prevMsgs, [message]).slice(-120);
  writeLocalMessagesMap(localMessagesMap);
  emitChatUpdated();

  try {
    const { auth, ...payload } = input;
    await fetch('/api/chat/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildChatAuthHeaders(auth),
      },
      body: JSON.stringify({ ...payload, id: msgId, text: cleanText }),
    });
  } catch {
    // Offline fallback stays in localStorage
  }

  return message;
}

export async function markChatThreadRead(
  threadId: string,
  role: ChatSenderRole,
  auth?: ChatAuthContext
): Promise<void> {
  const unreadKey: keyof Pick<ChatThread, 'unreadByOwner' | 'unreadByClient' | 'unreadByAdmin'> =
    role === 'owner'
      ? 'unreadByOwner'
      : role === 'client'
        ? 'unreadByClient'
        : 'unreadByAdmin';

  const now = new Date().toISOString();
  const localThreads = readLocalThreads();
  const existing = localThreads[threadId];

  if (existing && (existing[unreadKey] ?? 0) > 0) {
    localThreads[threadId] = {
      ...existing,
      [unreadKey]: 0,
      updatedAt: now,
    };
    writeLocalThreads(localThreads);
    emitChatUpdated();
  }

  try {
    await fetch(`/api/chat/threads/${encodeURIComponent(threadId)}/read`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildChatAuthHeaders(auth),
      },
      body: JSON.stringify({ role }),
    });
  } catch {
    // Ignore transient network failures
  }
}

export function subscribeChatMessages(
  threadId: string,
  onUpdate: (messages: ChatMessage[]) => void,
  auth?: ChatAuthContext
): () => void {
  let closed = false;

  const emitLocal = () => {
    if (closed) return;
    const localMap = readLocalMessagesMap();
    onUpdate(localMap[threadId] ?? []);
  };

  const fetchServer = async () => {
    if (closed) return;
    try {
      const res = await fetch(`/api/chat/threads/${encodeURIComponent(threadId)}`, {
        headers: buildChatAuthHeaders(auth),
      });
      if (!res.ok || closed) return;
      const data = (await res.json()) as { thread?: ChatThread | null; messages?: ChatMessage[] };
      if (Array.isArray(data.messages)) {
        const localMap = readLocalMessagesMap();
        const merged = mergeMessagesById(localMap[threadId] ?? [], data.messages).slice(-120);
        localMap[threadId] = merged;
        writeLocalMessagesMap(localMap);
        onUpdate(merged);
      }
      if (data.thread) {
        const tMap = readLocalThreads();
        tMap[threadId] = data.thread;
        writeLocalThreads(tMap);
      }
    } catch {
      // Keep local view on network hiccup
    }
  };

  emitLocal();
  void fetchServer();

  const onEvent = () => emitLocal();
  window.addEventListener(CHAT_EVENT_NAME, onEvent);
  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void fetchServer();
    }
  }, POLL_INTERVAL_MS);

  return () => {
    closed = true;
    window.removeEventListener(CHAT_EVENT_NAME, onEvent);
    window.clearInterval(timer);
  };
}

export function subscribeChatThread(
  threadId: string,
  onUpdate: (thread: ChatThread | null) => void,
  auth?: ChatAuthContext
): () => void {
  let closed = false;

  const emitLocal = () => {
    if (closed) return;
    onUpdate(readLocalThreads()[threadId] ?? null);
  };

  const fetchServer = async () => {
    if (closed) return;
    try {
      const res = await fetch(`/api/chat/threads/${encodeURIComponent(threadId)}`, {
        headers: buildChatAuthHeaders(auth),
      });
      if (!res.ok || closed) return;
      const data = (await res.json()) as { thread?: ChatThread | null };
      if (data.thread) {
        const tMap = readLocalThreads();
        tMap[threadId] = data.thread;
        writeLocalThreads(tMap);
        onUpdate(data.thread);
      }
    } catch {
      // Keep local
    }
  };

  emitLocal();
  void fetchServer();

  const onEvent = () => emitLocal();
  window.addEventListener(CHAT_EVENT_NAME, onEvent);
  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void fetchServer();
    }
  }, POLL_INTERVAL_MS);

  return () => {
    closed = true;
    window.removeEventListener(CHAT_EVENT_NAME, onEvent);
    window.clearInterval(timer);
  };
}

export function subscribeBusinessChatThreads(
  businessId: string,
  _trackedTokens: string[],
  onUpdate: (threads: ChatThread[]) => void,
  auth?: ChatAuthContext
): () => void {
  let closed = false;

  const emitLocal = () => {
    if (closed) return;
    const list = Object.values(readLocalThreads())
      .filter((t) => t.businessId === businessId)
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    onUpdate(list);
  };

  const fetchServer = async () => {
    if (closed) return;
    if (!auth?.businessPin && !auth?.systemToken) return;
    try {
      const res = await fetch(`/api/chat/threads?businessId=${encodeURIComponent(businessId)}`, {
        headers: buildChatAuthHeaders(auth),
      });
      if (!res.ok || closed) return;
      const data = (await res.json()) as { threads?: ChatThread[] };
      if (Array.isArray(data.threads)) {
        const tMap = readLocalThreads();
        for (const t of data.threads) tMap[t.id] = t;
        writeLocalThreads(tMap);
        onUpdate(data.threads);
      }
    } catch {
      // Keep local
    }
  };

  emitLocal();
  void fetchServer();

  const onEvent = () => emitLocal();
  window.addEventListener(CHAT_EVENT_NAME, onEvent);
  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void fetchServer();
    }
  }, POLL_INTERVAL_MS);

  return () => {
    closed = true;
    window.removeEventListener(CHAT_EVENT_NAME, onEvent);
    window.clearInterval(timer);
  };
}

export function subscribeSuperAdminSupportThreads(
  onUpdate: (threads: ChatThread[]) => void,
  auth?: ChatAuthContext
): () => void {
  let closed = false;

  const emitLocal = () => {
    if (closed) return;
    const list = Object.values(readLocalThreads())
      .filter((t) => t.channel === 'owner_admin')
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    onUpdate(list);
  };

  const fetchServer = async () => {
    if (closed) return;
    if (!auth?.systemToken) return;
    try {
      const res = await fetch('/api/chat/threads?channel=owner_admin', {
        headers: buildChatAuthHeaders(auth),
      });
      if (!res.ok || closed) return;
      const data = (await res.json()) as { threads?: ChatThread[] };
      if (Array.isArray(data.threads)) {
        const tMap = readLocalThreads();
        for (const t of data.threads) tMap[t.id] = t;
        writeLocalThreads(tMap);
        onUpdate(data.threads);
      }
    } catch {
      // Keep local
    }
  };

  emitLocal();
  void fetchServer();

  const onEvent = () => emitLocal();
  window.addEventListener(CHAT_EVENT_NAME, onEvent);
  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void fetchServer();
    }
  }, POLL_INTERVAL_MS);

  return () => {
    closed = true;
    window.removeEventListener(CHAT_EVENT_NAME, onEvent);
    window.clearInterval(timer);
  };
}

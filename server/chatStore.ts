import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { ChatChannel, ChatMessage, ChatSenderRole, ChatThread } from '../src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ChatStoreData {
  version: number;
  threads: Record<string, ChatThread>;
  messages: Record<string, ChatMessage[]>;
}

const DEFAULT_CHAT_DATA: ChatStoreData = {
  version: 1,
  threads: {},
  messages: {},
};

const DATA_DIR = process.env.SERVER_DATA_DIR?.trim() || path.resolve(__dirname, '..', 'data');
const CHAT_FILE = path.join(DATA_DIR, 'chat-store.json');

let cachedChatData: ChatStoreData | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function loadChatData(): ChatStoreData {
  try {
    if (!fs.existsSync(CHAT_FILE)) {
      return structuredClone(DEFAULT_CHAT_DATA);
    }
    const raw = fs.readFileSync(CHAT_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ChatStoreData>;
    return {
      version: 1,
      threads: parsed.threads && typeof parsed.threads === 'object' ? parsed.threads : {},
      messages: parsed.messages && typeof parsed.messages === 'object' ? parsed.messages : {},
    };
  } catch {
    return structuredClone(DEFAULT_CHAT_DATA);
  }
}

function flushChatData(): void {
  if (!cachedChatData) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${CHAT_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cachedChatData, null, 2), 'utf8');
    fs.renameSync(tmp, CHAT_FILE);
  } catch (err) {
    console.error('[chatStore] Failed to flush chat-store.json:', err);
  }
}

export function getChatStore(): ChatStoreData {
  if (!cachedChatData) {
    cachedChatData = loadChatData();
  }
  return cachedChatData;
}

function scheduleChatPersist(immediate = false): void {
  if (immediate) {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    flushChatData();
    return;
  }
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushChatData();
  }, 200);
}

export interface AppendChatMessageInput {
  id?: string;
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
}

export function appendChatMessageOnServer(input: AppendChatMessageInput): {
  thread: ChatThread;
  message: ChatMessage;
} {
  const store = getChatStore();
  const now = new Date().toISOString();
  const cleanText = input.text.trim().slice(0, 1000);
  const msgId =
    input.id && input.id.trim().length > 3
      ? input.id.trim().slice(0, 120)
      : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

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

  const existing = store.threads[input.threadId];
  const nextUnreadOwner =
    input.senderRole === 'owner' ? 0 : Math.min(9999, (existing?.unreadByOwner ?? 0) + 1);
  const nextUnreadClient =
    input.channel === 'owner_client'
      ? input.senderRole === 'client'
        ? 0
        : Math.min(9999, (existing?.unreadByClient ?? 0) + 1)
      : 0;
  const nextUnreadAdmin =
    input.channel === 'owner_admin'
      ? input.senderRole === 'super_admin'
        ? 0
        : Math.min(9999, (existing?.unreadByAdmin ?? 0) + 1)
      : 0;

  const thread: ChatThread = {
    id: input.threadId,
    channel: input.channel,
    businessId: input.businessId,
    businessSlug: input.businessSlug,
    businessName: input.businessName.trim().slice(0, 120) || 'Turno',
    appointmentToken: input.appointmentToken ?? existing?.appointmentToken,
    clientKey: input.clientKey ?? existing?.clientKey,
    clientName: input.clientName?.trim().slice(0, 120) ?? existing?.clientName,
    clientWhatsapp: input.clientWhatsapp?.trim().slice(0, 40) ?? existing?.clientWhatsapp,
    lastMessageText: cleanText.slice(0, 400),
    lastMessageAt: now,
    lastSenderRole: input.senderRole,
    unreadByOwner: nextUnreadOwner,
    unreadByClient: nextUnreadClient,
    unreadByAdmin: nextUnreadAdmin,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  store.threads[input.threadId] = thread;
  const prev = store.messages[input.threadId] ?? [];
  if (!prev.some((m) => m.id === message.id)) {
    store.messages[input.threadId] = [...prev, message].slice(-120);
  }
  scheduleChatPersist();
  return { thread, message };
}

export function markChatThreadReadOnServer(
  threadId: string,
  role: ChatSenderRole
): ChatThread | null {
  const store = getChatStore();
  const existing = store.threads[threadId];
  if (!existing) return null;

  const unreadKey: keyof Pick<ChatThread, 'unreadByOwner' | 'unreadByClient' | 'unreadByAdmin'> =
    role === 'owner'
      ? 'unreadByOwner'
      : role === 'client'
        ? 'unreadByClient'
        : 'unreadByAdmin';

  if ((existing[unreadKey] ?? 0) === 0) return existing;

  const updated: ChatThread = {
    ...existing,
    [unreadKey]: 0,
    updatedAt: new Date().toISOString(),
  };
  store.threads[threadId] = updated;
  scheduleChatPersist();
  return updated;
}

export function listChatThreadsOnServer(filter?: {
  businessId?: string;
  channel?: ChatChannel;
}): ChatThread[] {
  const store = getChatStore();
  return Object.values(store.threads)
    .filter((t) => {
      if (filter?.businessId && t.businessId !== filter.businessId) return false;
      if (filter?.channel && t.channel !== filter.channel) return false;
      return true;
    })
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
    .slice(0, 100);
}

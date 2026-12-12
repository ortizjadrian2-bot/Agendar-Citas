import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, isSuperAdminUser } from '../lib/firebase';
import type { ChatChannel, ChatMessage, ChatSenderRole, ChatThread } from '../types';

const THREADS_STORAGE_KEY = 'turno_chat_threads_v1';
const MESSAGES_STORAGE_KEY = 'turno_chat_messages_v1';
const CHAT_EVENT_NAME = 'turno:chat-updated';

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

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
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
}

/**
 * Sends a chat message with instant optimistic local state + cross-tab sync
 * and atomic Firestore persistence (thread header + immutable message doc).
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

  // 1. Optimistic local update (instant feedback + cross-tab reactivity)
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

  // 2. Persist atomically to Firestore for true multi-device real-time delivery
  try {
    const threadRef = doc(db, 'chatThreads', input.threadId);
    const msgRef = doc(db, 'chatThreads', input.threadId, 'messages', msgId);
    const snap = await getDoc(threadRef);
    const batch = writeBatch(db);

    if (snap.exists()) {
      const cloudData = snap.data() as Partial<ChatThread>;
      const cloudUnreadOwner =
        input.senderRole === 'owner'
          ? 0
          : Math.min(9999, Number(cloudData.unreadByOwner ?? 0) + 1);
      const cloudUnreadClient =
        input.channel === 'owner_client'
          ? input.senderRole === 'client'
            ? 0
            : Math.min(9999, Number(cloudData.unreadByClient ?? 0) + 1)
          : 0;
      const cloudUnreadAdmin =
        input.channel === 'owner_admin'
          ? input.senderRole === 'super_admin'
            ? 0
            : Math.min(9999, Number(cloudData.unreadByAdmin ?? 0) + 1)
          : 0;

      batch.update(threadRef, {
        lastMessageText: cleanText.slice(0, 400),
        lastMessageAt: now,
        lastSenderRole: input.senderRole,
        unreadByOwner: cloudUnreadOwner,
        unreadByClient: cloudUnreadClient,
        unreadByAdmin: cloudUnreadAdmin,
        updatedAt: now,
      });
    } else {
      batch.set(threadRef, stripUndefined({ ...updatedThread }));
    }

    batch.set(msgRef, stripUndefined({ ...message }));
    await batch.commit();
  } catch {
    // Local cache already updated; Firestore may be offline or business not yet synced to cloud
  }

  return message;
}

/**
 * Marks a chat thread as read for a given participant role (skips no-op writes).
 */
export async function markChatThreadRead(
  threadId: string,
  role: ChatSenderRole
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
  let hadLocalUnread = false;

  if (existing && (existing[unreadKey] ?? 0) > 0) {
    hadLocalUnread = true;
    localThreads[threadId] = {
      ...existing,
      [unreadKey]: 0,
      updatedAt: now,
    };
    writeLocalThreads(localThreads);
    emitChatUpdated();
  }

  try {
    const threadRef = doc(db, 'chatThreads', threadId);
    const snap = await getDoc(threadRef);
    if (!snap.exists()) return;
    const data = snap.data() as Partial<ChatThread>;
    if ((Number(data[unreadKey]) || 0) === 0 && !hadLocalUnread) return;
    await updateDoc(threadRef, {
      [unreadKey]: 0,
      updatedAt: now,
    });
  } catch {
    // Ignore when offline or thread does not exist in cloud yet
  }
}

/**
 * Subscribes in real time to messages of a specific thread (Firestore onSnapshot + local sync).
 */
export function subscribeChatMessages(
  threadId: string,
  onMessages: (messages: ChatMessage[]) => void
): () => void {
  if (!threadId) {
    onMessages([]);
    return () => {};
  }

  let cloudMsgs: ChatMessage[] = [];

  const emitMerged = () => {
    const localMsgs = readLocalMessagesMap()[threadId] ?? [];
    onMessages(mergeMessagesById(localMsgs, cloudMsgs));
  };

  emitMerged();

  const onLocalChange = () => emitMerged();
  const onStorage = (e: StorageEvent) => {
    if (e.key === MESSAGES_STORAGE_KEY || e.key === null) emitMerged();
  };
  window.addEventListener(CHAT_EVENT_NAME, onLocalChange);
  window.addEventListener('storage', onStorage);

  let unsubFirestore: (() => void) | null = null;
  try {
    const q = query(
      collection(db, 'chatThreads', threadId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    unsubFirestore = onSnapshot(
      q,
      (snap) => {
        cloudMsgs = snap.docs.map((d) => d.data() as ChatMessage);
        if (cloudMsgs.length > 0) {
          const map = readLocalMessagesMap();
          map[threadId] = mergeMessagesById(map[threadId] ?? [], cloudMsgs).slice(-120);
          writeLocalMessagesMap(map);
        }
        emitMerged();
      },
      () => {
        // Parent thread may not exist in Firestore yet until first message is sent
      }
    );
  } catch {
    // Ignore if Firestore unavailable
  }

  return () => {
    window.removeEventListener(CHAT_EVENT_NAME, onLocalChange);
    window.removeEventListener('storage', onStorage);
    if (unsubFirestore) unsubFirestore();
  };
}

/**
 * Subscribes in real time to a single chat thread header (for unread badge & last preview).
 */
export function subscribeChatThread(
  threadId: string,
  onThread: (thread: ChatThread | null) => void
): () => void {
  if (!threadId) {
    onThread(null);
    return () => {};
  }

  let cloudThread: ChatThread | null = null;

  const emitBest = () => {
    const localThread = readLocalThreads()[threadId] ?? null;
    if (cloudThread && localThread) {
      onThread(
        cloudThread.updatedAt >= localThread.updatedAt ? cloudThread : localThread
      );
    } else {
      onThread(cloudThread ?? localThread);
    }
  };

  emitBest();

  const onLocalChange = () => emitBest();
  const onStorage = (e: StorageEvent) => {
    if (e.key === THREADS_STORAGE_KEY || e.key === null) emitBest();
  };
  window.addEventListener(CHAT_EVENT_NAME, onLocalChange);
  window.addEventListener('storage', onStorage);

  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(
      doc(db, 'chatThreads', threadId),
      (snap) => {
        if (snap.exists()) {
          cloudThread = snap.data() as ChatThread;
          const map = readLocalThreads();
          const cur = map[threadId];
          if (!cur || cloudThread.updatedAt >= cur.updatedAt) {
            map[threadId] = cloudThread;
            writeLocalThreads(map);
          }
        }
        emitBest();
      },
      () => {
        // Ignore transient permission/offline issues
      }
    );
  } catch {
    // Ignore
  }

  return () => {
    window.removeEventListener(CHAT_EVENT_NAME, onLocalChange);
    window.removeEventListener('storage', onStorage);
    if (unsubFirestore) unsubFirestore();
  };
}

/**
 * Subscribes to a bounded list of known thread IDs for a business owner (support thread + recent client threads).
 */
export function subscribeBusinessChatThreads(
  businessId: string,
  clientAppointmentTokens: string[],
  onThreads: (threads: ChatThread[]) => void
): () => void {
  const supportId = buildSupportThreadId(businessId);
  const trackedIds = Array.from(
    new Set([
      supportId,
      ...clientAppointmentTokens.slice(0, 15).map((tok) => buildClientThreadId(tok)),
    ])
  );

  const cloudMap = new Map<string, ChatThread>();

  const emitAll = () => {
    const localMap = readLocalThreads();
    const merged = new Map<string, ChatThread>();
    for (const thread of Object.values(localMap)) {
      if (thread.businessId === businessId) {
        merged.set(thread.id, thread);
      }
    }
    for (const [id, thread] of cloudMap.entries()) {
      const existing = merged.get(id);
      if (!existing || thread.updatedAt >= existing.updatedAt) {
        merged.set(id, thread);
      }
    }
    const list = Array.from(merged.values()).sort((a, b) =>
      b.lastMessageAt.localeCompare(a.lastMessageAt)
    );
    onThreads(list);
  };

  emitAll();

  const onLocalChange = () => emitAll();
  const onStorage = (e: StorageEvent) => {
    if (e.key === THREADS_STORAGE_KEY || e.key === null) emitAll();
  };
  window.addEventListener(CHAT_EVENT_NAME, onLocalChange);
  window.addEventListener('storage', onStorage);

  const unsubs: Array<() => void> = [];
  for (const tid of trackedIds) {
    try {
      const unsub = onSnapshot(
        doc(db, 'chatThreads', tid),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as ChatThread;
            cloudMap.set(tid, data);
            const map = readLocalThreads();
            const cur = map[tid];
            if (!cur || data.updatedAt >= cur.updatedAt) {
              map[tid] = data;
              writeLocalThreads(map);
            }
            emitAll();
          }
        },
        () => {
          // Ignore non-existent docs
        }
      );
      unsubs.push(unsub);
    } catch {
      // Ignore
    }
  }

  return () => {
    window.removeEventListener(CHAT_EVENT_NAME, onLocalChange);
    window.removeEventListener('storage', onStorage);
    for (const u of unsubs) u();
  };
}

/**
 * Subscribes Super Admin (/sistema) to ALL owner <-> platform support threads in real time.
 */
export function subscribeSuperAdminSupportThreads(
  onThreads: (threads: ChatThread[]) => void
): () => void {
  let cloudThreads: ChatThread[] = [];

  const emitMerged = () => {
    const localMap = readLocalThreads();
    const merged = new Map<string, ChatThread>();
    for (const thread of Object.values(localMap)) {
      if (thread.channel === 'owner_admin') {
        merged.set(thread.id, thread);
      }
    }
    for (const thread of cloudThreads) {
      const existing = merged.get(thread.id);
      if (!existing || thread.updatedAt >= existing.updatedAt) {
        merged.set(thread.id, thread);
      }
    }
    const sorted = Array.from(merged.values()).sort((a, b) =>
      b.lastMessageAt.localeCompare(a.lastMessageAt)
    );
    onThreads(sorted);
  };

  emitMerged();

  const onLocalChange = () => emitMerged();
  const onStorage = (e: StorageEvent) => {
    if (e.key === THREADS_STORAGE_KEY || e.key === null) emitMerged();
  };
  window.addEventListener(CHAT_EVENT_NAME, onLocalChange);
  window.addEventListener('storage', onStorage);

  let unsubFirestore: (() => void) | null = null;
  if (isSuperAdminUser(auth.currentUser)) {
    try {
      const q = query(
        collection(db, 'chatThreads'),
        where('channel', '==', 'owner_admin'),
        limit(100)
      );
      unsubFirestore = onSnapshot(
        q,
        (snap) => {
          cloudThreads = snap.docs.map((d) => d.data() as ChatThread);
          const map = readLocalThreads();
          for (const t of cloudThreads) {
            const cur = map[t.id];
            if (!cur || t.updatedAt >= cur.updatedAt) {
              map[t.id] = t;
            }
          }
          writeLocalThreads(map);
          emitMerged();
        },
        () => {
          // Ignore when auth not yet verified
        }
      );
    } catch {
      // Ignore
    }
  }

  return () => {
    window.removeEventListener(CHAT_EVENT_NAME, onLocalChange);
    window.removeEventListener('storage', onStorage);
    if (unsubFirestore) unsubFirestore();
  };
}

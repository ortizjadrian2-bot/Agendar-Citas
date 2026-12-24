import { useEffect } from 'react';
import {
  Bell,
  CalendarPlus,
  CheckCheck,
  Clock,
  RefreshCw,
  Settings,
  Trash2,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { playAlertSound } from '../utils/notificationSound';

interface AdminNotificationsSheetProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}

function formatRelativeTime(iso: string, language: 'es' | 'pt-BR'): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return language === 'pt-BR' ? 'Agora' : 'Ahora';
  if (diffMin < 60) return `${diffMin}m`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export function AdminNotificationsSheet({
  open,
  onClose,
  onOpenSettings,
}: AdminNotificationsSheetProps) {
  const {
    language,
    t,
    notifications,
    unreadNotificationCount,
    notificationSettings,
    updateNotificationSettings,
    markAllNotificationsRead,
    clearNotifications,
    sendTestNotification,
  } = useApp();

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const n = t.admin.notifications;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-notifs-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md glass-surface-strong rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-white/15 max-h-[85dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 pt-4 pb-3 border-b border-white/[0.08]">
          <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-3 sm:hidden" />

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[var(--niche-accent)]" aria-hidden="true" />
              <h2
                id="admin-notifs-title"
                className="niche-display text-lg font-semibold text-white"
              >
                {n.drawerTitle}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={language === 'pt-BR' ? 'Fechar' : 'Cerrar'}
              className="min-h-[38px] min-w-[38px] -mr-1.5 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.08]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Quick Sound Switch + Test Sound */}
          <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-black/35 border border-white/[0.08] px-3 py-2">
            <button
              type="button"
              onClick={() => {
                const next = !notificationSettings.soundEnabled;
                updateNotificationSettings({ ...notificationSettings, soundEnabled: next });
                if (next) playAlertSound(notificationSettings.tone, 'new_booking');
              }}
              className="flex items-center gap-2 text-xs font-medium text-zinc-200 min-h-[34px]"
            >
              {notificationSettings.soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[var(--niche-accent)]" />
              ) : (
                <VolumeX className="h-4 w-4 text-zinc-500" />
              )}
              <span>{n.soundQuickToggle}</span>
            </button>

            <button
              type="button"
              onClick={sendTestNotification}
              className="min-h-[32px] px-2.5 rounded-xl bg-[var(--niche-accent-soft-strong)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)] text-xs font-semibold hover:brightness-110 transition-all whitespace-nowrap"
            >
              {n.testBtn}
            </button>
          </div>
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2">
          {notifications.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">{n.empty}</div>
          ) : (
            notifications.map((item) => {
              const Icon =
                item.type === 'new_booking'
                  ? CalendarPlus
                  : item.type === 'payment_review'
                    ? Clock
                    : item.type === 'rescheduled'
                      ? RefreshCw
                      : XCircle;
              const iconBg =
                item.type === 'new_booking'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25'
                  : item.type === 'payment_review' || item.type === 'rescheduled'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-400/25'
                    : 'bg-rose-500/15 text-rose-300 border-rose-400/25';

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl p-3.5 border flex items-start gap-3 transition-colors ${
                    item.read
                      ? 'bg-black/20 border-white/[0.06]'
                      : 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border-subtle)]'
                  }`}
                >
                  <div
                    className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${iconBg}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">
                        {item.title}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                        {formatRelativeTime(item.createdAt, language)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-300 leading-relaxed">{item.body}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="shrink-0 px-5 py-3.5 border-t border-white/[0.08] bg-[#10121A]/95 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="min-h-[38px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5"
              >
                <CheckCheck className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                <span>{n.markAllRead}</span>
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={clearNotifications}
                aria-label={n.clearAll}
                className="min-h-[38px] px-2.5 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 hover:text-rose-200 text-xs text-zinc-400 inline-flex items-center gap-1"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="min-h-[38px] px-3.5 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>{n.configureBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarPlus,
  Check,
  RefreshCw,
  Smartphone,
  Vibrate,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AlertToneId } from '../types';
import {
  BrowserNotificationPermissionState,
  getBrowserNotificationPermission,
  playAlertSound,
  requestBrowserNotificationPermission,
} from '../utils/notificationSound';
import {
  isWebPushSupported,
  subscribeDeviceToBusinessPush,
  triggerServerTestPush,
  unsubscribeDeviceFromBusinessPush,
} from '../utils/webPushClient';

interface AdminNotificationsTabProps {
  onSaved: (message: string) => void;
}

const TONE_OPTIONS: AlertToneId[] = ['chime', 'bell', 'pulse'];

export function AdminNotificationsTab({ onSaved }: AdminNotificationsTabProps) {
  const {
    t,
    language,
    business,
    systemToken,
    notificationSettings,
    updateNotificationSettings,
    sendTestNotification,
  } = useApp();
  const pushAuth = { businessPin: business.pin, systemToken };
  const [browserPerm, setBrowserPerm] = useState<BrowserNotificationPermissionState>(() =>
    getBrowserNotificationPermission()
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const isPt = language === 'pt-BR';

  const n = t.admin.notifications;

  const updatePatch = (patch: Partial<typeof notificationSettings>) => {
    updateNotificationSettings({ ...notificationSettings, ...patch });
    onSaved(t.admin.toasts.notificationsUpdated);
  };

  const handleToggleBrowserPush = async () => {
    setPushStatusMsg(null);
    if (notificationSettings.browserPushEnabled) {
      updatePatch({ browserPushEnabled: false });
      await unsubscribeDeviceFromBusinessPush(business.id, pushAuth);
      return;
    }

    setPushBusy(true);
    try {
      if (isWebPushSupported()) {
        const res = await subscribeDeviceToBusinessPush(business.id, pushAuth);
        setBrowserPerm(getBrowserNotificationPermission());
        if (res.ok) {
          updatePatch({ browserPushEnabled: true });
          setPushStatusMsg(
            isPt
              ? `Push em segundo plano ativo (${res.totalDevices ?? 1} dispositivo).`
              : `Push en segundo plano activo (${res.totalDevices ?? 1} dispositivo).`
          );
          return;
        }
        if (res.error) setPushStatusMsg(res.error);
      }

      const perm = await requestBrowserNotificationPermission();
      setBrowserPerm(perm);
      if (perm === 'granted') {
        updatePatch({ browserPushEnabled: true });
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendRealPushTest = async () => {
    setPushBusy(true);
    try {
      const res = await triggerServerTestPush(business.id, business.name, isPt, pushAuth);
      if (res.ok && (res.sent ?? 0) > 0) {
        onSaved(
          isPt
            ? `Push real enviado para ${res.sent} dispositivo(s)!`
            : `¡Push real enviado a ${res.sent} dispositivo(s)!`
        );
      } else {
        setPushStatusMsg(
          isPt
            ? 'Ative o switch acima primeiro para registrar este dispositivo.'
            : 'Activa el switch de arriba primero para registrar este dispositivo.'
        );
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleSelectTone = (tone: AlertToneId) => {
    updatePatch({ tone, soundEnabled: true });
    playAlertSound(tone, 'new_booking');
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Sound, Vibration, Browser Push & Tone Picker */}
      <div className="lg:col-span-7 space-y-4">
        <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[var(--niche-accent-soft)] border border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)] flex items-center justify-center shrink-0">
              <BellRing className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="niche-display text-base sm:text-lg font-semibold text-white">
                {n.pageTitle}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">{n.pageDesc}</p>
            </div>
          </div>

          <div className="divide-y divide-white/[0.07] rounded-2xl bg-black/25 border border-white/[0.08] px-4">
            {/* Sound Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={notificationSettings.soundEnabled}
              onClick={() => {
                const next = !notificationSettings.soundEnabled;
                updatePatch({ soundEnabled: next });
                if (next) playAlertSound(notificationSettings.tone, 'new_booking');
              }}
              className="w-full py-3.5 flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-start gap-3 min-w-0">
                {notificationSettings.soundEnabled ? (
                  <Volume2 className="h-4 w-4 text-[var(--niche-accent)] mt-0.5 shrink-0" />
                ) : (
                  <VolumeX className="h-4 w-4 text-zinc-500 mt-0.5 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">{n.soundTitle}</div>
                  <div className="text-xs text-zinc-400 mt-0.5">{n.soundDesc}</div>
                </div>
              </div>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  notificationSettings.soundEnabled ? 'bg-[var(--niche-accent)]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    notificationSettings.soundEnabled
                      ? 'translate-x-6 bg-[var(--niche-accent-fg)]'
                      : 'translate-x-1 bg-zinc-300'
                  }`}
                />
              </span>
            </button>

            {/* Vibration Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={notificationSettings.vibrateEnabled}
              onClick={() => updatePatch({ vibrateEnabled: !notificationSettings.vibrateEnabled })}
              className="w-full py-3.5 flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-start gap-3 min-w-0">
                <Vibrate
                  className={`h-4 w-4 mt-0.5 shrink-0 ${
                    notificationSettings.vibrateEnabled
                      ? 'text-[var(--niche-accent)]'
                      : 'text-zinc-500'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">{n.vibrateTitle}</div>
                  <div className="text-xs text-zinc-400 mt-0.5">{n.vibrateDesc}</div>
                </div>
              </div>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  notificationSettings.vibrateEnabled ? 'bg-[var(--niche-accent)]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    notificationSettings.vibrateEnabled
                      ? 'translate-x-6 bg-[var(--niche-accent-fg)]'
                      : 'translate-x-1 bg-zinc-300'
                  }`}
                />
              </span>
            </button>

            {/* Browser / Phone System Notification Permission */}
            <div className="py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <Smartphone
                  className={`h-4 w-4 mt-0.5 shrink-0 ${
                    notificationSettings.browserPushEnabled && browserPerm === 'granted'
                      ? 'text-[var(--niche-accent)]'
                      : 'text-zinc-500'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">{n.browserPushTitle}</div>
                  <div className="text-xs text-zinc-400 mt-0.5">{n.browserPushDesc}</div>
                  {browserPerm === 'denied' && (
                    <div className="text-[11px] text-rose-300 mt-1">{n.browserPushDenied}</div>
                  )}
                  {browserPerm === 'unsupported' && (
                    <div className="text-[11px] text-zinc-500 mt-1">{n.browserPushUnsupported}</div>
                  )}
                  {browserPerm === 'granted' && notificationSettings.browserPushEnabled && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-emerald-300">{n.browserPushGranted}</span>
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void handleSendRealPushTest()}
                        className="text-[11px] font-semibold text-[var(--niche-accent)] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {isPt ? 'Enviar Push de teste' : 'Probar Push real'}
                      </button>
                    </div>
                  )}
                  {pushStatusMsg && (
                    <div className="text-[11px] text-amber-300 mt-1">{pushStatusMsg}</div>
                  )}
                </div>
              </div>

              {browserPerm !== 'unsupported' && browserPerm !== 'denied' && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationSettings.browserPushEnabled && browserPerm === 'granted'}
                  onClick={handleToggleBrowserPush}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    notificationSettings.browserPushEnabled && browserPerm === 'granted'
                      ? 'bg-[var(--niche-accent)]'
                      : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                      notificationSettings.browserPushEnabled && browserPerm === 'granted'
                        ? 'translate-x-6 bg-[var(--niche-accent-fg)]'
                        : 'translate-x-1 bg-zinc-300'
                    }`}
                  />
                </button>
              )}
            </div>
          </div>

          {/* Alert Tone Selector (with live preview on click) */}
          <div className="space-y-2.5 pt-1">
            <div className="text-xs font-medium text-zinc-300">{n.toneHeading}</div>
            <div className="grid grid-cols-3 gap-2">
              {TONE_OPTIONS.map((toneId) => {
                const active = notificationSettings.tone === toneId;
                const meta = n.tones[toneId];
                return (
                  <button
                    key={toneId}
                    type="button"
                    onClick={() => handleSelectTone(toneId)}
                    className={`rounded-2xl p-3 text-left border transition-all active:scale-[0.98] ${
                      active
                        ? 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border)] text-white'
                        : 'bg-black/25 border-white/[0.08] text-zinc-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs sm:text-sm font-semibold">{meta.label}</span>
                      {active && <Check className="h-3.5 w-3.5 text-[var(--niche-accent)]" />}
                    </div>
                    <div className="mt-1 text-[11px] text-zinc-400 leading-snug">{meta.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Which events notify + Test Sound button */}
      <div className="lg:col-span-5 space-y-4">
        <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
          <h3 className="niche-display text-base font-semibold text-white">{n.eventsHeading}</h3>

          <div className="space-y-2">
            {(
              [
                {
                  key: 'notifyNewBooking' as const,
                  Icon: CalendarPlus,
                  color: 'text-emerald-300',
                  title: n.eventNew,
                  desc: n.eventNewDesc,
                },
                {
                  key: 'notifyReschedule' as const,
                  Icon: RefreshCw,
                  color: 'text-amber-300',
                  title: n.eventReschedule,
                  desc: n.eventRescheduleDesc,
                },
                {
                  key: 'notifyCancellation' as const,
                  Icon: XCircle,
                  color: 'text-rose-300',
                  title: n.eventCancel,
                  desc: n.eventCancelDesc,
                },
              ] as const
            ).map(({ key, Icon, color, title, desc }) => {
              const enabled = notificationSettings[key];
              return (
                <button
                  key={key}
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => updatePatch({ [key]: !enabled })}
                  className={`w-full rounded-2xl p-3.5 border flex items-center justify-between gap-3 text-left transition-colors ${
                    enabled
                      ? 'bg-black/30 border-white/12'
                      : 'bg-black/15 border-white/[0.05] opacity-65'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${color}`} aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-white">{title}</div>
                      <div className="text-[11px] text-zinc-400 mt-0.5 leading-snug">{desc}</div>
                    </div>
                  </div>

                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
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
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={sendTestNotification}
            className="w-full min-h-[50px] rounded-2xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span>{n.testBigBtn}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

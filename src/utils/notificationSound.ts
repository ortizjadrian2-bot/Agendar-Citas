import { AdminNotificationType, AlertToneId, NotificationSettings } from '../types';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Plays a pleasant, high-clarity studio alert sound via Web Audio API.
 * Works offline, needs no external audio files, and varies subtly by tone & event type.
 */
export function playAlertSound(tone: AlertToneId, type: AdminNotificationType = 'new_booking') {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playNote = (
    freq: number,
    startOffset: number,
    duration: number,
    oscType: OscillatorType,
    peakGain: number
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = oscType;
    osc.frequency.setValueAtTime(freq, now + startOffset);

    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  // Distinct gentle descending alert for cancellations
  if (type === 'cancelled') {
    playNote(587.33, 0, 0.22, 'sine', 0.22); // D5
    playNote(440.0, 0.14, 0.34, 'sine', 0.2); // A4
    return;
  }

  if (tone === 'bell') {
    // Crisp boutique reception bell with harmonic overtone
    playNote(1046.5, 0, 0.55, 'sine', 0.22); // C6
    playNote(2093.0, 0, 0.32, 'triangle', 0.08); // C7 shimmer
    if (type === 'rescheduled') {
      playNote(1318.5, 0.16, 0.45, 'sine', 0.18); // E6
    }
    return;
  }

  if (tone === 'pulse') {
    // Modern crisp double ping
    playNote(783.99, 0, 0.14, 'triangle', 0.22); // G5
    playNote(1046.5, 0.13, 0.22, 'triangle', 0.24); // C6
    return;
  }

  // Default 'chime': Warm ascending 3-note studio chime
  playNote(523.25, 0, 0.22, 'sine', 0.2); // C5
  playNote(659.25, 0.1, 0.24, 'sine', 0.22); // E5
  playNote(783.99, 0.2, 0.38, 'sine', 0.24); // G5
}

/**
 * Triggers a short haptic vibration pattern on mobile devices that support it.
 */
export function triggerPhoneVibration(type: AdminNotificationType = 'new_booking') {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    if (type === 'cancelled') {
      navigator.vibrate([180, 90, 180]);
    } else if (type === 'rescheduled') {
      navigator.vibrate([100, 60, 100]);
    } else {
      navigator.vibrate([120, 60, 220]);
    }
  } catch {
    // Ignore vibration restrictions
  }
}

export type BrowserNotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return 'unsupported';
  }
}

export function showBrowserNotification(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      silent: false,
    });
  } catch {
    // Ignore notification errors in sandboxed iframes
  }
}

/**
 * Orchestrates sound, mobile vibration, and optional OS/browser notification
 * based on the owner's configured NotificationSettings.
 */
export function triggerOwnerAlert(
  settings: NotificationSettings,
  type: AdminNotificationType,
  title: string,
  body: string
) {
  if (settings.soundEnabled) {
    playAlertSound(settings.tone, type);
  }
  if (settings.vibrateEnabled) {
    triggerPhoneVibration(type);
  }
  if (settings.browserPushEnabled) {
    showBrowserNotification(title, body);
  }
}

import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// In-memory access token cache ONLY (never persisted to localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export interface CalendarEventInput {
  summary: string;
  description: string;
  location: string;
  dateISO: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  timeZone?: string; // IANA timezone (e.g. "America/New_York", "America/Sao_Paulo")
}

export interface CreatedCalendarEvent {
  id: string;
  htmlLink: string;
}

export function initCalendarAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
    }
    callback(user);
  });
}

export function getCalendarAccessToken(): string | null {
  return cachedAccessToken;
}

export async function googleCalendarSignIn(): Promise<{
  user: User;
  accessToken: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.addScope(CALENDAR_SCOPE);
  provider.setCustomParameters({
    prompt: 'consent',
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? null;

  if (!accessToken) {
    throw new Error('NO_ACCESS_TOKEN');
  }

  cachedAccessToken = accessToken;
  return { user: result.user, accessToken };
}

export async function calendarSignOut(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}

/**
 * Formats a date (YYYY-MM-DD) and time (HH:mm) into an RFC3339 string using
 * the target IANA timezone offset (e.g. "2026-12-05T11:30:00-05:00").
 */
function buildZonedRfc3339(dateISO: string, timeHHMM: string, timeZone: string): string {
  const [year, month, day] = dateISO.split('-').map(Number);
  const [hour, minute] = timeHHMM.split(':').map(Number);
  const y = String(year || 2026).padStart(4, '0');
  const m = String(month || 1).padStart(2, '0');
  const d = String(day || 1).padStart(2, '0');
  const hh = String(hour || 0).padStart(2, '0');
  const mm = String(minute || 0).padStart(2, '0');

  try {
    const probeUtc = new Date(Date.UTC(year || 2026, (month || 1) - 1, day || 1, hour || 0, minute || 0));
    const tzNamePart = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'longOffset',
    })
      .formatToParts(probeUtc)
      .find((p) => p.type === 'timeZoneName')?.value;

    // longOffset yields "GMT-05:00", "GMT+01:00", or "GMT" (UTC)
    if (tzNamePart === 'GMT') {
      return `${y}-${m}-${d}T${hh}:${mm}:00Z`;
    }
    const match = tzNamePart?.match(/^GMT([+-]\d{2}:\d{2})$/);
    if (match) {
      return `${y}-${m}-${d}T${hh}:${mm}:00${match[1]}`;
    }
  } catch {
    // Fallback to browser local offset below
  }

  const localDate = new Date(year || 2026, (month || 1) - 1, day || 1, hour || 0, minute || 0, 0, 0);
  const offsetMin = -localDate.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMin);
  const offsetHours = String(Math.floor(absOffset / 60)).padStart(2, '0');
  const offsetMins = String(absOffset % 60).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}:00${sign}${offsetHours}:${offsetMins}`;
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  input: CalendarEventInput
): Promise<CreatedCalendarEvent> {
  const timeZone =
    input.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const startDateTime = buildZonedRfc3339(input.dateISO, input.startTime, timeZone);
  const endDateTime = buildZonedRfc3339(input.dateISO, input.endTime, timeZone);

  const response = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: input.summary,
        location: input.location,
        description: input.description,
        start: {
          dateTime: startDateTime,
          timeZone,
        },
        end: {
          dateTime: endDateTime,
          timeZone,
        },
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: 60 },
            { method: 'popup', minutes: 15 },
          ],
        },
      }),
    }
  );

  if (response.status === 401 || response.status === 403) {
    cachedAccessToken = null;
    throw new Error('AUTH_EXPIRED');
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(errText || `HTTP_${response.status}`);
  }

  const data = (await response.json()) as { id?: string; htmlLink?: string };
  return {
    id: data.id || '',
    htmlLink: data.htmlLink || 'https://calendar.google.com',
  };
}

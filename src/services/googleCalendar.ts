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
 * Formats a local date (YYYY-MM-DD) and time (HH:mm) into an RFC3339 string
 * with the browser's local timezone offset (e.g. "2026-12-05T11:30:00-08:00").
 */
function buildLocalRfc3339(dateISO: string, timeHHMM: string): string {
  const [year, month, day] = dateISO.split('-').map(Number);
  const [hour, minute] = timeHHMM.split(':').map(Number);
  const localDate = new Date(year, (month || 1) - 1, day || 1, hour || 0, minute || 0, 0, 0);

  const offsetMin = -localDate.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMin);
  const offsetHours = String(Math.floor(absOffset / 60)).padStart(2, '0');
  const offsetMins = String(absOffset % 60).padStart(2, '0');

  const y = String(localDate.getFullYear()).padStart(4, '0');
  const m = String(localDate.getMonth() + 1).padStart(2, '0');
  const d = String(localDate.getDate()).padStart(2, '0');
  const hh = String(localDate.getHours()).padStart(2, '0');
  const mm = String(localDate.getMinutes()).padStart(2, '0');

  return `${y}-${m}-${d}T${hh}:${mm}:00${sign}${offsetHours}:${offsetMins}`;
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  input: CalendarEventInput
): Promise<CreatedCalendarEvent> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const startDateTime = buildLocalRfc3339(input.dateISO, input.startTime);
  const endDateTime = buildLocalRfc3339(input.dateISO, input.endTime);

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

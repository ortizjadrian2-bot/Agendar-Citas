import { getNowInTimezone } from '../config/timezones';
import {
  AppLanguage,
  Appointment,
  BookingConflictReason,
  BusinessConfig,
  DaySchedule,
  PaymentConfig,
  PaymentHold,
  ProfessionalItem,
} from '../types';

export function getLocalDateISO(offsetDays = 0, timeZone?: string): string {
  if (timeZone) {
    const { dateISO } = getNowInTimezone(timeZone);
    const [y, m, d] = dateISO.split('-').map(Number);
    const base = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
    base.setDate(base.getDate() + offsetDays);
    const year = base.getFullYear();
    const month = String(base.getMonth() + 1).padStart(2, '0');
    const day = String(base.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDateISO(dateISO: string): Date {
  const [year, month, day] = dateISO.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

const DATE_STRINGS: Record<
  AppLanguage,
  {
    shortWeekdays: string[];
    fullWeekdays: string[];
    shortMonths: string[];
    fullMonths: string[];
    today: string;
    tomorrow: string;
    of: string;
  }
> = {
  es: {
    shortWeekdays: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
    fullWeekdays: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
    shortMonths: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
    fullMonths: [
      'enero',
      'febrero',
      'marzo',
      'abril',
      'mayo',
      'junio',
      'julio',
      'agosto',
      'septiembre',
      'octubre',
      'noviembre',
      'diciembre',
    ],
    today: 'Hoy',
    tomorrow: 'Mañana',
    of: 'de',
  },
  'pt-BR': {
    shortWeekdays: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    fullWeekdays: [
      'Domingo',
      'Segunda-feira',
      'Terça-feira',
      'Quarta-feira',
      'Quinta-feira',
      'Sexta-feira',
      'Sábado',
    ],
    shortMonths: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
    fullMonths: [
      'janeiro',
      'fevereiro',
      'março',
      'abril',
      'maio',
      'junho',
      'julho',
      'agosto',
      'setembro',
      'outubro',
      'novembro',
      'dezembro',
    ],
    today: 'Hoje',
    tomorrow: 'Amanhã',
    of: 'de',
  },
};

export interface SelectableDay {
  dateISO: string;
  dayNumber: number;
  weekdayShort: string;
  monthShort: string;
  relativeTag: string | null;
  enabled: boolean;
  availableCount: number;
  schedule: DaySchedule | undefined;
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutesToTime(time: string, durationMin: number): string {
  return minutesToTime(timeToMinutes(time) + durationMin);
}

/** Formats "09:00" -> "9am", "10:30" -> "10:30am", "13:00" -> "1pm", "14:30" -> "2:30pm" */
export function formatCompact12h(time24: string): string {
  const [hRaw, mRaw] = time24.split(':').map(Number);
  const suffix = hRaw >= 12 ? 'pm' : 'am';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  if (mRaw === 0) {
    return `${h12}${suffix}`;
  }
  return `${h12}:${String(mRaw).padStart(2, '0')}${suffix}`;
}

export function formatTimeRange(startTime: string, endTime: string): string {
  return `${formatCompact12h(startTime)} - ${formatCompact12h(endTime)}`;
}

export function formatDuration(totalMin: number, lang: AppLanguage = 'es'): string {
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) {
    if (lang === 'pt-BR') return hours === 1 ? '1h' : `${hours}h`;
    return hours === 1 ? '1h' : `${hours}h`;
  }
  return `${hours}h ${mins} min`;
}

export interface TimeSlotOption {
  time: string;
  endTime: string;
  rangeLabel: string;
  available: boolean;
  blockedReason?: 'booked' | 'break' | 'held' | 'past';
  breakLabel?: string;
}

export const DEFAULT_PAYMENT_HOLD_MINUTES = 10;
export const DEFAULT_MIN_LEAD_TIME_MINUTES = 30;
export const MAX_ACTIVE_APPOINTMENTS_PER_CLIENT_PER_DAY = 2;

export function normalizeWhatsappDigits(phone: string): string {
  return (phone || '').replace(/\D/g, '');
}

export function isHoldActive(hold: PaymentHold, nowMs = Date.now()): boolean {
  return new Date(hold.expiresAt).getTime() > nowMs;
}

export function formatHoldCountdown(
  expiresAtISO: string,
  nowMs = Date.now()
): { remainingMs: number; expired: boolean; label: string } {
  const remainingMs = Math.max(0, new Date(expiresAtISO).getTime() - nowMs);
  const totalSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return {
    remainingMs,
    expired: remainingMs <= 0,
    label: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
  };
}

export function getClientNoShowCount(
  appointments: Appointment[],
  clientWhatsapp: string,
  excludeAppointmentId?: string
): number {
  const targetDigits = normalizeWhatsappDigits(clientWhatsapp);
  if (targetDigits.length < 8) return 0;
  return appointments.filter((apt) => {
    if (excludeAppointmentId && apt.id === excludeAppointmentId) return false;
    if (apt.status !== 'no_show') return false;
    return normalizeWhatsappDigits(apt.clientWhatsapp) === targetDigits;
  }).length;
}

export interface ValidateBookingSlotInput {
  business: BusinessConfig;
  appointments: Appointment[];
  paymentHolds: PaymentHold[];
  dateISO: string;
  time: string;
  durationMin: number;
  professionalName?: string;
  clientWhatsapp?: string;
  ignoreToken?: string;
  ignoreHoldId?: string;
  isManual?: boolean;
  nowMs?: number;
}

export function validateBookingSlot({
  business,
  appointments,
  paymentHolds,
  dateISO,
  time,
  durationMin,
  professionalName,
  clientWhatsapp,
  ignoreToken,
  ignoreHoldId,
  isManual = false,
  nowMs = Date.now(),
}: ValidateBookingSlotInput): { ok: true } | { ok: false; reason: BookingConflictReason } {
  const date = parseLocalDateISO(dateISO);
  const schedule = business.hours.find((h) => h.jsDay === date.getDay());
  if (!schedule || !schedule.enabled) {
    return { ok: false, reason: 'slot_blocked' };
  }

  const start = timeToMinutes(time);
  const end = start + Math.max(15, durationMin);
  const openMin = timeToMinutes(schedule.open);
  const closeMin = timeToMinutes(schedule.close);
  if (start < openMin || end > closeMin) {
    return { ok: false, reason: 'slot_blocked' };
  }

  if (!isManual) {
    const { dateISO: todayISO, minutes: nowMinutes } = getNowInTimezone(business.timezone, nowMs);
    if (dateISO < todayISO) {
      return { ok: false, reason: 'past_time' };
    }
    if (dateISO === todayISO) {
      const minAllowedStart = nowMinutes + DEFAULT_MIN_LEAD_TIME_MINUTES;
      if (start < minAllowedStart) {
        return { ok: false, reason: 'past_time' };
      }
    }
  }

  const activeBreaks = business.hasBreak ? business.breaks : [];
  if (
    activeBreaks.some((b) => {
      const bStart = timeToMinutes(b.start);
      const bEnd = timeToMinutes(b.end);
      return bEnd > bStart && start < bEnd && end > bStart;
    })
  ) {
    return { ok: false, reason: 'slot_blocked' };
  }

  const blockingManual = (business.blockedSlots ?? []).some((blk) => {
    if (blk.dateISO !== dateISO) return false;
    if (professionalName && blk.professionalName && blk.professionalName !== professionalName) {
      return false;
    }
    const bStart = timeToMinutes(blk.start);
    const bEnd = timeToMinutes(blk.end);
    return bEnd > bStart && start < bEnd && end > bStart;
  });
  if (blockingManual) {
    return { ok: false, reason: 'slot_blocked' };
  }

  const clientDigits = normalizeWhatsappDigits(clientWhatsapp ?? '');
  if (!isManual && clientDigits.length >= 8) {
    const sameClientDayActive = appointments.filter(
      (apt) =>
        apt.businessSlug === business.slug &&
        apt.dateISO === dateISO &&
        apt.status !== 'cancelada' &&
        apt.status !== 'completada' &&
        apt.status !== 'no_show' &&
        apt.token !== ignoreToken &&
        normalizeWhatsappDigits(apt.clientWhatsapp) === clientDigits
    );

    const hasOwnOverlap = sameClientDayActive.some((apt) => {
      const bStart = timeToMinutes(apt.time);
      const bEnd = bStart + apt.durationMin;
      return start < bEnd && end > bStart;
    });
    if (hasOwnOverlap) {
      return { ok: false, reason: 'duplicate_slot' };
    }

    if (sameClientDayActive.length >= MAX_ACTIVE_APPOINTMENTS_PER_CLIENT_PER_DAY) {
      return { ok: false, reason: 'daily_limit' };
    }
  }

  const hasBookingConflict = appointments.some((apt) => {
    if (
      apt.businessSlug !== business.slug ||
      apt.dateISO !== dateISO ||
      apt.status === 'cancelada' ||
      apt.token === ignoreToken
    ) {
      return false;
    }
    if (professionalName && apt.professionalName && apt.professionalName !== professionalName) {
      return false;
    }
    const bStart = timeToMinutes(apt.time);
    const bEnd = bStart + apt.durationMin;
    return start < bEnd && end > bStart;
  });
  if (hasBookingConflict) {
    return { ok: false, reason: 'slot_booked' };
  }

  const hasHoldConflict = paymentHolds.some((hold) => {
    if (
      hold.businessSlug !== business.slug ||
      hold.dateISO !== dateISO ||
      hold.id === ignoreHoldId ||
      !isHoldActive(hold, nowMs)
    ) {
      return false;
    }
    if (professionalName && hold.professionalName && hold.professionalName !== professionalName) {
      return false;
    }
    const hStart = timeToMinutes(hold.time);
    const hEnd = hStart + hold.durationMin;
    return start < hEnd && end > hStart;
  });
  if (hasHoldConflict) {
    return { ok: false, reason: 'slot_held' };
  }

  return { ok: true };
}

export function getTimeSlotsForDay(
  business: BusinessConfig,
  dateISO: string,
  durationMin: number,
  appointments: Appointment[],
  ignoreToken?: string,
  selectedProfessionalName?: string,
  paymentHolds: PaymentHold[] = [],
  ignoreHoldId?: string,
  enforceLeadTime = false
): TimeSlotOption[] {
  if (durationMin <= 0) return [];

  const date = parseLocalDateISO(dateISO);
  const schedule = business.hours.find((h) => h.jsDay === date.getDay());
  if (!schedule || !schedule.enabled) return [];

  const openMin = timeToMinutes(schedule.open);
  const closeMin = timeToMinutes(schedule.close);
  if (closeMin <= openMin) return [];

  const nowMs = Date.now();
  const { dateISO: todayISO, minutes: nowMinutes } = getNowInTimezone(business.timezone, nowMs);
  const isToday = dateISO === todayISO;
  const isPastDay = dateISO < todayISO;
  const minLeadMinute = nowMinutes + DEFAULT_MIN_LEAD_TIME_MINUTES;

  const activeBookings = appointments.filter((appt) => {
    if (
      appt.businessSlug !== business.slug ||
      appt.dateISO !== dateISO ||
      appt.status === 'cancelada' ||
      appt.token === ignoreToken
    ) {
      return false;
    }
    if (selectedProfessionalName && appt.professionalName) {
      return appt.professionalName === selectedProfessionalName;
    }
    return true;
  });

  const activeHolds = paymentHolds.filter((hold) => {
    if (
      hold.businessSlug !== business.slug ||
      hold.dateISO !== dateISO ||
      hold.id === ignoreHoldId ||
      !isHoldActive(hold, nowMs)
    ) {
      return false;
    }
    if (selectedProfessionalName && hold.professionalName) {
      return hold.professionalName === selectedProfessionalName;
    }
    return true;
  });

  const activeBreaks = business.hasBreak
    ? business.breaks
        .map((b) => ({
          label: b.label,
          startMin: timeToMinutes(b.start),
          endMin: timeToMinutes(b.end),
        }))
        .filter((b) => b.endMin > b.startMin)
    : [];

  const manualBlocks = (business.blockedSlots ?? [])
    .filter((blk) => {
      if (blk.dateISO !== dateISO) return false;
      if (selectedProfessionalName && blk.professionalName) {
        return blk.professionalName === selectedProfessionalName;
      }
      return true;
    })
    .map((blk) => ({
      label: blk.reason,
      startMin: timeToMinutes(blk.start),
      endMin: timeToMinutes(blk.end),
    }))
    .filter((b) => b.endMin > b.startMin);

  const slots: TimeSlotOption[] = [];
  const step = 30;

  for (let start = openMin; start + durationMin <= closeMin; start += step) {
    const end = start + durationMin;
    const startStr = minutesToTime(start);
    const endStr = minutesToTime(end);
    const rangeLabel = formatTimeRange(startStr, endStr);

    if (enforceLeadTime && (isPastDay || (isToday && start < minLeadMinute))) {
      slots.push({
        time: startStr,
        endTime: endStr,
        rangeLabel,
        available: false,
        blockedReason: 'past',
      });
      continue;
    }

    const matchingBreak =
      activeBreaks.find((brk) => start < brk.endMin && end > brk.startMin) ??
      manualBlocks.find((blk) => start < blk.endMin && end > blk.startMin);
    if (matchingBreak) {
      slots.push({
        time: startStr,
        endTime: endStr,
        rangeLabel,
        available: false,
        blockedReason: 'break',
        breakLabel: matchingBreak.label,
      });
      continue;
    }

    const isConflict = activeBookings.some((booking) => {
      const bStart = timeToMinutes(booking.time);
      const bEnd = bStart + booking.durationMin;
      return start < bEnd && end > bStart;
    });
    if (isConflict) {
      slots.push({
        time: startStr,
        endTime: endStr,
        rangeLabel,
        available: false,
        blockedReason: 'booked',
      });
      continue;
    }

    const isHeld = activeHolds.some((hold) => {
      const hStart = timeToMinutes(hold.time);
      const hEnd = hStart + hold.durationMin;
      return start < hEnd && end > hStart;
    });

    slots.push({
      time: startStr,
      endTime: endStr,
      rangeLabel,
      available: !isHeld,
      blockedReason: isHeld ? 'held' : undefined,
    });
  }

  return slots;
}

export function buildUpcomingDays(
  business: BusinessConfig,
  durationMin: number,
  appointments: Appointment[],
  lang: AppLanguage = 'es',
  count = 14,
  ignoreToken?: string,
  selectedProfessionalName?: string,
  paymentHolds: PaymentHold[] = [],
  ignoreHoldId?: string,
  enforceLeadTime = false
): SelectableDay[] {
  const loc = DATE_STRINGS[lang];
  const days: SelectableDay[] = [];
  for (let i = 0; i < count; i++) {
    const dateISO = getLocalDateISO(i, business.timezone);
    const date = parseLocalDateISO(dateISO);
    const jsDay = date.getDay();
    const schedule = business.hours.find((h) => h.jsDay === jsDay);
    const isDayOpen = Boolean(schedule?.enabled);
    const availableCount = isDayOpen
      ? getTimeSlotsForDay(
          business,
          dateISO,
          durationMin,
          appointments,
          ignoreToken,
          selectedProfessionalName,
          paymentHolds,
          ignoreHoldId,
          enforceLeadTime
        ).filter((s) => s.available).length
      : 0;

    days.push({
      dateISO,
      dayNumber: date.getDate(),
      weekdayShort: loc.shortWeekdays[jsDay],
      monthShort: loc.shortMonths[date.getMonth()],
      relativeTag: i === 0 ? loc.today : i === 1 ? loc.tomorrow : null,
      enabled: isDayOpen,
      availableCount,
      schedule,
    });
  }
  return days;
}

export function calculatePaymentDue(
  payment: PaymentConfig,
  totalPrice: number
): { requiresCheckout: boolean; dueNow: number; remainingAtVenue: number; isNoShowHold: boolean } {
  switch (payment.policy) {
    case 'fixed_deposit': {
      const dueNow = Math.min(totalPrice, Math.max(0, Math.round(payment.fixedAmount)));
      return {
        requiresCheckout: dueNow > 0,
        dueNow,
        remainingAtVenue: Math.max(0, totalPrice - dueNow),
        isNoShowHold: false,
      };
    }
    case 'percent_deposit': {
      const pct = Math.min(100, Math.max(0, payment.percentAmount));
      const dueNow = Math.round((totalPrice * pct) / 100);
      return {
        requiresCheckout: dueNow > 0,
        dueNow,
        remainingAtVenue: Math.max(0, totalPrice - dueNow),
        isNoShowHold: false,
      };
    }
    case 'no_show_fee': {
      const dueNow = Math.max(0, Math.round(payment.noShowFeeAmount));
      return {
        requiresCheckout: dueNow > 0,
        dueNow,
        remainingAtVenue: totalPrice,
        isNoShowHold: true,
      };
    }
    default:
      return {
        requiresCheckout: false,
        dueNow: 0,
        remainingAtVenue: totalPrice,
        isNoShowHold: false,
      };
  }
}

export function formatHumanDate(dateISO: string, lang: AppLanguage = 'es'): string {
  const loc = DATE_STRINGS[lang];
  const todayISO = getLocalDateISO(0);
  const tomorrowISO = getLocalDateISO(1);
  const date = parseLocalDateISO(dateISO);
  const weekday = loc.fullWeekdays[date.getDay()];
  const day = date.getDate();
  const month = loc.fullMonths[date.getMonth()];
  if (dateISO === todayISO) {
    return `${loc.today}, ${day} ${loc.of} ${month}`;
  }
  if (dateISO === tomorrowISO) {
    return `${loc.tomorrow}, ${day} ${loc.of} ${month}`;
  }
  return `${weekday}, ${day} ${loc.of} ${month}`;
}

export function formatShortDate(dateISO: string, lang: AppLanguage = 'es'): string {
  const loc = DATE_STRINGS[lang];
  const todayISO = getLocalDateISO(0);
  const tomorrowISO = getLocalDateISO(1);
  if (dateISO === todayISO) return loc.today;
  if (dateISO === tomorrowISO) return loc.tomorrow;
  const date = parseLocalDateISO(dateISO);
  return `${loc.shortWeekdays[date.getDay()]} ${date.getDate()} ${loc.shortMonths[date.getMonth()]}`;
}

export function getCurrencySymbol(lang: AppLanguage = 'es'): string {
  return lang === 'pt-BR' ? 'R$' : '$';
}

export function formatCurrency(amount: number, lang: AppLanguage = 'es'): string {
  const rounded = Math.round(amount * 100) / 100;
  const hasCents = Math.abs(rounded - Math.round(rounded)) > 0.001;
  const opts: Intl.NumberFormatOptions = hasCents
    ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    : { maximumFractionDigits: 0 };
  if (lang === 'pt-BR') {
    return `R$ ${rounded.toLocaleString('pt-BR', opts)}`;
  }
  return `$${rounded.toLocaleString('en-US', opts)}`;
}

export function formatPreciseCurrency(amount: number, lang: AppLanguage = 'es'): string {
  const rounded = Math.round(amount * 100) / 100;
  const hasCents = Math.abs(rounded - Math.round(rounded)) > 0.001;
  const opts: Intl.NumberFormatOptions = hasCents
    ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    : { maximumFractionDigits: 0 };
  if (lang === 'pt-BR') {
    return `R$ ${rounded.toLocaleString('pt-BR', opts)}`;
  }
  return `$${rounded.toLocaleString('en-US', opts)}`;
}

export interface ProfessionalEarningsSummary {
  commissionPercent: number;
  todayCompletedCount: number;
  todayGross: number;
  todayCommission: number;
  todayPendingCount: number;
  todayPendingGross: number;
  todayPendingCommission: number;
  allCompletedCount: number;
  allGross: number;
  allCommission: number;
}

export function calculateProfessionalEarnings(
  professional: ProfessionalItem,
  appointments: Appointment[],
  businessSlug: string,
  todayISO = getLocalDateISO(0)
): ProfessionalEarningsSummary {
  const pct = Math.min(100, Math.max(0, Number(professional.commissionPercent) || 0));
  const mine = appointments.filter(
    (a) => a.businessSlug === businessSlug && a.professionalName === professional.name
  );

  let todayCompletedCount = 0;
  let todayGross = 0;
  let todayPendingCount = 0;
  let todayPendingGross = 0;
  let allCompletedCount = 0;
  let allGross = 0;

  for (const apt of mine) {
    if (apt.status === 'completada') {
      allCompletedCount += 1;
      allGross += apt.price;
      if (apt.dateISO === todayISO) {
        todayCompletedCount += 1;
        todayGross += apt.price;
      }
    } else if (
      apt.dateISO === todayISO &&
      (apt.status === 'confirmada' || apt.status === 'reagendada')
    ) {
      todayPendingCount += 1;
      todayPendingGross += apt.price;
    }
  }

  const calc = (gross: number) => Math.round(gross * (pct / 100) * 100) / 100;

  return {
    commissionPercent: pct,
    todayCompletedCount,
    todayGross,
    todayCommission: calc(todayGross),
    todayPendingCount,
    todayPendingGross,
    todayPendingCommission: calc(todayPendingGross),
    allCompletedCount,
    allGross,
    allCommission: calc(allGross),
  };
}

export function generateUniqueProfessionalPin(
  ownerPin: string,
  existingPros: ProfessionalItem[]
): string {
  const used = new Set<string>([ownerPin, ...existingPros.map((p) => p.pin)]);
  const presets = ['2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '2580', '1357'];
  for (const candidate of presets) {
    if (!used.has(candidate)) return candidate;
  }
  for (let i = 0; i < 500; i++) {
    const candidate = String(1000 + Math.floor(Math.random() * 9000));
    if (!used.has(candidate)) return candidate;
  }
  return '2026';
}

export function slugifyBusinessName(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'mi-negocio';
}

export function generateMagicToken(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `cita-${suffix}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function buildPublicUrl(path: string): string {
  if (typeof window === 'undefined') return path;
  const origin = window.location.origin;
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
}

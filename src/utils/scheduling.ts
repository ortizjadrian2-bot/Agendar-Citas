import { getNowInTimezone } from '../config/timezones';
import {
  AppLanguage,
  Appointment,
  BookingConflictReason,
  BusinessConfig,
  DaySchedule,
  EarningsPeriod,
  PaymentConfig,
  PaymentHold,
  ProfessionalItem,
  ProfessionalPayout,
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

/** Formats "09:00" -> "09:00" (24h clean format for Brazil & LatAm) */
export function formatCompact12h(time24: string): string {
  const [hRaw, mRaw] = time24.split(':').map(Number);
  if (!Number.isFinite(hRaw) || !Number.isFinite(mRaw)) return time24;
  return `${String(hRaw).padStart(2, '0')}:${String(mRaw).padStart(2, '0')}`;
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
  const candidateStartSet = new Set<number>();

  for (let start = openMin; start + durationMin <= closeMin; start += step) {
    candidateStartSet.add(start);
  }
  // Also consider exact end times of existing bookings, holds, breaks, and manual blocks
  // so continuous gaps like 10:15 -> 12:00 (1h 45min) are never missed.
  for (const appt of activeBookings) {
    const endM = timeToMinutes(appt.endTime);
    if (endM >= openMin && endM + durationMin <= closeMin) candidateStartSet.add(endM);
  }
  for (const hold of activeHolds) {
    const endM = timeToMinutes(hold.endTime);
    if (endM >= openMin && endM + durationMin <= closeMin) candidateStartSet.add(endM);
  }
  for (const brk of activeBreaks) {
    if (brk.endMin >= openMin && brk.endMin + durationMin <= closeMin) {
      candidateStartSet.add(brk.endMin);
    }
  }
  for (const blk of manualBlocks) {
    if (blk.endMin >= openMin && blk.endMin + durationMin <= closeMin) {
      candidateStartSet.add(blk.endMin);
    }
  }

  const candidateStarts = Array.from(candidateStartSet).sort((a, b) => a - b);

  for (const start of candidateStarts) {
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
): { requiresCheckout: boolean; dueNow: number; remainingAtVenue: number } {
  switch (payment.policy) {
    case 'fixed_deposit': {
      const dueNow = Math.min(totalPrice, Math.max(0, Math.round(payment.fixedAmount)));
      return {
        requiresCheckout: dueNow > 0,
        dueNow,
        remainingAtVenue: Math.max(0, totalPrice - dueNow),
      };
    }
    case 'percent_deposit': {
      const pct = Math.min(100, Math.max(0, payment.percentAmount));
      const dueNow = Math.round((totalPrice * pct) / 100);
      return {
        requiresCheckout: dueNow > 0,
        dueNow,
        remainingAtVenue: Math.max(0, totalPrice - dueNow),
      };
    }
    default:
      return {
        requiresCheckout: false,
        dueNow: 0,
        remainingAtVenue: totalPrice,
      };
  }
}

export function formatHumanDate(
  dateISO: string,
  lang: AppLanguage = 'es',
  timeZone?: string
): string {
  const loc = DATE_STRINGS[lang];
  const todayISO = getLocalDateISO(0, timeZone);
  const tomorrowISO = getLocalDateISO(1, timeZone);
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

const BRAZIL_TIMEZONE_PREFIXES = [
  'America/Sao_Paulo',
  'America/Fortaleza',
  'America/Recife',
  'America/Bahia',
  'America/Manaus',
  'America/Belem',
  'America/Cuiaba',
  'America/Campo_Grande',
  'America/Porto_Velho',
  'America/Boa_Vista',
  'America/Rio_Branco',
  'America/Maceio',
  'America/Araguaina',
  'America/Santarem',
  'America/Noronha',
  'Brazil/',
];

export function isBrazilBusiness(business: Pick<BusinessConfig, 'language' | 'timezone' | 'whatsapp' | 'payment'>): boolean {
  if (business.language === 'pt-BR') return true;
  if (business.payment?.acceptedMethods?.includes('pix')) return true;
  if (business.whatsapp?.replace(/\s+/g, '').startsWith('+55')) return true;
  if (business.timezone && BRAZIL_TIMEZONE_PREFIXES.some((p) => business.timezone.startsWith(p))) {
    return true;
  }
  return false;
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

export interface PeriodDateRange {
  period: EarningsPeriod;
  startDateISO: string;
  endDateISO: string;
  /** Number of enabled business working days inside this period */
  workingDaysCount: number;
}

function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function countEnabledDaysInRange(
  startDateISO: string,
  endDateISO: string,
  hours?: DaySchedule[]
): number {
  const start = parseLocalDateISO(startDateISO);
  const end = parseLocalDateISO(endDateISO);
  const enabledJsDays =
    hours && hours.length > 0
      ? new Set(hours.filter((h) => h.enabled).map((h) => h.jsDay))
      : null;

  let count = 0;
  const cursor = new Date(start.getTime());
  while (cursor <= end) {
    if (!enabledJsDays || enabledJsDays.has(cursor.getDay())) {
      count += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}

/**
 * Computes the inclusive [startDateISO, endDateISO] date range for:
 * - today: single day
 * - week: business's actual working week (first enabled day -> last enabled day in current Mon–Sun cycle)
 * - biweekly: current 15-day quincena (days 1–15 or 16–end of month)
 * - month: current calendar month (day 1 -> end of month)
 */
export function getEarningsPeriodRange(
  period: EarningsPeriod,
  todayISO = getLocalDateISO(0),
  hours?: DaySchedule[]
): PeriodDateRange {
  const base = parseLocalDateISO(todayISO);
  const year = base.getFullYear();
  const month = base.getMonth();
  const day = base.getDate();

  if (period === 'today') {
    return {
      period,
      startDateISO: todayISO,
      endDateISO: todayISO,
      workingDaysCount: countEnabledDaysInRange(todayISO, todayISO, hours),
    };
  }

  if (period === 'week') {
    const jsDay = base.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
    const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
    const monday = new Date(year, month, day + diffToMonday, 12, 0, 0, 0);

    // Map each enabled day in business.hours to its offset from Monday (0 = Mon ... 6 = Sun)
    const enabledOffsets = (hours ?? [])
      .filter((h) => h.enabled)
      .map((h) => (h.jsDay === 0 ? 6 : h.jsDay - 1))
      .sort((a, b) => a - b);

    const firstOffset = enabledOffsets.length > 0 ? enabledOffsets[0] : 0;
    const lastOffset =
      enabledOffsets.length > 0 ? enabledOffsets[enabledOffsets.length - 1] : 6;

    const weekStart = new Date(
      monday.getFullYear(),
      monday.getMonth(),
      monday.getDate() + firstOffset,
      12,
      0,
      0,
      0
    );
    const weekEnd = new Date(
      monday.getFullYear(),
      monday.getMonth(),
      monday.getDate() + lastOffset,
      12,
      0,
      0,
      0
    );
    const startDateISO = toISODate(weekStart);
    const endDateISO = toISODate(weekEnd);

    return {
      period,
      startDateISO,
      endDateISO,
      workingDaysCount:
        enabledOffsets.length > 0
          ? enabledOffsets.length
          : countEnabledDaysInRange(startDateISO, endDateISO, hours),
    };
  }

  const lastDayOfMonth = new Date(year, month + 1, 0, 12, 0, 0, 0).getDate();

  if (period === 'biweekly') {
    const startDateISO =
      day <= 15
        ? toISODate(new Date(year, month, 1, 12, 0, 0, 0))
        : toISODate(new Date(year, month, 16, 12, 0, 0, 0));
    const endDateISO =
      day <= 15
        ? toISODate(new Date(year, month, 15, 12, 0, 0, 0))
        : toISODate(new Date(year, month, lastDayOfMonth, 12, 0, 0, 0));
    return {
      period,
      startDateISO,
      endDateISO,
      workingDaysCount: countEnabledDaysInRange(startDateISO, endDateISO, hours),
    };
  }

  const startDateISO = toISODate(new Date(year, month, 1, 12, 0, 0, 0));
  const endDateISO = toISODate(new Date(year, month, lastDayOfMonth, 12, 0, 0, 0));
  return {
    period: 'month',
    startDateISO,
    endDateISO,
    workingDaysCount: countEnabledDaysInRange(startDateISO, endDateISO, hours),
  };
}

export function calculateTenureDays(
  addedAtISO: string | undefined,
  todayISO = getLocalDateISO(0)
): number {
  if (!addedAtISO) return 1;
  const start = parseLocalDateISO(addedAtISO);
  const today = parseLocalDateISO(todayISO);
  const diffMs = today.getTime() - start.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
}

export function formatJoinDate(dateISO: string | undefined, lang: AppLanguage = 'es'): string {
  if (!dateISO) return '';
  const loc = DATE_STRINGS[lang];
  const d = parseLocalDateISO(dateISO);
  return `${d.getDate()} ${loc.shortMonths[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatPeriodRangeLabel(
  startDateISO: string,
  endDateISO: string,
  lang: AppLanguage = 'es'
): string {
  const loc = DATE_STRINGS[lang];
  const s = parseLocalDateISO(startDateISO);
  if (startDateISO === endDateISO) {
    return `${s.getDate()} ${loc.shortMonths[s.getMonth()]}`;
  }
  const e = parseLocalDateISO(endDateISO);
  if (s.getMonth() === e.getMonth()) {
    return `${s.getDate()} – ${e.getDate()} ${loc.shortMonths[e.getMonth()]}`;
  }
  return `${s.getDate()} ${loc.shortMonths[s.getMonth()]} – ${e.getDate()} ${loc.shortMonths[e.getMonth()]}`;
}

export interface ProfessionalPeriodEarnings {
  period: EarningsPeriod;
  startDateISO: string;
  endDateISO: string;
  workingDaysCount: number;
  commissionPercent: number;
  completedCount: number;
  gross: number;
  commission: number;
  upcomingCount: number;
  upcomingGross: number;
  upcomingCommission: number;
  alreadyPaid: number;
  pendingToPay: number;
  matchingPayoutIds: string[];
}

export function calculateProfessionalPeriodEarnings(
  professional: ProfessionalItem,
  appointments: Appointment[],
  payouts: ProfessionalPayout[],
  businessSlug: string,
  period: EarningsPeriod,
  todayISO = getLocalDateISO(0),
  hours?: DaySchedule[]
): ProfessionalPeriodEarnings {
  const range = getEarningsPeriodRange(period, todayISO, hours);
  const pct = Math.min(100, Math.max(0, Number(professional.commissionPercent) || 0));
  const round2 = (n: number) => Math.round(n * 100) / 100;

  let completedCount = 0;
  let gross = 0;
  let upcomingCount = 0;
  let upcomingGross = 0;

  for (const apt of appointments) {
    if (apt.businessSlug !== businessSlug || apt.professionalName !== professional.name) continue;
    if (apt.dateISO < range.startDateISO || apt.dateISO > range.endDateISO) continue;

    if (apt.status === 'completada') {
      completedCount += 1;
      gross += apt.price;
    } else if (apt.status === 'confirmada' || apt.status === 'reagendada') {
      upcomingCount += 1;
      upcomingGross += apt.price;
    }
  }

  const commission = round2(gross * (pct / 100));
  const upcomingCommission = round2(upcomingGross * (pct / 100));

  const matchingPayouts = payouts.filter(
    (p) =>
      p.professionalId === professional.id &&
      p.period === period &&
      p.startDateISO === range.startDateISO &&
      p.endDateISO === range.endDateISO
  );
  const alreadyPaid = round2(matchingPayouts.reduce((sum, p) => sum + p.amountPaid, 0));
  const pendingToPay = Math.max(0, round2(commission - alreadyPaid));

  return {
    period,
    startDateISO: range.startDateISO,
    endDateISO: range.endDateISO,
    workingDaysCount: range.workingDaysCount,
    commissionPercent: pct,
    completedCount,
    gross: round2(gross),
    commission,
    upcomingCount,
    upcomingGross: round2(upcomingGross),
    upcomingCommission,
    alreadyPaid,
    pendingToPay,
    matchingPayoutIds: matchingPayouts.map((p) => p.id),
  };
}

export interface BusinessPeriodBalance {
  period: EarningsPeriod;
  startDateISO: string;
  endDateISO: string;
  workingDaysCount: number;
  totalGross: number;
  completedCount: number;
  totalTeamCommission: number;
  totalTeamPaid: number;
  totalTeamPendingToPay: number;
  ownerNetEarnings: number;
  perProfessional: Record<string, ProfessionalPeriodEarnings>;
}

export function calculateBusinessPeriodBalance(
  business: BusinessConfig,
  appointments: Appointment[],
  payouts: ProfessionalPayout[],
  period: EarningsPeriod,
  todayISO = getLocalDateISO(0, business.timezone)
): BusinessPeriodBalance {
  const range = getEarningsPeriodRange(period, todayISO, business.hours);
  const round2 = (n: number) => Math.round(n * 100) / 100;

  let totalGross = 0;
  let completedCount = 0;

  for (const apt of appointments) {
    if (apt.businessSlug !== business.slug) continue;
    if (apt.status !== 'completada') continue;
    if (apt.dateISO < range.startDateISO || apt.dateISO > range.endDateISO) continue;
    totalGross += apt.price;
    completedCount += 1;
  }

  const perProfessional: Record<string, ProfessionalPeriodEarnings> = {};
  let totalTeamCommission = 0;
  let totalTeamPaid = 0;
  let totalTeamPendingToPay = 0;

  if (business.hasProfessionals) {
    for (const pro of business.professionals) {
      const summary = calculateProfessionalPeriodEarnings(
        pro,
        appointments,
        payouts,
        business.slug,
        period,
        todayISO,
        business.hours
      );
      perProfessional[pro.id] = summary;
      totalTeamCommission += summary.commission;
      totalTeamPaid += summary.alreadyPaid;
      totalTeamPendingToPay += summary.pendingToPay;
    }
  }

  totalGross = round2(totalGross);
  totalTeamCommission = round2(totalTeamCommission);
  totalTeamPaid = round2(totalTeamPaid);
  totalTeamPendingToPay = round2(totalTeamPendingToPay);
  const ownerNetEarnings = Math.max(0, round2(totalGross - totalTeamCommission));

  return {
    period,
    startDateISO: range.startDateISO,
    endDateISO: range.endDateISO,
    workingDaysCount: range.workingDaysCount,
    totalGross,
    completedCount,
    totalTeamCommission,
    totalTeamPaid,
    totalTeamPendingToPay,
    ownerNetEarnings,
    perProfessional,
  };
}

export interface FinanceTimelinePoint {
  key: string;
  label: string;
  fullLabel: string;
  gross: number;
  commission: number;
  net: number;
  count: number;
}

export interface ServiceRevenueSlice {
  serviceId: string;
  name: string;
  revenue: number;
  count: number;
  sharePercent: number;
}

export interface BusinessFinanceAnalytics {
  balance: BusinessPeriodBalance;
  averageTicket: number;
  profitMarginPercent: number;
  timeline: FinanceTimelinePoint[];
  serviceBreakdown: ServiceRevenueSlice[];
}

export function buildBusinessFinanceAnalytics(
  business: BusinessConfig,
  appointments: Appointment[],
  payouts: ProfessionalPayout[],
  period: EarningsPeriod,
  lang: AppLanguage = 'es',
  todayISO = getLocalDateISO(0, business.timezone)
): BusinessFinanceAnalytics {
  const balance = calculateBusinessPeriodBalance(business, appointments, payouts, period, todayISO);
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const loc = DATE_STRINGS[lang];

  const proCommissionMap = new Map<string, number>();
  if (business.hasProfessionals) {
    for (const pro of business.professionals) {
      proCommissionMap.set(
        pro.name,
        Math.min(100, Math.max(0, Number(pro.commissionPercent) || 0))
      );
    }
  }

  const completedInPeriod = appointments.filter(
    (apt) =>
      apt.businessSlug === business.slug &&
      apt.status === 'completada' &&
      apt.dateISO >= balance.startDateISO &&
      apt.dateISO <= balance.endDateISO
  );

  // Build timeline buckets: hourly for 'today', daily for 'week' | 'biweekly' | 'month'
  const timeline: FinanceTimelinePoint[] = [];

  if (period === 'today') {
    const startHour = 8;
    const endHour = 21;
    const bucketMap = new Map<number, { gross: number; commission: number; count: number }>();
    for (let h = startHour; h <= endHour; h++) {
      bucketMap.set(h, { gross: 0, commission: 0, count: 0 });
    }
    for (const apt of completedInPeriod) {
      const hour = Math.min(endHour, Math.max(startHour, Math.floor(timeToMinutes(apt.time) / 60)));
      const bucket = bucketMap.get(hour)!;
      const pct = apt.professionalName ? (proCommissionMap.get(apt.professionalName) ?? 0) : 0;
      const comm = round2(apt.price * (pct / 100));
      bucket.gross = round2(bucket.gross + apt.price);
      bucket.commission = round2(bucket.commission + comm);
      bucket.count += 1;
    }

    for (let h = startHour; h <= endHour; h++) {
      const bucket = bucketMap.get(h)!;
      const suffix = h >= 12 ? 'p' : 'a';
      const h12 = h % 12 === 0 ? 12 : h % 12;
      timeline.push({
        key: `${todayISO}-${h}`,
        label: `${h12}${suffix}`,
        fullLabel: `${formatShortDate(todayISO, lang)} · ${h12}:00 ${h >= 12 ? 'PM' : 'AM'}`,
        gross: bucket.gross,
        commission: bucket.commission,
        net: Math.max(0, round2(bucket.gross - bucket.commission)),
        count: bucket.count,
      });
    }
  } else {
    const startDate = parseLocalDateISO(balance.startDateISO);
    const endDate = parseLocalDateISO(balance.endDateISO);
    const dayBuckets = new Map<string, { gross: number; commission: number; count: number }>();

    const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    while (cursor <= endDate) {
      const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
        cursor.getDate()
      ).padStart(2, '0')}`;
      dayBuckets.set(iso, { gross: 0, commission: 0, count: 0 });
      cursor.setDate(cursor.getDate() + 1);
    }

    for (const apt of completedInPeriod) {
      const bucket = dayBuckets.get(apt.dateISO);
      if (!bucket) continue;
      const pct = apt.professionalName ? (proCommissionMap.get(apt.professionalName) ?? 0) : 0;
      const comm = round2(apt.price * (pct / 100));
      bucket.gross = round2(bucket.gross + apt.price);
      bucket.commission = round2(bucket.commission + comm);
      bucket.count += 1;
    }

    const totalDays = dayBuckets.size;
    for (const [iso, bucket] of dayBuckets.entries()) {
      const d = parseLocalDateISO(iso);
      const dayNum = d.getDate();
      const shortLabel =
        totalDays <= 8 ? `${loc.shortWeekdays[d.getDay()]} ${dayNum}` : `${dayNum}`;
      timeline.push({
        key: iso,
        label: shortLabel,
        fullLabel: formatHumanDate(iso, lang),
        gross: bucket.gross,
        commission: bucket.commission,
        net: Math.max(0, round2(bucket.gross - bucket.commission)),
        count: bucket.count,
      });
    }
  }

  // Per-service revenue breakdown
  const serviceTotals = new Map<string, { serviceId: string; name: string; revenue: number; count: number }>();
  const serviceLookup = new Map(business.services.map((s) => [s.id, s]));

  for (const apt of completedInPeriod) {
    const ids = apt.serviceIds && apt.serviceIds.length > 0 ? apt.serviceIds : [apt.serviceId];
    if (ids.length === 1) {
      const id = ids[0];
      const name = serviceLookup.get(id)?.name ?? apt.serviceName;
      const cur = serviceTotals.get(id) ?? { serviceId: id, name, revenue: 0, count: 0 };
      cur.revenue = round2(cur.revenue + apt.price);
      cur.count += 1;
      serviceTotals.set(id, cur);
    } else {
      // Split multi-service bundle proportionally by catalog price (or evenly if unavailable)
      const weights = ids.map((id) => serviceLookup.get(id)?.price ?? 0);
      const weightSum = weights.reduce((a, b) => a + b, 0);
      ids.forEach((id, idx) => {
        const name = serviceLookup.get(id)?.name ?? apt.serviceNames?.[idx] ?? apt.serviceName;
        const share = weightSum > 0 ? weights[idx] / weightSum : 1 / ids.length;
        const allocated = round2(apt.price * share);
        const cur = serviceTotals.get(id) ?? { serviceId: id, name, revenue: 0, count: 0 };
        cur.revenue = round2(cur.revenue + allocated);
        cur.count += 1;
        serviceTotals.set(id, cur);
      });
    }
  }

  const totalServiceRev = Array.from(serviceTotals.values()).reduce((sum, s) => sum + s.revenue, 0);
  const serviceBreakdown: ServiceRevenueSlice[] = Array.from(serviceTotals.values())
    .sort((a, b) => b.revenue - a.revenue)
    .map((item) => ({
      ...item,
      sharePercent: totalServiceRev > 0 ? Math.round((item.revenue / totalServiceRev) * 100) : 0,
    }));

  const averageTicket =
    balance.completedCount > 0 ? round2(balance.totalGross / balance.completedCount) : 0;
  const profitMarginPercent =
    balance.totalGross > 0 ? Math.round((balance.ownerNetEarnings / balance.totalGross) * 100) : 0;

  return {
    balance,
    averageTicket,
    profitMarginPercent,
    timeline,
    serviceBreakdown,
  };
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

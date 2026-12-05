import { AppLanguage, Appointment, BusinessConfig, DaySchedule, PaymentConfig } from '../types';

export function getLocalDateISO(offsetDays = 0): string {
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
  blockedReason?: 'booked' | 'break';
  breakLabel?: string;
}

export function getTimeSlotsForDay(
  business: BusinessConfig,
  dateISO: string,
  durationMin: number,
  appointments: Appointment[],
  ignoreToken?: string,
  selectedProfessionalName?: string
): TimeSlotOption[] {
  if (durationMin <= 0) return [];

  const date = parseLocalDateISO(dateISO);
  const schedule = business.hours.find((h) => h.jsDay === date.getDay());
  if (!schedule || !schedule.enabled) return [];

  const openMin = timeToMinutes(schedule.open);
  const closeMin = timeToMinutes(schedule.close);
  if (closeMin <= openMin) return [];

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

    slots.push({
      time: startStr,
      endTime: endStr,
      rangeLabel,
      available: !isConflict,
      blockedReason: isConflict ? 'booked' : undefined,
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
  selectedProfessionalName?: string
): SelectableDay[] {
  const loc = DATE_STRINGS[lang];
  const days: SelectableDay[] = [];
  for (let i = 0; i < count; i++) {
    const dateISO = getLocalDateISO(i);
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
          selectedProfessionalName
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

export function formatCurrency(amount: number, lang: AppLanguage = 'es'): string {
  if (lang === 'pt-BR') {
    return `R$ ${amount.toLocaleString('pt-BR')}`;
  }
  return `$${amount.toLocaleString('es-MX')}`;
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

import rrulePkg from 'rrule';

const { RRule } = rrulePkg;

export type RecurrenceFrequency = 'weekly' | 'biweekly' | 'monthly';

export interface RecurringScheduleInput {
  startDateISO: string; // YYYY-MM-DD
  frequency: RecurrenceFrequency;
  count: number; // 2..12
}

/**
 * Computes RFC-5545 recurring appointment dates (YYYY-MM-DD) using rrule.
 * Ideal for weekly haircuts, biweekly nail refills, or monthly treatments.
 */
export function generateRecurringDates(input: RecurringScheduleInput): string[] {
  const [y, m, d] = input.startDateISO.split('-').map(Number);
  if (![y, m, d].every(Number.isFinite)) return [];

  const safeCount = Math.max(1, Math.min(12, Math.floor(Number(input.count) || 4)));
  const dtstart = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));

  const freq =
    input.frequency === 'monthly' ? RRule.MONTHLY : RRule.WEEKLY;
  const interval = input.frequency === 'biweekly' ? 2 : 1;

  const rule = new RRule({
    freq,
    interval,
    count: safeCount,
    dtstart,
  });

  return rule.all().map((dt) => {
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  });
}

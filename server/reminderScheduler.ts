import { Cron } from 'croner';
import { dispatchAutomationEvent } from './automationDispatcher';
import { logger } from './logger';
import { findBusinessBySlug, getTenantStore } from './tenantStore';
import { sendPushToBusiness } from './webPushService';

let reminderJob: Cron | null = null;
const notifiedTokens = new Set<string>();

function parseAppointmentTimestampMs(dateISO: string, hhmm: string): number {
  const [y, m, d] = dateISO.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  if (![y, m, d, hh, mm].every(Number.isFinite)) return NaN;
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

export async function runUpcomingRemindersSweep(nowMs = Date.now()): Promise<number> {
  const store = getTenantStore();
  let sentCount = 0;
  const twoHoursMs = 2 * 60 * 60 * 1000;

  for (const apt of Object.values(store.appointments)) {
    if (apt.status !== 'confirmada' && apt.status !== 'reagendada') continue;
    const key = `${apt.token}:${apt.dateISO}:${apt.time}`;
    if (notifiedTokens.has(key)) continue;

    const aptMs = parseAppointmentTimestampMs(apt.dateISO, apt.time);
    if (!Number.isFinite(aptMs)) continue;
    const diffMs = aptMs - nowMs;

    if (diffMs > 0 && diffMs <= twoHoursMs) {
      const biz =
        (apt.businessId ? store.businesses[apt.businessId] : undefined) ??
        findBusinessBySlug(apt.businessSlug);
      if (!biz) continue;

      const mins = Math.max(1, Math.round(diffMs / 60_000));
      const isPt = biz.language === 'pt-BR';
      const result = await sendPushToBusiness(biz.id, {
        title: isPt
          ? `Lembrete em ${mins} min · ${biz.name}`
          : `Recordatorio en ${mins} min · ${biz.name}`,
        body: `${apt.clientName} · ${apt.serviceName} (${apt.time})`,
        url: `/${biz.slug}/admin`,
        tag: `turno-rem-${apt.token}`,
      });

      void dispatchAutomationEvent('appointment.reminder_2h', biz, apt);

      notifiedTokens.add(key);
      if (notifiedTokens.size > 2000) {
        const first = notifiedTokens.values().next().value;
        if (first) notifiedTokens.delete(first);
      }
      if (result.sent > 0) sentCount += 1;
    }
  }

  return sentCount;
}

export function startReminderScheduler(): void {
  if (reminderJob) return;
  reminderJob = new Cron('*/10 * * * *', async () => {
    try {
      const sent = await runUpcomingRemindersSweep();
      if (sent > 0) {
        logger.info({ sent }, 'Croner dispatched upcoming appointment reminders');
      }
    } catch (err) {
      logger.warn({ err }, 'Croner reminder sweep error');
    }
  });
  logger.info('Croner reminder scheduler active (every 10 minutes)');
}

export function stopReminderScheduler(): void {
  if (reminderJob) {
    reminderJob.stop();
    reminderJob = null;
  }
}

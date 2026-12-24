import { createEvent, type DateArray, type EventAttributes } from 'ics';
import type { Appointment, BusinessConfig } from '../src/types';

export interface BuildIcsInput {
  appointment: Pick<
    Appointment,
    | 'token'
    | 'serviceName'
    | 'dateISO'
    | 'time'
    | 'durationMin'
    | 'professionalName'
    | 'clientName'
  >;
  business: Pick<BusinessConfig, 'name' | 'address' | 'slug' | 'language'>;
  magicPassUrl?: string;
}

export function buildAppointmentIcs(input: BuildIcsInput): string {
  const { appointment, business, magicPassUrl } = input;
  const [year, month, day] = appointment.dateISO.split('-').map(Number);
  const [hour, minute] = appointment.time.split(':').map(Number);

  const safeYear = Number.isFinite(year) ? year : new Date().getFullYear();
  const safeMonth = Number.isFinite(month) ? month : new Date().getMonth() + 1;
  const safeDay = Number.isFinite(day) ? day : new Date().getDate();
  const safeHour = Number.isFinite(hour) ? hour : 10;
  const safeMinute = Number.isFinite(minute) ? minute : 0;
  const durationMin = Math.max(15, Math.min(480, Number(appointment.durationMin) || 45));

  const start: DateArray = [safeYear, safeMonth, safeDay, safeHour, safeMinute];
  const isPt = business.language === 'pt-BR';

  const descParts = [
    isPt
      ? `Agendamento confirmado em ${business.name}`
      : `Cita confirmada en ${business.name}`,
    `${isPt ? 'Serviço' : 'Servicio'}: ${appointment.serviceName}`,
    appointment.professionalName
      ? `${isPt ? 'Profissional' : 'Profesional'}: ${appointment.professionalName}`
      : null,
    magicPassUrl
      ? `${isPt ? 'Seu Passaporte Mágico' : 'Tu Pase Mágico'}: ${magicPassUrl}`
      : null,
  ].filter(Boolean);

  const event: EventAttributes = {
    uid: `turno-${appointment.token}@turno.app`,
    start,
    duration: { minutes: durationMin },
    title: `${appointment.serviceName} · ${business.name}`,
    description: descParts.join('\n'),
    location: business.address || business.name,
    url: magicPassUrl,
    status: 'CONFIRMED',
    busyStatus: 'BUSY',
    productId: 'Turno/ICS',
    alarms: [
      {
        action: 'display',
        description: isPt
          ? `Lembrete: ${appointment.serviceName} em ${business.name} em 30 minutos`
          : `Recordatorio: ${appointment.serviceName} en ${business.name} en 30 minutos`,
        trigger: { minutes: 30, before: true },
      },
    ],
  };

  const { error, value } = createEvent(event);
  if (error || !value) {
    throw error ?? new Error('Failed to generate .ics file');
  }
  return value;
}

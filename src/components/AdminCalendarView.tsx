import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import esLocale from '@fullcalendar/react/locales/es';
import ptBrLocale from '@fullcalendar/react/locales/pt-br';
import breezyTheme from '@fullcalendar/react/themes/breezy';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/breezy/theme.css';
import '@fullcalendar/react/themes/breezy/palettes/amber.css';
import type { AppLanguage, Appointment } from '../types';

interface AdminCalendarViewProps {
  appointments: Appointment[];
  language: AppLanguage;
  onSelectAppointment?: (apt: Appointment) => void;
}

const STATUS_COLORS: Record<Appointment['status'], { bg: string; border: string; text: string }> = {
  confirmada: { bg: '#E5B96F', border: '#D97706', text: '#090A0F' },
  reagendada: { bg: '#60A5FA', border: '#2563EB', text: '#090A0F' },
  pendiente_pago: { bg: '#F59E0B', border: '#B45309', text: '#090A0F' },
  completada: { bg: '#10B981', border: '#059669', text: '#090A0F' },
  no_show: { bg: '#EF4444', border: '#B91C1C', text: '#FFFFFF' },
  cancelada: { bg: '#334155', border: '#475569', text: '#CBD5E1' },
};

export function AdminCalendarView({
  appointments,
  language,
  onSelectAppointment,
}: AdminCalendarViewProps) {
  const isPt = language === 'pt-BR';
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;

  const events = appointments.map((apt) => {
    const palette = STATUS_COLORS[apt.status] ?? STATUS_COLORS.confirmada;
    return {
      id: apt.token,
      title: `${apt.clientName} · ${apt.serviceName}`,
      start: `${apt.dateISO}T${apt.time}:00`,
      end: apt.endTime ? `${apt.dateISO}T${apt.endTime}:00` : undefined,
      backgroundColor: palette.bg,
      borderColor: palette.border,
      textColor: palette.text,
      extendedProps: { appointment: apt },
    };
  });

  return (
    <div className="rounded-3xl border border-white/12 bg-[#11141D] p-3 sm:p-5 text-slate-100 shadow-xl turno-fullcalendar">
      <style>{`
        .turno-fullcalendar {
          color-scheme: dark;
          --fc-breezy-primary: #e5b96f;
          --fc-breezy-primary-over: #f3cd8a;
          --fc-breezy-primary-foreground: #090a0f;
          --fc-breezy-event: #e5b96f;
          --fc-breezy-event-contrast: #090a0f;
          --fc-breezy-highlight: rgba(229, 185, 111, 0.14);
          --fc-breezy-now: #f59e0b;
          --fc-breezy-background: #11141d;
          --fc-breezy-faint: rgba(255, 255, 255, 0.03);
          --fc-breezy-muted: rgba(255, 255, 255, 0.06);
          --fc-breezy-strong: rgba(255, 255, 255, 0.12);
          --fc-breezy-stronger: rgba(255, 255, 255, 0.18);
          --fc-breezy-strongest: rgba(255, 255, 255, 0.24);
          --fc-breezy-foreground: #e2e8f0;
          --fc-breezy-faint-foreground: #64748b;
          --fc-breezy-muted-foreground: #94a3b8;
          --fc-breezy-strong-foreground: #ffffff;
          --fc-breezy-border: rgba(255, 255, 255, 0.1);
          --fc-breezy-strong-border: rgba(255, 255, 255, 0.18);
          --fc-breezy-popover: #171c28;
          --fc-breezy-popover-border: rgba(255, 255, 255, 0.18);
        }
      `}</style>

      {/* Legend */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#E5B96F]" />
          {isPt ? 'Confirmada' : 'Confirmada'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
          {isPt ? 'Aguardando Pix' : 'Pendiente pago'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
          {isPt ? 'Concluída' : 'Completada'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#60A5FA]" />
          {isPt ? 'Reagendada' : 'Reagendada'}
        </span>
      </div>

      <FullCalendar
        plugins={[breezyTheme, dayGridPlugin, timeGridPlugin, interactionPlugin]}
        locales={[ptBrLocale, esLocale]}
        locale={isPt ? 'pt-br' : 'es'}
        initialView={isMobile ? 'timeGridDay' : 'timeGridWeek'}
        headerToolbar={{
          left: 'prev,next today',
          center: 'title',
          right: 'timeGridDay,timeGridWeek,dayGridMonth',
        }}
        slotMinTime="07:00:00"
        slotMaxTime="22:00:00"
        allDaySlot={false}
        nowIndicator={true}
        height="auto"
        events={events}
        eventClick={(info) => {
          const apt = info.event.extendedProps?.appointment as Appointment | undefined;
          if (apt && onSelectAppointment) onSelectAppointment(apt);
        }}
      />
    </div>
  );
}

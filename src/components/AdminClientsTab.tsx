import React, { useMemo, useState } from 'react';
import Fuse from 'fuse.js';
import {
  AlertOctagon,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  History,
  MessageCircle,
  Save,
  Search,
  Send,
  StickyNote,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Appointment } from '../types';
import {
  buildPublicUrl,
  copyToClipboard,
  formatCompact12h,
  formatCurrency,
  formatShortDate,
  getLocalDateISO,
} from '../utils/scheduling';
import { StatusLabel } from './StatusLabel';

interface AdminClientsTabProps {
  onSaved: (msg: string) => void;
  onOpenClientChat?: (target: {
    appointmentToken: string;
    clientName: string;
    clientWhatsapp?: string;
  }) => void;
}

type ClientFilter = 'all' | 'frequent' | 'inactive' | 'noshow';

interface ClientDirectoryEntry {
  key: string;
  name: string;
  whatsapp: string;
  digits: string;
  visits: Appointment[];
  totalVisits: number;
  completedCount: number;
  noShowCount: number;
  cancelledCount: number;
  totalSpent: number;
  lastVisitDateISO: string;
  daysSinceLastVisit: number;
  nextUpcoming?: Appointment;
}

interface WhatsAppPreset {
  id: string;
  label: string;
  category: string;
  text: string;
}

function normalizeClientKey(name: string, whatsapp: string): string {
  const cleanName = (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const digits = (whatsapp || '').replace(/\D/g, '');
  if (cleanName && digits.length >= 6) return `${cleanName}|${digits}`;
  if (cleanName) return `name:${cleanName}`;
  if (digits.length >= 6) return digits;
  return 'unknown';
}

function daysBetweenISO(fromISO: string, toISO: string): number {
  const a = new Date(`${fromISO}T00:00:00`).getTime();
  const b = new Date(`${toISO}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.floor((b - a) / (1000 * 60 * 60 * 24));
}

function buildWhatsAppPresets(
  client: ClientDirectoryEntry,
  businessName: string,
  bookingUrl: string,
  isPt: boolean,
  lang: 'es' | 'pt-BR'
): WhatsAppPreset[] {
  const firstName = client.name.trim().split(/\s+/)[0] || client.name;
  const next = client.nextUpcoming;
  const nextSlotText = next
    ? `${formatShortDate(next.dateISO, lang)} ${isPt ? 'às' : 'a las'} ${formatCompact12h(next.time)}`
    : null;

  if (isPt) {
    return [
      {
        id: 'reminder',
        label: 'Lembrete de horário',
        category: 'Agenda',
        text: nextSlotText
          ? `Olá ${firstName}! Passando para lembrar do seu agendamento na ${businessName} em ${nextSlotText} (${next?.serviceName}). Te esperamos!`
          : `Olá ${firstName}! Passando para confirmar seu próximo horário na ${businessName}. Qualquer dúvida estamos por aqui!`,
      },
      {
        id: 'urgency',
        label: 'Urgência / Atraso na agenda',
        category: 'Urgência',
        text: nextSlotText
          ? `Olá ${firstName}, tivemos um imprevisto hoje na ${businessName} e precisaremos ajustar seu horário de ${nextSlotText}. Podemos conversar rapidinho para reorganizar sem te prejudicar?`
          : `Olá ${firstName}, tivemos um imprevisto na agenda da ${businessName} hoje e precisamos te avisar com urgência. Pode me responder por aqui?`,
      },
      {
        id: 'confirm',
        label: 'Confirmar presença',
        category: 'Confirmação',
        text: nextSlotText
          ? `Olá ${firstName}! Tudo certo para o seu horário em ${nextSlotText} na ${businessName}? Responda "Sim" para confirmar sua presença.`
          : `Olá ${firstName}! Passando para confirmar se continua tudo certo para o seu atendimento na ${businessName}.`,
      },
      {
        id: 'reschedule',
        label: 'Reagendar / Trocar horário',
        category: 'Alteração',
        text: `Olá ${firstName}! Se precisar ajustar o dia ou horário do seu atendimento na ${businessName}, pode escolher o melhor horário direto por aqui: ${bookingUrl}`,
      },
      {
        id: 'followup',
        label: 'Pós-atendimento',
        category: 'Relacionamento',
        text: `Olá ${firstName}! Obrigado pela visita na ${businessName}. Gostou do resultado? Seu retorno é muito importante para nós!`,
      },
      {
        id: 'comeback',
        label: 'Saudades / Voltar a agendar',
        category: 'Retorno',
        text: `Olá ${firstName}! Faz um tempinho desde sua última visita na ${businessName}. Já temos horários abertos esta semana — reserve em segundos por aqui: ${bookingUrl}`,
      },
    ];
  }

  return [
    {
      id: 'reminder',
      label: 'Recordatorio de cita',
      category: 'Agenda',
      text: nextSlotText
        ? `Hola ${firstName}, te recordamos tu cita en ${businessName} el ${nextSlotText} (${next?.serviceName}). ¡Te esperamos!`
        : `Hola ${firstName}, te escribimos de ${businessName} para recordarte tu próxima cita. ¡Te esperamos!`,
    },
    {
      id: 'urgency',
      label: 'Urgencia / Retraso imprevisto',
      category: 'Urgencia',
      text: nextSlotText
        ? `Hola ${firstName}, te avisamos con urgencia desde ${businessName}: tuvimos un imprevisto en la agenda para tu cita del ${nextSlotText}. ¿Podemos coordinar unos minutos de ajuste o reagendarlo como mejor te convenga?`
        : `Hola ${firstName}, te escribimos de ${businessName} por un aviso urgente sobre tu cita de hoy. ¿Me confirmas cuando veas este mensaje?`,
    },
    {
      id: 'confirm',
      label: 'Confirmar asistencia',
      category: 'Confirmación',
      text: nextSlotText
        ? `Hola ${firstName}, ¿nos confirmas que sigues en pie para tu cita del ${nextSlotText} en ${businessName}? Solo responde "Sí" para mantener tu espacio.`
        : `Hola ${firstName}, te escribimos de ${businessName} para confirmar tu asistencia. ¡Avísanos cualquier cambio!`,
    },
    {
      id: 'reschedule',
      label: 'Ofrecer cambio de horario',
      category: 'Cambio',
      text: `Hola ${firstName}, si necesitas mover el día o la hora de tu cita en ${businessName}, aquí puedes ver todos los espacios libres al instante: ${bookingUrl}`,
    },
    {
      id: 'followup',
      label: 'Seguimiento post-visita',
      category: 'Post-cita',
      text: `Hola ${firstName}, muchas gracias por visitarnos en ${businessName}. ¿Qué tal te pareció el servicio? Nos encantará leer tu opinión.`,
    },
    {
      id: 'comeback',
      label: 'Te extrañamos / Volver a agendar',
      category: 'Reactivación',
      text: `Hola ${firstName}, hace días que no te vemos por ${businessName}. Ya abrimos horarios nuevos esta semana — puedes apartar tu espacio en segundos aquí: ${bookingUrl}`,
    },
  ];
}

export function AdminClientsTab({ onSaved, onOpenClientChat }: AdminClientsTabProps) {
  const { business, appointments, language, updateClientNote } = useApp();
  const isPt = language === 'pt-BR';
  const todayISO = getLocalDateISO();
  const bookingUrl = useMemo(() => buildPublicUrl(`/b/${business.slug}`), [business.slug]);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ClientFilter>('all');
  const [expandedHistoryKey, setExpandedHistoryKey] = useState<string | null>(null);
  const [openWaKey, setOpenWaKey] = useState<string | null>(null);
  const [customDraftByKey, setCustomDraftByKey] = useState<Record<string, string>>({});
  const [noteDraftByKey, setNoteDraftByKey] = useState<Record<string, string>>({});
  const [copiedPresetId, setCopiedPresetId] = useState<string | null>(null);

  const directory = useMemo<ClientDirectoryEntry[]>(() => {
    const grouped = new Map<string, Appointment[]>();
    for (const apt of appointments) {
      const key = normalizeClientKey(apt.clientName, apt.clientWhatsapp);
      const list = grouped.get(key) ?? [];
      list.push(apt);
      grouped.set(key, list);
    }

    const entries: ClientDirectoryEntry[] = [];
    for (const [key, list] of grouped.entries()) {
      const sorted = [...list].sort((a, b) => {
        const cmp = b.dateISO.localeCompare(a.dateISO);
        if (cmp !== 0) return cmp;
        return b.time.localeCompare(a.time);
      });

      const latest = sorted[0];
      const completedCount = sorted.filter((a) => a.status === 'completada').length;
      const noShowCount = sorted.filter((a) => a.status === 'no_show').length;
      const cancelledCount = sorted.filter((a) => a.status === 'cancelada').length;
      const totalSpent = sorted.reduce((acc, a) => {
        if (a.status === 'completada') return acc + a.price + (a.productsTotal ?? 0);
        if (
          a.status !== 'cancelada' &&
          (a.paymentStatus === 'deposit_paid' || a.paymentStatus === 'paid_in_full')
        ) {
          return acc + (a.paidAmount ?? 0);
        }
        return acc;
      }, 0);

      const upcoming = [...sorted]
        .filter(
          (a) =>
            a.dateISO >= todayISO &&
            (a.status === 'confirmada' ||
              a.status === 'reagendada' ||
              a.status === 'pendiente_pago')
        )
        .sort((a, b) => {
          const cmp = a.dateISO.localeCompare(b.dateISO);
          return cmp !== 0 ? cmp : a.time.localeCompare(b.time);
        })[0];

      const latestCompleted = sorted.find((a) => a.status === 'completada');
      const pastOrToday =
        latestCompleted ?? sorted.find((a) => a.dateISO <= todayISO && a.status !== 'cancelada');
      const referenceDateISO = pastOrToday?.dateISO ?? latest.dateISO;
      const daysSince = pastOrToday ? Math.max(0, daysBetweenISO(referenceDateISO, todayISO)) : 0;

      entries.push({
        key,
        name: latest.clientName,
        whatsapp: latest.clientWhatsapp,
        digits: latest.clientWhatsapp.replace(/\D/g, ''),
        visits: sorted,
        totalVisits: completedCount,
        completedCount,
        noShowCount,
        cancelledCount,
        totalSpent,
        lastVisitDateISO: referenceDateISO,
        daysSinceLastVisit: daysSince,
        nextUpcoming: upcoming,
      });
    }

    return entries.sort((a, b) => b.lastVisitDateISO.localeCompare(a.lastVisitDateISO));
  }, [appointments, todayISO]);

  const counts = useMemo(() => {
    const frequent = directory.filter((c) => c.totalVisits >= 2).length;
    const inactive = directory.filter((c) => !c.nextUpcoming && c.daysSinceLastVisit >= 30).length;
    const noshow = directory.filter((c) => c.noShowCount > 0).length;
    return { all: directory.length, frequent, inactive, noshow };
  }, [directory]);

  const filteredClients = useMemo(() => {
    const base = directory.filter((c) => {
      if (filter === 'frequent' && c.totalVisits < 2) return false;
      if (filter === 'inactive' && (Boolean(c.nextUpcoming) || c.daysSinceLastVisit < 30)) {
        return false;
      }
      if (filter === 'noshow' && c.noShowCount === 0) return false;
      return true;
    });

    const q = search.trim();
    if (!q) return base;

    const searchable = base.map((c) => ({
      ...c,
      note: business.clientNotes?.[c.key] ?? '',
    }));

    const fuse = new Fuse(searchable, {
      keys: [
        { name: 'name', weight: 0.55 },
        { name: 'whatsapp', weight: 0.2 },
        { name: 'digits', weight: 0.15 },
        { name: 'note', weight: 0.1 },
      ],
      threshold: 0.36,
      ignoreLocation: true,
    });

    return fuse.search(q).map((res) => res.item);
  }, [directory, filter, search, business.clientNotes]);

  const handleCopyText = async (id: string, text: string) => {
    await copyToClipboard(text);
    setCopiedPresetId(id);
    window.setTimeout(() => {
      setCopiedPresetId((curr) => (curr === id ? null : curr));
    }, 1600);
  };

  return (
    <section className="space-y-4">
      {/* Header Summary */}
      <div className="glass-surface rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-white">
              {isPt ? 'Diretório de Clientes' : 'Directorio de Clientes'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {isPt
                ? 'Cada cliente com histórico completo de visitas, notas privadas e mensagens prontas para WhatsApp.'
                : 'Cada cliente con su historial de visitas, notas privadas y mensajes listos para enviar por WhatsApp.'}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
            <div>
              <span className="text-zinc-500">{isPt ? 'Total:' : 'Total:'} </span>
              <strong className="text-white">{counts.all}</strong>
            </div>
            <div>
              <span className="text-zinc-500">{isPt ? 'Frequentes:' : 'Frecuentes:'} </span>
              <strong className="text-emerald-400">{counts.frequent}</strong>
            </div>
            <div>
              <span className="text-zinc-500">+30d: </span>
              <strong className="text-amber-400">{counts.inactive}</strong>
            </div>
          </div>
        </div>

        {/* Search + Filter Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isPt
                  ? 'Buscar cliente por nome, WhatsApp ou nota...'
                  : 'Buscar cliente por nombre, WhatsApp o nota...'
              }
              className="w-full h-10 pl-10 pr-3 rounded-xl bg-black/30 border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent-border)]"
            />
          </div>

          <div className="flex items-center rounded-xl bg-black/30 border border-white/10 p-1 text-xs overflow-x-auto">
            {(
              [
                ['all', isPt ? 'Todos' : 'Todos', counts.all],
                ['frequent', isPt ? 'Frequentes' : 'Frecuentes', counts.frequent],
                ['inactive', isPt ? 'Inativos +30d' : 'Inactivos +30d', counts.inactive],
                ['noshow', isPt ? 'Faltas' : 'Con faltas', counts.noshow],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`h-8 px-2.5 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === key
                    ? 'bg-white/15 text-white font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label} <span className="font-mono text-[11px] opacity-70">{count}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Client Directory List */}
      {filteredClients.length === 0 ? (
        <div className="glass-surface rounded-3xl p-10 text-center space-y-2">
          <Users className="w-6 h-6 text-zinc-500 mx-auto" aria-hidden="true" />
          <p className="text-sm font-medium text-zinc-200">
            {isPt
              ? 'Nenhum cliente encontrado com este filtro.'
              : 'No se encontraron clientes con este filtro.'}
          </p>
          <p className="text-xs text-zinc-500">
            {isPt
              ? 'Os contatos aparecem aqui automaticamente conforme os clientes agendam.'
              : 'Tus clientes aparecerán aquí automáticamente cada vez que agenden una cita.'}
          </p>
        </div>
      ) : (
        <div className="glass-surface rounded-3xl divide-y divide-white/[0.07] overflow-hidden">
          {filteredClients.map((client) => {
            const isHistoryOpen = expandedHistoryKey === client.key;
            const isWaOpen = openWaKey === client.key;
            const savedNote = business.clientNotes?.[client.key] ?? '';
            const noteDraft = noteDraftByKey[client.key] ?? savedNote;
            const presets = isWaOpen
              ? buildWhatsAppPresets(client, business.name, bookingUrl, isPt, language)
              : [];
            const customDraft =
              customDraftByKey[client.key] ??
              (presets[0]?.text ||
                (isPt
                  ? `Olá ${client.name}, escrevemos da ${business.name}...`
                  : `Hola ${client.name}, te escribimos de ${business.name}...`));

            return (
              <div key={client.key} className="p-4 sm:p-5 space-y-3">
                {/* Main Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm sm:text-base font-semibold text-white truncate">
                        {client.name}
                      </span>
                      <span className="text-xs font-mono text-zinc-400 tabular-nums">
                        {client.whatsapp}
                      </span>
                      {client.noShowCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300">
                          <AlertOctagon className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {client.noShowCount} {isPt ? 'falta(s)' : 'falta(s)'}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-xs text-zinc-400 tabular-nums">
                      <span className="font-mono text-zinc-200">
                        {client.totalVisits}{' '}
                        {client.totalVisits === 1
                          ? isPt
                            ? 'visita'
                            : 'visita'
                          : isPt
                            ? 'visitas'
                            : 'visitas'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-emerald-300">
                        {formatCurrency(client.totalSpent, language)}
                      </span>
                      <span aria-hidden="true">·</span>
                      {client.nextUpcoming ? (
                        <span className="text-[var(--niche-accent)]">
                          {isPt ? 'Próxima:' : 'Próxima:'}{' '}
                          {formatShortDate(client.nextUpcoming.dateISO, language)}{' '}
                          {formatCompact12h(client.nextUpcoming.time)}
                        </span>
                      ) : (
                        <span
                          className={
                            client.daysSinceLastVisit >= 30 ? 'text-amber-300' : 'text-zinc-400'
                          }
                        >
                          {isPt ? 'Última:' : 'Última:'}{' '}
                          {formatShortDate(client.lastVisitDateISO, language)}
                          {client.daysSinceLastVisit >= 30
                            ? ` (${client.daysSinceLastVisit}d)`
                            : ''}
                        </span>
                      )}
                    </div>

                    {savedNote && (
                      <p className="text-xs text-zinc-300 flex items-center gap-1.5 pt-0.5 truncate">
                        <StickyNote className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" />
                        <span className="truncate">{savedNote}</span>
                      </p>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {onOpenClientChat && (client.nextUpcoming || client.visits[0]) && (
                      <button
                        type="button"
                        onClick={() => {
                          const refApt = client.nextUpcoming ?? client.visits[0];
                          onOpenClientChat({
                            appointmentToken: refApt.token,
                            clientName: client.name,
                            clientWhatsapp: client.whatsapp,
                          });
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-[var(--niche-accent-border-subtle)] bg-[var(--niche-accent-soft)] hover:bg-[var(--niche-accent-soft-strong)] text-xs font-semibold text-[var(--niche-accent)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{isPt ? 'Chat interno' : 'Chat interno'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setOpenWaKey(isWaOpen ? null : client.key);
                        if (!isWaOpen && isHistoryOpen) setExpandedHistoryKey(null);
                      }}
                      className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                        isWaOpen
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-100'
                          : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-200'
                      }`}
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      <span>WhatsApp</span>
                      {isWaOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setExpandedHistoryKey(isHistoryOpen ? null : client.key);
                        if (!isHistoryOpen && isWaOpen) setOpenWaKey(null);
                      }}
                      className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                        isHistoryOpen
                          ? 'bg-white/15 border-white/25 text-white'
                          : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-zinc-200'
                      }`}
                    >
                      <History className="h-3.5 w-3.5 text-[var(--niche-accent)]" aria-hidden="true" />
                      <span>{isPt ? 'Histórico' : 'Historial'}</span>
                      {isHistoryOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Drawer A: Quick WhatsApp Preset Messages */}
                {isWaOpen && (
                  <div className="pt-3 border-t border-white/[0.08] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">
                        {isPt
                          ? 'Mensagens prontas para enviar agora no WhatsApp'
                          : 'Mensajes predeterminados listos para enviar por WhatsApp'}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {isPt ? 'Toque para enviar em 1 clique' : 'Pulsa para abrir WhatsApp con el texto listo'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {presets.map((preset) => {
                        const waHref = client.digits
                          ? `https://wa.me/${client.digits}?text=${encodeURIComponent(preset.text)}`
                          : `https://wa.me/?text=${encodeURIComponent(preset.text)}`;
                        const copyId = `${client.key}-${preset.id}`;
                        return (
                          <div
                            key={preset.id}
                            className="rounded-2xl bg-black/30 border border-white/[0.08] p-3 flex flex-col justify-between gap-2.5"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-white">{preset.label}</span>
                                <span className="text-[11px] text-zinc-500">{preset.category}</span>
                              </div>
                              <p className="text-[11px] text-zinc-300 leading-relaxed line-clamp-3">
                                {preset.text}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 pt-1">
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 min-h-[34px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isPt ? 'Enviar no WhatsApp' : 'Enviar por WhatsApp'}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomDraftByKey((prev) => ({
                                    ...prev,
                                    [client.key]: preset.text,
                                  }))
                                }
                                className="min-h-[34px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] text-zinc-200 cursor-pointer"
                              >
                                {isPt ? 'Editar' : 'Editar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyText(copyId, preset.text)}
                                aria-label={isPt ? 'Copiar texto' : 'Copiar texto'}
                                className="min-h-[34px] min-w-[34px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 flex items-center justify-center cursor-pointer"
                              >
                                {copiedPresetId === copyId ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Editable quick custom message */}
                    <div className="rounded-2xl bg-black/25 border border-white/[0.08] p-3 space-y-2">
                      <label className="text-[11px] font-medium text-zinc-400">
                        {isPt
                          ? 'Mensagem personalizada (ou edite qualquer modelo acima)'
                          : 'Mensaje personalizado (o edita cualquier plantilla de arriba)'}
                      </label>
                      <textarea
                        rows={2}
                        value={customDraft}
                        onChange={(e) =>
                          setCustomDraftByKey((prev) => ({
                            ...prev,
                            [client.key]: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400/50 resize-none"
                      />
                      <div className="flex justify-end">
                        <a
                          href={
                            client.digits
                              ? `https://wa.me/${client.digits}?text=${encodeURIComponent(customDraft)}`
                              : `https://wa.me/?text=${encodeURIComponent(customDraft)}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[36px] px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-xs font-semibold text-emerald-100 inline-flex items-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="h-3.5 w-3.5 text-emerald-300" />
                          <span>
                            {isPt ? 'Abrir no WhatsApp com este texto' : 'Enviar mensaje personalizado'}
                          </span>
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                {/* Drawer B: Private Client Notes + Full Visit History */}
                {isHistoryOpen && (
                  <div className="pt-3 border-t border-white/[0.08] space-y-4">
                    {/* Private Notes Editor */}
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                        <StickyNote className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                        <span>
                          {isPt
                            ? 'Notas privadas do cliente (preferências, fórmulas, alergias)'
                            : 'Notas privadas del cliente (preferencias, fórmulas, alergias)'}
                        </span>
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          maxLength={240}
                          value={noteDraft}
                          onChange={(e) =>
                            setNoteDraftByKey((prev) => ({
                              ...prev,
                              [client.key]: e.target.value,
                            }))
                          }
                          placeholder={
                            isPt
                              ? 'Ex: Prefere corte tesoura, alérgico a produto X, gosta de café...'
                              : 'Ej: Prefiere degradado bajo, tinte 7.1, alérgico a cera con perfume...'
                          }
                          className="flex-1 h-9 px-3 rounded-xl bg-black/35 border border-white/10 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--niche-accent-border)]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateClientNote(client.key, noteDraft);
                            onSaved(
                              isPt
                                ? `Nota de ${client.name} salva.`
                                : `Nota de ${client.name} guardada.`
                            );
                          }}
                          className="h-9 px-3.5 rounded-xl bg-[var(--niche-accent)] hover:bg-[var(--niche-accent-hover)] text-[var(--niche-accent-fg)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{isPt ? 'Salvar nota' : 'Guardar nota'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Chronological Visit History */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[var(--niche-accent)]" />
                          <span>
                            {isPt
                              ? `Histórico de visitas (${client.visits.length})`
                              : `Historial de visitas (${client.visits.length})`}
                          </span>
                        </span>
                        <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                          {client.completedCount} {isPt ? 'concluídas' : 'completadas'} ·{' '}
                          {client.cancelledCount} {isPt ? 'canceladas' : 'canceladas'}
                        </span>
                      </div>

                      <div className="rounded-2xl bg-black/30 border border-white/[0.08] divide-y divide-white/[0.06] max-h-64 overflow-y-auto">
                        {client.visits.map((visit) => (
                          <div
                            key={visit.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-white font-medium truncate">
                                {visit.serviceName}
                                {visit.professionalName ? (
                                  <span className="text-zinc-400 font-normal">
                                    {' '}
                                    · {visit.professionalName}
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                                {formatShortDate(visit.dateISO, language)} ·{' '}
                                {formatCompact12h(visit.time)} ·{' '}
                                <span className="text-zinc-200">
                                  {formatCurrency(visit.price, language)}
                                </span>
                              </div>
                            </div>
                            <div className="shrink-0">
                              <StatusLabel status={visit.status} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

import crypto from 'crypto';
import {
  Content,
  FunctionDeclaration,
  GenerateContentResponse,
  GoogleGenAI,
  Part,
  ThinkingLevel,
  Type,
} from '@google/genai';
import type {
  AgentBusinessSnapshot,
  AgentChatRequest,
  AgentChatResponse,
  AgentPendingAction,
  AgentToolTrace,
  AgentWhatsappDraft,
} from '../src/types/agent';
import type { Appointment, AppointmentStatus, PaymentPolicyType } from '../src/types';

const MODEL_NAME = 'gemini-4-hydrogen';
const MAX_TOOL_ROUNDS = 4;

let cachedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AgentApiError(
      'MISSING_API_KEY',
      'La clave de Gemini no está configurada en el servidor. Revisa el panel Settings > Secrets.',
      503
    );
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

export class AgentApiError extends Error {
  code: string;
  statusCode: number;

  constructor(code: string, message: string, statusCode = 500) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minutesToTime(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function getDayOfWeekFromISO(dateISO: string): number {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).getDay();
}

function normalizeStr(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function isValidDateISO(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function isValidTimeHHMM(val: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(val)) return false;
  const [h, m] = val.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

function computeFreeSlots(
  snapshot: AgentBusinessSnapshot,
  dateISO: string,
  durationMin: number,
  professionalName?: string
): { enabled: boolean; open?: string; close?: string; freeSlots: string[]; busyCount: number } {
  const dow = getDayOfWeekFromISO(dateISO);
  const dayRule = snapshot.schedule.find((d) => d.jsDay === dow);
  if (!dayRule || !dayRule.enabled) {
    return { enabled: false, freeSlots: [], busyCount: 0 };
  }

  const openMin = timeToMinutes(dayRule.open);
  const closeMin = timeToMinutes(dayRule.close);
  const dur = Math.max(15, durationMin);

  const dayAppointments = snapshot.appointments.filter((apt) => {
    if (apt.dateISO !== dateISO) return false;
    if (apt.status === 'cancelada') return false;
    if (professionalName && apt.professionalName) {
      return normalizeStr(apt.professionalName) === normalizeStr(professionalName);
    }
    return true;
  });

  const dayBlocks = snapshot.blockedSlots.filter((b) => b.dateISO === dateISO);
  const activeBreaks = snapshot.hasBreak ? snapshot.breaks : [];

  const intervals: Array<{ start: number; end: number }> = [
    ...dayAppointments.map((a) => ({
      start: timeToMinutes(a.time),
      end: timeToMinutes(a.endTime || minutesToTime(timeToMinutes(a.time) + a.durationMin)),
    })),
    ...dayBlocks.map((b) => ({
      start: timeToMinutes(b.start),
      end: timeToMinutes(b.end),
    })),
    ...activeBreaks.map((br) => ({
      start: timeToMinutes(br.start),
      end: timeToMinutes(br.end),
    })),
  ];

  const freeSlots: string[] = [];
  for (let start = openMin; start + dur <= closeMin; start += 30) {
    const end = start + dur;
    const conflict = intervals.some((iv) => start < iv.end && end > iv.start);
    if (!conflict) {
      freeSlots.push(minutesToTime(start));
    }
  }

  return {
    enabled: true,
    open: dayRule.open,
    close: dayRule.close,
    freeSlots,
    busyCount: dayAppointments.length,
  };
}

function buildBusinessAudit(snapshot: AgentBusinessSnapshot, todayISO: string) {
  const appointments = snapshot.appointments;
  const total = appointments.length;
  const active = appointments.filter(
    (a) => a.status === 'confirmada' || a.status === 'reagendada'
  );
  const completed = appointments.filter((a) => a.status === 'completada');
  const cancelled = appointments.filter((a) => a.status === 'cancelada');
  const noShows = appointments.filter((a) => a.status === 'no_show');
  const rescheduled = appointments.filter((a) => a.status === 'reagendada');

  const todayApts = appointments.filter((a) => a.dateISO === todayISO);
  const todayActive = todayApts.filter(
    (a) => a.status === 'confirmada' || a.status === 'reagendada'
  );
  const todayCompleted = todayApts.filter((a) => a.status === 'completada');
  const todayRevenue = [...todayActive, ...todayCompleted].reduce((s, a) => s + a.price, 0);

  const weekEndISO = addDaysISO(todayISO, 6);
  const upcomingWeek = appointments.filter(
    (a) => a.dateISO >= todayISO && a.dateISO <= weekEndISO && a.status !== 'cancelada'
  );
  const projectedWeekRevenue = upcomingWeek.reduce((s, a) => s + a.price, 0);

  const realizedRevenue = completed.reduce((s, a) => s + a.price, 0);
  const activePipelineRevenue = active.reduce((s, a) => s + a.price, 0);
  const lostRevenue = [...cancelled, ...noShows].reduce((s, a) => s + a.price, 0);
  const depositsCollected = appointments
    .filter((a) => a.paymentStatus === 'deposit_paid')
    .reduce((s, a) => s + (a.paidAmount ?? 0), 0);

  const cancelRatePct = total > 0 ? Math.round((cancelled.length / total) * 100) : 0;
  const noShowRatePct = total > 0 ? Math.round((noShows.length / total) * 100) : 0;

  // Service performance breakdown
  const serviceStatsMap = new Map<
    string,
    { name: string; bookings: number; revenue: number; cancelled: number }
  >();
  for (const svc of snapshot.services) {
    serviceStatsMap.set(svc.name, { name: svc.name, bookings: 0, revenue: 0, cancelled: 0 });
  }
  for (const apt of appointments) {
    const names = apt.serviceNames?.length ? apt.serviceNames : [apt.serviceName];
    for (const nm of names) {
      const entry = serviceStatsMap.get(nm) ?? {
        name: nm,
        bookings: 0,
        revenue: 0,
        cancelled: 0,
      };
      if (apt.status === 'cancelada') {
        entry.cancelled += 1;
      } else {
        entry.bookings += 1;
        entry.revenue += Math.round(apt.price / names.length);
      }
      serviceStatsMap.set(nm, entry);
    }
  }
  const serviceRanking = Array.from(serviceStatsMap.values()).sort(
    (a, b) => b.revenue - a.revenue
  );

  // Repeat cancellations / no-show clients
  const clientRiskMap = new Map<
    string,
    { clientName: string; whatsapp: string; total: number; cancelled: number; noShow: number }
  >();
  for (const apt of appointments) {
    const key = normalizeStr(apt.clientName);
    const prev = clientRiskMap.get(key) ?? {
      clientName: apt.clientName,
      whatsapp: apt.clientWhatsapp,
      total: 0,
      cancelled: 0,
      noShow: 0,
    };
    prev.total += 1;
    if (apt.status === 'cancelada') prev.cancelled += 1;
    if (apt.status === 'no_show') prev.noShow += 1;
    clientRiskMap.set(key, prev);
  }
  const clientsWithIncidents = Array.from(clientRiskMap.values()).filter(
    (c) => c.cancelled > 0 || c.noShow > 0
  );

  // Free capacity today & tomorrow
  const defaultDur = snapshot.services[0]?.durationMin ?? 45;
  const todayCapacity = computeFreeSlots(snapshot, todayISO, defaultDur);
  const tomorrowISO = addDaysISO(todayISO, 1);
  const tomorrowCapacity = computeFreeSlots(snapshot, tomorrowISO, defaultDur);

  const riskFlags: string[] = [];
  if (cancelRatePct + noShowRatePct >= 20 && snapshot.payment.policy === 'none') {
    riskFlags.push('High cancellation/no-show rate without deposit or no-show protection enabled.');
  }
  if (snapshot.cancelLimitHours < 4) {
    riskFlags.push(`Short cancellation window (${snapshot.cancelLimitHours}h) increases last-minute empty slots.`);
  }
  if (tomorrowCapacity.enabled && tomorrowCapacity.freeSlots.length >= 6) {
    riskFlags.push(`Tomorrow (${tomorrowISO}) has ${tomorrowCapacity.freeSlots.length} open slots available to promote.`);
  }

  return {
    todayISO,
    tomorrowISO,
    totals: {
      totalAppointments: total,
      activeCount: active.length,
      completedCount: completed.length,
      rescheduledCount: rescheduled.length,
      cancelledCount: cancelled.length,
      noShowCount: noShows.length,
      cancelRatePct,
      noShowRatePct,
      unreadNotifications: snapshot.unreadNotificationsCount,
    },
    revenue: {
      todayEstimated: todayRevenue,
      projectedNext7Days: projectedWeekRevenue,
      realizedCompleted: realizedRevenue,
      activePipeline: activePipelineRevenue,
      lostFromCancelsAndNoShows: lostRevenue,
      depositsCollected,
    },
    capacity: {
      todayOpenSlotsCount: todayCapacity.freeSlots.length,
      tomorrowOpenSlotsCount: tomorrowCapacity.freeSlots.length,
      activeBlocksCount: snapshot.blockedSlots.length,
    },
    policies: {
      cancelLimitHours: snapshot.cancelLimitHours,
      paymentPolicy: snapshot.payment.policy,
      fixedAmount: snapshot.payment.fixedAmount,
      percentAmount: snapshot.payment.percentAmount,
      noShowFeeAmount: snapshot.payment.noShowFeeAmount,
    },
    serviceRanking,
    clientsWithIncidents,
    riskFlags,
  };
}

function findMatchingAppointment(
  appointments: Appointment[],
  token?: string,
  clientName?: string,
  dateISO?: string
): Appointment | undefined {
  if (token) {
    const byToken = appointments.find((a) => a.token === token || a.id === token);
    if (byToken) return byToken;
  }
  if (clientName) {
    const needle = normalizeStr(clientName);
    const matches = appointments.filter((a) => normalizeStr(a.clientName).includes(needle));
    if (dateISO) {
      const onDate = matches.find((a) => a.dateISO === dateISO);
      if (onDate) return onDate;
    }
    const activeMatch = matches.find(
      (a) => a.status === 'confirmada' || a.status === 'reagendada'
    );
    return activeMatch ?? matches[0];
  }
  return undefined;
}

const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_business_audit',
    description:
      'Run a complete business audit and analytics report covering revenue, cancellation rate, no-show rate, top/bottom services, client risks, policy evaluation, and open slot capacity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        focus: {
          type: Type.STRING,
          description:
            'Optional focus area such as "general", "revenue", "cancellations", "services", or "capacity".',
        },
      },
    },
  },
  {
    name: 'query_appointments',
    description:
      'Query and list appointments filtered by date scope, specific dateISO, status, client name, or professional.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        scope: {
          type: Type.STRING,
          description: 'One of "today", "tomorrow", "upcoming", "all", or "date".',
        },
        dateISO: {
          type: Type.STRING,
          description: 'Specific date in YYYY-MM-DD format when scope is "date".',
        },
        status: {
          type: Type.STRING,
          description:
            'Optional status filter: "confirmada", "reagendada", "completada", "cancelada", or "no_show".',
        },
        clientQuery: {
          type: Type.STRING,
          description: 'Optional partial client name to search.',
        },
        professionalName: {
          type: Type.STRING,
          description: 'Optional professional name filter.',
        },
      },
    },
  },
  {
    name: 'find_free_slots',
    description:
      'Find exact open appointment time slots for a specific date and service or duration, respecting business hours, breaks, existing appointments, and blocked slots.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        dateISO: {
          type: Type.STRING,
          description: 'Target date in YYYY-MM-DD format.',
        },
        serviceName: {
          type: Type.STRING,
          description: 'Optional service name to infer duration.',
        },
        durationMin: {
          type: Type.NUMBER,
          description: 'Optional duration in minutes (e.g. 30, 45, 60).',
        },
        professionalName: {
          type: Type.STRING,
          description: 'Optional professional name.',
        },
      },
      required: ['dateISO'],
    },
  },
  {
    name: 'draft_client_whatsapp',
    description:
      'Draft a personalized WhatsApp message and clickable link for a specific client (reminder, rescheduling follow-up, or promo to fill empty slots).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        clientName: {
          type: Type.STRING,
          description: 'Client name (matched against appointments if possible).',
        },
        phone: {
          type: Type.STRING,
          description: 'Optional WhatsApp number if not found in appointments.',
        },
        message: {
          type: Type.STRING,
          description: 'Complete polite WhatsApp message text ready to send.',
        },
      },
      required: ['clientName', 'message'],
    },
  },
  {
    name: 'propose_create_appointment',
    description:
      'Prepare a manual appointment booking action for the owner to approve with 1 tap. Always verify free slots first if unsure.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        clientName: {
          type: Type.STRING,
          description: 'Client full name.',
        },
        clientWhatsapp: {
          type: Type.STRING,
          description: 'Client WhatsApp phone number (or empty string if unknown).',
        },
        serviceNames: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of service names from the business catalog.',
        },
        dateISO: {
          type: Type.STRING,
          description: 'Appointment date in YYYY-MM-DD format.',
        },
        time: {
          type: Type.STRING,
          description: 'Start time in 24h HH:MM format (e.g. "15:00").',
        },
        professionalName: {
          type: Type.STRING,
          description: 'Optional assigned professional name.',
        },
      },
      required: ['clientName', 'serviceNames', 'dateISO', 'time'],
    },
  },
  {
    name: 'propose_update_appointment_status',
    description:
      'Prepare an action to change an appointment status to "completada", "cancelada", "no_show", or "confirmada".',
    parameters: {
      type: Type.OBJECT,
      properties: {
        token: {
          type: Type.STRING,
          description: 'Appointment token if known from query_appointments.',
        },
        clientName: {
          type: Type.STRING,
          description: 'Client name to locate the appointment.',
        },
        dateISO: {
          type: Type.STRING,
          description: 'Optional YYYY-MM-DD date to disambiguate.',
        },
        status: {
          type: Type.STRING,
          description: 'New status: "completada", "cancelada", "no_show", or "confirmada".',
        },
      },
      required: ['status'],
    },
  },
  {
    name: 'propose_reschedule_appointment',
    description:
      'Prepare an action to reschedule an existing client appointment to a new date and time.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        token: {
          type: Type.STRING,
          description: 'Appointment token if known.',
        },
        clientName: {
          type: Type.STRING,
          description: 'Client name to locate the appointment.',
        },
        newDateISO: {
          type: Type.STRING,
          description: 'New date in YYYY-MM-DD format.',
        },
        newTime: {
          type: Type.STRING,
          description: 'New start time in 24h HH:MM format.',
        },
        professionalName: {
          type: Type.STRING,
          description: 'Optional new professional name.',
        },
      },
      required: ['newDateISO', 'newTime'],
    },
  },
  {
    name: 'propose_block_slot',
    description:
      'Prepare an action to block a time interval on the calendar so clients cannot book during that time.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        dateISO: {
          type: Type.STRING,
          description: 'Date to block in YYYY-MM-DD format.',
        },
        startTime: {
          type: Type.STRING,
          description: 'Start time in 24h HH:MM format.',
        },
        endTime: {
          type: Type.STRING,
          description: 'End time in 24h HH:MM format (must be after startTime).',
        },
        reason: {
          type: Type.STRING,
          description: 'Short reason for blocking (e.g. "Almuerzo", "Cita médica", "Mantenimiento").',
        },
      },
      required: ['dateISO', 'startTime', 'endTime', 'reason'],
    },
  },
  {
    name: 'propose_remove_block_slot',
    description: 'Prepare an action to remove an existing calendar block by ID or date/time.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        blockId: {
          type: Type.STRING,
          description: 'Existing blocked slot ID if known.',
        },
        dateISO: {
          type: Type.STRING,
          description: 'Date of the block in YYYY-MM-DD format.',
        },
      },
    },
  },
  {
    name: 'propose_update_service',
    description:
      'Prepare an action to update an existing service price/duration or create a new service in the catalog.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          description: '"update" to modify an existing service, or "create" to add a new one.',
        },
        serviceName: {
          type: Type.STRING,
          description: 'Service name to update or create.',
        },
        price: {
          type: Type.NUMBER,
          description: 'New price (positive number).',
        },
        durationMin: {
          type: Type.NUMBER,
          description: 'Duration in minutes (e.g. 30, 45, 60, 90).',
        },
      },
      required: ['mode', 'serviceName'],
    },
  },
  {
    name: 'propose_update_policy',
    description:
      'Prepare an action to update the cancellation window hours (cancelLimitHours) and/or payment deposit/no-show policy.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        cancelLimitHours: {
          type: Type.NUMBER,
          description: 'New cancellation limit in hours (e.g. 2, 4, 6, 12, 24, 48).',
        },
        paymentPolicy: {
          type: Type.STRING,
          description:
            'Optional payment policy: "none", "fixed_deposit", "percent_deposit", or "no_show_fee".',
        },
        fixedAmount: {
          type: Type.NUMBER,
          description: 'Optional fixed deposit or no-show fee amount.',
        },
        percent: {
          type: Type.NUMBER,
          description: 'Optional percentage (10-100) for percent_deposit.',
        },
      },
    },
  },
];

function toolDisplayLabel(name: string, isPt: boolean): string {
  const labelsEs: Record<string, string> = {
    get_business_audit: 'Auditoría del negocio',
    query_appointments: 'Consulta de agenda',
    find_free_slots: 'Verificación de horarios',
    draft_client_whatsapp: 'Borrador de WhatsApp',
    propose_create_appointment: 'Cita manual preparada',
    propose_update_appointment_status: 'Cambio de estado preparado',
    propose_reschedule_appointment: 'Reagendamiento preparado',
    propose_block_slot: 'Bloqueo preparado',
    propose_remove_block_slot: 'Desbloqueo preparado',
    propose_update_service: 'Servicio preparado',
    propose_update_policy: 'Política preparada',
  };
  const labelsPt: Record<string, string> = {
    get_business_audit: 'Auditoria do negócio',
    query_appointments: 'Consulta de agenda',
    find_free_slots: 'Verificação de horários',
    draft_client_whatsapp: 'Rascunho de WhatsApp',
    propose_create_appointment: 'Horário manual preparado',
    propose_update_appointment_status: 'Alteração de status preparada',
    propose_reschedule_appointment: 'Reagendamento preparado',
    propose_block_slot: 'Bloqueio preparado',
    propose_remove_block_slot: 'Desbloqueio preparado',
    propose_update_service: 'Serviço preparado',
    propose_update_policy: 'Política preparada',
  };
  return (isPt ? labelsPt[name] : labelsEs[name]) ?? name;
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
): Promise<GenerateContentResponse> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable = /429|500|502|503|504|UNAVAILABLE|DEADLINE_EXCEEDED/i.test(msg);
      if (!isRetryable || attempt === 2) break;
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

export async function runBossAgent(req: AgentChatRequest): Promise<AgentChatResponse> {
  const ai = getAiClient();
  const isPt = req.language === 'pt-BR';
  const { snapshot, todayISO, currentTimeHHMM } = req;
  const tomorrowISO = addDaysISO(todayISO, 1);
  const currency = isPt ? 'R$ ' : '$';

  const systemInstruction = isPt
    ? `Você é o Agente de IA executivo do painel de gestão de "${snapshot.name}" (${snapshot.category}).
Data de hoje: ${todayISO} (${currentTimeHHMM}). Amanhã: ${tomorrowISO}. Moeda: Reais brasileiros (R$, formato brasileiro ex: R$ 85,00).
Seu papel é ajudar o dono do negócio a:
1. Consultar agenda, clientes, horários livres e faturamento com precisão.
2. Auditar e avaliar o negócio (cancelamentos, no-shows, serviços mais lucrativos, horários ociosos, política de sinal).
3. Analisar problemas e sugerir ações concretas.
4. Controlar e preparar ações reais (agendar cita manual, reagendar, cancelar/concluir/no-show, bloquear/desbloquear horário, editar preços/serviços, ajustar política de cancelamento ou pagamento) usando as ferramentas propose_*.

Regras críticas:
- SEMPRE use as ferramentas para consultar dados reais antes de responder números ou horários; nunca invente clientes, horários ou valores.
- Quando o dono pedir para alterar a agenda, serviços ou políticas, chame a ferramenta propose_* correspondente e explique de forma clara e curta o que ficou pronto para confirmar com 1 toque.
- Responda em Português do Brasil, direto ao ponto, tom profissional e amigável, usando listas curtas quando ajudar na leitura (sem tabelas markdown gigantes).
- Serviços cadastrados: ${snapshot.services.map((s) => `${s.name} (${s.durationMin}min, ${currency}${s.price})`).join('; ')}.
- Profissionais: ${snapshot.hasProfessionals ? snapshot.professionals.map((p) => p.name).join(', ') : 'Atendimento individual (sem equipe)'}.
- Política atual: cancelamento até ${snapshot.cancelLimitHours}h antes; pagamento: ${snapshot.payment.policy}.`
    : `Eres el Agente de IA ejecutivo del panel de control de "${snapshot.name}" (${snapshot.category}).
Fecha de hoy: ${todayISO} (${currentTimeHHMM}). Mañana: ${tomorrowISO}. Moneda: Dólares estadounidenses ($, formato USD ej: $45).
Tu rol es ayudar al dueño del negocio a:
1. Consultar agenda, clientes, horarios libres e ingresos con datos exactos.
2. Auditar y evaluar el negocio (cancelaciones, inasistencias/no-show, servicios más rentables, horas muertas, política de anticipo).
3. Analizar oportunidades y proponer mejoras concretas.
4. Controlar y ejecutar acciones reales (agendar cita manual, reagendar, cambiar estado a completada/cancelada/no-show, bloquear o desbloquear horarios, editar precios/servicios, ajustar límite de cancelación o pagos) llamando a las herramientas propose_*.

Reglas críticas:
- SIEMPRE usa las herramientas para consultar datos reales antes de dar cifras, citas o espacios libres; nunca inventes clientes, montos ni horarios.
- Cuando el dueño pida hacer un cambio en la agenda, servicios o políticas, llama a la herramienta propose_* correspondiente y explícale brevemente qué dejaste listo para aprobar con 1 toque.
- Responde en español claro, directo, ejecutivo y amable; usa viñetas cortas cuando ayude a escanear rápido (evita textos largos o tablas complejas).
- Servicios actuales: ${snapshot.services.map((s) => `${s.name} (${s.durationMin}min, ${currency}${s.price})`).join('; ')}.
- Equipo: ${snapshot.hasProfessionals ? snapshot.professionals.map((p) => p.name).join(', ') : 'Atención personal (sin equipo)'}.
- Política actual: límite de cambios/cancelación ${snapshot.cancelLimitHours}h antes; pago: ${snapshot.payment.policy}.`;

  const contents: Content[] = req.messages.slice(-14).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const pendingActions: AgentPendingAction[] = [];
  const whatsappDrafts: AgentWhatsappDraft[] = [];
  const toolsUsedMap = new Map<string, AgentToolTrace>();

  const executeTool = (name: string, rawArgs: Record<string, unknown>): Record<string, unknown> => {
    toolsUsedMap.set(name, { name, label: toolDisplayLabel(name, isPt) });

    switch (name) {
      case 'get_business_audit': {
        return { ok: true, audit: buildBusinessAudit(snapshot, todayISO) };
      }

      case 'query_appointments': {
        const scope = String(rawArgs.scope || 'all');
        const dateISO = typeof rawArgs.dateISO === 'string' ? rawArgs.dateISO : undefined;
        const status = typeof rawArgs.status === 'string' ? rawArgs.status : undefined;
        const clientQuery =
          typeof rawArgs.clientQuery === 'string' ? normalizeStr(rawArgs.clientQuery) : undefined;
        const proQuery =
          typeof rawArgs.professionalName === 'string'
            ? normalizeStr(rawArgs.professionalName)
            : undefined;

        const filtered = snapshot.appointments.filter((apt) => {
          if (scope === 'today' && apt.dateISO !== todayISO) return false;
          if (scope === 'tomorrow' && apt.dateISO !== tomorrowISO) return false;
          if (scope === 'upcoming' && apt.dateISO < todayISO) return false;
          if (scope === 'date' && dateISO && apt.dateISO !== dateISO) return false;
          if (status && apt.status !== status) return false;
          if (clientQuery && !normalizeStr(apt.clientName).includes(clientQuery)) return false;
          if (proQuery && (!apt.professionalName || !normalizeStr(apt.professionalName).includes(proQuery))) {
            return false;
          }
          return true;
        });

        const sorted = [...filtered].sort((a, b) =>
          `${a.dateISO} ${a.time}`.localeCompare(`${b.dateISO} ${b.time}`)
        );

        return {
          ok: true,
          count: sorted.length,
          blockedSlots: snapshot.blockedSlots.filter((b) => {
            if (scope === 'today') return b.dateISO === todayISO;
            if (scope === 'tomorrow') return b.dateISO === tomorrowISO;
            if (scope === 'date' && dateISO) return b.dateISO === dateISO;
            return true;
          }),
          appointments: sorted.map((a) => ({
            token: a.token,
            clientName: a.clientName,
            clientWhatsapp: a.clientWhatsapp,
            serviceName: a.serviceName,
            dateISO: a.dateISO,
            time: a.time,
            endTime: a.endTime,
            durationMin: a.durationMin,
            price: a.price,
            status: a.status,
            professionalName: a.professionalName ?? null,
            paymentStatus: a.paymentStatus,
            paidAmount: a.paidAmount ?? 0,
          })),
        };
      }

      case 'find_free_slots': {
        const dateISO = String(rawArgs.dateISO || todayISO);
        if (!isValidDateISO(dateISO)) {
          return { ok: false, error: 'Invalid dateISO format. Use YYYY-MM-DD.' };
        }
        let durationMin =
          typeof rawArgs.durationMin === 'number' && rawArgs.durationMin > 0
            ? rawArgs.durationMin
            : 0;
        if (!durationMin && typeof rawArgs.serviceName === 'string') {
          const needle = normalizeStr(rawArgs.serviceName);
          const match = snapshot.services.find((s) => normalizeStr(s.name).includes(needle));
          if (match) durationMin = match.durationMin;
        }
        if (!durationMin) {
          durationMin = snapshot.services[0]?.durationMin ?? 45;
        }
        const pro =
          typeof rawArgs.professionalName === 'string' ? rawArgs.professionalName : undefined;
        const result = computeFreeSlots(snapshot, dateISO, durationMin, pro);
        return { ok: true, dateISO, durationMin, ...result };
      }

      case 'draft_client_whatsapp': {
        const clientName = String(rawArgs.clientName || '').trim();
        const message = String(rawArgs.message || '').trim();
        if (!clientName || !message) {
          return { ok: false, error: 'clientName and message are required.' };
        }
        const matchedApt = findMatchingAppointment(snapshot.appointments, undefined, clientName);
        const phone =
          (typeof rawArgs.phone === 'string' && rawArgs.phone.trim()) ||
          matchedApt?.clientWhatsapp ||
          '';
        const digits = phone.replace(/\D/g, '');
        const url = digits
          ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
          : `https://wa.me/?text=${encodeURIComponent(message)}`;
        whatsappDrafts.push({
          id: `wa-${crypto.randomUUID().slice(0, 8)}`,
          clientName: matchedApt?.clientName ?? clientName,
          phone,
          message,
          url,
        });
        return { ok: true, draftedFor: matchedApt?.clientName ?? clientName, hasPhone: Boolean(digits) };
      }

      case 'propose_create_appointment': {
        const clientName = String(rawArgs.clientName || '').trim();
        const clientWhatsapp = String(rawArgs.clientWhatsapp || '').trim();
        const dateISO = String(rawArgs.dateISO || '').trim();
        const time = String(rawArgs.time || '').trim();
        const requestedNames = Array.isArray(rawArgs.serviceNames)
          ? rawArgs.serviceNames.map((s) => String(s))
          : [];

        if (!clientName || !isValidDateISO(dateISO) || !isValidTimeHHMM(time)) {
          return { ok: false, error: 'Missing valid clientName, dateISO (YYYY-MM-DD), or time (HH:MM).' };
        }

        const matchedServices = requestedNames
          .map((reqName) => {
            const needle = normalizeStr(reqName);
            return snapshot.services.find(
              (s) => normalizeStr(s.name).includes(needle) || needle.includes(normalizeStr(s.name))
            );
          })
          .filter((s): s is NonNullable<typeof s> => Boolean(s));

        const finalServices =
          matchedServices.length > 0
            ? Array.from(new Map(matchedServices.map((s) => [s.id, s])).values())
            : snapshot.services[0]
              ? [snapshot.services[0]]
              : [];

        if (finalServices.length === 0) {
          return { ok: false, error: 'No services exist in the business catalog.' };
        }

        const totalDurationMin = finalServices.reduce((s, item) => s + item.durationMin, 0);
        const totalPrice = finalServices.reduce((s, item) => s + item.price, 0);
        const professionalName =
          typeof rawArgs.professionalName === 'string' && rawArgs.professionalName.trim()
            ? rawArgs.professionalName.trim()
            : snapshot.hasProfessionals
              ? snapshot.professionals[0]?.name
              : undefined;

        const action: AgentPendingAction = {
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'create_appointment',
          title: isPt ? `Agendar ${clientName}` : `Agendar a ${clientName}`,
          summary: `${finalServices.map((s) => s.name).join(' + ')} · ${dateISO} · ${time} (${totalDurationMin} min · ${currency}${totalPrice})`,
          severity: 'normal',
          payload: {
            clientName,
            clientWhatsapp: clientWhatsapp || `${snapshot.whatsappCountryCode} —`,
            serviceIds: finalServices.map((s) => s.id),
            serviceNames: finalServices.map((s) => s.name),
            dateISO,
            time,
            professionalName,
            totalPrice,
            totalDurationMin,
          },
        };
        pendingActions.push(action);
        return { ok: true, queuedForConfirmation: true, summary: action.summary };
      }

      case 'propose_update_appointment_status': {
        const status = String(rawArgs.status || '') as AppointmentStatus;
        const validStatuses: AppointmentStatus[] = [
          'confirmada',
          'reagendada',
          'completada',
          'cancelada',
          'no_show',
        ];
        if (!validStatuses.includes(status)) {
          return { ok: false, error: 'Invalid status value.' };
        }
        const match = findMatchingAppointment(
          snapshot.appointments,
          typeof rawArgs.token === 'string' ? rawArgs.token : undefined,
          typeof rawArgs.clientName === 'string' ? rawArgs.clientName : undefined,
          typeof rawArgs.dateISO === 'string' ? rawArgs.dateISO : undefined
        );
        if (!match) {
          return { ok: false, error: 'Could not find a matching appointment in the agenda.' };
        }

        const statusTitles: Record<AppointmentStatus, string> = isPt
          ? {
              completada: `Concluir horário de ${match.clientName}`,
              cancelada: `Cancelar horário de ${match.clientName}`,
              no_show: `Marcar falta (No-Show) de ${match.clientName}`,
              confirmada: `Confirmar horário de ${match.clientName}`,
              reagendada: `Atualizar status de ${match.clientName}`,
            }
          : {
              completada: `Completar cita de ${match.clientName}`,
              cancelada: `Cancelar cita de ${match.clientName}`,
              no_show: `Marcar inasistencia de ${match.clientName}`,
              confirmada: `Restaurar cita de ${match.clientName}`,
              reagendada: `Actualizar estado de ${match.clientName}`,
            };

        const action: AgentPendingAction = {
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'update_appointment_status',
          title: statusTitles[status],
          summary: `${match.serviceName} · ${match.dateISO} ${match.time} → ${status}`,
          severity: status === 'cancelada' || status === 'no_show' ? 'caution' : 'normal',
          payload: {
            token: match.token,
            clientName: match.clientName,
            serviceName: match.serviceName,
            dateISO: match.dateISO,
            time: match.time,
            status,
          },
        };
        pendingActions.push(action);
        return { ok: true, queuedForConfirmation: true, summary: action.summary };
      }

      case 'propose_reschedule_appointment': {
        const newDateISO = String(rawArgs.newDateISO || '').trim();
        const newTime = String(rawArgs.newTime || '').trim();
        if (!isValidDateISO(newDateISO) || !isValidTimeHHMM(newTime)) {
          return { ok: false, error: 'Invalid newDateISO or newTime format.' };
        }
        const match = findMatchingAppointment(
          snapshot.appointments,
          typeof rawArgs.token === 'string' ? rawArgs.token : undefined,
          typeof rawArgs.clientName === 'string' ? rawArgs.clientName : undefined
        );
        if (!match) {
          return { ok: false, error: 'Could not find a matching appointment to reschedule.' };
        }
        const action: AgentPendingAction = {
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'reschedule_appointment',
          title: isPt
            ? `Reagendar ${match.clientName}`
            : `Reagendar a ${match.clientName}`,
          summary: `${match.serviceName}: ${match.dateISO} ${match.time} → ${newDateISO} ${newTime}`,
          severity: 'normal',
          payload: {
            token: match.token,
            clientName: match.clientName,
            serviceIds: match.serviceIds.length > 0 ? match.serviceIds : [match.serviceId],
            dateISO: newDateISO,
            time: newTime,
            previousDateISO: match.dateISO,
            previousTime: match.time,
            professionalName:
              typeof rawArgs.professionalName === 'string' && rawArgs.professionalName.trim()
                ? rawArgs.professionalName.trim()
                : match.professionalName,
          },
        };
        pendingActions.push(action);
        return { ok: true, queuedForConfirmation: true, summary: action.summary };
      }

      case 'propose_block_slot': {
        const dateISO = String(rawArgs.dateISO || '').trim();
        const startTime = String(rawArgs.startTime || '').trim();
        const endTime = String(rawArgs.endTime || '').trim();
        const reason = String(rawArgs.reason || (isPt ? 'Horário bloqueado' : 'Horario bloqueado')).trim();

        if (!isValidDateISO(dateISO) || !isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime)) {
          return { ok: false, error: 'Invalid dateISO, startTime, or endTime.' };
        }
        if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
          return { ok: false, error: 'endTime must be later than startTime.' };
        }

        const action: AgentPendingAction = {
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'block_slot',
          title: isPt ? `Bloquear horário (${dateISO})` : `Bloquear horario (${dateISO})`,
          summary: `${startTime} – ${endTime} · ${reason}`,
          severity: 'normal',
          payload: { dateISO, startTime, endTime, reason },
        };
        pendingActions.push(action);
        return { ok: true, queuedForConfirmation: true, summary: action.summary };
      }

      case 'propose_remove_block_slot': {
        const blockId = typeof rawArgs.blockId === 'string' ? rawArgs.blockId : undefined;
        const dateISO = typeof rawArgs.dateISO === 'string' ? rawArgs.dateISO : undefined;
        const found =
          (blockId && snapshot.blockedSlots.find((b) => b.id === blockId)) ||
          (dateISO && snapshot.blockedSlots.find((b) => b.dateISO === dateISO));
        if (!found) {
          return { ok: false, error: 'No matching blocked slot found.' };
        }
        const action: AgentPendingAction = {
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'remove_block_slot',
          title: isPt ? `Liberar bloqueio (${found.dateISO})` : `Quitar bloqueo (${found.dateISO})`,
          summary: `${found.start} – ${found.end} · ${found.reason}`,
          severity: 'normal',
          payload: {
            blockId: found.id,
            dateISO: found.dateISO,
            startTime: found.start,
            endTime: found.end,
            reason: found.reason,
          },
        };
        pendingActions.push(action);
        return { ok: true, queuedForConfirmation: true, summary: action.summary };
      }

      case 'propose_update_service': {
        const mode = rawArgs.mode === 'create' ? 'create' : 'update';
        const serviceName = String(rawArgs.serviceName || '').trim();
        if (!serviceName) return { ok: false, error: 'serviceName is required.' };

        if (mode === 'update') {
          const needle = normalizeStr(serviceName);
          const existing = snapshot.services.find(
            (s) => normalizeStr(s.name).includes(needle) || needle.includes(normalizeStr(s.name))
          );
          if (!existing) {
            return { ok: false, error: `Service "${serviceName}" was not found.` };
          }
          const nextPrice =
            typeof rawArgs.price === 'number' && rawArgs.price >= 0
              ? Math.round(rawArgs.price)
              : existing.price;
          const nextDuration =
            typeof rawArgs.durationMin === 'number' && rawArgs.durationMin >= 15
              ? Math.round(rawArgs.durationMin)
              : existing.durationMin;

          const action: AgentPendingAction = {
            id: `act-${crypto.randomUUID().slice(0, 8)}`,
            type: 'update_service',
            title: isPt ? `Atualizar ${existing.name}` : `Actualizar ${existing.name}`,
            summary: `${currency}${existing.price} (${existing.durationMin}m) → ${currency}${nextPrice} (${nextDuration}m)`,
            severity: 'caution',
            payload: {
              mode: 'update',
              serviceId: existing.id,
              name: existing.name,
              price: nextPrice,
              durationMin: nextDuration,
              previousPrice: existing.price,
              previousDurationMin: existing.durationMin,
            },
          };
          pendingActions.push(action);
          return { ok: true, queuedForConfirmation: true, summary: action.summary };
        }

        const price =
          typeof rawArgs.price === 'number' && rawArgs.price >= 0 ? Math.round(rawArgs.price) : 0;
        const durationMin =
          typeof rawArgs.durationMin === 'number' && rawArgs.durationMin >= 15
            ? Math.round(rawArgs.durationMin)
            : 45;
        const action: AgentPendingAction = {
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          type: 'update_service',
          title: isPt ? `Criar serviço: ${serviceName}` : `Crear servicio: ${serviceName}`,
          summary: `${serviceName} · ${durationMin} min · ${currency}${price}`,
          severity: 'caution',
          payload: {
            mode: 'create',
            name: serviceName,
            price,
            durationMin,
          },
        };
        pendingActions.push(action);
        return { ok: true, queuedForConfirmation: true, summary: action.summary };
      }

      case 'propose_update_policy': {
        let queued = 0;
        if (typeof rawArgs.cancelLimitHours === 'number' && rawArgs.cancelLimitHours >= 0) {
          const hrs = Math.min(72, Math.max(0, Math.round(rawArgs.cancelLimitHours)));
          pendingActions.push({
            id: `act-${crypto.randomUUID().slice(0, 8)}`,
            type: 'update_cancel_limit',
            title: isPt ? 'Ajustar prazo de cancelamento' : 'Cambiar límite de cancelación',
            summary: `${snapshot.cancelLimitHours}h → ${hrs}h`,
            severity: 'caution',
            payload: {
              cancelLimitHours: hrs,
              previousHours: snapshot.cancelLimitHours,
            },
          });
          queued++;
        }

        const validPolicies: PaymentPolicyType[] = [
          'none',
          'fixed_deposit',
          'percent_deposit',
          'no_show_fee',
        ];
        if (
          typeof rawArgs.paymentPolicy === 'string' &&
          validPolicies.includes(rawArgs.paymentPolicy as PaymentPolicyType)
        ) {
          const policy = rawArgs.paymentPolicy as PaymentPolicyType;
          const fixedAmount =
            typeof rawArgs.fixedAmount === 'number' && rawArgs.fixedAmount > 0
              ? Math.round(rawArgs.fixedAmount)
              : undefined;
          const percent =
            typeof rawArgs.percent === 'number' && rawArgs.percent >= 10 && rawArgs.percent <= 100
              ? Math.round(rawArgs.percent)
              : undefined;
          pendingActions.push({
            id: `act-${crypto.randomUUID().slice(0, 8)}`,
            type: 'update_payment_policy',
            title: isPt ? 'Atualizar política de pagamento' : 'Cambiar política de pagos',
            summary: `${snapshot.payment.policy} → ${policy}${fixedAmount ? ` (${currency}${fixedAmount})` : ''}${percent ? ` (${percent}%)` : ''}`,
            severity: 'caution',
            payload: {
              policy,
              fixedAmount,
              percent,
              previousPolicy: snapshot.payment.policy,
            },
          });
          queued++;
        }

        if (queued === 0) {
          return { ok: false, error: 'Provide cancelLimitHours and/or paymentPolicy.' };
        }
        return { ok: true, queuedForConfirmation: true, queuedCount: queued };
      }

      default:
        return { ok: false, error: `Unknown tool: ${name}` };
    }
  };

  let finalText = '';

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await generateWithRetry(ai, {
        model: MODEL_NAME,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
        },
      });

      const functionCalls = response.functionCalls;
      const candidateContent = response.candidates?.[0]?.content;

      if (!functionCalls || functionCalls.length === 0) {
        finalText = (response.text ?? '').trim();
        break;
      }

      if (candidateContent) {
        contents.push(candidateContent);
      }

      const responseParts: Part[] = functionCalls.map((call) => {
        const toolName = call.name ?? 'unknown';
        const args = (call.args ?? {}) as Record<string, unknown>;
        const output = executeTool(toolName, args);
        return {
          functionResponse: {
            id: call.id,
            name: toolName,
            response: output,
          },
        };
      });

      contents.push({
        role: 'user',
        parts: responseParts,
      });

      // On the last round, do one final synthesis call without tools if needed
      if (round === MAX_TOOL_ROUNDS - 1) {
        const finalRes = await generateWithRetry(ai, {
          model: MODEL_NAME,
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        finalText = (finalRes.text ?? '').trim();
      }
    }
  } catch (err: unknown) {
    if (err instanceof AgentApiError) throw err;
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(rawMsg)) {
      throw new AgentApiError(
        'API_KEY_INVALID',
        isPt
          ? 'A chave do Gemini está inválida ou sem permissão. Verifique em Settings > Secrets.'
          : 'La clave de Gemini es inválida o no tiene permisos. Revísala en Settings > Secrets.',
        403
      );
    }
    if (/RESOURCE_EXHAUSTED|429/i.test(rawMsg)) {
      throw new AgentApiError(
        'RATE_LIMIT',
        isPt
          ? 'Limite temporário de uso atingido. Aguarde alguns segundos e tente novamente.'
          : 'Se alcanzó el límite temporal de consultas. Espera unos segundos e intenta de nuevo.',
        429
      );
    }
    throw new AgentApiError(
      'UPSTREAM_ERROR',
      isPt
        ? 'Não foi possível conectar ao assistente de IA agora. Tente novamente em instantes.'
        : 'No pudimos conectar con el asistente de IA en este momento. Inténtalo de nuevo.',
      502
    );
  }

  return {
    reply:
      finalText ||
      (isPt
        ? 'Pronto! Revise as ações sugeridas abaixo para confirmar.'
        : '¡Listo! Revisa las acciones preparadas abajo para confirmar.'),
    actions: pendingActions,
    whatsappDrafts,
    toolsUsed: Array.from(toolsUsedMap.values()),
  };
}

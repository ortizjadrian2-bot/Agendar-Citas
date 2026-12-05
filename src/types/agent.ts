import {
  AppLanguage,
  Appointment,
  AppointmentStatus,
  BlockedSlot,
  DaySchedule,
  PaymentConfig,
  PaymentPolicyType,
  ProfessionalItem,
  ScheduleBreak,
  ServiceItem,
} from '../types';

export type AgentRole = 'user' | 'assistant';

export interface AgentHistoryMessage {
  role: AgentRole;
  content: string;
}

export interface AgentBusinessSnapshot {
  name: string;
  category: string;
  slug: string;
  address: string;
  whatsapp: string;
  whatsappCountryCode: string;
  cancelLimitHours: number;
  hasProfessionals: boolean;
  professionals: ProfessionalItem[];
  services: ServiceItem[];
  schedule: DaySchedule[];
  hasBreak: boolean;
  breaks: ScheduleBreak[];
  blockedSlots: BlockedSlot[];
  payment: PaymentConfig;
  appointments: Appointment[];
  unreadNotificationsCount: number;
}

export interface AgentToolTrace {
  name: string;
  label: string;
}

export interface AgentWhatsappDraft {
  id: string;
  clientName: string;
  phone: string;
  message: string;
  url: string;
}

export type AgentPendingAction =
  | {
      id: string;
      type: 'create_appointment';
      title: string;
      summary: string;
      severity: 'normal';
      payload: {
        clientName: string;
        clientWhatsapp: string;
        serviceIds: string[];
        serviceNames: string[];
        dateISO: string;
        time: string;
        professionalName?: string;
        totalPrice: number;
        totalDurationMin: number;
      };
    }
  | {
      id: string;
      type: 'update_appointment_status';
      title: string;
      summary: string;
      severity: 'normal' | 'caution';
      payload: {
        token: string;
        clientName: string;
        serviceName: string;
        dateISO: string;
        time: string;
        status: AppointmentStatus;
      };
    }
  | {
      id: string;
      type: 'reschedule_appointment';
      title: string;
      summary: string;
      severity: 'normal';
      payload: {
        token: string;
        clientName: string;
        serviceIds: string[];
        dateISO: string;
        time: string;
        previousDateISO: string;
        previousTime: string;
        professionalName?: string;
      };
    }
  | {
      id: string;
      type: 'block_slot';
      title: string;
      summary: string;
      severity: 'normal';
      payload: {
        dateISO: string;
        startTime: string;
        endTime: string;
        reason: string;
      };
    }
  | {
      id: string;
      type: 'remove_block_slot';
      title: string;
      summary: string;
      severity: 'normal';
      payload: {
        blockId: string;
        dateISO: string;
        startTime: string;
        endTime: string;
        reason: string;
      };
    }
  | {
      id: string;
      type: 'update_service';
      title: string;
      summary: string;
      severity: 'caution';
      payload: {
        mode: 'update' | 'create';
        serviceId?: string;
        name: string;
        durationMin: number;
        price: number;
        previousPrice?: number;
        previousDurationMin?: number;
      };
    }
  | {
      id: string;
      type: 'update_cancel_limit';
      title: string;
      summary: string;
      severity: 'caution';
      payload: {
        cancelLimitHours: number;
        previousHours: number;
      };
    }
  | {
      id: string;
      type: 'update_payment_policy';
      title: string;
      summary: string;
      severity: 'caution';
      payload: {
        policy: PaymentPolicyType;
        fixedAmount?: number;
        percent?: number;
        previousPolicy: PaymentPolicyType;
      };
    };

export interface AgentChatRequest {
  language: AppLanguage;
  todayISO: string;
  currentTimeHHMM: string;
  messages: AgentHistoryMessage[];
  snapshot: AgentBusinessSnapshot;
}

export interface AgentChatResponse {
  reply: string;
  actions: AgentPendingAction[];
  whatsappDrafts: AgentWhatsappDraft[];
  toolsUsed: AgentToolTrace[];
}

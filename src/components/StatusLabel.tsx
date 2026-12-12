import { AlertOctagon, CheckCheck, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { STATUS_TEXT } from '../i18n/translations';
import { AppointmentStatus } from '../types';

interface StatusLabelProps {
  status: AppointmentStatus;
  size?: 'sm' | 'md';
  themeMode?: 'light' | 'dark';
}

const STATUS_STYLE_DARK: Record<
  AppointmentStatus,
  {
    colorClass: string;
    bgClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  pendiente_pago: {
    colorClass: 'text-amber-300',
    bgClass: 'bg-amber-400/12 border-amber-400/30',
    Icon: Clock,
  },
  confirmada: {
    colorClass: 'text-emerald-300',
    bgClass: 'bg-emerald-400/10 border-emerald-400/20',
    Icon: CheckCircle2,
  },
  reagendada: {
    colorClass: 'text-amber-300',
    bgClass: 'bg-amber-400/10 border-amber-400/20',
    Icon: RefreshCw,
  },
  completada: {
    colorClass: 'text-sky-300',
    bgClass: 'bg-sky-400/10 border-sky-400/20',
    Icon: CheckCheck,
  },
  no_show: {
    colorClass: 'text-orange-300',
    bgClass: 'bg-orange-400/10 border-orange-400/25',
    Icon: AlertOctagon,
  },
  cancelada: {
    colorClass: 'text-rose-300',
    bgClass: 'bg-rose-400/10 border-rose-400/20',
    Icon: XCircle,
  },
};

const STATUS_STYLE_LIGHT: Record<
  AppointmentStatus,
  {
    colorClass: string;
    bgClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  pendiente_pago: {
    colorClass: 'text-amber-800',
    bgClass: 'bg-amber-50 border-amber-200',
    Icon: Clock,
  },
  confirmada: {
    colorClass: 'text-emerald-800',
    bgClass: 'bg-emerald-50 border-emerald-200',
    Icon: CheckCircle2,
  },
  reagendada: {
    colorClass: 'text-amber-800',
    bgClass: 'bg-amber-50 border-amber-200',
    Icon: RefreshCw,
  },
  completada: {
    colorClass: 'text-sky-800',
    bgClass: 'bg-sky-50 border-sky-200',
    Icon: CheckCheck,
  },
  no_show: {
    colorClass: 'text-orange-800',
    bgClass: 'bg-orange-50 border-orange-200',
    Icon: AlertOctagon,
  },
  cancelada: {
    colorClass: 'text-rose-800',
    bgClass: 'bg-rose-50 border-rose-200',
    Icon: XCircle,
  },
};

export function StatusLabel({ status, size = 'sm', themeMode = 'dark' }: StatusLabelProps) {
  const { language } = useApp();
  const palette = themeMode === 'light' ? STATUS_STYLE_LIGHT : STATUS_STYLE_DARK;
  const { colorClass, bgClass, Icon } = palette[status];
  const label = STATUS_TEXT[language][status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 border font-medium whitespace-nowrap shrink-0 ${bgClass} ${colorClass} ${
        size === 'md' ? 'rounded-lg px-2.5 py-1 text-xs' : 'rounded-md px-2 py-0.5 text-[11px]'
      }`}
    >
      <Icon className={size === 'md' ? 'h-3.5 w-3.5' : 'h-3 w-3'} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

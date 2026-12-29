import { CheckCircle2, Circle, Copy, ExternalLink } from 'lucide-react';
import type { AppLanguage, BusinessConfig } from '../types';

interface Props {
  business: BusinessConfig;
  language: AppLanguage;
  bookingUrl: string;
  onOpenSection: (section: 'servicios' | 'horarios' | 'pagos') => void;
  onCopyLink: () => void;
}

export function PilotReadyChecklist({ business, language, bookingUrl, onOpenSection, onCopyLink }: Props) {
  const isPt = language === 'pt-BR';
  const hasServices = business.services.length > 0;
  const hasHours = business.hours.some((day) => day.open);
  const hasPayment = Boolean(
    business.payment?.bankDetails?.accountIdentifier?.trim() ||
      business.payment?.acceptedMethods?.length,
  );
  const steps = [
    {
      done: hasServices,
      label: isPt ? 'Serviços criados' : 'Servicios creados',
      hint: isPt ? 'Nome, duração e preço.' : 'Nombre, duración y precio.',
      action: () => onOpenSection('servicios'),
    },
    {
      done: hasHours,
      label: isPt ? 'Horários abertos' : 'Horarios abiertos',
      hint: isPt ? 'Dias e horas reais de atendimento.' : 'Días y horas reales de atención.',
      action: () => onOpenSection('horarios'),
    },
    {
      done: hasPayment,
      label: isPt ? 'Pix configurado' : 'Pago configurado',
      hint: isPt ? 'Teste com um valor pequeno antes de vender.' : 'Prueba con un valor pequeño antes de vender.',
      action: () => onOpenSection('pagos'),
    },
    {
      done: Boolean(bookingUrl),
      label: isPt ? 'Link pronto para compartilhar' : 'Link listo para compartir',
      hint: bookingUrl,
      action: onCopyLink,
    },
  ];
  const doneCount = steps.filter((step) => step.done).length;
  if (doneCount === steps.length) return null;

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            {isPt ? 'Deixe seu negócio pronto em 5 minutos' : 'Deja tu negocio listo en 5 minutos'}
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            {isPt
              ? 'Complete estes passos e faça uma reserva de teste.'
              : 'Completa estos pasos y haz una reserva de prueba.'}
          </p>
        </div>
        <span className="text-xs font-semibold text-[var(--niche-accent)] tabular-nums">
          {doneCount}/{steps.length}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full bg-[var(--niche-accent)] transition-all"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {steps.map((step) => (
          <button
            key={step.label}
            type="button"
            onClick={step.action}
            className="min-h-[52px] rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-left flex items-start gap-2.5 hover:bg-white/[0.07] transition-colors"
          >
            {step.done ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
            ) : (
              <Circle className="h-5 w-5 shrink-0 text-zinc-500" aria-hidden="true" />
            )}
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-white">{step.label}</span>
              <span className="block text-[11px] leading-snug text-zinc-400 truncate">{step.hint}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onCopyLink}
          className="min-h-[40px] px-3 rounded-xl bg-[var(--niche-accent)] text-[var(--niche-accent-fg)] text-xs font-semibold flex items-center gap-1.5"
        >
          <Copy className="h-4 w-4" aria-hidden="true" />
          {isPt ? 'Copiar link' : 'Copiar link'}
        </button>
        <a
          href={bookingUrl}
          target="_blank"
          rel="noreferrer"
          className="min-h-[40px] px-3 rounded-xl border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          {isPt ? 'Fazer reserva de teste' : 'Hacer reserva de prueba'}
        </a>
      </div>
    </section>
  );
}

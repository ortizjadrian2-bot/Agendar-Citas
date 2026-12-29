import { useEffect, useState } from 'react';
import { ArrowRight, Calculator, ShieldCheck, TrendingUp } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { formatPlanMoney } from '../config/pricing';
import { NumberTicker } from './MagicUiPrimitives';
import type { AppLanguage } from '../types';

interface LandingRoiCalculatorProps {
  language: AppLanguage;
  monthlyToolCost: number;
  onStartTrial: () => void;
}

export function LandingRoiCalculator({
  language,
  monthlyToolCost,
  onStartTrial,
}: LandingRoiCalculatorProps) {
  const prefersReducedMotion = useReducedMotion();
  const isPt = language === 'pt-BR';

  const [missedPerMonth, setMissedPerMonth] = useState<number>(6);
  const [avgTicket, setAvgTicket] = useState<number>(() => (isPt ? 85 : 35));

  useEffect(() => {
    setAvgTicket(isPt ? 85 : 35);
  }, [isPt]);

  const minTicket = isPt ? 30 : 10;
  const maxTicket = isPt ? 350 : 160;
  const ticketStep = isPt ? 5 : 5;

  const monthlyLost = missedPerMonth * avgTicket;
  // Realistic recovery estimate: 80% fewer no-shows with deposits + reminders
  const estimatedRecoveredMonthly = Math.round(monthlyLost * 0.8);
  const netMonthlyGain = Math.max(0, estimatedRecoveredMonthly - monthlyToolCost);
  const yearlyRecovered = estimatedRecoveredMonthly * 12;
  const appointmentsToPayForItself = Math.max(1, Math.ceil(monthlyToolCost / Math.max(1, avgTicket)));

  return (
    <section
      id="calculadora"
      className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24"
    >
      <div className="landing-beam-shell shadow-[0_28px_80px_-28px_rgba(0,0,0,0.85)]">
        <div className="landing-beam-rotor" aria-hidden="true" />
        <div className="relative rounded-[1.18rem] bg-[#0B0E17] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#E5B96F]/12 blur-[100px]"
          />

          {/* Left 7 cols: Interactive Controls */}
          <div className="relative z-10 lg:col-span-7 space-y-6">
            <div className="space-y-2.5">
              <p className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#E5B96F]">
                <Calculator className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isPt ? 'Calculadora de faturamento recuperado' : 'Calculadora de dinero recuperado'}
                </span>
              </p>
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-white [text-wrap:balance]">
                {isPt
                  ? 'Quanto dinheiro você perde por mês com faltas e horários vazios?'
                  : '¿Cuánto dinero pierdes al mes por clientes que no llegan?'}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
                {isPt
                  ? 'Mova os controles abaixo com os números reais do seu negócio e veja em segundos quanto o sinal automático coloca de volta no seu caixa.'
                  : 'Mueve los controles con los números reales de tu negocio y mira al instante cuánto dinero te devuelve cobrar anticipo automático.'}
              </p>
            </div>

            <div className="space-y-5 pt-1">
              {/* Slider 1: Missed appointments */}
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-4">
                  <label
                    htmlFor="roi-missed-slider"
                    className="text-xs sm:text-sm font-medium text-slate-200"
                  >
                    {isPt
                      ? 'Clientes que faltam ou cancelam em cima da hora (por mês)'
                      : 'Clientes que faltan o cancelan tarde (al mes)'}
                  </label>
                  <span className="font-mono text-lg font-bold text-[#E5B96F] tabular-nums shrink-0">
                    {missedPerMonth} {isPt ? 'faltas' : 'faltas'}
                  </span>
                </div>
                <input
                  id="roi-missed-slider"
                  type="range"
                  min={1}
                  max={20}
                  step={1}
                  value={missedPerMonth}
                  onChange={(e) => setMissedPerMonth(Number(e.target.value))}
                  className="w-full h-2 rounded-full bg-white/10 accent-[#E5B96F] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                  <span>1 / {isPt ? 'mês' : 'mes'}</span>
                  <span>10 / {isPt ? 'mês' : 'mes'}</span>
                  <span>20 / {isPt ? 'mês' : 'mes'}</span>
                </div>
              </div>

              {/* Slider 2: Average service ticket */}
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-4">
                  <label
                    htmlFor="roi-ticket-slider"
                    className="text-xs sm:text-sm font-medium text-slate-200"
                  >
                    {isPt ? 'Valor médio de cada atendimento' : 'Precio promedio de cada cita'}
                  </label>
                  <span className="font-mono text-lg font-bold text-white tabular-nums shrink-0">
                    {formatPlanMoney(avgTicket, language)}
                  </span>
                </div>
                <input
                  id="roi-ticket-slider"
                  type="range"
                  min={minTicket}
                  max={maxTicket}
                  step={ticketStep}
                  value={avgTicket}
                  onChange={(e) => setAvgTicket(Number(e.target.value))}
                  className="w-full h-2 rounded-full bg-white/10 accent-[#E5B96F] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                  <span>{formatPlanMoney(minTicket, language)}</span>
                  <span>{formatPlanMoney(Math.round((minTicket + maxTicket) / 2), language)}</span>
                  <span>{formatPlanMoney(maxTicket, language)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right 5 cols: Live Financial Verdict */}
          <div className="relative z-10 lg:col-span-5 rounded-2xl bg-[#07090F] border border-white/10 p-5 sm:p-6 space-y-5">
            <div className="space-y-1 pb-4 border-b border-white/10">
              <p className="text-xs text-slate-400">
                {isPt ? 'Você está deixando na mesa hoje' : 'Dinero que hoy dejas sobre la mesa'}
              </p>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-mono text-3xl sm:text-4xl font-bold text-rose-300 tabular-nums tracking-tight">
                  <NumberTicker
                    value={Math.round(monthlyLost)}
                    prefix={isPt ? 'R$ ' : '$'}
                    locale={isPt ? 'pt-BR' : 'es-MX'}
                  />
                </span>
                <span className="text-xs text-slate-400">
                  / {isPt ? 'mês' : 'mes'}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                <span className="text-slate-300 inline-flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>{isPt ? 'Recuperação estimada (80%)' : 'Recuperación estimada (80%)'}</span>
                </span>
                <span className="font-mono font-bold text-emerald-300 tabular-nums">
                  +{formatPlanMoney(estimatedRecoveredMonthly, language)}/{isPt ? 'mês' : 'mes'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                <span className="text-slate-400">
                  {isPt ? 'Custo do Turno (plano anual)' : 'Costo de Turno (plan anual)'}
                </span>
                <span className="font-mono text-slate-300 tabular-nums">
                  {formatPlanMoney(monthlyToolCost, language)}/{isPt ? 'mês' : 'mes'}
                </span>
              </div>

              <div className="pt-3 border-t border-white/10 flex items-baseline justify-between gap-3">
                <span className="text-xs font-semibold text-white">
                  {isPt ? 'Ganho líquido anual estimado' : 'Dinero recuperado en 1 año'}
                </span>
                <span className="font-mono text-xl font-bold text-[#E5B96F] tabular-nums">
                  +{formatPlanMoney(isPt ? netMonthlyGain * 12 : yearlyRecovered, language)}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5 flex items-start gap-2.5 text-xs text-emerald-200 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {isPt ? (
                  <>
                    Evitando apenas{' '}
                    <strong className="text-white">
                      {appointmentsToPayForItself}{' '}
                      {appointmentsToPayForItself === 1 ? 'falta' : 'faltas'}
                    </strong>{' '}
                    por mês, o Turno já se paga sozinho. Com a recuperação estimada, sobram{' '}
                    <strong className="text-white">
                      {formatPlanMoney(netMonthlyGain, language)}/mês
                    </strong>{' '}
                    livres no seu bolso.
                  </>
                ) : (
                  <>
                    Con evitar solo{' '}
                    <strong className="text-white">
                      {appointmentsToPayForItself}{' '}
                      {appointmentsToPayForItself === 1 ? 'falta' : 'faltas'}
                    </strong>{' '}
                    al mes, Turno se paga solo. Con la recuperación estimada te quedan{' '}
                    <strong className="text-white">
                      +{formatPlanMoney(netMonthlyGain, language)}/mes
                    </strong>{' '}
                    extra en tu bolsillo.
                  </>
                )}
              </span>
            </div>

            <motion.button
              type="button"
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              onClick={onStartTrial}
              className="landing-cta-futuristic w-full h-11 px-5 rounded-xl bg-[#E5B96F] hover:bg-[#f0ca86] text-[#090A0F] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                {isPt ? 'Parar de perder dinheiro · 14 dias grátis' : 'Dejar de perder dinero · 14 días gratis'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </motion.button>
          </div>
        </div>
      </div>
    </section>
  );
}

import type { AppLanguage, BillingCycleId } from '../types';

export interface BillingCyclePlan {
  id: BillingCycleId;
  months: 1 | 3 | 6 | 12;
  discountPercent: number;
  label: Record<AppLanguage, string>;
  shortLabel: Record<AppLanguage, string>;
  billingNote: Record<AppLanguage, string>;
  highlight?: Record<AppLanguage, string>;
}

export const TRIAL_DAYS = 14;

export const BASE_MONTHLY_PRICE: Record<AppLanguage, { amount: number; symbol: string; code: string }> = {
  es: { amount: 27.9, symbol: '$', code: 'USD' },
  'pt-BR': { amount: 49.9, symbol: 'R$', code: 'BRL' },
};

export const BILLING_PLANS: BillingCyclePlan[] = [
  {
    id: 'monthly',
    months: 1,
    discountPercent: 0,
    label: { es: '1 Mes', 'pt-BR': '1 Mês' },
    shortLabel: { es: 'Mensual', 'pt-BR': 'Mensal' },
    billingNote: {
      es: 'Cobro mensual flexible · Cancela cuando quieras',
      'pt-BR': 'Cobrança mensal flexível · Cancele quando quiser',
    },
  },
  {
    id: 'quarterly',
    months: 3,
    discountPercent: 15,
    label: { es: '3 Meses', 'pt-BR': '3 Meses' },
    shortLabel: { es: 'Trimestral (-15%)', 'pt-BR': 'Trimestral (-15%)' },
    billingNote: {
      es: '1 solo pago cada 3 meses · 15% menos por mes',
      'pt-BR': '1 pagamento a cada 3 meses · 15% de desconto',
    },
  },
  {
    id: 'semiannual',
    months: 6,
    discountPercent: 25,
    label: { es: '6 Meses', 'pt-BR': '6 Meses' },
    shortLabel: { es: 'Semestral (-25%)', 'pt-BR': 'Semestral (-25%)' },
    billingNote: {
      es: '1 solo pago cada 6 meses · 25% menos por mes',
      'pt-BR': '1 pagamento a cada 6 meses · 25% de desconto',
    },
  },
  {
    id: 'annual',
    months: 12,
    discountPercent: 35,
    label: { es: '1 Año', 'pt-BR': '1 Ano' },
    shortLabel: { es: 'Anual (-35%)', 'pt-BR': 'Anual (-35%)' },
    billingNote: {
      es: '1 solo pago anual · Máximo ahorro (35% dto.)',
      'pt-BR': '1 pagamento anual · Maior economia (35% off)',
    },
    highlight: { es: 'Mejor precio', 'pt-BR': 'Melhor preço' },
  },
];

export interface CalculatedPlanPricing {
  plan: BillingCyclePlan;
  currencySymbol: string;
  currencyCode: string;
  baseMonthly: number;
  effectiveMonthly: number;
  periodTotal: number;
  regularPeriodTotal: number;
  totalSavings: number;
}

export function calculatePlanPricing(
  cycleId: BillingCycleId,
  language: AppLanguage,
  customMonthlyBase?: number
): CalculatedPlanPricing {
  const plan = BILLING_PLANS.find((p) => p.id === cycleId) ?? BILLING_PLANS[3];
  const base = BASE_MONTHLY_PRICE[language];
  const baseAmount =
    typeof customMonthlyBase === 'number' &&
    Number.isFinite(customMonthlyBase) &&
    customMonthlyBase >= 1 &&
    customMonthlyBase <= 10_000
      ? customMonthlyBase
      : base.amount;
  const multiplier = (100 - plan.discountPercent) / 100;
  const effectiveMonthly = Math.round(baseAmount * multiplier * 100) / 100;
  const periodTotal = Math.round(effectiveMonthly * plan.months * 100) / 100;
  const regularPeriodTotal = Math.round(baseAmount * plan.months * 100) / 100;
  const totalSavings = Math.round((regularPeriodTotal - periodTotal) * 100) / 100;

  return {
    plan,
    currencySymbol: base.symbol,
    currencyCode: base.code,
    baseMonthly: baseAmount,
    effectiveMonthly,
    periodTotal,
    regularPeriodTotal,
    totalSavings,
  };
}

export function formatPlanMoney(amount: number, language: AppLanguage): string {
  const { symbol } = BASE_MONTHLY_PRICE[language];
  const hasCents = Math.abs(amount - Math.round(amount)) > 0.001;
  if (language === 'pt-BR') {
    const formatted = amount.toLocaleString('pt-BR', {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: 2,
    });
    return `${symbol} ${formatted}`;
  }
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formatted}`;
}

export function getTrialDaysRemaining(trialEndsAt?: string, nowMs = Date.now()): number | null {
  if (!trialEndsAt) return null;
  const endMs = new Date(trialEndsAt).getTime();
  if (Number.isNaN(endMs)) return null;
  const diffDays = Math.ceil((endMs - nowMs) / (1000 * 60 * 60 * 24));
  return diffDays;
}

export function computeSubscriptionPaidUntil(
  cycleId: BillingCycleId,
  existingPaidUntil?: string,
  nowMs = Date.now()
): string {
  const plan = BILLING_PLANS.find((p) => p.id === cycleId) ?? BILLING_PLANS[0];
  const existingMs = existingPaidUntil ? new Date(existingPaidUntil).getTime() : NaN;
  const baseDate =
    !Number.isNaN(existingMs) && existingMs > nowMs ? new Date(existingMs) : new Date(nowMs);
  baseDate.setMonth(baseDate.getMonth() + plan.months);
  return baseDate.toISOString();
}

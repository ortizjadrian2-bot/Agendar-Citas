import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import type { AppLanguage } from '../types';
import { formatPreciseCurrency } from '../utils/scheduling';

interface TimelinePoint {
  key: string;
  label: string;
  gross: number;
  net: number;
}

interface ServiceBreakdownPoint {
  name: string;
  revenue: number;
  count: number;
}

interface FinanceChartsPanelProps {
  language: AppLanguage;
  timeline: TimelinePoint[];
  serviceBreakdown: ServiceBreakdownPoint[];
}

export function FinanceChartsPanel({
  language,
  timeline,
  serviceBreakdown,
}: FinanceChartsPanelProps) {
  const isPt = language === 'pt-BR';

  const areaData = timeline.map((pt) => ({
    name: pt.label,
    gross: Number(pt.gross.toFixed(2)),
    net: Number(pt.net.toFixed(2)),
  }));

  const barData = serviceBreakdown.slice(0, 6).map((s) => ({
    name: s.name.length > 16 ? `${s.name.slice(0, 15)}…` : s.name,
    revenue: Number(s.revenue.toFixed(2)),
    count: s.count,
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Interactive Area Chart: Gross vs Net Revenue Trend */}
      <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#11141D] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#E5B96F]" aria-hidden="true" />
              {isPt ? 'Evolução de Receita' : 'Evolución de Ingresos'}
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {isPt
                ? 'Bruto vs. Lucro líquido no período selecionado'
                : 'Bruto vs. Ganancia neta en el período seleccionado'}
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <span className="h-2 w-2 rounded-full bg-[#E5B96F]" />
              {isPt ? 'Bruto' : 'Bruto'}
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {isPt ? 'Líquido' : 'Neto'}
            </span>
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={areaData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="turnoGrossGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#E5B96F" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#E5B96F" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="turnoNetGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis
                dataKey="name"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B0D14',
                  border: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#F8FAFC',
                }}
                formatter={(val: unknown, name: unknown) => [
                  formatPreciseCurrency(Number(val ?? 0), language),
                  name === 'gross' ? (isPt ? 'Bruto' : 'Bruto') : isPt ? 'Líquido' : 'Neto',
                ]}
              />
              <Area
                type="monotone"
                dataKey="gross"
                stroke="#E5B96F"
                strokeWidth={2.5}
                fill="url(#turnoGrossGrad)"
              />
              <Area
                type="monotone"
                dataKey="net"
                stroke="#10B981"
                strokeWidth={2}
                fill="url(#turnoNetGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Interactive Bar Chart: Top Services by Revenue */}
      <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#11141D] p-4 sm:p-5 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            {isPt ? 'Serviços mais rentáveis' : 'Servicios más rentables'}
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {isPt
              ? 'Faturamento acumulado por serviço'
              : 'Facturación acumulada por servicio'}
          </p>
        </div>

        <div className="h-56 w-full">
          {barData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              {isPt ? 'Sem atendimentos concluídos neste período.' : 'Sin citas completadas en este período.'}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#94A3B8', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B0D14',
                    border: '1px solid rgba(255,255,255,0.14)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                  formatter={(val: unknown) => [
                    formatPreciseCurrency(Number(val ?? 0), language),
                    isPt ? 'Receita' : 'Ingresos',
                  ]}
                />
                <Bar dataKey="revenue" fill="#E5B96F" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}

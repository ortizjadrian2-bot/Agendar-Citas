import type { AppLanguage } from '../types';
import { formatPreciseCurrency } from './scheduling';

export interface FinancePdfReportInput {
  businessName: string;
  periodLabel: string;
  language: AppLanguage;
  totalGross: number;
  totalTeamCommissions: number;
  ownerNetEarnings: number;
  averageTicket: number;
  completedCount: number;
  profitMarginPercent: number;
  services: Array<{ name: string; count: number; revenue: number }>;
}

/**
 * Dynamically imports pdfmake on click so the main bundle stays lightweight,
 * then downloads a clean executive cash-flow PDF report.
 */
export async function downloadFinanceReportPdf(input: FinancePdfReportInput): Promise<void> {
  const [{ default: pdfMake }, pdfFontsMod] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);

  const vfs =
    (pdfFontsMod as unknown as { pdfMake?: { vfs?: Record<string, string> }; default?: Record<string, string> })
      .pdfMake?.vfs ??
    (pdfFontsMod as unknown as { default?: Record<string, string> }).default ??
    (pdfFontsMod as unknown as Record<string, string>);

  if (vfs && typeof pdfMake.addVirtualFileSystem === 'function') {
    pdfMake.addVirtualFileSystem(vfs);
  } else if (vfs) {
    (pdfMake as unknown as { vfs?: Record<string, string> }).vfs = vfs;
  }

  const isPt = input.language === 'pt-BR';
  const fmt = (n: number) => formatPreciseCurrency(n, input.language);

  const serviceRows: Array<Array<{ text: string; bold?: boolean; alignment?: string }>> = [
    [
      { text: isPt ? 'Serviço' : 'Servicio', bold: true },
      { text: isPt ? 'Atendimentos' : 'Citas', bold: true, alignment: 'right' },
      { text: isPt ? 'Faturamento' : 'Ingresos', bold: true, alignment: 'right' },
    ],
    ...input.services.slice(0, 15).map((s) => [
      { text: s.name },
      { text: String(s.count), alignment: 'right' },
      { text: fmt(s.revenue), alignment: 'right' },
    ]),
  ];

  const docDefinition = {
    pageMargins: [40, 44, 40, 44] as [number, number, number, number],
    content: [
      {
        text: `TURNO · ${isPt ? 'Relatório Financeiro de Caixa' : 'Reporte Financiero de Caja'}`,
        fontSize: 10,
        bold: true,
        color: '#B45309',
        margin: [0, 0, 0, 4],
      },
      {
        text: input.businessName,
        fontSize: 20,
        bold: true,
        color: '#0F172A',
      },
      {
        text: `${isPt ? 'Período' : 'Período'}: ${input.periodLabel}  ·  ${isPt ? 'Emitido em' : 'Emitido'}: ${new Date().toLocaleDateString(isPt ? 'pt-BR' : 'es-ES')}`,
        fontSize: 10,
        color: '#475569',
        margin: [0, 4, 0, 18],
      },
      {
        table: {
          widths: ['*', '*', '*', '*'],
          body: [
            [
              { text: isPt ? 'Receita Bruta' : 'Ingresos Brutos', bold: true, fontSize: 9, color: '#64748B' },
              { text: isPt ? 'Comissões' : 'Comisiones', bold: true, fontSize: 9, color: '#64748B' },
              { text: isPt ? 'Lucro Líquido' : 'Ganancia Neta', bold: true, fontSize: 9, color: '#059669' },
              { text: isPt ? 'Ticket Médio' : 'Ticket Promedio', bold: true, fontSize: 9, color: '#64748B' },
            ],
            [
              { text: fmt(input.totalGross), bold: true, fontSize: 13 },
              { text: fmt(input.totalTeamCommissions), bold: true, fontSize: 13 },
              { text: fmt(input.ownerNetEarnings), bold: true, fontSize: 13, color: '#059669' },
              { text: fmt(input.averageTicket), bold: true, fontSize: 13 },
            ],
          ],
        },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 14],
      },
      {
        text: isPt
          ? `Total de atendimentos concluídos: ${input.completedCount}  ·  Margem líquida: ${input.profitMarginPercent}%`
          : `Total de citas completadas: ${input.completedCount}  ·  Margen neto: ${input.profitMarginPercent}%`,
        fontSize: 10,
        color: '#334155',
        margin: [0, 0, 0, 18],
      },
      {
        text: isPt ? 'Desempenho por Serviço' : 'Desglose por Servicio',
        fontSize: 13,
        bold: true,
        color: '#0F172A',
        margin: [0, 0, 0, 8],
      },
      input.services.length > 0
        ? {
            table: {
              headerRows: 1,
              widths: ['*', 'auto', 'auto'],
              body: serviceRows,
            },
            layout: 'lightHorizontalLines',
          }
        : {
            text: isPt
              ? 'Nenhum atendimento concluído neste período.'
              : 'Sin citas completadas en este período.',
            fontSize: 10,
            italics: true,
            color: '#64748B',
          },
    ],
  };

  const slugName = input.businessName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const filename = `turno-caja-${slugName || 'negocio'}-${new Date().toISOString().slice(0, 10)}.pdf`;
  pdfMake.createPdf(docDefinition as never).download(filename);
}

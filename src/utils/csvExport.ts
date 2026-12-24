import Papa from 'papaparse';

/**
 * Exports any array of flat records to a UTF-8 BOM CSV file (opens cleanly in Excel & Google Sheets).
 */
export function downloadRecordsAsCsv(
  filename: string,
  rows: Array<Record<string, string | number | boolean | null | undefined>>
): void {
  const csv = Papa.unparse(rows, { quotes: true });
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

import type { TaskStatus } from '@/src/types/domain';

export interface ReportExportRow {
  date: string;
  checklist: string;
  task: string;
  scheduled: string;
  status: TaskStatus;
  doneBy: string;
  doneAt: string;
  minutesAfter: number | '';
  note: string;
  hasPhoto: boolean;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeSpreadsheetText(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetText(value);
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function statusLabel(status: TaskStatus, minutesAfter?: number | ''): string {
  if (status === 'on_time') return 'On time';
  if (status === 'late') {
    const mins = typeof minutesAfter === 'number' ? minutesAfter : 0;
    return `Late by ${mins} min`;
  }
  if (status === 'missed') return 'Missed';
  return 'Pending';
}

export function buildCsvReport(rows: ReportExportRow[]): string {
  const headers = [
    'Date',
    'Checklist',
    'Task',
    'Scheduled',
    'Status',
    'Done by',
    'Done at',
    'Minutes after scheduled time',
    'Note',
    'Photo',
  ];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) =>
      [
        r.date,
        r.checklist,
        r.task,
        r.scheduled,
        statusLabel(r.status, r.minutesAfter),
        r.doneBy,
        r.doneAt,
        r.minutesAfter,
        r.note,
        r.hasPhoto ? 'Yes' : '',
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  // UTF-8 BOM for Excel compatibility with Urdu, Hindi, and other scripts
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadCsv(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildExcelAoa(rows: ReportExportRow[]): Array<Array<string | number>> {
  const headers = [
    'Date',
    'Checklist',
    'Task',
    'Scheduled',
    'Status',
    'Done by',
    'Done at',
    'Minutes after scheduled time',
    'Note',
    'Photo',
  ];
  return [
    headers,
    ...rows.map((r) => [
      sanitizeSpreadsheetText(r.date),
      sanitizeSpreadsheetText(r.checklist),
      sanitizeSpreadsheetText(r.task),
      sanitizeSpreadsheetText(r.scheduled),
      sanitizeSpreadsheetText(statusLabel(r.status, r.minutesAfter)),
      sanitizeSpreadsheetText(r.doneBy),
      sanitizeSpreadsheetText(r.doneAt),
      typeof r.minutesAfter === 'number' ? r.minutesAfter : '',
      sanitizeSpreadsheetText(r.note),
      r.hasPhoto ? 'Yes' : '',
    ]),
  ];
}

export async function exportExcelReport(params: {
  fromDate: string;
  toDate: string;
  rows: ReportExportRow[];
}): Promise<void> {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet(buildExcelAoa(params.rows));
  ws['!cols'] = [
    { wch: 12 },
    { wch: 16 },
    { wch: 30 },
    { wch: 11 },
    { wch: 15 },
    { wch: 18 },
    { wch: 11 },
    { wch: 10 },
    { wch: 28 },
    { wch: 8 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  XLSX.writeFile(wb, `store-sop-${params.fromDate}-to-${params.toDate}.xlsx`);
}

export function sanitizePdfText(value: string): string {
  // Replace non-Latin1 characters (e.g., Urdu/Hindi scripts) that default PDF fonts cannot draw
  return value.replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

export async function exportPdfReport(params: {
  companyName: string;
  fromDate: string;
  toDate: string;
  rows: ReportExportRow[];
}): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const { companyName, fromDate, toDate, rows } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });

  const counts = {
    on_time: rows.filter((r) => r.status === 'on_time').length,
    late: rows.filter((r) => r.status === 'late').length,
    missed: rows.filter((r) => r.status === 'missed').length,
    pending: rows.filter((r) => r.status === 'pending').length,
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(16, 48, 58);
  doc.text(sanitizePdfText(`${companyName} — Store SOP Report`), 40, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(106, 127, 132);
  doc.text(
    `Date range: ${fromDate} to ${toDate}   |   On time: ${counts.on_time}   Late: ${counts.late}   Missed: ${counts.missed}   Pending: ${counts.pending}`,
    40,
    64
  );

  const body = rows.map((r) => [
    r.date,
    sanitizePdfText(r.checklist),
    sanitizePdfText(r.task),
    r.scheduled,
    statusLabel(r.status, r.minutesAfter),
    sanitizePdfText(r.doneBy || '—'),
    r.doneAt || '—',
    r.minutesAfter === '' ? '—' : String(r.minutesAfter),
    sanitizePdfText(r.note || ''),
    r.hasPhoto ? 'Yes' : '',
  ]);

  autoTable(doc, {
    startY: 78,
    head: [[
      'Date',
      'Checklist',
      'Task',
      'Scheduled',
      'Status',
      'Done by',
      'Done at',
      'Min late',
      'Note',
      'Photo',
    ]],
    body,
    styles: {
      fontSize: 8.5,
      cellPadding: 5,
      textColor: [16, 48, 58],
      lineColor: [228, 224, 212],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [16, 48, 58],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const row = rows[data.row.index];
        if (!row) return;
        if (row.status === 'on_time') {
          data.cell.styles.fillColor = [238, 248, 242];
          if (data.column.index === 4) {
            data.cell.styles.textColor = [47, 143, 91];
            data.cell.styles.fontStyle = 'bold';
          }
        } else if (row.status === 'late') {
          data.cell.styles.fillColor = [254, 245, 235];
          if (data.column.index === 4) {
            data.cell.styles.textColor = [217, 130, 43];
            data.cell.styles.fontStyle = 'bold';
          }
        } else if (row.status === 'missed') {
          data.cell.styles.fillColor = [253, 239, 237];
          if (data.column.index === 4) {
            data.cell.styles.textColor = [192, 57, 43];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      }
    },
    margin: { left: 40, right: 40, bottom: 44 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(106, 127, 132);
    doc.text(
      'Note: Non-Latin scripts appear as "?" in PDF. Export CSV for full multi-language text.',
      40,
      doc.internal.pageSize.getHeight() - 20
    );
  }

  doc.save(`store-sop-report-${fromDate}-to-${toDate}.pdf`);
}

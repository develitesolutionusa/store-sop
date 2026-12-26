import { Directory, File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import * as XLSX from 'xlsx';
import type { TaskStatus } from '../types/domain';

export type ExportMode = 'download' | 'share';

export type ExportResult =
  | { status: 'saved'; fileName: string; uri: string; opened?: boolean }
  | { status: 'shared'; fileName: string }
  | { status: 'cancelled' };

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
  return `"${safe.replace(/"/g, '""')}"`;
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

const HEADERS = [
  'Date',
  'Checklist',
  'Task',
  'Scheduled',
  'Status',
  'Done by',
  'Done at',
  'Minutes after scheduled time',
  'Note',
];

function rowToCells(r: ReportExportRow): Array<string | number> {
  return [
    r.date,
    r.checklist,
    r.task,
    r.scheduled,
    statusLabel(r.status, r.minutesAfter),
    r.doneBy,
    r.doneAt,
    r.minutesAfter,
    r.note,
  ];
}

export function buildCsvReport(rows: ReportExportRow[]): string {
  const lines = [
    HEADERS.map(escapeCsvCell).join(','),
    ...rows.map((r) => rowToCells(r).map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM for Excel compatibility with Urdu, Hindi, Arabic, and other scripts
  return `\uFEFF${lines.join('\r\n')}`;
}

function escapeHtml(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildHtmlReport(params: {
  companyName: string;
  fromDate: string;
  toDate: string;
  rows: ReportExportRow[];
}): string {
  const { companyName, fromDate, toDate, rows } = params;
  const counts = {
    on_time: rows.filter((r) => r.status === 'on_time').length,
    late: rows.filter((r) => r.status === 'late').length,
    missed: rows.filter((r) => r.status === 'missed').length,
    pending: rows.filter((r) => r.status === 'pending').length,
  };

  const bodyRows = rows
    .map((r) => {
      const bg =
        r.status === 'on_time'
          ? '#EEF8F2'
          : r.status === 'late'
            ? '#FEF5EB'
            : r.status === 'missed'
              ? '#FDEFED'
              : '#FFFFFF';
      const statusColor =
        r.status === 'on_time'
          ? '#2F8F5B'
          : r.status === 'late'
            ? '#D9822B'
            : r.status === 'missed'
              ? '#C0392B'
              : '#6A7F84';

      return `
        <tr style="background:${bg};">
          <td>${escapeHtml(r.date)}</td>
          <td>${escapeHtml(r.checklist)}</td>
          <td>${escapeHtml(r.task)}</td>
          <td>${escapeHtml(r.scheduled)}</td>
          <td style="color:${statusColor};font-weight:700;">${escapeHtml(statusLabel(r.status, r.minutesAfter))}</td>
          <td>${escapeHtml(r.doneBy || '—')}</td>
          <td>${escapeHtml(r.doneAt || '—')}</td>
          <td style="text-align:center;">${r.minutesAfter === '' ? '—' : escapeHtml(r.minutesAfter)}</td>
          <td>${escapeHtml(r.note || '')}</td>
        </tr>`;
    })
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: letter landscape; margin: 24px; }
    body { font-family: -apple-system, Roboto, "Noto Sans", sans-serif; color: #10303A; margin: 0; font-size: 10px; }
    .header { border-bottom: 3px solid #E8A317; padding-bottom: 8px; margin-bottom: 12px; }
    h1 { font-size: 18px; margin: 0 0 4px 0; color: #10303A; }
    .meta { color: #6A7F84; font-size: 10px; }
    .pill { display: inline-block; margin-right: 10px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; font-size: 9px; }
    th { background: #10303A; color: #FFFFFF; text-align: left; padding: 6px 5px; border: 1px solid #10303A; }
    td { padding: 5px; border: 1px solid #E4E0D4; vertical-align: top; word-break: break-word; }
    .footer { margin-top: 10px; font-size: 8px; color: #6A7F84; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(companyName)} &mdash; Store SOP Report</h1>
    <div class="meta">
      Date range: <strong>${escapeHtml(fromDate)}</strong> to <strong>${escapeHtml(toDate)}</strong>
      &nbsp;&nbsp;|&nbsp;&nbsp;
      <span class="pill" style="color:#2F8F5B;">On time: ${counts.on_time}</span>
      <span class="pill" style="color:#D9822B;">Late: ${counts.late}</span>
      <span class="pill" style="color:#C0392B;">Missed: ${counts.missed}</span>
      <span class="pill" style="color:#6A7F84;">Pending: ${counts.pending}</span>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Checklist</th>
        <th>Task</th>
        <th>Scheduled</th>
        <th>Status</th>
        <th>Done by</th>
        <th>Done at</th>
        <th>Min late</th>
        <th>Note</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div class="footer">Powered by Elite Solution USA</div>
</body>
</html>`;
}

async function ensureShareAvailable(): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('File sharing is not available on this device.');
  }
}

function isPickerCancelledError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('cancel') || msg.includes('abort') || msg.includes('dismiss');
}

function stripExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(0, dot) : filename;
}

async function openExportedFileAndroid(params: {
  filename: string;
  mimeType: string;
  uti: string;
  dialogTitle: string;
  content: string | Uint8Array;
  fallbackUri: string;
}): Promise<boolean> {
  let cacheFile: File | null = null;
  let openUri = params.fallbackUri;

  try {
    // Write a named cache copy so FileProvider exposes the exact extension (.pdf/.xlsx/.csv)
    cacheFile = new File(Paths.cache, params.filename);
    cacheFile.create({ overwrite: true });
    await cacheFile.write(params.content);
    if (cacheFile.contentUri) {
      openUri = cacheFile.contentUri;
    }
  } catch {
    // Fall back to the SAF content:// URI if writing the cache copy fails
  }

  try {
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: openUri,
      type: params.mimeType,
      flags: 1, // Intent.FLAG_GRANT_READ_URI_PERMISSION
    });
    return true;
  } catch {
    // No compatible viewer installed or intent rejected — fall back to system share/open sheet
    if (cacheFile) {
      try {
        const available = await Sharing.isAvailableAsync();
        if (available) {
          await Sharing.shareAsync(cacheFile.uri, {
            mimeType: params.mimeType,
            dialogTitle: params.dialogTitle,
            UTI: params.uti,
          });
          return true;
        }
      } catch {
        // File is already saved; don't fail export if fallback sheet cannot open
      }
    }
    return false;
  }
}

async function saveToPickedDirectoryAndroid(params: {
  filename: string;
  mimeType: string;
  uti: string;
  dialogTitle: string;
  content: string | Uint8Array;
}): Promise<ExportResult> {
  let directory: Directory | null = null;
  try {
    directory = await Directory.pickDirectoryAsync();
  } catch (err) {
    if (isPickerCancelledError(err)) {
      return { status: 'cancelled' };
    }
    throw err;
  }

  if (!directory) {
    return { status: 'cancelled' };
  }

  // Android SAF appends the extension from mimeType automatically, so pass base name to avoid .ext.ext
  const baseName = stripExtension(params.filename);
  const createdFile = directory.createFile(baseName, params.mimeType);
  await createdFile.write(params.content);

  const opened = await openExportedFileAndroid({
    filename: params.filename,
    mimeType: params.mimeType,
    uti: params.uti,
    dialogTitle: params.dialogTitle,
    content: params.content,
    fallbackUri: createdFile.uri,
  });

  return {
    status: 'saved',
    fileName: createdFile.name || params.filename,
    uri: createdFile.uri,
    opened,
  };
}

export async function shareCsvReport(params: {
  fromDate: string;
  toDate: string;
  rows: ReportExportRow[];
  mode?: ExportMode;
}): Promise<ExportResult> {
  const mode = params.mode ?? 'download';
  const filename = `store-sop-${params.fromDate}-to-${params.toDate}.csv`;
  const csv = buildCsvReport(params.rows);

  if (mode === 'download' && Platform.OS === 'android') {
    return saveToPickedDirectoryAndroid({
      filename,
      mimeType: 'text/csv',
      uti: 'public.comma-separated-values-text',
      dialogTitle: 'Open CSV Report',
      content: csv,
    });
  }

  await ensureShareAvailable();
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(csv);

  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    dialogTitle: 'Export CSV Report',
    UTI: 'public.comma-separated-values-text',
  });
  return { status: 'shared', fileName: filename };
}

export async function shareExcelReport(params: {
  fromDate: string;
  toDate: string;
  rows: ReportExportRow[];
  mode?: ExportMode;
}): Promise<ExportResult> {
  const mode = params.mode ?? 'download';
  const filename = `store-sop-${params.fromDate}-to-${params.toDate}.xlsx`;

  const aoa = [
    HEADERS,
    ...params.rows.map((r) =>
      rowToCells(r).map((cell) => (typeof cell === 'number' ? cell : sanitizeSpreadsheetText(cell)))
    ),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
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
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  const arrayOut = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | number[];
  const bytes = new Uint8Array(arrayOut);

  if (mode === 'download' && Platform.OS === 'android') {
    return saveToPickedDirectoryAndroid({
      filename,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      uti: 'org.openxmlformats.spreadsheetml.sheet',
      dialogTitle: 'Open Excel Report',
      content: bytes,
    });
  }

  await ensureShareAvailable();
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(bytes);

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    dialogTitle: 'Export Excel Report',
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
  });
  return { status: 'shared', fileName: filename };
}

export async function sharePdfReport(params: {
  companyName: string;
  fromDate: string;
  toDate: string;
  rows: ReportExportRow[];
  mode?: ExportMode;
}): Promise<ExportResult> {
  const mode = params.mode ?? 'download';
  const filename = `store-sop-${params.fromDate}-to-${params.toDate}.pdf`;
  const html = buildHtmlReport(params);
  const { uri } = await Print.printToFileAsync({ html });

  if (mode === 'download' && Platform.OS === 'android') {
    const tempFile = new File(uri);
    const pdfBytes = await tempFile.bytes();
    return saveToPickedDirectoryAndroid({
      filename,
      mimeType: 'application/pdf',
      uti: 'com.adobe.pdf',
      dialogTitle: 'Open PDF Report',
      content: pdfBytes,
    });
  }

  await ensureShareAvailable();
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: 'Export PDF Report',
    UTI: 'com.adobe.pdf',
  });
  return { status: 'shared', fileName: filename };
}

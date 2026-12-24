import { describe, expect, it } from 'vitest';
import { buildCsvReport, buildExcelAoa, escapeCsvCell, sanitizePdfText } from './export';

describe('escapeCsvCell', () => {
  it('quotes cells and escapes internal double quotes', () => {
    expect(escapeCsvCell('Check "hot" line')).toBe('"Check ""hot"" line"');
    expect(escapeCsvCell(null)).toBe('""');
    expect(escapeCsvCell(12)).toBe('"12"');
  });

  it('protects against spreadsheet formula injection prefixes', () => {
    expect(escapeCsvCell('=CMD()')).toBe('"\'=CMD()"');
    expect(escapeCsvCell('+1234')).toBe('"\'+1234"');
    expect(escapeCsvCell('-SUM(A1:A2)')).toBe('"\'-SUM(A1:A2)"');
    expect(escapeCsvCell('@evil')).toBe('"\'@evil"');
    expect(escapeCsvCell('\tcell')).toBe('"\'\tcell"');
    expect(escapeCsvCell('\rcell')).toBe('"\'\rcell"');
  });
});

describe('buildCsvReport', () => {
  it('prepends UTF-8 BOM and preserves Unicode (Urdu/Hindi) text', () => {
    const csv = buildCsvReport([
      {
        date: '2026-12-17',
        checklist: 'Opening',
        task: 'صفائی چیک کریں',
        scheduled: '10:30 AM',
        status: 'on_time',
        doneBy: 'Ali Khan',
        doneAt: '10:32 AM',
        minutesAfter: 2,
        note: 'सब ठीक है',
        hasPhoto: true,
      },
    ]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"صفائی چیک کریں"');
    expect(csv).toContain('"सब ठीक है"');
    expect(csv).toContain('"Yes"');
  });

  it('sanitizes unsupported Unicode for PDF fallback', () => {
    expect(sanitizePdfText('Check صفائی')).toBe('Check ?????');
  });
});

describe('buildExcelAoa', () => {
  it('returns headers, neutralizes formulas, and preserves numeric minutes', () => {
    const aoa = buildExcelAoa([
      {
        date: '2026-12-17',
        checklist: 'Opening',
        task: '=CMD()',
        scheduled: '10:30 AM',
        status: 'late',
        doneBy: 'Ali Khan',
        doneAt: '10:50 AM',
        minutesAfter: 20,
        note: 'صفائی',
        hasPhoto: true,
      },
    ]);
    expect(aoa).toHaveLength(2);
    expect(aoa[0][0]).toBe('Date');
    expect(aoa[1][2]).toBe("'=CMD()");
    expect(aoa[1][4]).toBe('Late by 20 min');
    expect(aoa[1][7]).toBe(20);
    expect(aoa[1][8]).toBe('صفائی');
    expect(aoa[1][9]).toBe('Yes');
  });
});

'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Columns3,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Loader2,
  PenTool,
  Settings2,
  Table2,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable, { type CellHookData, type RowInput, type Styles } from 'jspdf-autotable';
import { site } from '@/lib/site';

export interface ExportColumn {
  header: string;
  key: string;
  align?: 'left' | 'right' | 'center';
  /** Opsional: override deteksi otomatis tipe data kolom. */
  format?: 'text' | 'currency' | 'number' | 'percent' | 'date';
  /** Opsional: override agregasi baris total & ringkasan. */
  summarize?: 'sum' | 'avg' | 'none';
}

interface Props {
  title: string;
  subtitle?: string;
  fileName: string;
  columns: ExportColumn[];
  rows: Record<string, string | number>[];
  summaryLines?: { label: string; value: string }[];
  disabled?: boolean;
}

type ExportFormat = 'pdf' | 'xlsx';
type ModalView = 'settings' | 'preview';
type PaperSize = 'a4' | 'f4' | 'letter';
type OrientationMode = 'auto' | 'portrait' | 'landscape';
type DensityMode = 'comfortable' | 'compact';
type ColumnKind = 'text' | 'currency' | 'number' | 'percent' | 'date';
type SummarizeMode = 'sum' | 'avg' | 'none';
type RgbColor = [number, number, number];
type CellValue = string | number | null | undefined;

interface AnalyzedColumn {
  col: ExportColumn;
  kind: ColumnKind;
  align: 'left' | 'center' | 'right';
  summarize: SummarizeMode;
  isStatus: boolean;
  decimals: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
  numericCount: number;
}

interface PdfExportConfig {
  paperSize: PaperSize;
  orientation: OrientationMode;
  density: DensityMode;
  includeSummary: boolean;
  includeTotals: boolean;
  includeSignature: boolean;
}

interface ExcelExportConfig {
  includeSummarySheet: boolean;
  includeTotals: boolean;
  includePivotSheet: boolean;
}

interface JsPdfWithAutoTable extends jsPDF {
  lastAutoTable?: { finalY: number };
}

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const SPRING_PILL = { type: 'spring' as const, stiffness: 460, damping: 36 };

// Palet warna PDF (Obsidian Slate & Gold Reefite)
const PDF_COLORS = {
  ink: [20, 26, 33] as RgbColor,
  slate800: [30, 41, 59] as RgbColor,
  slate600: [71, 85, 105] as RgbColor,
  slate500: [100, 116, 139] as RgbColor,
  slate400: [148, 163, 184] as RgbColor,
  border: [226, 232, 240] as RgbColor,
  surfaceAlt: [247, 248, 250] as RgbColor,
  surfaceFoot: [241, 245, 249] as RgbColor,
  gold: [245, 194, 66] as RgbColor,
  goldText: [184, 137, 13] as RgbColor,
  white: [255, 255, 255] as RgbColor,
  okText: [4, 120, 87] as RgbColor,
  okBg: [236, 253, 245] as RgbColor,
  warnText: [180, 83, 9] as RgbColor,
  warnBg: [255, 251, 235] as RgbColor,
  badText: [190, 18, 60] as RgbColor,
  badBg: [255, 241, 242] as RgbColor,
};

const EXCEL_FMT_CURRENCY = '"Rp "#,##0;-"Rp "#,##0;"Rp "0';
const EXCEL_FMT_CURRENCY_DEC = '"Rp "#,##0.00;-"Rp "#,##0.00;"Rp "0.00';
const EXCEL_FMT_INT = '#,##0;-#,##0;0';
const EXCEL_FMT_DEC = '#,##0.00;-#,##0.00;0.00';
const EXCEL_FMT_PERCENT = '0.0%';

const ID_KEYWORD_RE =
  /\b(id|no|nomor|kode|code|sku|telp|telepon|hp|wa|whatsapp|phone|rekening|nik|npwp|zip|pos|invoice|resi|ref|order|pesanan|faktur|nota|barcode|tanggal|tgl|date|waktu|jam|periode|tahun|year|bulan)\b/;
const CURRENCY_KEYWORD_RE =
  /\b(harga|total|subtotal|ongkir|omzet|omset|nominal|biaya|bayar|diskon|laba|untung|rugi|modal|uang|saldo|pendapatan|pengeluaran|tagihan|kembalian|cash|tunai|dp|price|amount|revenue|cost|profit|fee|discount)\b/;
const UNIT_PRICE_RE = /\b(harga\s*satuan|harga\/|tarif|rate|per\s*km|per\s*unit|diskon\s*%)\b/;
const QTY_KEYWORD_RE =
  /\b(qty|kuantitas|jumlah|stok|stock|terjual|masuk|keluar|unit|berat|jarak|km|item|selisih|awal|akhir|fisik|sistem|sold|count|banyak)\b/;
const PERCENT_KEYWORD_RE = /(%|persen|margin|rasio|growth)/;
const STATUS_KEYWORD_RE = /\b(status|kondisi|verifikasi|state)\b/;
const GROUP_EXCLUDE_RE =
  /\b(id|no|nomor|kode|code|sku|nama|name|pelanggan|customer|alamat|address|catatan|note|deskripsi|description|telp|telepon|hp|wa|email|invoice|resi|order|tanggal|tgl|date|waktu|jam|link|url|foto|gambar)\b/;
const GROUP_PREFER_RE = /\b(kategori|category|status|metode|jenis|tipe|channel|kurir|sumber|kasir|supplier|brand|merek|grup)\b/;

const CURRENCY_VALUE_RE = /^[-+(]?\s*(?:rp\.?|idr)\s*[-+]?\s*[\d.,]+\s*\)?$/i;
const PERCENT_VALUE_RE = /^[-+]?\d+(?:[.,]\d+)?\s*%$/;
const NUMERIC_VALUE_RE = /^[-+]?(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d+)?$/;

function formatIdNumber(val: number, decimals = 0): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

function formatIdCurrency(val: number): string {
  const abs = Math.abs(val);
  const hasDecimals = Math.abs(abs - Math.round(abs)) > 0.001;
  const body = formatIdNumber(abs, hasDecimals ? 2 : 0);
  return val < 0 ? `-Rp ${body}` : `Rp ${body}`;
}

function formatIdPercent(ratio: number): string {
  return `${formatIdNumber(ratio * 100, 1)}%`;
}

function formatTimestamp(date: Date): string {
  return `${date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })}, ${date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  })} WIB`;
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\s+/g, '_');
  return cleaned || 'laporan_reefite';
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/*?:[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'Data').slice(0, 31);
}

function sanitizePdfText(value: string): string {
  return value
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '·')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/×/g, 'x')
    .replace(/→/g, '->')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .trim();
}

function generateDocCode(fileName: string, date: Date): string {
  const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(
    date.getDate(),
  ).padStart(2, '0')}`;
  let hash = 2166136261;
  for (let i = 0; i < fileName.length; i++) {
    hash ^= fileName.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = ((hash >>> 0) % 0xffff).toString(16).toUpperCase().padStart(4, '0');
  return `RF-${ymd}-${suffix}`;
}

function parseLocaleNumber(raw: string): number | null {
  let str = raw.replace(/\u00A0/g, '').trim();
  if (!str) return null;

  let negative = false;
  if (str.startsWith('(') && str.endsWith(')')) {
    negative = true;
    str = str.slice(1, -1).trim();
  }

  str = str.replace(/^(?:rp\.?|idr)\s*/i, '').replace(/\s*%$/, '').trim();
  if (str.startsWith('-')) {
    negative = true;
    str = str.slice(1).trim();
  } else if (str.startsWith('+')) {
    str = str.slice(1).trim();
  }

  str = str.replace(/^(?:rp\.?|idr)\s*/i, '').replace(/\s+/g, '');
  if (!str) return null;

  const hasDot = str.includes('.');
  const hasComma = str.includes(',');

  if (hasDot && hasComma) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasDot) {
    if (/^\d{1,3}(\.\d{3})+$/.test(str)) {
      str = str.replace(/\./g, '');
    }
  } else if (hasComma) {
    if (/^\d{1,3}(,\d{3})+$/.test(str)) {
      str = str.replace(/,/g, '');
    } else {
      str = str.replace(',', '.');
    }
  }

  const parsed = Number(str);
  if (!Number.isFinite(parsed)) return null;
  return negative ? -parsed : parsed;
}

function parseCellNumeric(raw: CellValue, kind: ColumnKind): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (kind === 'text' || kind === 'date') return null;

  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }

  const str = String(raw).trim();
  if (!str || str === '-') return null;
  if (kind === 'number' && /^0\d+/.test(str)) return null;
  return parseLocaleNumber(str);
}

function detectStatusTone(text: string): 'ok' | 'warn' | 'bad' | null {
  const s = text.toLowerCase().trim();
  if (!s) return null;
  if (/\b(selesai|lunas|berhasil|sukses|aktif|diterima|terkirim|paid|done|aman|tersedia|sesuai|completed)\b/.test(s)) {
    return 'ok';
  }
  if (/\b(menunggu|pending|proses|diproses|dikirim|verifikasi|menipis|kurang|sebagian|unpaid|belum)\b/.test(s)) {
    return 'warn';
  }
  if (
    /\b(batal|dibatalkan|gagal|ditolak|habis|nonaktif|tidak aktif|kosong|kadaluarsa|expired|failed|cancelled|minus|rusak)\b/.test(
      s,
    )
  ) {
    return 'bad';
  }
  return null;
}

function analyzeColumns(columns: ExportColumn[], rows: Record<string, string | number>[]): AnalyzedColumn[] {
  const sampleRows = rows.slice(0, 60);

  return columns.map((col) => {
    const label = `${col.header} ${col.key}`.toLowerCase();
    const isIdCol = ID_KEYWORD_RE.test(label);
    const isCurrencyCol = CURRENCY_KEYWORD_RE.test(label);
    const isUnitPriceCol = UNIT_PRICE_RE.test(label);
    const isQtyCol = QTY_KEYWORD_RE.test(label);
    const isPercentCol = PERCENT_KEYWORD_RE.test(label);
    const isStatus = STATUS_KEYWORD_RE.test(label);

    const nonEmpty = sampleRows
      .map((r) => r[col.key])
      .filter((v): v is string | number => v !== null && v !== undefined && String(v).trim() !== '' && String(v).trim() !== '-');

    let kind: ColumnKind = col.format ?? 'text';

    if (!col.format) {
      if (nonEmpty.length > 0) {
        let currencyHits = 0;
        let percentHits = 0;
        let numericHits = 0;

        for (const v of nonEmpty) {
          if (typeof v === 'number' && Number.isFinite(v)) {
            numericHits++;
            continue;
          }
          const s = String(v).trim();
          if (CURRENCY_VALUE_RE.test(s)) {
            currencyHits++;
            numericHits++;
          } else if (PERCENT_VALUE_RE.test(s)) {
            percentHits++;
            numericHits++;
          } else if (!/^0\d+/.test(s) && NUMERIC_VALUE_RE.test(s)) {
            numericHits++;
          }
        }

        const total = nonEmpty.length;
        if (currencyHits / total >= 0.7 || (isCurrencyCol && !isIdCol && numericHits / total >= 0.8)) {
          kind = 'currency';
        } else if (percentHits / total >= 0.7 || (isPercentCol && !isIdCol && numericHits / total >= 0.8)) {
          kind = 'percent';
        } else if (isIdCol) {
          kind = 'text';
        } else if (numericHits / total >= 0.8) {
          kind = 'number';
        } else {
          kind = 'text';
        }
      } else if (isCurrencyCol && !isIdCol) {
        kind = 'currency';
      } else if (isPercentCol && !isIdCol) {
        kind = 'percent';
      }
    }

    const numericValues: number[] = [];
    let hasDecimals = false;

    if (kind === 'currency' || kind === 'number' || kind === 'percent') {
      for (const r of rows) {
        const parsed = parseCellNumeric(r[col.key], kind);
        if (parsed !== null) {
          numericValues.push(parsed);
          if (Math.abs(parsed - Math.round(parsed)) > 0.0001) {
            hasDecimals = true;
          }
        }
      }
    }

    // Jika kolom persen berupa angka > 1 (mis. 15 untuk 15%), normalisasi ke rasio desimal (0.15)
    const percentNeedsScale =
      kind === 'percent' && numericValues.some((n) => Math.abs(n) > 1.0001);
    const normalizedValues = percentNeedsScale ? numericValues.map((n) => n / 100) : numericValues;

    const sum = normalizedValues.reduce((acc, n) => acc + n, 0);
    const numericCount = normalizedValues.length;
    const avg = numericCount > 0 ? sum / numericCount : 0;
    const min = numericCount > 0 ? Math.min(...normalizedValues) : 0;
    const max = numericCount > 0 ? Math.max(...normalizedValues) : 0;

    let summarize: SummarizeMode = col.summarize ?? 'none';
    if (!col.summarize) {
      if (kind === 'currency') {
        summarize = isUnitPriceCol ? 'avg' : 'sum';
      } else if (kind === 'percent') {
        summarize = 'avg';
      } else if (kind === 'number') {
        summarize = isQtyCol ? 'sum' : 'none';
      }
    }

    const align: 'left' | 'center' | 'right' =
      col.align ??
      (kind === 'currency' || kind === 'number' || kind === 'percent'
        ? 'right'
        : isStatus || kind === 'date'
          ? 'center'
          : 'left');

    return {
      col,
      kind,
      align,
      summarize,
      isStatus: kind === 'text' && isStatus,
      decimals: kind === 'currency' ? (hasDecimals ? 2 : 0) : hasDecimals ? 2 : 0,
      sum,
      avg,
      min,
      max,
      numericCount,
    };
  });
}

function getNormalizedNumericValue(raw: CellValue, meta: AnalyzedColumn): number | null {
  const num = parseCellNumeric(raw, meta.kind);
  if (num === null) return null;
  if (meta.kind === 'percent' && Math.abs(meta.max) <= 1.0001 && Math.abs(num) > 1.0001) {
    return num / 100;
  }
  return num;
}

function formatDisplayCell(raw: CellValue, meta: AnalyzedColumn): string {
  if (raw === null || raw === undefined || String(raw).trim() === '') return '-';
  if (meta.kind === 'currency') {
    const num = getNormalizedNumericValue(raw, meta);
    return num !== null ? formatIdCurrency(num) : String(raw).trim();
  }
  if (meta.kind === 'percent') {
    const num = getNormalizedNumericValue(raw, meta);
    return num !== null ? formatIdPercent(num) : String(raw).trim();
  }
  if (meta.kind === 'number') {
    const num = getNormalizedNumericValue(raw, meta);
    return num !== null ? formatIdNumber(num, meta.decimals) : String(raw).trim();
  }
  return String(raw).trim();
}

function formatAggregateMetric(value: number, meta: AnalyzedColumn): string {
  if (meta.kind === 'currency') return formatIdCurrency(value);
  if (meta.kind === 'percent') return formatIdPercent(value);
  return formatIdNumber(value, meta.decimals);
}

function detectPivotColumn(
  analyzed: AnalyzedColumn[],
  rows: Record<string, string | number>[],
): { index: number; meta: AnalyzedColumn; groups: string[] } | null {
  if (rows.length < 3) return null;

  let best: { score: number; index: number; meta: AnalyzedColumn; groups: string[] } | null = null;

  analyzed.forEach((meta, index) => {
    if (meta.kind !== 'text') return;
    const label = `${meta.col.header} ${meta.col.key}`.toLowerCase();
    if (GROUP_EXCLUDE_RE.test(label)) return;

    const uniqueMap = new Map<string, number>();
    for (const r of rows) {
      const val = String(r[meta.col.key] ?? '').trim();
      if (!val || val === '-') continue;
      uniqueMap.set(val, (uniqueMap.get(val) ?? 0) + 1);
    }

    const uniqueCount = uniqueMap.size;
    if (uniqueCount < 2 || uniqueCount > 25 || uniqueCount >= rows.length) return;

    const preferred = GROUP_PREFER_RE.test(label) ? 100 : 0;
    const score = preferred + (30 - uniqueCount);

    if (!best || score > best.score) {
      best = {
        score,
        index,
        meta,
        groups: Array.from(uniqueMap.entries())
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id'))
          .map(([k]) => k),
      };
    }
  });

  if (!best) return null;
  const chosen: { index: number; meta: AnalyzedColumn; groups: string[] } = best;
  return { index: chosen.index, meta: chosen.meta, groups: chosen.groups };
}

function getExcelFormat(meta: AnalyzedColumn): string {
  if (meta.kind === 'currency') return meta.decimals > 0 ? EXCEL_FMT_CURRENCY_DEC : EXCEL_FMT_CURRENCY;
  if (meta.kind === 'percent') return EXCEL_FMT_PERCENT;
  return meta.decimals > 0 ? EXCEL_FMT_DEC : EXCEL_FMT_INT;
}

function setWsCell(ws: XLSX.WorkSheet, r: number, c: number, cell: XLSX.CellObject) {
  ws[XLSX.utils.encode_cell({ r, c })] = cell;
}

function trackColWidth(widths: number[], c: number, len: number, minW = 10, maxW = 48) {
  const clamped = Math.max(minW, Math.min(maxW, Math.ceil(len)));
  widths[c] = Math.max(widths[c] ?? minW, clamped);
}

function buildExcelWorkbook(params: {
  title: string;
  subtitle?: string;
  fileName: string;
  docCode: string;
  printedAt: Date;
  analyzed: AnalyzedColumn[];
  rows: Record<string, string | number>[];
  summaryLines?: { label: string; value: string }[];
  config: ExcelExportConfig;
  pivotTarget: { index: number; meta: AnalyzedColumn; groups: string[] } | null;
}): XLSX.WorkBook {
  const { title, subtitle, fileName, docCode, printedAt, analyzed, rows, summaryLines, config, pivotTarget } = params;
  const wb = XLSX.utils.book_new();
  const brandName = site.namaWarung;

  wb.Props = {
    Title: title,
    Subject: subtitle ?? `Laporan ${brandName}`,
    Author: brandName,
    Company: brandName,
    CreatedDate: printedAt,
  };

  const detailSheetName = 'Detail Data';
  const totalCols = analyzed.length + 1; // + kolom No
  const lastColIdx = totalCols - 1;
  const headerRowIdx = 4; // Baris 5 di Excel
  const firstDataRowIdx = 5; // Baris 6 di Excel
  const firstDataRow1 = firstDataRowIdx + 1;
  const lastDataRow1 = firstDataRowIdx + rows.length;

  // ===================== SHEET: DETAIL DATA =====================
  const wsDetail: XLSX.WorkSheet = {};
  const detailMerges: XLSX.Range[] = [];
  const detailWidths: number[] = [];
  const detailRowHeights: XLSX.RowInfo[] = [];

  setWsCell(wsDetail, 0, 0, { t: 's', v: brandName.toUpperCase() });
  detailMerges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } });
  detailRowHeights[0] = { hpt: 26 };

  setWsCell(wsDetail, 1, 0, { t: 's', v: title });
  detailMerges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } });
  detailRowHeights[1] = { hpt: 21 };

  const metaLine = [
    subtitle ? subtitle : null,
    `No. Dokumen: ${docCode}`,
    `Dicetak: ${formatTimestamp(printedAt)}`,
    `Total Data: ${rows.length} baris`,
  ]
    .filter(Boolean)
    .join('  |  ');
  setWsCell(wsDetail, 2, 0, { t: 's', v: metaLine });
  detailMerges.push({ s: { r: 2, c: 0 }, e: { r: 2, c: lastColIdx } });
  detailRowHeights[2] = { hpt: 18 };
  detailRowHeights[3] = { hpt: 10 };

  // Header Tabel
  setWsCell(wsDetail, headerRowIdx, 0, { t: 's', v: 'No' });
  trackColWidth(detailWidths, 0, 6, 6, 8);
  analyzed.forEach((meta, idx) => {
    const colIdx = idx + 1;
    setWsCell(wsDetail, headerRowIdx, colIdx, { t: 's', v: meta.col.header });
    trackColWidth(detailWidths, colIdx, meta.col.header.length + 6, 12, 46);
  });
  detailRowHeights[headerRowIdx] = { hpt: 26 };

  // Baris Data
  rows.forEach((row, rIdx) => {
    const targetRow = firstDataRowIdx + rIdx;
    setWsCell(wsDetail, targetRow, 0, { t: 'n', v: rIdx + 1, z: '0' });

    let maxLines = 1;
    analyzed.forEach((meta, idx) => {
      const colIdx = idx + 1;
      const raw = row[meta.col.key];

      if (raw === null || raw === undefined || String(raw).trim() === '') {
        setWsCell(wsDetail, targetRow, colIdx, { t: 's', v: '' });
        return;
      }

      if (meta.kind === 'currency' || meta.kind === 'number' || meta.kind === 'percent') {
        const num = getNormalizedNumericValue(raw, meta);
        if (num !== null) {
          const z = getExcelFormat(meta);
          setWsCell(wsDetail, targetRow, colIdx, { t: 'n', v: num, z });
          const displayLen = formatDisplayCell(num, meta).length + 3;
          trackColWidth(detailWidths, colIdx, displayLen, 13, 28);
          return;
        }
      }

      const textVal = String(raw).trim();
      setWsCell(wsDetail, targetRow, colIdx, { t: 's', v: textVal });
      const lines = textVal.split('\n');
      maxLines = Math.max(maxLines, lines.length);
      const longestLine = Math.max(...lines.map((l) => l.length));
      if (longestLine > 44) {
        maxLines = Math.max(maxLines, Math.ceil(longestLine / 44));
      }
      trackColWidth(detailWidths, colIdx, longestLine + 4, 12, 48);
    });

    detailRowHeights[targetRow] = { hpt: Math.min(84, Math.max(19, maxLines * 16)) };
  });

  // Baris Total / Ringkasan (SUBTOTAL agar sinkron dengan AutoFilter)
  let detailMaxRow = firstDataRowIdx + Math.max(0, rows.length - 1);
  const hasAnyAggregate = analyzed.some((m) => m.summarize !== 'none' && m.numericCount > 0);
  if (config.includeTotals && hasAnyAggregate && rows.length > 0) {
    const totalRowIdx = firstDataRowIdx + rows.length;
    detailMaxRow = totalRowIdx;
    const hasAvgOnly =
      analyzed.some((m) => m.summarize === 'avg' && m.numericCount > 0) &&
      !analyzed.some((m) => m.summarize === 'sum' && m.numericCount > 0);

    setWsCell(wsDetail, totalRowIdx, 0, {
      t: 'n',
      f: `SUBTOTAL(3,A${firstDataRow1}:A${lastDataRow1})`,
      v: rows.length,
      z: '0',
    });

    let labelPlaced = false;
    analyzed.forEach((meta, idx) => {
      const colIdx = idx + 1;
      const letter = XLSX.utils.encode_col(colIdx);
      const range = `${letter}${firstDataRow1}:${letter}${lastDataRow1}`;

      if (meta.summarize === 'sum' && meta.numericCount > 0) {
        const z = getExcelFormat(meta);
        setWsCell(wsDetail, totalRowIdx, colIdx, {
          t: 'n',
          f: `SUBTOTAL(9,${range})`,
          v: meta.sum,
          z,
        });
        trackColWidth(detailWidths, colIdx, formatAggregateMetric(meta.sum, meta).length + 4, 14, 30);
      } else if (meta.summarize === 'avg' && meta.numericCount > 0) {
        const z = getExcelFormat(meta);
        setWsCell(wsDetail, totalRowIdx, colIdx, {
          t: 'n',
          f: `SUBTOTAL(1,${range})`,
          v: meta.avg,
          z,
        });
        trackColWidth(detailWidths, colIdx, formatAggregateMetric(meta.avg, meta).length + 4, 14, 30);
      } else if (!labelPlaced) {
        setWsCell(wsDetail, totalRowIdx, colIdx, {
          t: 's',
          v: hasAvgOnly ? 'RATA-RATA (TERFILTER)' : 'TOTAL / RATA-RATA (TERFILTER)',
        });
        trackColWidth(detailWidths, colIdx, 28, 16, 48);
        labelPlaced = true;
      } else {
        setWsCell(wsDetail, totalRowIdx, colIdx, { t: 's', v: '' });
      }
    });

    detailRowHeights[totalRowIdx] = { hpt: 24 };
  }

  wsDetail['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: detailMaxRow, c: lastColIdx },
  });
  wsDetail['!merges'] = detailMerges;
  wsDetail['!cols'] = detailWidths.map((wch) => ({ wch }));
  wsDetail['!rows'] = detailRowHeights;
  wsDetail['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: headerRowIdx, c: 0 },
      e: { r: firstDataRowIdx + Math.max(0, rows.length - 1), c: lastColIdx },
    }),
  };
  wsDetail['!margins'] = { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.25, footer: 0.25 };

  // ===================== SHEET: RINGKASAN =====================
  if (config.includeSummarySheet) {
    const wsSummary: XLSX.WorkSheet = {};
    const sumMerges: XLSX.Range[] = [];
    const sumWidths: number[] = [30, 24, 18, 18, 18];
    const sumHeights: XLSX.RowInfo[] = [];

    let r = 0;
    setWsCell(wsSummary, r, 0, { t: 's', v: `${brandName.toUpperCase()} — RINGKASAN EKSEKUTIF` });
    sumMerges.push({ s: { r, c: 0 }, e: { r, c: 4 } });
    sumHeights[r] = { hpt: 28 };
    r++;

    setWsCell(wsSummary, r, 0, { t: 's', v: title });
    sumMerges.push({ s: { r, c: 0 }, e: { r, c: 4 } });
    sumHeights[r] = { hpt: 22 };
    r += 2;

    const infoEntries: [string, string | number][] = [
      ['Nama Toko', brandName],
      ['Judul Laporan', title],
      ['Subjudul / Periode', subtitle ?? '-'],
      ['No. Dokumen', docCode],
      ['Waktu Cetak', formatTimestamp(printedAt)],
      ['Nama Berkas Sumber', fileName],
      ['Total Baris Data', rows.length],
      ['Jumlah Kolom', analyzed.length],
    ];

    setWsCell(wsSummary, r, 0, { t: 's', v: 'INFORMASI DOKUMEN' });
    setWsCell(wsSummary, r, 1, { t: 's', v: 'KETERANGAN' });
    sumMerges.push({ s: { r, c: 1 }, e: { r, c: 4 } });
    sumHeights[r] = { hpt: 22 };
    r++;

    infoEntries.forEach(([k, v]) => {
      setWsCell(wsSummary, r, 0, { t: 's', v: k });
      if (typeof v === 'number') {
        setWsCell(wsSummary, r, 1, { t: 'n', v, z: EXCEL_FMT_INT });
      } else {
        setWsCell(wsSummary, r, 1, { t: 's', v });
      }
      sumMerges.push({ s: { r, c: 1 }, e: { r, c: 4 } });
      sumHeights[r] = { hpt: 19 };
      r++;
    });

    if (summaryLines && summaryLines.length > 0) {
      r++;
      setWsCell(wsSummary, r, 0, { t: 's', v: 'RINGKASAN LAPORAN' });
      setWsCell(wsSummary, r, 1, { t: 's', v: 'NILAI' });
      sumMerges.push({ s: { r, c: 1 }, e: { r, c: 4 } });
      sumHeights[r] = { hpt: 22 };
      r++;

      summaryLines.forEach((line) => {
        setWsCell(wsSummary, r, 0, { t: 's', v: line.label });
        setWsCell(wsSummary, r, 1, { t: 's', v: line.value });
        sumMerges.push({ s: { r, c: 1 }, e: { r, c: 4 } });
        trackColWidth(sumWidths, 0, line.label.length + 4, 24, 40);
        trackColWidth(sumWidths, 1, line.value.length + 4, 22, 42);
        sumHeights[r] = { hpt: 19 };
        r++;
      });
    }

    const numericCols = analyzed
      .map((meta, idx) => ({ meta, colIdx: idx + 1 }))
      .filter(({ meta }) => (meta.kind === 'currency' || meta.kind === 'number' || meta.kind === 'percent') && meta.numericCount > 0);

    if (numericCols.length > 0) {
      r++;
      const headers = ['Indikator Numerik', 'Total (SUM)', 'Rata-rata', 'Tertinggi', 'Terendah'];
      headers.forEach((h, c) => setWsCell(wsSummary, r, c, { t: 's', v: h }));
      sumHeights[r] = { hpt: 24 };
      r++;

      numericCols.forEach(({ meta, colIdx }) => {
        const letter = XLSX.utils.encode_col(colIdx);
        const refRange = `'${detailSheetName}'!${letter}${firstDataRow1}:${letter}${lastDataRow1}`;
        const z = getExcelFormat(meta);

        setWsCell(wsSummary, r, 0, { t: 's', v: meta.col.header });
        if (meta.summarize === 'sum') {
          setWsCell(wsSummary, r, 1, { t: 'n', f: `SUM(${refRange})`, v: meta.sum, z });
        } else {
          setWsCell(wsSummary, r, 1, { t: 's', v: '-' });
        }
        setWsCell(wsSummary, r, 2, { t: 'n', f: `AVERAGE(${refRange})`, v: meta.avg, z });
        setWsCell(wsSummary, r, 3, { t: 'n', f: `MAX(${refRange})`, v: meta.max, z });
        setWsCell(wsSummary, r, 4, { t: 'n', f: `MIN(${refRange})`, v: meta.min, z });

        trackColWidth(sumWidths, 0, meta.col.header.length + 4, 24, 38);
        trackColWidth(sumWidths, 1, formatAggregateMetric(meta.sum, meta).length + 4, 18, 28);
        trackColWidth(sumWidths, 2, formatAggregateMetric(meta.avg, meta).length + 4, 18, 26);
        trackColWidth(sumWidths, 3, formatAggregateMetric(meta.max, meta).length + 4, 18, 26);
        trackColWidth(sumWidths, 4, formatAggregateMetric(meta.min, meta).length + 4, 18, 26);

        sumHeights[r] = { hpt: 20 };
        r++;
      });
    }

    r++;
    setWsCell(wsSummary, r, 0, {
      t: 's',
      v: `Catatan: Nilai pada tabel di atas menggunakan rumus otomatis yang terhubung langsung ke sheet "${detailSheetName}".`,
    });
    sumMerges.push({ s: { r, c: 0 }, e: { r, c: 4 } });
    sumHeights[r] = { hpt: 18 };

    wsSummary['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r, c: 4 } });
    wsSummary['!merges'] = sumMerges;
    wsSummary['!cols'] = sumWidths.map((wch) => ({ wch }));
    wsSummary['!rows'] = sumHeights;
    wsSummary['!margins'] = { left: 0.45, right: 0.45, top: 0.5, bottom: 0.5, header: 0.25, footer: 0.25 };

    XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');
  }

  XLSX.utils.book_append_sheet(wb, wsDetail, sanitizeSheetName(detailSheetName));

  // ===================== SHEET: REKAP KATEGORI =====================
  if (config.includePivotSheet && pivotTarget) {
    const wsPivot: XLSX.WorkSheet = {};
    const pivMerges: XLSX.Range[] = [];
    const pivWidths: number[] = [];
    const pivHeights: XLSX.RowInfo[] = [];

    const valueCols = analyzed
      .map((meta, idx) => ({ meta, colIdx: idx + 1 }))
      .filter(({ meta }) => meta.summarize === 'sum' && meta.numericCount > 0)
      .slice(0, 3);

    const pivTotalCols = 4 + valueCols.length;
    const pivLastCol = pivTotalCols - 1;
    const groupLetter = XLSX.utils.encode_col(pivotTarget.index + 1);
    const groupRange = `'${detailSheetName}'!$${groupLetter}$${firstDataRow1}:$${groupLetter}$${lastDataRow1}`;

    setWsCell(wsPivot, 0, 0, { t: 's', v: `REKAPITULASI PER ${pivotTarget.meta.col.header.toUpperCase()}` });
    pivMerges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: pivLastCol } });
    pivHeights[0] = { hpt: 25 };

    setWsCell(wsPivot, 1, 0, {
      t: 's',
      v: `${title}  ·  Sumber: Sheet "${detailSheetName}" (rumus dinamis COUNTIF / SUMIF)`,
    });
    pivMerges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: pivLastCol } });
    pivHeights[1] = { hpt: 18 };
    pivHeights[2] = { hpt: 10 };

    const pivHeaders = [
      'No',
      pivotTarget.meta.col.header,
      'Jumlah Baris',
      'Porsi (%)',
      ...valueCols.map((v) => `Total ${v.meta.col.header}`),
    ];
    pivHeaders.forEach((h, c) => {
      setWsCell(wsPivot, 3, c, { t: 's', v: h });
      trackColWidth(pivWidths, c, h.length + 5, c === 0 ? 6 : 15, 36);
    });
    pivHeights[3] = { hpt: 24 };

    const pivFirstRow1 = 5;
    const pivLastRow1 = pivFirstRow1 + pivotTarget.groups.length - 1;
    const pivTotalRowIdx = 4 + pivotTarget.groups.length;
    const pivTotalRow1 = pivTotalRowIdx + 1;

    pivotTarget.groups.forEach((groupVal, i) => {
      const rr = 4 + i;
      const rr1 = rr + 1;

      const matchingRows = rows.filter((row) => String(row[pivotTarget.meta.col.key] ?? '').trim() === groupVal);
      const countVal = matchingRows.length;

      setWsCell(wsPivot, rr, 0, { t: 'n', v: i + 1, z: '0' });
      setWsCell(wsPivot, rr, 1, { t: 's', v: groupVal });
      trackColWidth(pivWidths, 1, groupVal.length + 4, 18, 38);

      setWsCell(wsPivot, rr, 2, {
        t: 'n',
        f: `COUNTIF(${groupRange},B${rr1})`,
        v: countVal,
        z: EXCEL_FMT_INT,
      });
      setWsCell(wsPivot, rr, 3, {
        t: 'n',
        f: `IF($C$${pivTotalRow1}>0,C${rr1}/$C$${pivTotalRow1},0)`,
        v: rows.length > 0 ? countVal / rows.length : 0,
        z: EXCEL_FMT_PERCENT,
      });

      valueCols.forEach(({ meta, colIdx }, vIdx) => {
        const valLetter = XLSX.utils.encode_col(colIdx);
        const valRange = `'${detailSheetName}'!$${valLetter}$${firstDataRow1}:$${valLetter}$${lastDataRow1}`;
        const groupSum = matchingRows.reduce((acc, row) => acc + (getNormalizedNumericValue(row[meta.col.key], meta) ?? 0), 0);
        const z = getExcelFormat(meta);

        setWsCell(wsPivot, rr, 4 + vIdx, {
          t: 'n',
          f: `SUMIF(${groupRange},B${rr1},${valRange})`,
          v: groupSum,
          z,
        });
        trackColWidth(pivWidths, 4 + vIdx, formatAggregateMetric(groupSum, meta).length + 4, 16, 28);
      });

      pivHeights[rr] = { hpt: 20 };
    });

    // Grand Total Rekap
    setWsCell(wsPivot, pivTotalRowIdx, 0, { t: 's', v: '' });
    setWsCell(wsPivot, pivTotalRowIdx, 1, { t: 's', v: 'TOTAL KESELURUHAN' });
    setWsCell(wsPivot, pivTotalRowIdx, 2, {
      t: 'n',
      f: `SUM(C${pivFirstRow1}:C${pivLastRow1})`,
      v: rows.length,
      z: EXCEL_FMT_INT,
    });
    setWsCell(wsPivot, pivTotalRowIdx, 3, {
      t: 'n',
      f: `SUM(D${pivFirstRow1}:D${pivLastRow1})`,
      v: 1,
      z: EXCEL_FMT_PERCENT,
    });
    valueCols.forEach(({ meta }, vIdx) => {
      const colLetter = XLSX.utils.encode_col(4 + vIdx);
      const z = getExcelFormat(meta);
      setWsCell(wsPivot, pivTotalRowIdx, 4 + vIdx, {
        t: 'n',
        f: `SUM(${colLetter}${pivFirstRow1}:${colLetter}${pivLastRow1})`,
        v: meta.sum,
        z,
      });
    });
    pivHeights[pivTotalRowIdx] = { hpt: 24 };

    wsPivot['!ref'] = XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: pivTotalRowIdx, c: pivLastCol },
    });
    wsPivot['!merges'] = pivMerges;
    wsPivot['!cols'] = pivWidths.map((wch) => ({ wch }));
    wsPivot['!rows'] = pivHeights;
    wsPivot['!margins'] = { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.25, footer: 0.25 };

    XLSX.utils.book_append_sheet(wb, wsPivot, sanitizeSheetName(`Rekap ${pivotTarget.meta.col.header}`));
  }

  return wb;
}

function buildPdfDocument(params: {
  title: string;
  subtitle?: string;
  fileName: string;
  docCode: string;
  printedAt: Date;
  analyzed: AnalyzedColumn[];
  rows: Record<string, string | number>[];
  summaryLines?: { label: string; value: string }[];
  config: PdfExportConfig;
}): jsPDF {
  const { title, subtitle, fileName, docCode, printedAt, analyzed, rows, summaryLines, config } = params;
  const brandName = sanitizePdfText(site.namaWarung) || 'REEFITE';
  const cleanTitle = sanitizePdfText(title);
  const cleanSubtitle = subtitle ? sanitizePdfText(subtitle) : '';
  const printedLabel = sanitizePdfText(formatTimestamp(printedAt));

  const resolvedOrientation: 'portrait' | 'landscape' =
    config.orientation === 'auto'
      ? analyzed.length >= 6
        ? 'landscape'
        : 'portrait'
      : config.orientation;

  const formatOpt: string | number[] = config.paperSize === 'f4' ? [215, 330] : config.paperSize;

  const doc = new jsPDF({
    orientation: resolvedOrientation,
    unit: 'mm',
    format: formatOpt,
    compress: true,
  });

  doc.setProperties({
    title: cleanTitle,
    subject: cleanSubtitle || `Laporan ${brandName}`,
    author: brandName,
    creator: `${brandName} Export Engine`,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = resolvedOrientation === 'landscape' ? 12 : 14;
  const usableW = pageWidth - marginX * 2;
  const bottomMargin = 18;
  const nextPageTop = 22;

  // ===================== TOP STRIPE & KOP LAPORAN (HALAMAN 1) =====================
  doc.setFillColor(...PDF_COLORS.ink);
  doc.rect(0, 0, pageWidth, 3, 'F');
  doc.setFillColor(...PDF_COLORS.gold);
  doc.rect(pageWidth * 0.68, 0, pageWidth * 0.32, 3, 'F');

  // Logo inisial geometris
  doc.setFillColor(...PDF_COLORS.gold);
  doc.roundedRect(marginX, 10, 9.5, 9.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...PDF_COLORS.ink);
  doc.text(brandName.charAt(0).toUpperCase(), marginX + 4.75, 16.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...PDF_COLORS.ink);
  doc.text(brandName.toUpperCase(), marginX + 12.5, 14.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...PDF_COLORS.goldText);
  doc.text('LAPORAN RESMI · DOKUMEN OPERASIONAL', marginX + 12.5, 18.5);

  // Kotak Metadata kanan
  const metaBoxW = Math.min(68, usableW * 0.36);
  const metaBoxX = pageWidth - marginX - metaBoxW;
  const metaBoxY = 9.5;
  const metaBoxH = 20.5;

  doc.setFillColor(...PDF_COLORS.surfaceAlt);
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.25);
  doc.roundedRect(metaBoxX, metaBoxY, metaBoxW, metaBoxH, 2, 2, 'FD');

  const metaRows: [string, string][] = [
    ['NO. DOKUMEN', docCode],
    ['DICETAK', printedLabel],
    ['JUMLAH DATA', `${rows.length} baris · ${analyzed.length} kolom`],
  ];
  metaRows.forEach(([k, v], i) => {
    const ry = metaBoxY + 5.2 + i * 5.2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...PDF_COLORS.slate400);
    doc.text(k, metaBoxX + 3, ry);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...PDF_COLORS.slate800);
    doc.text(v, metaBoxX + metaBoxW - 3, ry, { align: 'right' });
  });

  // Judul & subjudul laporan
  const titleMaxW = metaBoxX - marginX - 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...PDF_COLORS.ink);
  const titleLines = doc.splitTextToSize(cleanTitle, titleMaxW) as string[];
  let cursorY = 26;
  doc.text(titleLines, marginX, cursorY);
  cursorY += titleLines.length * 4.8;

  if (cleanSubtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.slate500);
    const subLines = doc.splitTextToSize(cleanSubtitle, titleMaxW) as string[];
    doc.text(subLines, marginX, cursorY);
    cursorY += subLines.length * 3.8;
  }

  cursorY = Math.max(cursorY + 3, metaBoxY + metaBoxH + 4);
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.35);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 5;

  // ===================== KARTU RINGKASAN KPI =====================
  if (config.includeSummary) {
    const kpiItems: { label: string; value: string }[] =
      summaryLines && summaryLines.length > 0
        ? summaryLines.map((s) => ({ label: sanitizePdfText(s.label), value: sanitizePdfText(s.value) }))
        : [
            { label: 'Total Baris Data', value: `${formatIdNumber(rows.length)} baris` },
            ...analyzed
              .filter((m) => m.summarize !== 'none' && m.numericCount > 0)
              .slice(0, 3)
              .map((m) => ({
                label: `${m.summarize === 'avg' ? 'Rata-rata ' : 'Total '}${sanitizePdfText(m.col.header)}`,
                value: sanitizePdfText(formatAggregateMetric(m.summarize === 'avg' ? m.avg : m.sum, m)),
              })),
          ];

    if (kpiItems.length > 0) {
      const gap = 3;
      const cardsPerRow = kpiItems.length <= 4 ? kpiItems.length : kpiItems.length <= 6 ? 3 : 4;
      const cardW = (usableW - gap * (cardsPerRow - 1)) / cardsPerRow;
      const cardH = 14.5;

      kpiItems.forEach((item, idx) => {
        const rowNum = Math.floor(idx / cardsPerRow);
        const colNum = idx % cardsPerRow;
        const cx = marginX + colNum * (cardW + gap);
        const cy = cursorY + rowNum * (cardH + gap);

        doc.setFillColor(...PDF_COLORS.surfaceAlt);
        doc.setDrawColor(...PDF_COLORS.border);
        doc.setLineWidth(0.25);
        doc.roundedRect(cx, cy, cardW, cardH, 1.8, 1.8, 'FD');

        // Aksen garis emas kiri tipis
        doc.setFillColor(...PDF_COLORS.gold);
        doc.rect(cx, cy + 2.5, 0.9, cardH - 5, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6);
        doc.setTextColor(...PDF_COLORS.slate500);
        const labelTrim = item.label.toUpperCase().slice(0, 32);
        doc.text(labelTrim, cx + 3.2, cy + 5);

        let valFont = 9.5;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(valFont);
        while (valFont > 6.8 && doc.getTextWidth(item.value) > cardW - 5.5) {
          valFont -= 0.4;
          doc.setFontSize(valFont);
        }
        doc.setTextColor(...PDF_COLORS.ink);
        doc.text(item.value, cx + 3.2, cy + 11.2);
      });

      const totalKpiRows = Math.ceil(kpiItems.length / cardsPerRow);
      cursorY += totalKpiRows * (cardH + gap) + 2;
    }
  }

  // ===================== ALOKASI LEBAR KOLOM PROPORSIONAL =====================
  const noColWidth = rows.length >= 1000 ? 11.5 : rows.length >= 100 ? 9.5 : 8;
  const remainingW = Math.max(40, usableW - noColWidth);

  const weights = analyzed.map((meta) => {
    const headerLen = meta.col.header.length;
    const sampleLens = rows.slice(0, 40).map((r) => formatDisplayCell(r[meta.col.key], meta).length);
    sampleLens.sort((a, b) => a - b);
    const p85 = sampleLens.length > 0 ? sampleLens[Math.floor(sampleLens.length * 0.85)] : headerLen;
    const base = Math.max(headerLen, p85);
    if (meta.kind === 'currency') return Math.max(14, Math.min(24, base + 2));
    if (meta.kind === 'number' || meta.kind === 'percent') return Math.max(9, Math.min(16, base + 1));
    if (meta.isStatus) return Math.max(12, Math.min(20, base + 2));
    return Math.max(12, Math.min(38, base + 2));
  });

  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
  const columnStyles: Record<number, Partial<Styles>> = {
    0: { cellWidth: noColWidth, halign: 'center' },
  };
  analyzed.forEach((meta, idx) => {
    columnStyles[idx + 1] = {
      cellWidth: (weights[idx] / weightSum) * remainingW,
      halign: meta.align,
    };
  });

  // ===================== TABEL UTAMA =====================
  const head: RowInput[] = [
    ['No', ...analyzed.map((m) => sanitizePdfText(m.col.header))],
  ];

  const body: RowInput[] = rows.map((r, idx) => [
    String(idx + 1),
    ...analyzed.map((m) => sanitizePdfText(formatDisplayCell(r[m.col.key], m))),
  ]);

  const hasFooterMetrics = config.includeTotals && analyzed.some((m) => m.summarize !== 'none' && m.numericCount > 0);
  const foot: RowInput[] = [];
  if (hasFooterMetrics) {
    const firstMetricIdx = analyzed.findIndex((m) => m.summarize !== 'none' && m.numericCount > 0);
    const hasSum = analyzed.some((m) => m.summarize === 'sum' && m.numericCount > 0);
    const hasAvg = analyzed.some((m) => m.summarize === 'avg' && m.numericCount > 0);
    const footLabel = hasSum && hasAvg ? 'TOTAL / RATA-RATA' : hasAvg ? 'RATA-RATA' : 'TOTAL KESELURUHAN';

    const footRow: RowInput = [
      {
        content: footLabel,
        colSpan: Math.max(1, firstMetricIdx + 1),
        styles: { halign: 'left', fontStyle: 'bold' },
      },
    ];

    for (let i = Math.max(0, firstMetricIdx); i < analyzed.length; i++) {
      const m = analyzed[i];
      if (m.summarize === 'sum' && m.numericCount > 0) {
        footRow.push({
          content: sanitizePdfText(formatAggregateMetric(m.sum, m)),
          styles: { halign: 'right', fontStyle: 'bold' },
        });
      } else if (m.summarize === 'avg' && m.numericCount > 0) {
        footRow.push({
          content: sanitizePdfText(`Avg: ${formatAggregateMetric(m.avg, m)}`),
          styles: { halign: 'right', fontStyle: 'bold' },
        });
      } else {
        footRow.push({ content: '-', styles: { halign: m.align } });
      }
    }
    foot.push(footRow);
  }

  const isCompact = config.density === 'compact';

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, top: nextPageTop, bottom: bottomMargin },
    tableWidth: usableW,
    theme: 'plain',
    head,
    body,
    foot: foot.length > 0 ? foot : undefined,
    showHead: 'everyPage',
    showFoot: 'lastPage',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: isCompact ? 6.8 : 7.8,
      cellPadding: isCompact
        ? { top: 1.8, right: 2, bottom: 1.8, left: 2 }
        : { top: 2.8, right: 2.4, bottom: 2.8, left: 2.4 },
      textColor: PDF_COLORS.slate800,
      valign: 'middle',
      overflow: 'linebreak',
      lineWidth: 0,
    },
    headStyles: {
      fillColor: PDF_COLORS.ink,
      textColor: PDF_COLORS.white,
      fontStyle: 'bold',
      fontSize: isCompact ? 6.6 : 7.2,
      cellPadding: isCompact
        ? { top: 2.4, right: 2, bottom: 2.4, left: 2 }
        : { top: 3.2, right: 2.4, bottom: 3.2, left: 2.4 },
    },
    bodyStyles: {
      lineColor: PDF_COLORS.border,
      lineWidth: { bottom: 0.18 },
    },
    alternateRowStyles: {
      fillColor: PDF_COLORS.surfaceAlt,
    },
    footStyles: {
      fillColor: PDF_COLORS.surfaceFoot,
      textColor: PDF_COLORS.ink,
      fontStyle: 'bold',
      fontSize: isCompact ? 6.8 : 7.6,
      cellPadding: isCompact
        ? { top: 2.5, right: 2, bottom: 2.5, left: 2 }
        : { top: 3.2, right: 2.4, bottom: 3.2, left: 2.4 },
    },
    columnStyles,
    didParseCell: (data: CellHookData) => {
      if (data.section === 'head') {
        const align = data.column.index === 0 ? 'center' : (analyzed[data.column.index - 1]?.align ?? 'left');
        data.cell.styles.halign = align;
        return;
      }

      if (data.section === 'body' && data.column.index > 0) {
        const meta = analyzed[data.column.index - 1];
        if (!meta) return;

        if (meta.isStatus) {
          const rawText = Array.isArray(data.cell.text) ? data.cell.text.join(' ') : String(data.cell.text ?? '');
          const tone = detectStatusTone(rawText);
          if (tone === 'ok') {
            data.cell.styles.textColor = PDF_COLORS.okText;
            data.cell.styles.fillColor = PDF_COLORS.okBg;
            data.cell.styles.fontStyle = 'bold';
          } else if (tone === 'warn') {
            data.cell.styles.textColor = PDF_COLORS.warnText;
            data.cell.styles.fillColor = PDF_COLORS.warnBg;
            data.cell.styles.fontStyle = 'bold';
          } else if (tone === 'bad') {
            data.cell.styles.textColor = PDF_COLORS.badText;
            data.cell.styles.fillColor = PDF_COLORS.badBg;
            data.cell.styles.fontStyle = 'bold';
          }
        }
      }
    },
    didDrawCell: (data: CellHookData) => {
      if (data.section === 'head') {
        doc.setDrawColor(...PDF_COLORS.gold);
        doc.setLineWidth(0.65);
        doc.line(
          data.cell.x,
          data.cell.y + data.cell.height,
          data.cell.x + data.cell.width,
          data.cell.y + data.cell.height,
        );
      } else if (data.section === 'foot') {
        doc.setDrawColor(...PDF_COLORS.gold);
        doc.setLineWidth(0.55);
        doc.line(data.cell.x, data.cell.y, data.cell.x + data.cell.width, data.cell.y);

        doc.setDrawColor(...PDF_COLORS.ink);
        doc.setLineWidth(0.35);
        doc.line(
          data.cell.x,
          data.cell.y + data.cell.height,
          data.cell.x + data.cell.width,
          data.cell.y + data.cell.height,
        );
      }
    },
  });

  // ===================== BLOK TANDA TANGAN / PENGESAHAN =====================
  if (config.includeSignature) {
    let endY = ((doc as JsPdfWithAutoTable).lastAutoTable?.finalY ?? cursorY) + 10;
    const blockH = 30;
    if (endY + blockH > pageHeight - bottomMargin) {
      doc.addPage();
      endY = nextPageTop + 4;
    }

    // Kiri: catatan verifikasi
    const noteW = usableW * 0.56;
    doc.setFillColor(...PDF_COLORS.surfaceAlt);
    doc.setDrawColor(...PDF_COLORS.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, endY, noteW, 22, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...PDF_COLORS.slate500);
    doc.text('CATATAN & VERIFIKASI SISTEM', marginX + 4, endY + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...PDF_COLORS.slate600);
    const verifyMsg = sanitizePdfText(
      `Dokumen ini dihasilkan otomatis oleh sistem ${brandName} pada ${printedLabel}. Harap simpan sebagai arsip operasional & pencocokan pembukuan.`,
    );
    const verifyLines = doc.splitTextToSize(verifyMsg, noteW - 8) as string[];
    doc.text(verifyLines, marginX + 4, endY + 11.2);

    // Kanan: tanda tangan
    const sigW = Math.min(64, usableW * 0.36);
    const sigX = pageWidth - marginX - sigW;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_COLORS.slate600);
    doc.text('Mengetahui / Admin Toko,', sigX + sigW / 2, endY + 4, { align: 'center' });

    doc.setDrawColor(...PDF_COLORS.slate400);
    doc.setLineWidth(0.3);
    doc.line(sigX + 6, endY + 21, sigX + sigW - 6, endY + 21);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...PDF_COLORS.ink);
    doc.text(brandName, sigX + sigW / 2, endY + 25.5, { align: 'center' });
  }

  // ===================== HEADER LANJUTAN & FOOTER SEMUA HALAMAN =====================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    if (p > 1) {
      doc.setFillColor(...PDF_COLORS.ink);
      doc.rect(0, 0, pageWidth, 2, 'F');
      doc.setFillColor(...PDF_COLORS.gold);
      doc.rect(pageWidth * 0.72, 0, pageWidth * 0.28, 2, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...PDF_COLORS.ink);
      doc.text(`${brandName.toUpperCase()}  ·  ${cleanTitle}`, marginX, 12.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...PDF_COLORS.slate500);
      doc.text(`${docCode}  ·  ${printedLabel}`, pageWidth - marginX, 12.5, { align: 'right' });

      doc.setDrawColor(...PDF_COLORS.border);
      doc.setLineWidth(0.25);
      doc.line(marginX, 16, pageWidth - marginX, 16);
    }

    // Footer bawah
    const footLineY = pageHeight - 12;
    doc.setDrawColor(...PDF_COLORS.border);
    doc.setLineWidth(0.25);
    doc.line(marginX, footLineY, pageWidth - marginX, footLineY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...PDF_COLORS.slate400);
    doc.text(sanitizePdfText(`${brandName} · ${fileName}`), marginX, footLineY + 5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...PDF_COLORS.slate600);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, footLineY + 5, { align: 'right' });
  }

  return doc;
}

interface OptionChipProps {
  checked: boolean;
  onClick: () => void;
  label: string;
  icon?: React.ReactNode;
}

function OptionChip({ checked, onClick, label, icon }: OptionChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={checked}
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
        checked
          ? 'border-[#F5C242]/60 bg-[#F5C242]/15 text-[#8A6506] dark:border-[#F5C242]/45 dark:bg-[#F5C242]/15 dark:text-[#F5C242]'
          : 'border-black/[0.08] bg-[#F7F8FA] text-slate-500 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400 dark:hover:text-white'
      }`}
    >
      {checked ? <Check className="size-3 shrink-0" /> : icon}
      <span>{label}</span>
    </button>
  );
}

export function ExportReportModal({
  title,
  subtitle,
  fileName,
  columns,
  rows,
  summaryLines,
  disabled,
}: Props) {
  const titleId = useId();
  const formatPillId = useId();
  const viewPillId = useId();
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<ModalView>('settings');
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [exporting, setExporting] = useState(false);
  const [exportDone, setExportDone] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [columnsOpen, setColumnsOpen] = useState(false);

  const [selectedKeys, setSelectedKeys] = useState<string[]>(() => columns.map((c) => c.key));

  const [pdfConfig, setPdfConfig] = useState<PdfExportConfig>({
    paperSize: 'a4',
    orientation: 'auto',
    density: 'comfortable',
    includeSummary: true,
    includeTotals: true,
    includeSignature: false,
  });

  const [excelConfig, setExcelConfig] = useState<ExcelExportConfig>({
    includeSummarySheet: true,
    includeTotals: true,
    includePivotSheet: true,
  });

  // Sinkronkan pilihan kolom saat prop `columns` berubah
  useEffect(() => {
    const validSet = new Set(columns.map((c) => c.key));
    setSelectedKeys((prev) => {
      const kept = prev.filter((k) => validSet.has(k));
      return kept.length > 0 ? kept : columns.map((c) => c.key);
    });
  }, [columns]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleClose = useCallback(() => {
    if (exporting) return;
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setOpen(false);
    setExportError(null);
    setExportDone(false);
  }, [exporting]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, handleClose]);

  const activeColumns = useMemo(
    () => columns.filter((c) => selectedKeys.includes(c.key)),
    [columns, selectedKeys],
  );

  const analyzedColumns = useMemo(
    () => analyzeColumns(activeColumns, rows),
    [activeColumns, rows],
  );

  const pivotTarget = useMemo(
    () => detectPivotColumn(analyzedColumns, rows),
    [analyzedColumns, rows],
  );

  const resolvedPdfOrientation =
    pdfConfig.orientation === 'auto'
      ? analyzedColumns.length >= 6
        ? 'Landscape'
        : 'Portrait'
      : pdfConfig.orientation === 'landscape'
        ? 'Landscape'
        : 'Portrait';

  const sheetCount =
    1 +
    (excelConfig.includeSummarySheet ? 1 : 0) +
    (excelConfig.includePivotSheet && pivotTarget ? 1 : 0);

  function toggleColumn(key: string) {
    setSelectedKeys((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 1) return prev;
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  }

  function handleExport() {
    if (rows.length === 0 || activeColumns.length === 0 || exporting) return;
    setExporting(true);
    setExportError(null);
    setExportDone(false);

    try {
      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);
      const safeFile = `${sanitizeFileName(fileName)}_${dateStr}`;
      const docCode = generateDocCode(fileName, now);

      if (format === 'xlsx') {
        const wb = buildExcelWorkbook({
          title,
          subtitle,
          fileName: `${safeFile}.xlsx`,
          docCode,
          printedAt: now,
          analyzed: analyzedColumns,
          rows,
          summaryLines,
          config: excelConfig,
          pivotTarget,
        });
        XLSX.writeFile(wb, `${safeFile}.xlsx`);
      } else {
        const doc = buildPdfDocument({
          title,
          subtitle,
          fileName: `${safeFile}.pdf`,
          docCode,
          printedAt: now,
          analyzed: analyzedColumns,
          rows,
          summaryLines,
          config: pdfConfig,
        });
        doc.save(`${safeFile}.pdf`);
      }

      if (mountedRef.current) {
        setExportDone(true);
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(() => {
          if (mountedRef.current) {
            setOpen(false);
            setExportDone(false);
          }
        }, 650);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat file laporan. Silakan coba lagi.';
      if (mountedRef.current) setExportError(msg);
    } finally {
      if (mountedRef.current) setExporting(false);
    }
  }

  const isTriggerDisabled = disabled || rows.length === 0;
  const previewRows = rows.slice(0, 5);

  return (
    <MotionConfig reducedMotion="user">
      <motion.button
        type="button"
        disabled={isTriggerDisabled}
        whileTap={isTriggerDisabled ? undefined : { scale: 0.97 }}
        onClick={() => {
          setExportError(null);
          setExportDone(false);
          setView('settings');
          setOpen(true);
        }}
        className="group inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-[#141A21] transition hover:-translate-y-0.5 hover:border-[#F5C242]/60 hover:bg-[#F7F8FA] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 sm:text-sm dark:border-white/[0.08] dark:bg-[#141B22] dark:text-white dark:hover:border-[#F5C242]/45 dark:hover:bg-[#171F28]"
      >
        <Download className="size-4 text-[#B8890D] transition-transform group-hover:translate-y-0.5 dark:text-[#F5C242]" />
        <span>Export Laporan</span>
        {rows.length > 0 && (
          <span className="rounded-full bg-[#F5C242]/20 px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#8A6506] dark:text-[#F5C242]">
            {formatIdNumber(rows.length)}
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={handleClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.24, ease: EASE_OUT }}
              className="flex max-h-[90dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-t-3xl border border-black/[0.08] bg-white shadow-2xl sm:rounded-3xl dark:border-white/[0.08] dark:bg-[#141B22]"
            >
              {/* Header */}
              <header className="flex shrink-0 items-start justify-between gap-3 border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08]">
                <div className="min-w-0">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-[#F5C242]" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B8890D] dark:text-[#F5C242]">
                      Export Laporan
                    </span>
                  </div>
                  <h3
                    id={titleId}
                    className="truncate font-display text-base font-bold tracking-tight text-[#141A21] dark:text-white"
                  >
                    {title}
                  </h3>
                  {subtitle && (
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleClose}
                  disabled={exporting}
                  aria-label="Tutup jendela export"
                  className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/[0.08] text-slate-500 transition hover:bg-slate-100 hover:text-[#141A21] disabled:opacity-50 dark:border-white/[0.08] dark:text-slate-400 dark:hover:bg-[#1E2732] dark:hover:text-white"
                >
                  <X className="size-4" />
                </button>
              </header>

              {/* Ringkasan & Switcher View */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] bg-[#F7F8FA] px-5 py-2.5 dark:border-white/[0.08] dark:bg-[#0F1419]">
                <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    <strong className="font-mono tabular-nums text-[#141A21] dark:text-white">
                      {formatIdNumber(rows.length)}
                    </strong>{' '}
                    baris
                  </span>
                  <span className="text-black/15 dark:text-white/15">•</span>
                  <span>
                    <strong className="font-mono tabular-nums text-[#141A21] dark:text-white">
                      {activeColumns.length}/{columns.length}
                    </strong>{' '}
                    kolom
                  </span>
                  <span className="hidden text-black/15 sm:inline dark:text-white/15">•</span>
                  <span className="hidden font-mono text-[10px] font-semibold text-[#B8890D] sm:inline dark:text-[#F5C242]">
                    {format === 'pdf'
                      ? `${pdfConfig.paperSize.toUpperCase()} · ${resolvedPdfOrientation}`
                      : `${sheetCount} Sheet`}
                  </span>
                </div>

                <div className="inline-flex rounded-full border border-black/[0.07] bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#141B22]">
                  {(
                    [
                      { id: 'settings' as const, label: 'Atur', icon: <Settings2 className="size-3" /> },
                      { id: 'preview' as const, label: 'Pratinjau', icon: <Eye className="size-3" /> },
                    ] as const
                  ).map((tab) => {
                    const active = view === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setView(tab.id)}
                        className={`relative inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          active
                            ? 'text-[#141A21]'
                            : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={viewPillId}
                            transition={SPRING_PILL}
                            className="absolute inset-0 rounded-full bg-[#F5C242]"
                          />
                        )}
                        <span className="relative z-10 inline-flex items-center gap-1">
                          {tab.icon}
                          {tab.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto px-5 py-4">
                <AnimatePresence mode="wait">
                  {view === 'settings' ? (
                    <motion.div
                      key="tab-settings"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                      className="space-y-4"
                    >
                      {/* Pilihan Format */}
                      <div>
                        <p className="mb-2 text-[11px] font-semibold tracking-wide text-slate-600 dark:text-slate-300">
                          Format Dokumen
                        </p>
                        <div className="grid grid-cols-2 gap-2.5">
                          {(
                            [
                              {
                                id: 'pdf' as const,
                                name: 'Dokumen PDF',
                                ext: '.pdf',
                                desc: 'Kop, kartu KPI, status & siap cetak',
                                icon: <FileText className="size-5 text-rose-500 dark:text-rose-400" />,
                              },
                              {
                                id: 'xlsx' as const,
                                name: 'Excel Workbook',
                                ext: '.xlsx',
                                desc: 'Multi-sheet, AutoFilter & rumus live',
                                icon: <FileSpreadsheet className="size-5 text-emerald-600 dark:text-emerald-400" />,
                              },
                            ] as const
                          ).map((item) => {
                            const active = format === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setFormat(item.id)}
                                className={`relative flex cursor-pointer flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition ${
                                  active
                                    ? 'border-[#F5C242] bg-[#F5C242]/[0.07] dark:border-[#F5C242]/70 dark:bg-[#F5C242]/[0.08]'
                                    : 'border-black/[0.07] bg-[#F7F8FA] hover:border-black/[0.15] dark:border-white/[0.08] dark:bg-[#171F28] dark:hover:border-white/[0.18]'
                                }`}
                              >
                                {active && (
                                  <motion.span
                                    layoutId={formatPillId}
                                    transition={SPRING_PILL}
                                    className="pointer-events-none absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-[#F5C242] text-[#141A21]"
                                  >
                                    <Check className="size-3 stroke-[2.8]" />
                                  </motion.span>
                                )}
                                <span className="flex size-9 items-center justify-center rounded-xl bg-white dark:bg-[#1E2732]">
                                  {item.icon}
                                </span>
                                <div>
                                  <p className="font-display text-sm font-bold text-[#141A21] dark:text-white">
                                    {item.name}
                                    <span className="ml-1 font-mono text-[10px] font-medium text-slate-400">
                                      {item.ext}
                                    </span>
                                  </p>
                                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                                    {item.desc}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Pengaturan Spesifik Format */}
                      <AnimatePresence mode="wait">
                        {format === 'pdf' ? (
                          <motion.div
                            key="cfg-pdf"
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={{ duration: 0.16, ease: EASE_OUT }}
                            className="space-y-3 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]"
                          >
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                                  Ukuran Kertas
                                </p>
                                <div className="grid grid-cols-3 gap-1 rounded-full border border-black/[0.06] bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#141B22]">
                                  {(
                                    [
                                      { id: 'a4', label: 'A4' },
                                      { id: 'f4', label: 'F4' },
                                      { id: 'letter', label: 'Letter' },
                                    ] as const
                                  ).map((p) => (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() => setPdfConfig((c) => ({ ...c, paperSize: p.id }))}
                                      className={`cursor-pointer rounded-full py-1 text-[11px] font-semibold transition ${
                                        pdfConfig.paperSize === p.id
                                          ? 'bg-[#F5C242] text-[#141A21]'
                                          : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                                      }`}
                                    >
                                      {p.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div>
                                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                                  Orientasi
                                </p>
                                <div className="grid grid-cols-3 gap-1 rounded-full border border-black/[0.06] bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#141B22]">
                                  {(
                                    [
                                      { id: 'auto', label: 'Auto' },
                                      { id: 'portrait', label: 'Tegak' },
                                      { id: 'landscape', label: 'Datar' },
                                    ] as const
                                  ).map((o) => (
                                    <button
                                      key={o.id}
                                      type="button"
                                      onClick={() => setPdfConfig((c) => ({ ...c, orientation: o.id }))}
                                      className={`cursor-pointer rounded-full py-1 text-[11px] font-semibold transition ${
                                        pdfConfig.orientation === o.id
                                          ? 'bg-[#F5C242] text-[#141A21]'
                                          : 'text-slate-500 hover:text-[#141A21] dark:text-slate-400 dark:hover:text-white'
                                      }`}
                                    >
                                      {o.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <OptionChip
                                checked={pdfConfig.includeSummary}
                                onClick={() => setPdfConfig((c) => ({ ...c, includeSummary: !c.includeSummary }))}
                                label="Kartu KPI"
                              />
                              <OptionChip
                                checked={pdfConfig.includeTotals}
                                onClick={() => setPdfConfig((c) => ({ ...c, includeTotals: !c.includeTotals }))}
                                label="Baris Total"
                              />
                              <OptionChip
                                checked={pdfConfig.includeSignature}
                                onClick={() => setPdfConfig((c) => ({ ...c, includeSignature: !c.includeSignature }))}
                                label="Blok TTD"
                                icon={<PenTool className="size-3 shrink-0" />}
                              />
                              <OptionChip
                                checked={pdfConfig.density === 'compact'}
                                onClick={() =>
                                  setPdfConfig((c) => ({
                                    ...c,
                                    density: c.density === 'compact' ? 'comfortable' : 'compact',
                                  }))
                                }
                                label="Tabel Ringkas"
                              />
                            </div>
                          </motion.div>
                        ) : (
                          <motion.div
                            key="cfg-xlsx"
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={{ duration: 0.16, ease: EASE_OUT }}
                            className="space-y-2.5 rounded-2xl border border-black/[0.06] bg-[#F7F8FA] p-3.5 dark:border-white/[0.08] dark:bg-[#171F28]"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <OptionChip
                                checked={excelConfig.includeSummarySheet}
                                onClick={() =>
                                  setExcelConfig((c) => ({ ...c, includeSummarySheet: !c.includeSummarySheet }))
                                }
                                label="Sheet Ringkasan"
                                icon={<Table2 className="size-3 shrink-0" />}
                              />
                              <OptionChip
                                checked={excelConfig.includeTotals}
                                onClick={() => setExcelConfig((c) => ({ ...c, includeTotals: !c.includeTotals }))}
                                label="Total SUBTOTAL()"
                              />
                              {pivotTarget && (
                                <OptionChip
                                  checked={excelConfig.includePivotSheet}
                                  onClick={() =>
                                    setExcelConfig((c) => ({ ...c, includePivotSheet: !c.includePivotSheet }))
                                  }
                                  label={`Rekap ${pivotTarget.meta.col.header}`}
                                />
                              )}
                            </div>

                            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                              Angka & Rupiah otomatis dikonversi menjadi nilai numerik asli Excel lengkap dengan{' '}
                              <span className="font-semibold text-[#141A21] dark:text-white">AutoFilter</span>,
                              lebar kolom rapi, dan rumus lintas sheet yang tetap aktif saat difilter.
                            </p>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Pilih Kolom (Collapsible) */}
                      <div className="overflow-hidden rounded-2xl border border-black/[0.07] bg-white dark:border-white/[0.08] dark:bg-[#141B22]">
                        <button
                          type="button"
                          onClick={() => setColumnsOpen((v) => !v)}
                          aria-expanded={columnsOpen}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left transition hover:bg-[#F7F8FA] dark:hover:bg-[#171F28]"
                        >
                          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#141A21] dark:text-white">
                            <Columns3 className="size-3.5 text-[#B8890D] dark:text-[#F5C242]" />
                            Pilih kolom yang diexport
                            <span className="rounded-full bg-black/[0.05] px-2 py-0.5 font-mono text-[10px] tabular-nums text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                              {activeColumns.length}/{columns.length}
                            </span>
                          </span>
                          <ChevronDown
                            className={`size-4 text-slate-400 transition-transform duration-200 ${
                              columnsOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        <AnimatePresence initial={false}>
                          {columnsOpen && (
                            <motion.div
                              key="col-list"
                              initial={{ opacity: 0, y: -4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              transition={{ duration: 0.16, ease: EASE_OUT }}
                              className="border-t border-black/[0.06] p-3 dark:border-white/[0.08]"
                            >
                              <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                <span>Minimal 1 kolom aktif</span>
                                {activeColumns.length < columns.length && (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedKeys(columns.map((c) => c.key))}
                                    className="cursor-pointer font-semibold text-[#B8890D] hover:underline dark:text-[#F5C242]"
                                  >
                                    Pilih semua
                                  </button>
                                )}
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                {columns.map((col) => {
                                  const checked = selectedKeys.includes(col.key);
                                  const locked = checked && selectedKeys.length <= 1;
                                  return (
                                    <button
                                      key={col.key}
                                      type="button"
                                      disabled={locked}
                                      onClick={() => toggleColumn(col.key)}
                                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition disabled:cursor-not-allowed ${
                                        checked
                                          ? 'border-[#141A21]/20 bg-[#141A21] text-white dark:border-[#F5C242]/50 dark:bg-[#F5C242] dark:text-[#141A21]'
                                          : 'border-black/[0.08] bg-[#F7F8FA] text-slate-500 hover:text-[#141A21] dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-400'
                                      }`}
                                    >
                                      {checked && <Check className="size-3" />}
                                      <span>{col.header}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="tab-preview"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                      className="space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Menampilkan {previewRows.length} baris pertama sesuai format export</span>
                        <span className="font-mono text-[10px] font-semibold uppercase text-[#B8890D] dark:text-[#F5C242]">
                          {format === 'pdf' ? 'PDF View' : 'Excel View'}
                        </span>
                      </div>

                      <div className="overflow-x-auto rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#0F1419]">
                        <table className="w-full min-w-max border-collapse text-left text-[11px]">
                          <thead>
                            <tr className="border-b-2 border-[#F5C242] bg-[#141A21] text-white">
                              <th className="px-2.5 py-2 text-center font-mono text-[10px] font-bold">No</th>
                              {analyzedColumns.map((meta) => (
                                <th
                                  key={meta.col.key}
                                  className={`px-2.5 py-2 font-display text-[10px] font-bold tracking-wide ${
                                    meta.align === 'right'
                                      ? 'text-right'
                                      : meta.align === 'center'
                                        ? 'text-center'
                                        : 'text-left'
                                  }`}
                                >
                                  {meta.col.header}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {previewRows.map((row, idx) => (
                              <tr
                                key={idx}
                                className="border-b border-black/[0.05] odd:bg-white even:bg-[#F7F8FA] dark:border-white/[0.06] dark:odd:bg-[#141B22] dark:even:bg-[#171F28]"
                              >
                                <td className="px-2.5 py-1.5 text-center font-mono text-[10px] tabular-nums text-slate-400">
                                  {idx + 1}
                                </td>
                                {analyzedColumns.map((meta) => {
                                  const display = formatDisplayCell(row[meta.col.key], meta);
                                  const tone = meta.isStatus ? detectStatusTone(display) : null;
                                  const isNumeric =
                                    meta.kind === 'currency' || meta.kind === 'number' || meta.kind === 'percent';

                                  return (
                                    <td
                                      key={meta.col.key}
                                      className={`max-w-[180px] truncate px-2.5 py-1.5 ${
                                        meta.align === 'right'
                                          ? 'text-right'
                                          : meta.align === 'center'
                                            ? 'text-center'
                                            : 'text-left'
                                      } ${isNumeric ? 'font-mono tabular-nums' : ''} ${
                                        tone === 'ok'
                                          ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                          : tone === 'warn'
                                            ? 'font-semibold text-amber-700 dark:text-amber-400'
                                            : tone === 'bad'
                                              ? 'font-semibold text-rose-700 dark:text-rose-400'
                                              : 'text-[#141A21] dark:text-slate-200'
                                      }`}
                                      title={display}
                                    >
                                      {display}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {rows.length > 5 && (
                        <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
                          + {formatIdNumber(rows.length - 5)} baris lainnya akan ikut diexport utuh
                        </p>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence initial={false}>
                  {exportError && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <span>{exportError}</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Footer */}
              <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-black/[0.06] bg-[#F7F8FA]/80 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] dark:border-white/[0.08] dark:bg-[#0F1419]/80">
                <p className="hidden truncate text-[11px] text-slate-500 sm:block dark:text-slate-400">
                  Berkas: <span className="font-mono text-[#141A21] dark:text-slate-200">{sanitizeFileName(fileName)}.{format}</span>
                </p>

                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={exporting}
                    className="cursor-pointer rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#171F28] dark:text-slate-300 dark:hover:bg-[#1E2732]"
                  >
                    Batal
                  </button>
                  <motion.button
                    type="button"
                    disabled={exporting || activeColumns.length === 0 || rows.length === 0}
                    whileTap={{ scale: 0.97 }}
                    onClick={handleExport}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F5C242] px-5 py-2 text-xs font-bold text-[#141A21] transition hover:-translate-y-0.5 hover:bg-[#E8B32E] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                  >
                    {exporting ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : exportDone ? (
                      <CheckCircle2 className="size-3.5" />
                    ) : (
                      <Download className="size-3.5" />
                    )}
                    <span>
                      {exporting
                        ? 'Menyiapkan…'
                        : exportDone
                          ? 'Berhasil Diunduh!'
                          : `Download ${format === 'pdf' ? 'PDF' : 'Excel'}`}
                    </span>
                  </motion.button>
                </div>
              </footer>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
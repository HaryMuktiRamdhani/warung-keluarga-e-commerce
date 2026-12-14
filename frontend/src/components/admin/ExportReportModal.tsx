'use client';

import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Loader2, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { site } from '@/lib/site';

export interface ExportColumn {
  header: string;
  key: string;
  align?: 'left' | 'right' | 'center';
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

export function ExportReportModal({
  title,
  subtitle,
  fileName,
  columns,
  rows,
  summaryLines,
  disabled,
}: Props) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<'pdf' | 'xlsx'>('pdf');
  const [exporting, setExporting] = useState(false);

  function handleExport() {
    if (rows.length === 0) return;
    setExporting(true);
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const safeFile = `${fileName}_${dateStr}`;

      if (format === 'xlsx') {
        const mapped = rows.map((r, idx) => {
          const obj: Record<string, string | number> = { No: idx + 1 };
          for (const col of columns) {
            obj[col.header] = r[col.key] ?? '';
          }
          return obj;
        });

        const ws = XLSX.utils.json_to_sheet(mapped);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Laporan');
        XLSX.writeFile(wb, `${safeFile}.xlsx`);
      } else {
        const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' });

        // Kop Laporan
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text(site.namaWarung.toUpperCase(), 14, 16);

        doc.setFontSize(11);
        doc.text(title, 14, 23);

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100);
        if (subtitle) doc.text(subtitle, 14, 29);
        doc.text(
          `Dicetak pada: ${new Date().toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}`,
          14,
          subtitle ? 34 : 29,
        );

        const head = [['No', ...columns.map((c) => c.header)]];
        const body = rows.map((r, idx) => [
          String(idx + 1),
          ...columns.map((c) => String(r[c.key] ?? '-')),
        ]);

        autoTable(doc, {
          startY: subtitle ? 39 : 34,
          head,
          body,
          styles: { fontSize: 8.5, cellPadding: 2.5 },
          headStyles: { fillColor: [31, 92, 63], textColor: 255, fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [246, 248, 247] },
        });

        if (summaryLines && summaryLines.length > 0) {
          const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 50;
          let y = finalY + 8;
          doc.setFontSize(9.5);
          doc.setTextColor(20);
          for (const s of summaryLines) {
            doc.setFont('helvetica', 'bold');
            doc.text(`${s.label}: ${s.value}`, 14, y);
            y += 5.5;
          }
        }

        doc.save(`${safeFile}.pdf`);
      }

      setOpen(false);
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled || rows.length === 0}
        onClick={() => setOpen(true)}
        className="btn-outline cursor-pointer"
      >
        <Download className="size-4" /> Export Laporan
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md cursor-default rounded-2xl border border-line bg-surface p-5 shadow-soft-lg"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-warung-ink">Export Laporan</h3>
                <p className="text-xs text-warung-gray">{title}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-xl bg-warung-paper-dim p-3 text-xs text-warung-gray">
                <p>
                  Total baris data siap diexport: <strong className="text-warung-ink">{rows.length} baris</strong>
                </p>
                {subtitle && <p className="mt-0.5">{subtitle}</p>}
              </div>

              <p className="text-xs font-semibold text-warung-ink">Pilih Format File:</p>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFormat('pdf')}
                  className={`flex cursor-pointer flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition ${
                    format === 'pdf'
                      ? 'border-warung-green bg-warung-green/10 ring-2 ring-warung-green/25'
                      : 'border-line bg-warung-paper hover:border-warung-green/40'
                  }`}
                >
                  <FileText className="size-6 text-rose-600" />
                  <span className="font-display text-sm font-bold text-warung-ink">Dokumen PDF</span>
                  <span className="text-[11px] text-warung-gray">Siap cetak (.pdf) dengan kop & tabel rapi</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFormat('xlsx')}
                  className={`flex cursor-pointer flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition ${
                    format === 'xlsx'
                      ? 'border-warung-green bg-warung-green/10 ring-2 ring-warung-green/25'
                      : 'border-line bg-warung-paper hover:border-warung-green/40'
                  }`}
                >
                  <FileSpreadsheet className="size-6 text-emerald-600" />
                  <span className="font-display text-sm font-bold text-warung-ink">Excel (.xlsx)</span>
                  <span className="text-[11px] text-warung-gray">Spreadsheet siap olah rumus & rekap</span>
                </button>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-line pt-4">
              <button type="button" onClick={() => setOpen(false)} className="btn-ghost cursor-pointer">
                Batal
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={handleExport}
                className="btn-primary cursor-pointer"
              >
                {exporting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                Download {format === 'pdf' ? 'PDF' : 'Excel (.xlsx)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
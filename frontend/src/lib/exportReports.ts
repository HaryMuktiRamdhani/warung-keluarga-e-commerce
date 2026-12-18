import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDate, formatRupiah, orderCode } from './format';
import { ORDER_STATUS, paymentLabel } from './constants';
import { site } from './site';
import type { Order } from './types';

const PROVIDER_LABELS: Record<string, string> = {
  seabank: 'SeaBank',
  jago: 'Bank Jago',
  dana: 'DANA (QRIS)',
  gopay: 'GoPay (QRIS)',
};

function getOrderTotal(o: Order): number {
  return Number((o as Order & { total_price?: number }).total_price ?? o.total_amount ?? 0);
}

function getCustomerName(o: Order): string {
  const row = o as Order & { customer_name?: string; profiles?: { full_name?: string } };
  return row.customer_name || row.profiles?.full_name || 'Pelanggan';
}

function fileStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildPdfHeader(doc: jsPDF, title: string, subtitle: string, summary: Array<{ label: string; value: string }>) {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Banner Header Hijau Warung
  doc.setFillColor(20, 83, 45);
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(site.namaWarung.toUpperCase(), 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${title}  •  ${subtitle}`, 14, 19);

  doc.setFontSize(8);
  doc.setTextColor(253, 224, 71);
  doc.text(`Dicetak: ${new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}`, pageWidth - 14, 12, {
    align: 'right',
  });

  // Kartu Ringkasan KPI
  const startY = 34;
  const gap = 4;
  const cardWidth = (pageWidth - 28 - gap * (summary.length - 1)) / summary.length;

  summary.forEach((item, idx) => {
    const x = 14 + idx * (cardWidth + gap);
    doc.setFillColor(244, 246, 245);
    doc.setDrawColor(215, 225, 219);
    doc.roundedRect(x, startY, cardWidth, 16, 2, 2, 'FD');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(item.label.toUpperCase(), x + 4, startY + 5.5);

    doc.setTextColor(20, 83, 45);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(item.value, x + 4, startY + 12);
  });

  return startY + 22;
}

function addPdfFooters(doc: jsPDF) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(`Dokumen Resmi ${site.namaWarung} — Laporan Sistem Admin`, 14, pageHeight - 8);
    doc.text(`Halaman ${i} dari ${pageCount}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }
}

/* ==================== EXPORT RIWAYAT PESANAN ==================== */
export function exportOrdersExcel(orders: Order[], filterLabel: string) {
  const rows = orders.map((o, i) => ({
    No: i + 1,
    'Kode Pesanan': orderCode(o.id),
    Tanggal: formatDate(o.created_at),
    Pelanggan: getCustomerName(o),
    Pengiriman: o.delivery_method === 'pickup' ? 'Ambil di Warung' : `Diantar (${o.distance_km ?? 0} km)`,
    'Jumlah Item': (o.order_items ?? []).reduce((sum, it) => sum + Number(it.quantity ?? 0), 0),
    'Metode Bayar': paymentLabel(o.payment_method),
    Ongkir: Number(o.shipping_fee ?? 0),
    'Total (Rp)': getOrderTotal(o),
    Status: ORDER_STATUS[o.status]?.label ?? o.status,
    Catatan: o.notes ?? '-',
  }));

  const validTotal = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + getOrderTotal(o), 0);

  const summaryRows = [
    [`LAPORAN RIWAYAT PESANAN — ${site.namaWarung.toUpperCase()}`],
    [`Filter: ${filterLabel}`, `Dicetak: ${new Date().toLocaleString('id-ID')}`],
    [`Total Pesanan: ${orders.length}`, `Total Omzet Valid: ${formatRupiah(validTotal)}`],
    [],
  ];

  const ws = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.sheet_add_json(ws, rows, { origin: 'A5' });

  ws['!cols'] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 20 },
    { wch: 22 },
    { wch: 18 },
    { wch: 12 },
    { wch: 16 },
    { wch: 12 },
    { wch: 15 },
    { wch: 18 },
    { wch: 26 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Pesanan');
  XLSX.writeFile(wb, `riwayat-pesanan-${fileStamp()}.xlsx`);
}

export function exportOrdersPdf(orders: Order[], filterLabel: string) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const validOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = validOrders.reduce((s, o) => s + getOrderTotal(o), 0);
  const completedCount = orders.filter((o) => o.status === 'completed').length;

  const startY = buildPdfHeader(doc, 'Laporan Riwayat Pesanan', `Filter: ${filterLabel}`, [
    { label: 'Total Pesanan', value: `${orders.length} Transaksi` },
    { label: 'Pesanan Selesai', value: `${completedCount} Pesanan` },
    { label: 'Omzet Valid', value: formatRupiah(totalRevenue) },
  ]);

  autoTable(doc, {
    startY,
    head: [['No', 'Kode', 'Tanggal', 'Pelanggan', 'Pengiriman', 'Item', 'Metode', 'Total', 'Status']],
    body: orders.map((o, i) => [
      i + 1,
      orderCode(o.id),
      formatDate(o.created_at),
      getCustomerName(o),
      o.delivery_method === 'pickup' ? 'Ambil' : `Diantar (${o.distance_km ?? 0} km)`,
      (o.order_items ?? []).reduce((sum, it) => sum + Number(it.quantity ?? 0), 0),
      paymentLabel(o.payment_method),
      formatRupiah(getOrderTotal(o)),
      ORDER_STATUS[o.status]?.label ?? o.status,
    ]),
    styles: { fontSize: 8, cellPadding: 2.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [20, 83, 45], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 249] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      5: { halign: 'center', cellWidth: 14 },
      7: { halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  addPdfFooters(doc);
  doc.save(`riwayat-pesanan-${fileStamp()}.pdf`);
}

/* ==================== EXPORT RIWAYAT PEMBAYARAN ==================== */
export function exportPaymentsExcel(orders: Order[], filterLabel: string) {
  const rows = orders.map((o, i) => {
    const provider = o.payment_provider ? PROVIDER_LABELS[o.payment_provider] ?? o.payment_provider : '-';
    const isNonCash = o.payment_method === 'bank_transfer' || o.payment_method === 'qris';
    const proofStatus = isNonCash ? (o.payment_proof_url ? 'Sudah Upload' : 'Belum Upload') : 'Tunai/COD';

    return {
      No: i + 1,
      'Kode Pesanan': orderCode(o.id),
      Tanggal: formatDate(o.created_at),
      Pelanggan: getCustomerName(o),
      Metode: paymentLabel(o.payment_method),
      Provider: provider,
      'Status Bukti': proofStatus,
      'Nominal (Rp)': getOrderTotal(o),
      'Status Pesanan': ORDER_STATUS[o.status]?.label ?? o.status,
    };
  });

  const paidTotal = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + getOrderTotal(o), 0);

  const summaryRows = [
    [`LAPORAN RIWAYAT PEMBAYARAN — ${site.namaWarung.toUpperCase()}`],
    [`Filter: ${filterLabel}`, `Dicetak: ${new Date().toLocaleString('id-ID')}`],
    [`Total Transaksi: ${orders.length}`, `Total Nilai Valid: ${formatRupiah(paidTotal)}`],
    [],
  ];

  const ws = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.sheet_add_json(ws, rows, { origin: 'A5' });

  ws['!cols'] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 20 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Pembayaran');
  XLSX.writeFile(wb, `riwayat-pembayaran-${fileStamp()}.xlsx`);
}

export function exportPaymentsPdf(orders: Order[], filterLabel: string) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const validOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalAmount = validOrders.reduce((s, o) => s + getOrderTotal(o), 0);
  const withProof = orders.filter((o) => Boolean(o.payment_proof_url)).length;

  const startY = buildPdfHeader(doc, 'Laporan Riwayat Pembayaran', `Filter: ${filterLabel}`, [
    { label: 'Total Transaksi', value: `${orders.length} Transaksi` },
    { label: 'Bukti Terunggah', value: `${withProof} Bukti` },
    { label: 'Total Pembayaran Valid', value: formatRupiah(totalAmount) },
  ]);

  autoTable(doc, {
    startY,
    head: [['No', 'Kode', 'Tanggal', 'Pelanggan', 'Metode', 'Provider', 'Bukti Bayar', 'Nominal', 'Status']],
    body: orders.map((o, i) => {
      const provider = o.payment_provider ? PROVIDER_LABELS[o.payment_provider] ?? o.payment_provider : '-';
      const isNonCash = o.payment_method === 'bank_transfer' || o.payment_method === 'qris';
      const proofStatus = isNonCash ? (o.payment_proof_url ? 'Terunggah' : 'Belum Upload') : 'Tunai/COD';

      return [
        i + 1,
        orderCode(o.id),
        formatDate(o.created_at),
        getCustomerName(o),
        paymentLabel(o.payment_method),
        provider,
        proofStatus,
        formatRupiah(getOrderTotal(o)),
        ORDER_STATUS[o.status]?.label ?? o.status,
      ];
    }),
    styles: { fontSize: 8, cellPadding: 2.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [20, 83, 45], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 249] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      7: { halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  addPdfFooters(doc);
  doc.save(`riwayat-pembayaran-${fileStamp()}.pdf`);
}
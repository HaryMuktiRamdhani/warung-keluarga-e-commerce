import { PageHeader } from '@/components/admin/PageHeader';
import { AdminProductRequestsView } from '@/components/admin/AdminProductRequestsView';

export const metadata = { title: 'Request Barang' };

export default function RequestBarangAdminPage() {
  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Request Barang Pelanggan"
        subtitle="Tinjau usulan produk baru. Keputusan Terima atau Tolak wajib menyertakan alasan."
      />
      <AdminProductRequestsView />
    </div>
  );
}
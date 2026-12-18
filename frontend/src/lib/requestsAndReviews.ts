export type RequestStatus = 'pending' | 'approved' | 'rejected';

export interface ProductRequest {
  id: string;
  user_id: string;
  product_name: string;
  category: string | null;
  notes: string | null;
  status: RequestStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface OrderReview {
  id: string;
  order_id: string;
  user_id: string;
  rating: number;
  tags: string[];
  comment: string | null;
  is_featured: boolean;
  created_at: string;
}

export const REQUEST_CATEGORIES = [
  'Sembako',
  'Kebutuhan Harian',
  'Kebutuhan Rumah',
  'Makanan Instan',
  'Makanan',
  'Minuman',
  'Lauk Pauk',
  'Perawatan Diri',
  'Lainnya',
];

export const APPROVE_CHIPS = [
  'Sudah masuk daftar kulakan minggu ini.',
  'Barang sudah tersedia, silakan cek katalog.',
  'Akan kami usahakan pada restock berikutnya.',
];

export const REJECT_CHIPS = [
  'Stok barang sedang kosong di supplier/distributor.',
  'Produk sudah ada di katalog dengan nama berbeda.',
  'Di luar kategori produk yang dijual warung saat ini.',
  'Permintaan kurang jelas, mohon tulis merek & ukuran lengkap.',
];

export const REVIEW_TAGS = [
  'Barang Segar',
  'Antar Cepat',
  'Harga Pas',
  'Pengemasan Rapi',
  'Kurir Ramah',
];
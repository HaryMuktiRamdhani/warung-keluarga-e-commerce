import { z } from 'zod';

export const uuidParam = z.object({ id: z.uuid({ error: 'ID tidak valid' }) });

export const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'completed', 'cancelled'] as const;
export const PAYMENT_METHODS = ['bank_transfer', 'qris', 'cod'] as const;

export const checkoutSchema = z.object({
  shipping_address: z
    .string()
    .trim()
    .min(10, 'Alamat pengiriman minimal 10 karakter')
    .max(500, 'Alamat pengiriman terlalu panjang'),
  payment_method: z.enum(PAYMENT_METHODS, { error: 'Metode pembayaran tidak valid' }),
  notes: z
    .string()
    .trim()
    .max(500, 'Catatan maksimal 500 karakter')
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  promo_code: z
    .string()
    .trim()
    .max(40, 'Kode promo terlalu panjang')
    .optional()
    .nullable()
    .transform((v) => (v ? v.toUpperCase() : null)),
});

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, { error: 'Status tidak valid' }),
});

const imageUrl = z
  .union([z.url({ error: 'URL gambar tidak valid' }), z.literal('')])
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

export const productSchema = z.object({
  name: z.string().trim().min(1, 'Nama produk wajib diisi').max(120, 'Nama produk maksimal 120 karakter'),
  description: z
    .string()
    .trim()
    .max(2000, 'Deskripsi maksimal 2000 karakter')
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  price: z.coerce.number({ error: 'Harga harus berupa angka' }).int('Harga harus bilangan bulat').min(0, 'Harga tidak boleh negatif'),
  stock: z.coerce.number({ error: 'Stok harus berupa angka' }).int('Stok harus bilangan bulat').min(0, 'Stok tidak boleh negatif'),
  category: z.string().trim().min(1, 'Kategori wajib diisi').max(60),
  unit: z.string().trim().min(1).max(20).default('pcs'),
  image_url: imageUrl,
  badge: z
    .union([z.enum(['best-seller', 'promo', 'baru']), z.literal('')])
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  is_new: z.boolean().default(false),
  is_active: z.boolean().default(true),
});

export const productUpdateSchema = productSchema.partial().refine((v) => Object.keys(v).length > 0, {
  error: 'Tidak ada data yang diubah',
});

export const promoSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Kode kupon minimal 3 karakter')
    .max(30, 'Kode kupon maksimal 30 karakter')
    .regex(/^[A-Za-z0-9_-]+$/, 'Kode hanya boleh huruf, angka, tanda hubung (-), atau garis bawah (_)')
    .transform((v) => v.toUpperCase()),
  title: z.string().trim().min(2, 'Judul promo wajib diisi').max(120),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  promo_type: z.enum(['harian', 'mingguan', 'bulanan']).default('harian'),
  discount_type: z.enum(['fixed', 'percent']),
  discount_value: z.coerce.number().int().min(1, 'Nilai potongan minimal 1'),
  max_discount: z.coerce.number().int().min(1).nullable().optional().transform((v) => v || null),
  min_purchase: z.coerce.number().int().min(0).default(0),
  usage_limit: z.coerce.number().int().min(1).nullable().optional().transform((v) => v || null),
  expires_at: z.string().nullable().optional().transform((v) => (v ? v : null)),
  is_active: z.boolean().default(true),
});

export const promoUpdateSchema = promoSchema.partial().refine((v) => Object.keys(v).length > 0, {
  error: 'Tidak ada data yang diubah',
});
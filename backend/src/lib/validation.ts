import { z } from 'zod';

export const uuidParam = z.object({ id: z.uuid({ error: 'ID tidak valid' }) });

export const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'completed', 'cancelled'] as const;
export const PAYMENT_METHODS = ['bank_transfer', 'qris', 'cod'] as const;
export const PAYMENT_PROVIDERS = ['seabank', 'jago', 'dana', 'gopay'] as const;
export const DELIVERY_METHODS = ['delivery', 'pickup'] as const;

const optionalUrl = z
  .union([z.url({ error: 'URL tidak valid' }), z.literal('')])
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

export const checkoutSchema = z
  .object({
    delivery_method: z.enum(DELIVERY_METHODS).default('delivery'),
    delivery_slot: z
      .string()
      .trim()
      .max(60)
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
    shipping_address: z
      .string()
      .trim()
      .max(500, 'Alamat pengiriman terlalu panjang')
      .optional()
      .default('Ambil langsung di Warung'),
    customer_lat: z.number().min(-90).max(90).nullable().optional(),
    customer_lng: z.number().min(-180).max(180).nullable().optional(),
    payment_method: z.enum(PAYMENT_METHODS, { error: 'Metode pembayaran tidak valid' }),
    payment_provider: z.enum(PAYMENT_PROVIDERS).nullable().optional(),
    payment_proof_url: optionalUrl,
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
  })
  .superRefine((data, ctx) => {
    if (data.delivery_method === 'delivery' && data.shipping_address.trim().length < 10) {
      ctx.addIssue({
        code: 'custom',
        path: ['shipping_address'],
        message: 'Alamat pengiriman minimal 10 karakter',
      });
    }
    if (data.payment_method === 'bank_transfer' && !['seabank', 'jago'].includes(data.payment_provider || '')) {
      ctx.addIssue({
        code: 'custom',
        path: ['payment_provider'],
        message: 'Pilih bank tujuan transfer (SeaBank atau Bank Jago)',
      });
    }
    if (data.payment_method === 'qris' && !['dana', 'gopay'].includes(data.payment_provider || '')) {
      ctx.addIssue({
        code: 'custom',
        path: ['payment_provider'],
        message: 'Pilih e-wallet QRIS (DANA atau GoPay)',
      });
    }
    if ((data.payment_method === 'bank_transfer' || data.payment_method === 'qris') && !data.payment_proof_url) {
      ctx.addIssue({
        code: 'custom',
        path: ['payment_proof_url'],
        message: 'Unggah bukti pembayaran terlebih dahulu',
      });
    }
  });

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, { error: 'Status tidak valid' }),
});

export const storeSettingsUpdateSchema = z.object({
  store_name: z.string().trim().min(1).max(100).optional(),
  store_lat: z.coerce.number().min(-90).max(90).optional(),
  store_lng: z.coerce.number().min(-180).max(180).optional(),
  delivery_rate_per_km: z.coerce.number().int().min(0).optional(),
  free_delivery_max_km: z.coerce.number().min(0).optional(),
  free_delivery_min_purchase: z.coerce.number().int().min(0).optional(),
  max_delivery_km: z.coerce.number().min(0.5).optional(),
  cod_max_km: z.coerce.number().min(0).optional(),
  cod_max_amount: z.coerce.number().int().min(0).optional(),
  delivery_open_hour: z.string().trim().min(4).max(10).optional(),
  delivery_close_hour: z.string().trim().min(4).max(10).optional(),
  seabank_account_number: z.string().trim().max(50).nullable().optional(),
  seabank_account_name: z.string().trim().max(100).nullable().optional(),
  jago_account_number: z.string().trim().max(50).nullable().optional(),
  jago_account_name: z.string().trim().max(100).nullable().optional(),
  dana_qr_url: optionalUrl,
  gopay_qr_url: optionalUrl,
});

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
  image_url: optionalUrl,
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
  discount_value: z.coerce.number().int().min(0, 'Nilai potongan minimal 0'),
  max_discount: z.coerce.number().int().min(1).nullable().optional().transform((v) => v || null),
  min_purchase: z.coerce.number().int().min(0).default(0),
  usage_limit: z.coerce.number().int().min(1).nullable().optional().transform((v) => v || null),
  image_url: optionalUrl,
  expires_at: z.string().nullable().optional().transform((v) => (v ? v : null)),
  is_active: z.boolean().default(true),
});

export const promoUpdateSchema = promoSchema.partial().refine((v) => Object.keys(v).length > 0, {
  error: 'Tidak ada data yang diubah',
});
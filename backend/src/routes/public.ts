import { Router } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../lib/supabase';
import { HttpError, unwrap } from '../lib/errors';
import { calculateRoadDistanceKm, calculateShippingFee, type StoreSettings } from '../lib/shipping';

export const publicRouter = Router();

publicRouter.get('/health', (_req, res) => {
  res.json({ data: { status: 'ok', service: 'warung-keluarga-api', time: new Date().toISOString() } });
});

/** Pengaturan publik warung (tarif ongkir, batas jarak, rekening transfer, QRIS). */
publicRouter.get('/store-settings', async (_req, res) => {
  const settings = unwrap(await supabaseAdmin.from('store_settings').select('*').eq('id', 1).single());
  res.json({ data: settings });
});

/** Hitung estimasi jarak & ongkos kirim sebelum checkout. */
publicRouter.post('/shipping/estimate', async (req, res) => {
  const { delivery_method, customer_lat, customer_lng, subtotal } = z
    .object({
      delivery_method: z.enum(['delivery', 'pickup']),
      customer_lat: z.number().min(-90).max(90).nullable().optional(),
      customer_lng: z.number().min(-180).max(180).nullable().optional(),
      subtotal: z.number().min(0).default(0),
    })
    .parse(req.body);

  const settings = unwrap(await supabaseAdmin.from('store_settings').select('*').eq('id', 1).single()) as StoreSettings;

  if (delivery_method === 'pickup') {
    return res.json({
      data: {
        distance_km: 0,
        shipping_fee: 0,
        allowed: true,
        cod_allowed: true,
      },
    });
  }

  // Jika pin peta belum diatur customer (opsional), anggap jarak default area sekitar 1 km
  const distanceKm =
    customer_lat != null && customer_lng != null
      ? calculateRoadDistanceKm(settings.store_lat, settings.store_lng, customer_lat, customer_lng)
      : 1.0;

  const result = calculateShippingFee('delivery', distanceKm, subtotal, settings);
  const codAllowed = distanceKm <= settings.cod_max_km && subtotal + result.fee <= settings.cod_max_amount;

  res.json({
    data: {
      distance_km: distanceKm,
      shipping_fee: result.fee,
      allowed: result.allowed,
      reason: result.reason || null,
      cod_allowed: codAllowed,
      cod_max_km: settings.cod_max_km,
      cod_max_amount: settings.cod_max_amount,
    },
  });
});

const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
});

/** Daftar produk aktif (publik). */
publicRouter.get('/products', async (req, res) => {
  const { search, category } = listQuery.parse(req.query);

  let query = supabaseAdmin
    .from('products')
    .select('id, name, description, price, stock, category, unit, image_url, badge, is_new, created_at')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (category) query = query.eq('category', category);
  if (search) {
    const safe = search.replace(/[%,()]/g, ' ');
    query = query.ilike('name', `%${safe}%`);
  }

  res.json({ data: unwrap(await query) });
});

/** Daftar foto galeri aktif (publik). */
publicRouter.get('/gallery', async (_req, res) => {
  const rows = unwrap(
    await supabaseAdmin
      .from('gallery_items')
      .select('id, title, category, description, image_url, is_featured')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
  );
  res.json({ data: rows });
});

/** Daftar promo/kupon yang sedang aktif dan belum kedaluwarsa (publik). */
publicRouter.get('/promos', async (_req, res) => {
  const nowIso = new Date().toISOString();
  const data = unwrap(
    await supabaseAdmin
      .from('promos')
      .select('id, code, title, description, promo_type, discount_type, discount_value, max_discount, min_purchase, usage_limit, used_count, image_url, expires_at')
      .eq('is_active', true)
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .order('created_at', { ascending: false }),
  );

  const available = (data ?? []).filter((p: any) => p.usage_limit === null || p.used_count < p.usage_limit);
  res.json({ data: available });
});

/** Cek validitas kode kupon dan hitung nominal potongan di keranjang. */
publicRouter.post('/promos/validate', async (req, res) => {
  const { code, subtotal } = z
    .object({
      code: z.string().trim().min(1, 'Masukkan kode kupon'),
      subtotal: z.number().min(0),
    })
    .parse(req.body);

  const cleanCode = code.toUpperCase();
  const { data: promo } = await supabaseAdmin.from('promos').select('*').eq('code', cleanCode).maybeSingle();

  if (!promo || !promo.is_active) {
    throw new HttpError(400, 'INVALID_PROMO', `Kode kupon "${cleanCode}" tidak ditemukan atau tidak aktif`);
  }
  if (promo.expires_at && new Date(promo.expires_at) <= new Date()) {
    throw new HttpError(400, 'PROMO_EXPIRED', `Kode kupon "${cleanCode}" sudah kedaluwarsa`);
  }
  if (promo.usage_limit !== null && promo.used_count >= promo.usage_limit) {
    throw new HttpError(400, 'PROMO_LIMIT', `Kuota kode kupon "${cleanCode}" sudah habis`);
  }
  if (subtotal < Number(promo.min_purchase)) {
    throw new HttpError(
      400,
      'PROMO_MIN_PURCHASE',
      `Minimal belanja Rp ${Number(promo.min_purchase).toLocaleString('id-ID')} untuk memakai kupon ini`,
    );
  }

  let discount =
    promo.discount_type === 'fixed'
      ? Number(promo.discount_value)
      : Math.floor((subtotal * Number(promo.discount_value)) / 100);

  if (promo.discount_type === 'percent' && promo.max_discount && discount > Number(promo.max_discount)) {
    discount = Number(promo.max_discount);
  }
  if (discount > subtotal) discount = subtotal;

  res.json({
    data: {
      code: promo.code,
      title: promo.title,
      discount_amount: discount,
    },
  });
});
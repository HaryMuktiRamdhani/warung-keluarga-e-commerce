import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { supabaseAdmin } from '../lib/supabase';
import { HttpError, unwrap } from '../lib/errors';
import { requireAuth } from '../middleware/auth';
import { checkoutSchema, uuidParam } from '../lib/validation';
import { calculateRoadDistanceKm, calculateShippingFee, type StoreSettings } from '../lib/shipping';

export const customerRouter = Router();

customerRouter.use(['/me', '/checkout', '/orders', '/favorites'], requireAuth);

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Terlalu banyak percobaan checkout, coba lagi nanti' } },
});

const ORDER_SELECT = '*, order_items(id, product_id, product_name, quantity, price_at_purchase)';

/** Profil user yang sedang login. */
customerRouter.get('/me', (req, res) => {
  res.json({ data: req.auth });
});

/**
 * Checkout atomik:
 * 1. Validasi ongkir jarak & aturan COD
 * 2. Jalankan RPC `process_checkout`
 * 3. Lengkapi detail pengiriman, provider pembayaran, & bukti transfer
 */
customerRouter.post('/checkout', checkoutLimiter, async (req, res) => {
  const body = checkoutSchema.parse(req.body);
  const userId = req.auth!.id;

  const settings = unwrap(await supabaseAdmin.from('store_settings').select('*').eq('id', 1).single()) as StoreSettings;

  // Hitung jarak & cek subtotal keranjang untuk validasi COD
  const cartRows = unwrap(
    await supabaseAdmin
      .from('cart_items')
      .select('quantity, products(price)')
      .eq('user_id', userId),
  ) as unknown as Array<{ quantity: number; products: { price: number } | Array<{ price: number }> | null }>;

  const subtotal = (cartRows ?? []).reduce((sum, row) => {
    const product = Array.isArray(row.products) ? row.products[0] : row.products;
    return sum + row.quantity * Number(product?.price ?? 0);
  }, 0);

  const distanceKm =
    body.delivery_method === 'pickup'
      ? 0
      : body.customer_lat != null && body.customer_lng != null
        ? calculateRoadDistanceKm(settings.store_lat, settings.store_lng, body.customer_lat, body.customer_lng)
        : 1.0;

  const shipping = calculateShippingFee(body.delivery_method, distanceKm, subtotal, settings);
  if (!shipping.allowed) {
    throw new HttpError(400, 'OUT_OF_DELIVERY_RANGE', shipping.reason || 'Lokasi di luar jangkauan pengantaran');
  }

  // Validasi aturan COD
  if (body.payment_method === 'cod') {
    if (body.delivery_method === 'delivery' && distanceKm > settings.cod_max_km) {
      throw new HttpError(
        400,
        'COD_DISTANCE_EXCEEDED',
        `Pembayaran COD hanya tersedia untuk jarak maksimal ${settings.cod_max_km} km. Silakan pilih Transfer Bank atau QRIS.`,
      );
    }
    if (subtotal + shipping.fee > settings.cod_max_amount) {
      throw new HttpError(
        400,
        'COD_AMOUNT_EXCEEDED',
        `Pembayaran COD maksimal Rp ${settings.cod_max_amount.toLocaleString('id-ID')}. Silakan pilih Transfer Bank atau QRIS.`,
      );
    }
  }

  // Eksekusi transaksi atomik di RPC
  const orderId = unwrap(
    await supabaseAdmin.rpc('process_checkout', {
      p_user_id: userId,
      p_shipping_address: body.shipping_address,
      p_payment_method: body.payment_method,
      p_notes: body.notes,
      p_promo_code: body.promo_code,
    }),
  ) as string;

  // Ambil total_price hasil RPC lalu tambahkan ongkir + metadata pembayaran
  const createdOrder = unwrap(await supabaseAdmin.from('orders').select('total_price').eq('id', orderId).single()) as {
    total_price: number;
  };

  const finalTotal = Number(createdOrder.total_price) + shipping.fee;
  const initialStatus = body.payment_method === 'cod' ? 'processing' : 'pending';
  const paymentStatus = body.payment_method === 'cod' ? 'unpaid' : 'pending_verification';

  unwrap(
    await supabaseAdmin
      .from('orders')
      .update({
        total_price: finalTotal,
        status: initialStatus,
        delivery_method: body.delivery_method,
        delivery_slot: body.delivery_slot,
        customer_lat: body.customer_lat ?? null,
        customer_lng: body.customer_lng ?? null,
        distance_km: distanceKm,
        shipping_fee: shipping.fee,
        payment_provider: body.payment_provider ?? null,
        payment_proof_url: body.payment_proof_url ?? null,
        payment_status: paymentStatus,
      })
      .eq('id', orderId),
  );

  if (body.delivery_method === 'delivery') {
    await supabaseAdmin
      .from('profiles')
      .update({ address: body.shipping_address })
      .eq('id', userId)
      .is('address', null);
  }

  const order = unwrap(await supabaseAdmin.from('orders').select(ORDER_SELECT).eq('id', orderId).single());
  res.status(201).json({ data: order });
});

customerRouter.get('/orders', async (req, res) => {
  const orders = unwrap(
    await supabaseAdmin
      .from('orders')
      .select(ORDER_SELECT)
      .eq('user_id', req.auth!.id)
      .order('created_at', { ascending: false })
      .limit(100),
  );
  res.json({ data: orders });
});

customerRouter.get('/orders/:id', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const order = unwrap(
    await supabaseAdmin.from('orders').select(ORDER_SELECT).eq('id', id).eq('user_id', req.auth!.id).single(),
  );
  res.json({ data: order });
});

/** Customer hanya boleh membatalkan pesanan miliknya yang masih "pending". */
customerRouter.post('/orders/:id/cancel', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const order = unwrap(
    await supabaseAdmin.rpc('set_order_status', {
      p_order_id: id,
      p_new_status: 'cancelled',
      p_actor_id: req.auth!.id,
      p_is_admin: false,
    }),
  );
  res.json({ data: order });
});

/** Beli Lagi (Reorder): masukkan kembali item dari pesanan lama yang stoknya masih tersedia ke keranjang. */
customerRouter.post('/orders/:id/reorder', async (req, res) => {
  const { id } = uuidParam.parse(req.params);
  const userId = req.auth!.id;

  const order = unwrap(
    await supabaseAdmin
      .from('orders')
      .select('id, order_items(product_id, product_name, quantity)')
      .eq('id', id)
      .eq('user_id', userId)
      .single(),
  ) as { id: string; order_items: Array<{ product_id: string | null; product_name: string; quantity: number }> } | null;

  if (!order) throw new HttpError(404, 'NOT_FOUND', 'Pesanan tidak ditemukan');

  const added: string[] = [];
  const skipped: string[] = [];

  for (const item of order.order_items) {
    if (!item.product_id) {
      skipped.push(item.product_name);
      continue;
    }
    const { data: prod } = await supabaseAdmin
      .from('products')
      .select('id, name, stock, is_active')
      .eq('id', item.product_id)
      .maybeSingle();

    if (!prod || !prod.is_active || prod.stock <= 0) {
      skipped.push(item.product_name);
      continue;
    }

    const qtyToAdd = Math.min(item.quantity, prod.stock);
    const { data: existingCart } = await supabaseAdmin
      .from('cart_items')
      .select('id, quantity')
      .eq('user_id', userId)
      .eq('product_id', prod.id)
      .maybeSingle();

    if (existingCart) {
      const nextQty = Math.min(existingCart.quantity + qtyToAdd, prod.stock);
      await supabaseAdmin.from('cart_items').update({ quantity: nextQty }).eq('id', existingCart.id);
    } else {
      await supabaseAdmin.from('cart_items').insert({ user_id: userId, product_id: prod.id, quantity: qtyToAdd });
    }
    added.push(prod.name);
  }

  res.json({ data: { added, skipped } });
});

/* ------------------------------- Favorit Produk ------------------------------- */

customerRouter.get('/favorites', async (req, res) => {
  const rows = unwrap(
    await supabaseAdmin
      .from('favorites')
      .select('product_id, created_at, products(*)')
      .eq('user_id', req.auth!.id)
      .order('created_at', { ascending: false }),
  );
  res.json({ data: rows });
});

customerRouter.post('/favorites/:id', async (req, res) => {
  const { id: productId } = uuidParam.parse(req.params);
  const userId = req.auth!.id;

  const { data: existing } = await supabaseAdmin
    .from('favorites')
    .select('id')
    .eq('user_id', userId)
    .eq('product_id', productId)
    .maybeSingle();

  if (existing) {
    await supabaseAdmin.from('favorites').delete().eq('id', existing.id);
    return res.json({ data: { product_id: productId, is_favorite: false } });
  }

  await supabaseAdmin.from('favorites').insert({ user_id: userId, product_id: productId });
  res.json({ data: { product_id: productId, is_favorite: true } });
});
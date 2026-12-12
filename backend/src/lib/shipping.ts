export interface StoreSettings {
  store_name: string;
  store_lat: number;
  store_lng: number;
  delivery_rate_per_km: number;
  free_delivery_max_km: number;
  free_delivery_min_purchase: number;
  max_delivery_km: number;
  cod_max_km: number;
  cod_max_amount: number;
  delivery_open_hour: string;
  delivery_close_hour: string;
  seabank_account_number: string | null;
  seabank_account_name: string | null;
  jago_account_number: string | null;
  jago_account_name: string | null;
  dana_qr_url: string | null;
  gopay_qr_url: string | null;
}

/** Menghitung jarak tempuh estimasi (km) menggunakan rumus Haversine x faktor koreksi jalan 1.25 */
export function calculateRoadDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Radius bumi dalam km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = R * c;
  const roadKm = straightKm * 1.25;
  return Math.round(roadKm * 10) / 10; // bulatkan 1 angka di belakang koma
}

/** Menghitung ongkos kirim berdasarkan jarak dan pengaturan warung */
export function calculateShippingFee(
  deliveryMethod: 'delivery' | 'pickup',
  distanceKm: number,
  subtotal: number,
  settings: StoreSettings,
): { allowed: boolean; reason?: string; fee: number } {
  if (deliveryMethod === 'pickup') {
    return { allowed: true, fee: 0 };
  }

  if (distanceKm > settings.max_delivery_km) {
    return {
      allowed: false,
      reason: `Lokasi Anda (${distanceKm} km) melebihi batas maksimal pengantaran warung (${settings.max_delivery_km} km). Silakan pilih Ambil di Warung.`,
      fee: 0,
    };
  }

  if (distanceKm <= settings.free_delivery_max_km && subtotal >= settings.free_delivery_min_purchase) {
    return { allowed: true, fee: 0 };
  }

  // Tarif dihitung per km (dibulatkan ke atas per 0.5 km, kelipatan Rp 500)
  const rawFee = Math.ceil(distanceKm) * settings.delivery_rate_per_km;
  return { allowed: true, fee: Math.max(0, rawFee) };
}
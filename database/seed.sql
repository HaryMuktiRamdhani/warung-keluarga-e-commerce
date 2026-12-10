-- =====================================================================
--  WARUNG KELUARGA — seed.sql (OPSIONAL)
--  Data contoh dari website lama (12 produk + badge). Jalankan SETELAH schema.sql.
--  Stok hanya contoh (sesuai status lama: Minyak Goreng "hampir habis", Air Galon "habis").
--  Sesuaikan stok & harga lewat dashboard admin.
-- =====================================================================
insert into public.products (name, description, price, stock, category, unit, image_url, badge, is_new, is_active)
select * from (values
  ('Indomie Sukses Rasa Aceh', 'Mi instan goreng favorit keluarga, gurih dan praktis disajikan kapan saja.', 3500, 120, 'Makanan', 'bungkus', 'https://image.astronauts.cloud/product-images/2026/7/IndomieMiGorengAcehd_d3c2ff07-2537-4f53-b945-b2e5d73611cf_900x900.jpg', 'best-seller', false, true),
  ('Ikan Pindang', 'Ikan pindang segar, cocok untuk lauk pauk sehari-hari.', 6000, 40, 'Lauk Pauk', 'bungkus', 'https://image.idn.media/post/20230827/snapinstaapp-91086959-519482898762480-5158243768950902230-n-1080-899b59f0f65acad798d392c407f4ab92-c8ba261a89b01c15532e06400a0366d1.jpg', 'best-seller', false, true),
  ('Jengkol', 'Temani makan anda dengan jengkol yang segar dan nikmat.', 5000, 25, 'Lauk Pauk', 'ikat', 'https://sulselekspres.com/wp-content/uploads/2023/01/jengkol.jpg', 'promo', false, true),
  ('Minyak Goreng', 'Minyak goreng jernih untuk kebutuhan memasak sehari-hari.', 34000, 3, 'Sembako', 'pouch', 'https://filebroker-cdn.lazada.co.id/kf/Se052d058c4364613ba8c56e4d15160d61.jpg', null, false, true),
  ('Daging Ayam', 'Daging ayam segar, rekomendasi untuk sarapan setiap hari.', 19000, 15, 'Lauk Pauk', 'kg', 'https://tukuoyuk.sidoarjokab.go.id/uploads/products/5f4797cf-b1c5-4d2a-a58f-e150f3113510.jpg', 'best-seller', true, true),
  ('Kopi Sachet', 'Kopi hitam robusta pilihan, teman santai di pagi maupun malam hari.', 2000, 200, 'Minuman', 'sachet', 'https://karawangbekasi.disway.id/upload/72b4cb7b92dd420f26b076edb190c73f.jpg', null, false, true),
  ('Sabun Mandi', 'Sabun mandi dengan wangi tahan lama untuk kebersihan sehari-hari.', 4500, 60, 'Kebutuhan Harian', 'batang', 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRaFEhtHCUclQ9JQ_1i-YPmXkdSZWuTuPcqkSaetzz9FZsWYbejsFuF4LI&s=10', null, false, true),
  ('Sayuran Hijau', 'Sayuran hijau segar, cocok untuk lauk pauk sehari-hari.', 3000, 50, 'Lauk Pauk', 'ikat', 'https://images.alodokter.com/dk0z4ums3/image/upload/v1603177235/attached_image/berbagai-manfaat-sayuran-hijau-untuk-kesehatan.jpg', 'best-seller', false, true),
  ('Roti', 'Roti tawar gandum lembut, cocok untuk sarapan praktis keluarga.', 15000, 18, 'Makanan', 'bungkus', 'https://img.lazcdn.com/g/p/95df931b60fad6b4cb4ab04dc465b3be.jpg_720x720q80.jpg', 'baru', true, true),
  ('Air Mineral Galon', 'Air minum dalam kemasan galon, jernih dan higienis, siap antar.', 20000, 0, 'Minuman', 'galon', 'https://bosara.sultraprov.go.id/asset/foto_produk/product-135-swalayan-20240830030833652.jpg', null, false, true),
  ('Deterjen', 'Deterjen bubuk dengan daya bersih maksimal untuk cucian keluarga.', 17500, 35, 'Kebutuhan Harian', 'bungkus', 'https://img.lazcdn.com/g/ff/kf/S86d689866d8945b6a8e485ba98cbcbbfL.jpg_720x720q80.jpg', 'promo', false, true),
  ('Gula Pasir', 'Gula pasir putih bersih, hasil produksi petani lokal binaan.', 16000, 45, 'Sembako', 'kg', 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQO07VV_gF3Sbvc3BaTf1nbveveuXV42TP9fea2LCCuy6TA4mfTBUq8PzDN&s=10', null, false, true)
) as v(name, description, price, stock, category, unit, image_url, badge, is_new, is_active)
where not exists (select 1 from public.products);

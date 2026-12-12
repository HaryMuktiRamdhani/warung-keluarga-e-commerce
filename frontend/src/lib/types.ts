import { ReactNode } from "react";

export type Role = 'customer' | 'admin';
export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'completed' | 'cancelled';
export type PaymentMethod = 'bank_transfer' | 'qris' | 'cod';
export type DeliveryMethod = 'delivery' | 'pickup';
export type PaymentProvider = 'seabank' | 'jago' | 'dana' | 'gopay';

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  role: Role;
  avatar_url?: string | null;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  category: string;
  unit: string;
  image_url: string | null;
  badge: 'best-seller' | 'promo' | 'baru' | null;
  is_new: boolean;
  is_active: boolean;
  created_at: string;
}

export interface CartItem {
  id: string;
  product_id: string;
  quantity: number;
  product: Product;
}

export interface OrderItem {
  id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  price_at_purchase: number;
}

export interface Order {
  delivery_method: string;
  payment_provider: PaymentProvider;
  delivery_slot: ReactNode;
  shipping_fee: number;
  distance_km: number;
  id: string;
  user_id: string;
  total_amount: number;
  status: OrderStatus;
  shipping_address: string;
  payment_method: PaymentMethod;
  payment_proof_url: string | null;
  notes: string | null;
  created_at: string;
  order_items: OrderItem[];
  profiles?: { full_name: string; email: string | null; phone: string | null } | null;
}

export interface AdminStats {
  total_revenue: number;
  orders_today: number;
  pending_orders: number;
  total_products: number;
  active_products: number;
  total_customers: number;
  low_stock: { id: string; name: string; stock: number; unit: string }[];
  recent_orders: { id: string; total_amount: number; status: OrderStatus; created_at: string; customer_name: string }[];
}

export interface AdminCustomer {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  created_at: string;
  order_count: number;
  total_spent: number;
}

export interface PromoCoupon {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  promo_type: 'harian' | 'mingguan' | 'bulanan';
  discount_type: 'fixed' | 'percent';
  discount_value: number;
  max_discount?: number | null;
  min_purchase: number;
  usage_limit?: number | null;
  used_count: number;
  image_url?: string | null;
  expires_at?: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface StoreSettings {
  id: number;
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
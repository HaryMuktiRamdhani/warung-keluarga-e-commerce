export type Role = 'customer' | 'admin';
export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'completed' | 'cancelled';
export type PaymentMethod = 'bank_transfer' | 'qris' | 'cod';

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  role: Role;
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
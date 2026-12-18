export type Role = 'customer' | 'employee' | 'admin';

export interface Profile {
  id: string;
  firebase_uid: string | null;
  phone: string | null;
  name: string;
  email: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  avatar_url: string | null;
  role: Role;
  last_login: string | null;
  last_seen: string | null;
  created_at: string;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  logo_url: string;
  gallery: string[];
  discount_percent: number;
  base_grams: number;
  base_price: number;
  is_live: boolean;
  created_at: string;
}

export interface CartLine {
  product_id: string;
  grams: number;
}

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'packing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface OrderItem {
  product_id: string;
  name: string;
  image: string | null;
  grams: number;
  price: number;
}

export interface StatusEvent {
  status: OrderStatus;
  at: string;
  by: string;
  role: Role | 'system';
}

export interface Order {
  id: string;
  user_id: string;
  customer_name: string;
  phone: string;
  email: string | null;
  address: string;
  lat: number | null;
  lng: number | null;
  items: OrderItem[];
  total_items: number;
  total_grams: number;
  total_amount: number;
  payment_method: string;
  status: OrderStatus;
  status_history: StatusEvent[];
  cancel_reason: string | null;
  cancelled_by: string | null;
  cancelled_by_name: string | null;
  cancelled_by_role: Role | null;
  cancelled_at: string | null;
  delivered_by: string | null;
  delivered_by_name: string | null;
  delivered_at: string | null;
  handled_by: string | null;
  proof_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  order_id: string | null;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface Refund {
  id: string;
  user_id: string;
  order_id: string | null;
  amount: number;
  message: string;
  payment_details: string;
  images: string[];
  status: 'pending' | 'processed';
  created_at: string;
  customer_name?: string;
  customer_phone?: string;
}

export interface EmployeeSummary extends Profile {
  online: boolean;
  delivered_count: number;
  cancelled_count: number;
}

export interface EmployeeReport {
  employee: Profile & { online: boolean };
  delivered: number;
  cancelled: number;
  customers: { name: string; phone: string; orders: number }[];
  products: { name: string; grams: number; orders: number }[];
  orders: Order[];
}

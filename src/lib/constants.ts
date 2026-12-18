import type { OrderStatus } from './types';

export const APP_NAME = 'Freshikart';
export const MIN_REASON_WORDS = 8;
export const MAX_GRAMS = 50000;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB strict limit
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const STATUS_FLOW: OrderStatus[] = ['placed', 'confirmed', 'packing', 'out_for_delivery', 'delivered'];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: 'Order Placed',
  confirmed: 'Order Confirmed',
  packing: 'Packing Your Order',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const STORE = {
  name: 'Freshikart',
  owner: 'Kishan Solanki',
  address: 'WV8X+V2V, Pokaran, Rajasthan 345021',
  description:
    'Freshikart Pokaran, Rajasthan ka local fresh vegetable delivery app hai. Hum aapke ghar tak taazi aur quality sabziyan seedhe khet se sahi daam par pahunchate hain.',
  // Coordinates decoded from the plus code WV8X+V2V (Pokaran).
  lat: 26.9171,
  lng: 71.8975,
};

export function osmPinUrl(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}

export function osmSearchUrl(query: string): string {
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}`;
}

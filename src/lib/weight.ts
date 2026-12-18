import { MAX_GRAMS } from './constants';

/** Price for a quantity in grams, based on the admin's base weight and base price. */
export function priceForGrams(grams: number, baseGrams: number, basePrice: number): number {
  if (!Number.isFinite(grams) || grams <= 0 || !Number.isFinite(baseGrams) || baseGrams <= 0 || !Number.isFinite(basePrice) || basePrice < 0) {
    return 0;
  }
  return Math.round((grams / baseGrams) * basePrice);
}

/** Quantity in grams that a given rupee amount buys. */
export function gramsForPrice(price: number, baseGrams: number, basePrice: number): number {
  if (!Number.isFinite(price) || price <= 0 || basePrice <= 0) return 0;
  return Math.min(MAX_GRAMS, Math.round((price / basePrice) * baseGrams));
}

export function kgText(grams: number): string {
  if (grams <= 0) return '';
  return String(Number((grams / 1000).toFixed(3)));
}

export function isValidGrams(grams: number): boolean {
  return Number.isInteger(grams) && grams >= 1 && grams <= MAX_GRAMS;
}

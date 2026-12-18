import { HttpError, isValidBucketUrl, num, optionalStr, str, strArray } from './http';

function imageUrl(value: unknown, field: string): string {
  const url = str(value, field, 10, 700);
  if (!isValidBucketUrl(url, 'product-images')) throw new HttpError(400, `${field} is invalid.`);
  return url;
}

/** Validates an admin product payload. With partial=true only the supplied fields are returned. */
export function parseProduct(body: Record<string, unknown>, partial: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const has = (key: string): boolean => !partial || body[key] !== undefined;

  if (has('name')) out.name = str(body.name, 'Name', 2, 80);
  if (has('description')) out.description = optionalStr(body.description, 1000, true);
  if (has('logo_url')) out.logo_url = imageUrl(body.logo_url, 'Main image');
  if (has('gallery')) {
    const gallery = strArray(body.gallery, 'Gallery', 3);
    out.gallery = gallery.map((g) => imageUrl(g, 'Gallery image'));
  }
  if (has('discount_percent')) out.discount_percent = Math.round(num(body.discount_percent ?? 0, 'Discount', 0, 90));

  if (has('base_grams')) {
    out.base_grams = Math.round(num(body.base_grams, 'Weight', 1, 100000));
  } else if (!partial && (body.base_kg !== undefined || body.base_gram !== undefined)) {
    const kgGrams = body.base_kg !== undefined ? Math.round(num(body.base_kg, 'Weight (KG)', 0, 100) * 1000) : 0;
    const rawGram = body.base_gram !== undefined ? Math.round(num(body.base_gram, 'Weight (Gram)', 0, 100000)) : 0;
    const total = kgGrams > 0 ? kgGrams : rawGram;
    if (total < 1 || total > 100000) throw new HttpError(400, 'Weight is invalid.');
    out.base_grams = total;
  }

  if (has('base_price')) out.base_price = num(body.base_price, 'Price', 0.01, 1000000);
  if (has('is_live')) out.is_live = body.is_live === true;
  return out;
}

import { ImagePlus, X } from 'lucide-react';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import type { Product } from '@/lib/types';
import { uploadImage } from '@/lib/upload';
import { kgText } from '@/lib/weight';

interface Props {
  product: Product | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ProductForm({ product, onClose, onSaved }: Props) {
  const [name, setName] = useState(product?.name ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [logo, setLogo] = useState(product?.logo_url ?? '');
  const [gallery, setGallery] = useState<string[]>(product?.gallery ?? []);
  const [discount, setDiscount] = useState(String(product?.discount_percent ?? 0));
  const [kg, setKg] = useState(product ? kgText(product.base_grams) : '1');
  const [gram, setGram] = useState(String(product?.base_grams ?? 1000));
  const [price, setPrice] = useState(product ? String(Number(product.base_price)) : '');
  const [live, setLive] = useState(product?.is_live ?? true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function onKg(value: string) {
    const text = value.replace(',', '.');
    setKg(text);
    const n = parseFloat(text);
    setGram(Number.isFinite(n) && n > 0 ? String(Math.round(n * 1000)) : '');
  }

  function onGram(value: string) {
    const text = value.replace(/[^\d]/g, '');
    setGram(text);
    const n = parseInt(text, 10);
    setKg(Number.isFinite(n) && n > 0 ? kgText(n) : '');
  }

  async function pick(files: FileList | null, target: 'logo' | 'gallery') {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      if (target === 'logo') {
        setLogo(await uploadImage('product-images', files[0]));
      } else {
        const room = 3 - gallery.length;
        const urls = await Promise.all(Array.from(files).slice(0, room).map((f) => uploadImage('product-images', f)));
        setGallery((g) => [...g, ...urls].slice(0, 3));
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  const baseGrams = parseInt(gram, 10);
  const basePrice = parseFloat(price);
  const valid =
    name.trim().length >= 2 && !!logo && baseGrams > 0 && Number.isFinite(basePrice) && basePrice > 0 && !uploading && !saving;

  async function save() {
    setSaving(true);
    setError('');
    try {
      const body = {
        name,
        description,
        logo_url: logo,
        gallery,
        discount_percent: Number(discount) || 0,
        base_grams: baseGrams,
        base_price: basePrice,
        is_live: live,
      };
      if (product) await api(`/api/admin/products/${product.id}`, { method: 'PATCH', body });
      else await api('/api/admin/products', { method: 'POST', body });
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-ink/50 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={product ? 'Edit vegetable' : 'Add vegetable'}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-brand">{product ? 'Edit vegetable' : 'Add vegetable'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-brand/15 text-brand">
            <X size={18} />
          </button>
        </div>
        <div className="mt-4 space-y-4">
          <div>
            <span className="mb-1 block text-sm font-bold text-brand">Logo (main image on Home)</span>
            <label className="flex h-32 w-32 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-brand/30 text-brand">
              {logo ? (
                <img src={logo} alt="Logo" className="h-full w-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-1 text-sm font-bold">
                  <ImagePlus size={24} /> Add image
                </span>
              )}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void pick(e.target.files, 'logo')} />
            </label>
          </div>
          <div>
            <span className="mb-1 block text-sm font-bold text-brand">Gallery images (up to 3)</span>
            <div className="flex gap-2">
              {gallery.map((url, i) => (
                <div key={url} className="relative h-24 w-24 overflow-hidden rounded-xl border-2 border-brand/15">
                  <img src={url} alt={`Gallery ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setGallery(gallery.filter((_, idx) => idx !== i))}
                    aria-label={`Remove gallery image ${i + 1}`}
                    className="absolute right-0.5 top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-brand"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              {gallery.length < 3 && (
                <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand/30 text-brand">
                  <ImagePlus size={22} />
                  <span className="text-xs font-bold">Add</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => void pick(e.target.files, 'gallery')} />
                </label>
              )}
            </div>
          </div>
          {uploading && <p className="text-sm font-bold text-brand">Uploading…</p>}
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-brand">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tomato" className="field" />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-brand">KG</span>
              <input value={kg} onChange={(e) => onKg(e.target.value)} inputMode="decimal" className="field text-center" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-brand">Gram</span>
              <input value={gram} onChange={(e) => onGram(e.target.value)} inputMode="numeric" className="field text-center" />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-brand">Price ₹</span>
              <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" className="field text-center font-bold" />
            </label>
          </div>
          <p className="-mt-2 text-xs font-semibold text-brand/70">Price is the exact amount for this weight, e.g. 1 kg = ₹85 or 25 g = ₹30.</p>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-brand">Discount badge (%)</span>
            <input value={discount} onChange={(e) => setDiscount(e.target.value.replace(/[^\d]/g, '').slice(0, 2))} inputMode="numeric" className="field" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-brand">Description</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="field resize-none" />
          </label>
          <div className="flex items-center justify-between rounded-xl border-2 border-brand/15 px-4 py-3">
            <span className="text-base font-extrabold text-brand">{live ? 'Live' : 'Offline'}</span>
            <button
              type="button"
              role="switch"
              aria-checked={live}
              aria-label="Live or offline"
              onClick={() => setLive(!live)}
              className={`relative h-8 w-14 rounded-full transition-colors ${live ? 'bg-leaf' : 'bg-brand/25'}`}
            >
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${live ? 'left-7' : 'left-1'}`} />
            </button>
          </div>
          {error && <p role="alert" className="text-sm font-bold text-ink">{error}</p>}
          <button type="button" disabled={!valid} onClick={() => void save()} className="btn-primary w-full text-lg">
            {saving ? 'Saving…' : product ? 'Save changes' : 'Add vegetable'}
          </button>
        </div>
      </div>
    </div>
  );
}

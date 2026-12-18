import { useState } from 'react';
import { MAX_GRAMS } from '@/lib/constants';
import { gramsForPrice, kgText, priceForGrams } from '@/lib/weight';

interface Props {
  baseGrams: number;
  basePrice: number;
  initialGrams: number;
  /** Called with the quantity in grams, or 0 when the inputs are empty or invalid. */
  onChange: (grams: number) => void;
  compact?: boolean;
}

type Source = 'kg' | 'g' | 'p';

/** Three linked inputs (KG, Gram, Price). Editing any one recalculates the other two from the admin's base rate. */
export function WeightPriceInputs({ baseGrams, basePrice, initialGrams, onChange, compact = false }: Props) {
  const [kg, setKg] = useState(kgText(initialGrams));
  const [gram, setGram] = useState(String(initialGrams));
  const [price, setPrice] = useState(String(priceForGrams(initialGrams, baseGrams, basePrice)));

  function apply(source: Source, raw: string) {
    const text = raw.replace(',', '.');
    if (source === 'kg') setKg(text);
    if (source === 'g') setGram(text);
    if (source === 'p') setPrice(text);

    const value = parseFloat(text);
    let grams = 0;
    if (Number.isFinite(value) && value > 0) {
      if (source === 'kg') grams = Math.round(value * 1000);
      if (source === 'g') grams = Math.round(value);
      if (source === 'p') grams = gramsForPrice(value, baseGrams, basePrice);
    }
    grams = Math.min(grams, MAX_GRAMS);

    if (grams === 0) {
      if (source !== 'kg') setKg('');
      if (source !== 'g') setGram('');
      if (source !== 'p') setPrice('');
      onChange(0);
      return;
    }

    if (source !== 'kg') setKg(kgText(grams));
    if (source !== 'g') setGram(String(grams));
    if (source !== 'p') setPrice(String(priceForGrams(grams, baseGrams, basePrice)));
    onChange(grams);
  }

  const box = compact ? 'w-[64px] px-2 py-2 text-center text-base' : 'w-full px-3 py-3 text-center text-lg';
  const label = 'mb-1 block text-center text-xs font-bold text-brand';

  return (
    <div className={`flex ${compact ? 'gap-1.5' : 'gap-3'}`}>
      <label className={compact ? '' : 'flex-1'}>
        <span className={label}>KG</span>
        <input
          inputMode="decimal"
          value={kg}
          onChange={(e) => apply('kg', e.target.value)}
          className={`field ${box}`}
          aria-label="Kilograms"
        />
      </label>
      <label className={compact ? '' : 'flex-1'}>
        <span className={label}>Gram</span>
        <input
          inputMode="numeric"
          value={gram}
          onChange={(e) => apply('g', e.target.value)}
          className={`field ${box}`}
          aria-label="Grams"
        />
      </label>
      <label className={compact ? '' : 'flex-1'}>
        <span className={label}>Price ₹</span>
        <input
          inputMode="numeric"
          value={price}
          onChange={(e) => apply('p', e.target.value)}
          className={`field ${box} font-bold`}
          aria-label="Price in rupees"
        />
      </label>
    </div>
  );
}

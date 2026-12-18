import { Link } from 'react-router-dom';
import type { Product } from '@/lib/types';

interface Props {
  product: Product;
  added: boolean;
  onAdd: (product: Product) => void;
}

/** Home grid card: photo, corner discount badge, name and Add button only (no weights). */
export function ProductCard({ product, added, onAdd }: Props) {
  return (
    <article className="overflow-hidden rounded-3xl border-2 border-brand/10 bg-white shadow-card">
      <Link to={`/product/${product.id}`} className="relative block aspect-square bg-brand/5" aria-label={`View ${product.name}`}>
        <img src={product.logo_url} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
        {product.discount_percent > 0 && (
          <span className="absolute left-0 top-0 rounded-br-2xl bg-sunrise px-3 py-1.5 text-xs font-extrabold text-white">
            {product.discount_percent}% OFF
          </span>
        )}
      </Link>
      <div className="p-3">
        <h3 className="truncate text-base font-bold text-brand">{product.name}</h3>
        <button
          type="button"
          onClick={() => onAdd(product)}
          disabled={added}
          className="btn-primary mt-2 w-full !py-2 text-base"
        >
          {added ? 'Added' : 'Add'}
        </button>
      </div>
    </article>
  );
}

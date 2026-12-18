import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Heart, Share2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { WeightPriceInputs } from '@/components/WeightPriceInputs';
import { formatWeight, rupees } from '@/lib/format';
import { priceForGrams } from '@/lib/weight';
import { useAuth } from '@/providers/AuthProvider';
import { useCart } from '@/providers/CartProvider';
import { useProducts } from '@/providers/ProductsProvider';
import { useToast } from '@/providers/ToastProvider';

const FAV_KEY = 'freshikart_favorites_v1';

function readFavorites(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(FAV_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export default function ProductPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const { byId, loading } = useProducts();
  const { signedIn, profile } = useAuth();
  const { set } = useCart();

  const product = byId.get(id);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [grams, setGrams] = useState(0);
  const [favorite, setFavorite] = useState(false);

  useEffect(() => {
    setFavorite(readFavorites().includes(id));
  }, [id]);

  useEffect(() => {
    if (product) setGrams(product.base_grams);
  }, [product]);

  const images = useMemo(() => {
    if (!product) return [];
    return product.gallery.length > 0 ? product.gallery.slice(0, 3) : [product.logo_url];
  }, [product]);

  function go(step: number) {
    if (images.length < 2) return;
    setDirection(step);
    setIndex((i) => (i + step + images.length) % images.length);
  }

  function toggleFavorite() {
    const list = readFavorites();
    const next = list.includes(id) ? list.filter((v) => v !== id) : [...list, id];
    window.localStorage.setItem(FAV_KEY, JSON.stringify(next));
    setFavorite(next.includes(id));
  }

  async function share() {
    if (!product) return;
    const url = window.location.href;
    const text = `${product.name} on Freshikart`;
    try {
      if (navigator.share) await navigator.share({ title: text, text, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.show('Link copied');
      }
    } catch {
      /* share dismissed */
    }
  }

  if (!product) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-6 text-center">
        {loading ? (
          <div className="skeleton h-64 w-full" />
        ) : (
          <>
            <p className="text-xl font-bold text-brand">This vegetable is no longer available</p>
            <button type="button" onClick={() => navigate('/', { replace: true })} className="btn-primary mt-5">
              Back to Home
            </button>
          </>
        )}
      </main>
    );
  }

  const price = priceForGrams(grams, product.base_grams, product.base_price);

  function orderNow() {
    if (!product || grams <= 0) return;
    set(product.id, grams, true);
    navigate(signedIn && profile ? '/cart' : '/login?next=/cart');
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md bg-white pb-40">
      <div className="relative aspect-square w-full overflow-hidden bg-brand/5">
        <AnimatePresence initial={false} custom={direction} mode="popLayout">
          <motion.div
            key={index}
            custom={direction}
            className="absolute inset-0"
            initial={{ x: direction * 80, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: direction * -80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.25}
            onDragEnd={(_, info) => {
              if (info.offset.x < -60) go(1);
              else if (info.offset.x > 60) go(-1);
            }}
          >
            <img src={images[index]} alt={product.name} draggable={false} className="h-full w-full object-cover" />
          </motion.div>
        </AnimatePresence>
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Back"
          className="absolute left-3 top-[calc(env(safe-area-inset-top)+12px)] flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand shadow-card"
        >
          <ChevronLeft size={26} />
        </button>
        <div className="absolute right-3 top-[calc(env(safe-area-inset-top)+12px)] flex gap-2">
          <button
            type="button"
            onClick={() => void share()}
            aria-label="Share"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand shadow-card"
          >
            <Share2 size={20} />
          </button>
          <button
            type="button"
            onClick={toggleFavorite}
            aria-label={favorite ? 'Remove from favourites' : 'Add to favourites'}
            aria-pressed={favorite}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand shadow-card"
          >
            <Heart size={20} className={favorite ? 'fill-sunrise text-sunrise' : ''} />
          </button>
        </div>
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous image"
              className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-brand shadow-card"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next image"
              className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-brand shadow-card"
            >
              <ChevronRight size={22} />
            </button>
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2" role="tablist" aria-label="Images">
              {images.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-label={`Image ${i + 1}`}
                  onClick={() => {
                    setDirection(i > index ? 1 : -1);
                    setIndex(i);
                  }}
                  className={`h-2.5 rounded-full transition-all ${i === index ? 'w-6 bg-brand' : 'w-2.5 bg-white'}`}
                />
              ))}
            </div>
          </>
        )}
        {product.discount_percent > 0 && (
          <span className="absolute bottom-0 left-0 rounded-tr-2xl bg-sunrise px-3 py-1.5 text-sm font-extrabold text-white">
            {product.discount_percent}% OFF
          </span>
        )}
      </div>
      <section className="px-5 pt-5">
        <h1 className="text-3xl font-extrabold text-brand">{product.name}</h1>
        <p className="mt-1 text-xl font-bold text-brand">
          {rupees(product.base_price)}
          <span className="text-base font-semibold text-brand/70"> / {formatWeight(product.base_grams)}</span>
        </p>
        {product.description && <p className="mt-4 text-base leading-relaxed text-ink">{product.description}</p>}
      </section>
      <div
        className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md border-t-2 border-brand/10 bg-white px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-bar"
        aria-label="Order"
      >
        <div className="flex items-end gap-2">
          <WeightPriceInputs
            key={product.id}
            compact
            baseGrams={product.base_grams}
            basePrice={product.base_price}
            initialGrams={product.base_grams}
            onChange={setGrams}
          />
          <button type="button" onClick={orderNow} disabled={grams <= 0} className="btn-primary min-w-0 flex-1 !px-3 !py-3 text-base">
            ORDER NOW
          </button>
        </div>
        <p className="mt-1.5 text-center text-sm font-bold text-brand">
          {grams > 0 ? `${formatWeight(grams)} · ${rupees(price)}` : 'Enter a quantity'}
        </p>
      </div>
    </main>
  );
}

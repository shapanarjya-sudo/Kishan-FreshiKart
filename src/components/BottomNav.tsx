import { motion } from 'framer-motion';
import { ClipboardList, Home, ShoppingBag, User, type LucideIcon } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useCart } from '@/providers/CartProvider';

interface Tab {
  href: string;
  label: string;
  Icon: LucideIcon;
  match: (path: string) => boolean;
}

const TABS: Tab[] = [
  { href: '/', label: 'Home', Icon: Home, match: (p) => p === '/' },
  { href: '/cart', label: 'Cart', Icon: ShoppingBag, match: (p) => p.startsWith('/cart') },
  { href: '/orders', label: 'Orders', Icon: ClipboardList, match: (p) => p.startsWith('/orders') },
  { href: '/profile', label: 'Profile', Icon: User, match: (p) => p.startsWith('/profile') },
];

const BAR_HEIGHT = 64;

export function BottomNav() {
  const { pathname: path } = useLocation();
  const { count } = useCart();
  const hidden = path.startsWith('/product/');
  const found = TABS.findIndex((t) => t.match(path));
  const active = found === -1 ? 0 : found;
  const showBulge = found !== -1;
  const center = `${active * 25 + 12.5}%`;

  if (hidden) return null;

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <defs>
          <filter id="liquid" x="-10%" y="-80%" width="120%" height="240%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10"
              result="goo"
            />
          </filter>
        </defs>
      </svg>
      <div className="relative" style={{ height: BAR_HEIGHT, filter: 'drop-shadow(0 -3px 8px rgba(15,106,60,0.16))' }}>
        <div className="absolute inset-0" style={{ filter: 'url(#liquid)' }}>
          <div className="absolute -inset-x-6 bottom-[-40px] top-0 bg-white" />
          {showBulge && (
            <>
              <motion.div
                aria-hidden="true"
                className="absolute h-[58px] w-[58px] rounded-full bg-white"
                style={{ top: -20, marginLeft: -29 }}
                initial={false}
                animate={{ left: center, scale: [1, 1.18, 1] }}
                transition={{
                  left: { type: 'spring', stiffness: 380, damping: 17, mass: 0.9 },
                  scale: { duration: 0.5, times: [0, 0.4, 1] },
                }}
              />
              <motion.div
                aria-hidden="true"
                className="absolute h-[40px] w-[40px] rounded-full bg-white"
                style={{ top: -8, marginLeft: -20 }}
                initial={false}
                animate={{ left: center }}
                transition={{ type: 'spring', stiffness: 150, damping: 15, mass: 1.2 }}
              />
            </>
          )}
        </div>
        <ul className="relative grid h-full grid-cols-4">
          {TABS.map(({ href, label, Icon }, index) => {
            const isActive = showBulge && index === active;
            return (
              <li key={href} className="relative">
                <Link
                  to={href}
                  aria-current={isActive ? 'page' : undefined}
                  className="flex h-full flex-col items-center justify-end pb-2 text-brand"
                >
                  <motion.span
                    data-cart-target={href === '/cart' ? 'true' : undefined}
                    className="relative flex h-7 w-7 items-center justify-center"
                    animate={{ y: isActive ? -16 : 0, scale: isActive ? 1.12 : 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 16 }}
                  >
                    <Icon size={24} strokeWidth={isActive ? 2.6 : 2} className={isActive ? '' : 'opacity-70'} />
                    {href === '/cart' && count > 0 && (
                      <motion.span
                        key={count}
                        initial={{ scale: 0.4 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 600, damping: 12 }}
                        className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-sunrise px-1 text-[11px] font-bold leading-none text-white"
                      >
                        {count}
                      </motion.span>
                    )}
                  </motion.span>
                  <span className={`text-xs ${isActive ? 'font-extrabold' : 'font-semibold opacity-70'}`}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

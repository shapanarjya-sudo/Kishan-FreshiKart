import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { BottomNav } from './BottomNav';
import { CartBar } from './CartBar';
import { FlyToCart } from './FlyToCart';

const NO_CUSTOMER_CHROME = ['/admin', '/employee', '/login'];

export function isStaffOrLogin(path: string): boolean {
  return NO_CUSTOMER_CHROME.some((p) => path === p || path.startsWith(`${p}/`));
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname: path } = useLocation();
  const chromeless = isStaffOrLogin(path);

  return (
    <>
      {children}
      {!chromeless && (
        <>
          <CartBar />
          <BottomNav />
          <FlyToCart />
        </>
      )}
    </>
  );
}

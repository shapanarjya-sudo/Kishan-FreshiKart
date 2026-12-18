import type { ReactNode } from 'react';
import { AuthProvider } from '@/providers/AuthProvider';
import { CartProvider } from '@/providers/CartProvider';
import { ProductsProvider } from '@/providers/ProductsProvider';
import { ToastProvider } from '@/providers/ToastProvider';
import { AppShell } from './AppShell';
import { PwaRegister } from './PwaRegister';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <ProductsProvider>
          <CartProvider>
            <AppShell>{children}</AppShell>
            <PwaRegister />
          </CartProvider>
        </ProductsProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

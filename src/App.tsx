import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProviders } from '@/components/AppProviders';
import AdminPage from '@/pages/AdminPage';
import CartPage from '@/pages/CartPage';
import EmployeePage from '@/pages/EmployeePage';
import HomePage from '@/pages/HomePage';
import LoginPage from '@/pages/LoginPage';
import NotificationsPage from '@/pages/NotificationsPage';
import OrdersPage from '@/pages/OrdersPage';
import ProductPage from '@/pages/ProductPage';
import ProfilePage from '@/pages/ProfilePage';

export default function App() {
  return (
    <BrowserRouter>
      <AppProviders>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/product/:id" element={<ProductPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/employee" element={<EmployeePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppProviders>
    </BrowserRouter>
  );
}

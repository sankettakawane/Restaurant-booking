import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AdminLayout } from './layouts/AdminLayout.jsx';
import { OwnerLayout } from './layouts/OwnerLayout.jsx';
import { PublicLayout } from './layouts/PublicLayout.jsx';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage.jsx';
import { AdminRestaurantsPage } from './pages/admin/AdminRestaurantsPage.jsx';
import { AdminUsersPage } from './pages/admin/AdminUsersPage.jsx';
import { BookingConfirmationPage } from './pages/customer/BookingConfirmationPage.jsx';
import { CustomerDashboardPage } from './pages/customer/CustomerDashboardPage.jsx';
import { ProfilePage } from './pages/customer/ProfilePage.jsx';
import { OwnerBookingsPage } from './pages/owner/OwnerBookingsPage.jsx';
import { OwnerCustomersPage } from './pages/owner/OwnerCustomersPage.jsx';
import { OwnerOverviewPage } from './pages/owner/OwnerOverviewPage.jsx';
import { OwnerRestaurantFormPage } from './pages/owner/OwnerRestaurantFormPage.jsx';
import { OwnerRestaurantsPage } from './pages/owner/OwnerRestaurantsPage.jsx';
import { OwnerTablesPage } from './pages/owner/OwnerTablesPage.jsx';
import { ForgotPasswordPage } from './pages/public/ForgotPasswordPage.jsx';
import { HomePage } from './pages/public/HomePage.jsx';
import { LoginPage } from './pages/public/LoginPage.jsx';
import { RegisterPage } from './pages/public/RegisterPage.jsx';
import { ResetPasswordPage } from './pages/public/ResetPasswordPage.jsx';
import { RestaurantDetailPage } from './pages/public/RestaurantDetailPage.jsx';
import { RestaurantsPage } from './pages/public/RestaurantsPage.jsx';
import { ProtectedRoute } from './routes/ProtectedRoute.jsx';
import { RoleRoute } from './routes/RoleRoute.jsx';
import { ROLES } from './utils/constants.js';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <NotificationProvider>
            <Routes>
              {/* Public & Customer Layout */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/restaurants" element={<RestaurantsPage />} />
                <Route path="/restaurants/:id" element={<RestaurantDetailPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />

                <Route element={<ProtectedRoute />}>
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route element={<RoleRoute allowedRoles={[ROLES.CUSTOMER]} />}>
                    <Route path="/dashboard" element={<CustomerDashboardPage />} />
                    <Route
                      path="/bookings/confirmation/:id"
                      element={<BookingConfirmationPage />}
                    />
                  </Route>
                </Route>
              </Route>

              {/* Restaurant Owner Dashboard Layout */}
              <Route element={<ProtectedRoute />}>
                <Route element={<RoleRoute allowedRoles={[ROLES.OWNER, ROLES.SUPER_ADMIN]} />}>
                  <Route path="/owner" element={<OwnerLayout />}>
                    <Route index element={<OwnerOverviewPage />} />
                    <Route path="restaurants" element={<OwnerRestaurantsPage />} />
                    <Route path="restaurants/new" element={<OwnerRestaurantFormPage />} />
                    <Route path="restaurants/:id/edit" element={<OwnerRestaurantFormPage />} />
                    <Route path="tables" element={<OwnerTablesPage />} />
                    <Route path="bookings" element={<OwnerBookingsPage />} />
                    <Route path="customers" element={<OwnerCustomersPage />} />
                    <Route path="profile" element={<ProfilePage />} />
                  </Route>
                </Route>
              </Route>

              {/* Super Admin Dashboard Layout */}
              <Route element={<ProtectedRoute />}>
                <Route element={<RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]} />}>
                  <Route path="/admin" element={<AdminLayout />}>
                    <Route index element={<AdminOverviewPage />} />
                    <Route path="users" element={<AdminUsersPage />} />
                    <Route path="restaurants" element={<AdminRestaurantsPage />} />
                    <Route path="profile" element={<ProfilePage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </NotificationProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

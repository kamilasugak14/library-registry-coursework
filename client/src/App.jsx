/**
 * Маршрутизація застосунку. Сторінки адмін-панелі та кабінету захищено ProtectedRoute;
 * адміністративні сторінки завантажуються окремим фрагментом (lazy) лише за потреби.
 * @module App
 */
import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AdminLayout } from './components/layout/AdminLayout.jsx';
import { Layout } from './components/layout/Layout.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { Spinner } from './components/ui.jsx';
import { MyLibrariesPage, MyReviewsPage, ProfilePage, SavedPage } from './pages/AccountPages.jsx';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  UnsubscribePage,
} from './pages/AuthPages.jsx';
import CatalogPage from './pages/CatalogPage.jsx';
import ComparePage, { NotFoundPage } from './pages/ComparePage.jsx';
import HomePage from './pages/HomePage.jsx';
import LibraryFormPage from './pages/LibraryFormPage.jsx';
import LibraryPage from './pages/LibraryPage.jsx';

const ModerationPage = lazy(() => import('./pages/admin/ModerationPage.jsx'));
const UsersPage = lazy(() => import('./pages/admin/UsersPage.jsx'));
const StatsPage = lazy(() => import('./pages/admin/StatsPage.jsx'));
const AuditPage = lazy(() => import('./pages/admin/AuditPage.jsx'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage.jsx'));

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="catalog" element={<CatalogPage />} />
          <Route path="libraries/:id" element={<LibraryPage />} />
          <Route path="compare" element={<ComparePage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="unsubscribe" element={<UnsubscribePage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="libraries/new" element={<LibraryFormPage />} />
            <Route path="libraries/:id/edit" element={<LibraryFormPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="my/libraries" element={<MyLibrariesPage />} />
            <Route path="my/reviews" element={<MyReviewsPage />} />
            <Route path="saved" element={<SavedPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route element={<ProtectedRoute requiredRole="admin" />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route path="moderation" element={<ModerationPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="stats" element={<StatsPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}

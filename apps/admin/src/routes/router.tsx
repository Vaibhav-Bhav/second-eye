import { lazy } from 'react';
import { createBrowserRouter } from 'react-router';
import AdminLayout from '../components/layout/AdminLayout';
import ProtectedRoute from '../components/auth/ProtectedRoute';
import Login from '../pages/Login';
import ForgotPassword from '../pages/ForgotPassword';

// Lazy-loaded pages — code-split per route, loaded on demand.
// Login stays eager (it's the entry point users see first).
const Dashboard = lazy(() => import('../pages/Dashboard'));
const Products = lazy(() => import('../pages/Products'));
const Models3D = lazy(() => import('../pages/Models3D'));
const ArchivedProducts = lazy(() => import('../pages/ArchivedProducts'));
const ProductForm = lazy(() => import('../pages/ProductForm'));
const Inventory = lazy(() => import('../pages/Inventory'));
const StockTransfers = lazy(() => import('../pages/StockTransfers'));
const OfflineBilling = lazy(() => import('../pages/OfflineBilling'));
const EyeCheckup = lazy(() => import('../pages/EyeCheckup'));
const Orders = lazy(() => import('../pages/Orders'));
const Prescriptions = lazy(() => import('../pages/Prescriptions'));
const Reports = lazy(() => import('../pages/Reports'));
const Offers = lazy(() => import('../pages/Offers'));
const ReviewModeration = lazy(() => import('../pages/ReviewModeration'));
const ManagerManagement = lazy(() => import('../pages/ManagerManagement'));
const Settings = lazy(() => import('../pages/Settings'));
const NotFound = lazy(() => import('../pages/NotFound'));

export const router = createBrowserRouter([
  // Public — Login and Forgot Password
  { path: '/login', element: <Login /> },
  { path: '/forgot-password', element: <ForgotPassword /> },

  // Protected — all routes require auth + Owner/Branch Manager role
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          // Accessible to both Owner and Branch Manager
          { path: '/', element: <Dashboard /> },
          { path: '/products', element: <Products /> },
          { path: '/models-3d', element: <Models3D /> },
          { path: '/products/archived', element: <ArchivedProducts /> },
          { path: '/products/new', element: <ProductForm /> },
          { path: '/products/:id/edit', element: <ProductForm /> },
          { path: '/inventory', element: <Inventory /> },
          { path: '/inventory/transfers', element: <StockTransfers /> },
          { path: '/billing/offline-sale', element: <OfflineBilling /> },
          { path: '/eye-checkup', element: <EyeCheckup /> },
          { path: '/orders', element: <Orders /> },
          { path: '/prescriptions', element: <Prescriptions /> },
          { path: '/offers', element: <Offers /> },
          { path: '/reviews', element: <ReviewModeration /> },
          { path: '/reports', element: <Reports /> },

          // Owner-only routes
          {
            element: <ProtectedRoute allowedRoles={['Owner']} />,
            children: [
              { path: '/settings', element: <Settings /> },
              { path: '/managers', element: <ManagerManagement /> },
            ],
          },

          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]);

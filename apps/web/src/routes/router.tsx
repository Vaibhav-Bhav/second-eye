import { createBrowserRouter, Navigate } from 'react-router';
import SiteLayout from '../components/layout/SiteLayout';
import ProtectedRoute from '../components/auth/ProtectedRoute';
import Home from '../pages/Home';
import ProductListing from '../pages/ProductListing';
import ProductDetail from '../pages/ProductDetail';
import Cart from '../pages/Cart';
import Wishlist from '../pages/Wishlist';
import Checkout from '../pages/Checkout';
import OrderHistory from '../pages/OrderHistory';
import OrderDetail from '../pages/OrderDetail';
import OrderSuccess from '../pages/OrderSuccess';
import Profile from '../pages/Profile';
import Login from '../pages/Login';
import Register from '../pages/Register';
import ForgotPassword from '../pages/ForgotPassword';
import FaceShapeAI from '../pages/FaceShapeAI';
import Compare from '../pages/Compare';
import EyeTestRequest from '../pages/EyeTestRequest';
import StoreLocator from '../pages/StoreLocator';
import NotFound from '../pages/NotFound';
import VirtualTryOn from '../pages/VirtualTryOn';
import PrivacyPolicy from '../pages/PrivacyPolicy';
import TermsConditions from '../pages/TermsConditions';
import Disclaimer from '../pages/Disclaimer';
import AuthCallback from '../pages/AuthCallback';

export const router = createBrowserRouter([
  // Auth pages — no SiteLayout (full-screen)
  { path: '/login', element: <Login /> },
  { path: '/register', element: <Register /> },
  { path: '/forgot-password', element: <ForgotPassword /> },
  { path: '/auth/callback', element: <AuthCallback /> },
  { path: '/virtual-try-on', element: <VirtualTryOn /> },

  // Public routes — wrapped in SiteLayout
  {
    element: <SiteLayout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/products', element: <ProductListing /> },
      { path: '/products/:id', element: <ProductDetail /> },
      { path: '/compare', element: <Compare /> },
      { path: '/face-shape-ai', element: <FaceShapeAI /> },
      { path: '/stores', element: <StoreLocator /> },
      { path: '/eye-test-request', element: <EyeTestRequest /> },
      { path: '/cart', element: <Cart /> },

      // Legal & Policy pages
      { path: '/privacy-policy', element: <PrivacyPolicy /> },
      { path: '/privacy', element: <Navigate to="/privacy-policy" replace /> },
      { path: '/terms-conditions', element: <TermsConditions /> },
      { path: '/terms', element: <Navigate to="/terms-conditions" replace /> },
      { path: '/disclaimer', element: <Disclaimer /> },

      // Protected routes — require customer login
      {
        element: <ProtectedRoute />,
        children: [
          { path: '/wishlist', element: <Wishlist /> },
          { path: '/checkout', element: <Checkout /> },
          { path: '/order-success/:orderId', element: <OrderSuccess /> },
          { path: '/orders', element: <OrderHistory /> },
          { path: '/orders/:id', element: <OrderDetail /> },
          { path: '/profile', element: <Profile /> },
        ],
      },

      { path: '*', element: <NotFound /> },
    ],
  },
]);

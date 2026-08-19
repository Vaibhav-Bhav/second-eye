import { createBrowserRouter } from 'react-router';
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
import Profile from '../pages/Profile';
import Login from '../pages/Login';
import Register from '../pages/Register';
import FaceShapeAI from '../pages/FaceShapeAI';
import Compare from '../pages/Compare';
import EyeTestRequest from '../pages/EyeTestRequest';
import StoreLocator from '../pages/StoreLocator';
import NotFound from '../pages/NotFound';

export const router = createBrowserRouter([
  // Auth pages — no SiteLayout (full-screen)
  { path: '/login', element: <Login /> },
  { path: '/register', element: <Register /> },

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

      // Protected routes — require customer login
      // Cart deliberately excluded: guests can build a cart (CartContext is
      // localStorage-backed, no auth check), matching the reference pattern —
      // login is only required at /checkout, not to view the cart itself.
      {
        element: <ProtectedRoute />,
        children: [
          { path: '/wishlist', element: <Wishlist /> },
          { path: '/checkout', element: <Checkout /> },
          { path: '/orders', element: <OrderHistory /> },
          { path: '/orders/:id', element: <OrderDetail /> },
          { path: '/profile', element: <Profile /> },
        ],
      },

      { path: '*', element: <NotFound /> },
    ],
  },
]);

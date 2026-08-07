import { createBrowserRouter } from 'react-router';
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
  { path: '/', element: <Home /> },
  { path: '/products', element: <ProductListing /> },
  { path: '/products/:id', element: <ProductDetail /> },
  { path: '/cart', element: <Cart /> },
  { path: '/wishlist', element: <Wishlist /> },
  { path: '/checkout', element: <Checkout /> },
  { path: '/orders', element: <OrderHistory /> },
  { path: '/orders/:id', element: <OrderDetail /> },
  { path: '/profile', element: <Profile /> },
  { path: '/login', element: <Login /> },
  { path: '/register', element: <Register /> },
  { path: '/face-shape-ai', element: <FaceShapeAI /> },
  { path: '/compare', element: <Compare /> },
  { path: '/eye-test-request', element: <EyeTestRequest /> },
  { path: '/stores', element: <StoreLocator /> },
  { path: '*', element: <NotFound /> },
]);

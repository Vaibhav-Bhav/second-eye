import { createBrowserRouter } from 'react-router';
import Login from '../pages/Login';
import Dashboard from '../pages/Dashboard';
import Products from '../pages/Products';
import ProductForm from '../pages/ProductForm';
import Inventory from '../pages/Inventory';
import StockTransfers from '../pages/StockTransfers';
import OfflineBilling from '../pages/OfflineBilling';
import Orders from '../pages/Orders';
import Reports from '../pages/Reports';
import Offers from '../pages/Offers';
import ReviewModeration from '../pages/ReviewModeration';
import ManagerManagement from '../pages/ManagerManagement';
import Settings from '../pages/Settings';
import NotFound from '../pages/NotFound';

export const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  { path: '/', element: <Dashboard /> },
  { path: '/products', element: <Products /> },
  { path: '/products/new', element: <ProductForm /> },
  { path: '/products/:id/edit', element: <ProductForm /> },
  { path: '/inventory', element: <Inventory /> },
  { path: '/inventory/transfers', element: <StockTransfers /> },
  { path: '/billing/offline-sale', element: <OfflineBilling /> },
  { path: '/orders', element: <Orders /> },
  { path: '/reports', element: <Reports /> },
  { path: '/offers', element: <Offers /> },
  { path: '/reviews', element: <ReviewModeration /> },
  { path: '/managers', element: <ManagerManagement /> },
  { path: '/settings', element: <Settings /> },
  { path: '*', element: <NotFound /> },
]);

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { AuthProvider } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { CompareProvider } from './contexts/CompareContext';
import { router } from './routes/router';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,        // 60 s — product data changes infrequently
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

import { Toaster } from 'sonner';

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <CompareProvider>
            <RouterProvider router={router} />
            <Toaster position="top-center" richColors />
          </CompareProvider>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

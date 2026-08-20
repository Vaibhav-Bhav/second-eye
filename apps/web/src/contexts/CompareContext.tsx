import { createContext, useContext, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { Product } from '@secondeye/types';

interface CompareState {
  selectedProducts: Product[];
  isModalOpen: boolean;
  toggleProduct: (product: Product) => void;
  clearCompare: () => void;
  setModalOpen: (open: boolean) => void;
}

const CompareContext = createContext<CompareState | null>(null);

export function CompareProvider({ children }: { children: ReactNode }) {
  const [selectedProducts, setSelectedProducts] = useState<Product[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const toggleProduct = (product: Product) => {
    setSelectedProducts((prev) => {
      const exists = prev.find((p) => p.id === product.id);
      if (exists) {
        return prev.filter((p) => p.id !== product.id);
      }
      if (prev.length >= 4) {
        toast.error('You can compare up to 4 products at a time.');
        return prev;
      }
      return [...prev, product];
    });
  };

  const clearCompare = () => {
    setSelectedProducts([]);
    setIsModalOpen(false);
  };

  return (
    <CompareContext.Provider
      value={{
        selectedProducts,
        isModalOpen,
        toggleProduct,
        clearCompare,
        setModalOpen: setIsModalOpen,
      }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare(): CompareState {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error('useCompare must be used within CompareProvider');
  return ctx;
}

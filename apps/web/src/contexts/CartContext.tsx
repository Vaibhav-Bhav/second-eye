import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { toast } from 'sonner';
import type { ProductVariant, LensOption } from '@secondeye/types';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface CartItem {
  id: string; // From Supabase cart.id
  variantId: string;
  quantity: number;
  lensTypeId?: string;
  lensPackageId?: string;
  prescription?: any;
  // Denormalized for display — populated from Supabase query
  variant: Pick<ProductVariant, 'id' | 'productId' | 'color' | 'frameSize' | 'sku' | 'sellingPrice' | 'mrp'> & {
    productName: string;
    imageUrl?: string;
  };
  lensOption?: Pick<LensOption, 'id' | 'lensName' | 'additionalPrice'>;
  lensPackage?: { id: string; name: string; price: number };
}

interface CartState {
  items: CartItem[];
  isLoading: boolean;
  addItem: (item: Omit<CartItem, 'id' | 'variant'> & { variant?: any }) => void;
  updateQuantity: (id: string, quantity: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
  itemCount: number;
  inclusiveTotal: number; // The final price the customer pays
  baseTotal: number;      // The price before GST
  gstAmount: number;      // The 18% tax cut
}

const CartContext = createContext<CartState | null>(null);

/* ------------------------------------------------------------------ */
/* Provider                                                            */
/* ------------------------------------------------------------------ */

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [localItems, setLocalItems] = useState<CartItem[]>(() => {
    try {
      const stored = localStorage.getItem('cart');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const saveLocal = (newItems: CartItem[]) => {
    setLocalItems(newItems);
    localStorage.setItem('cart', JSON.stringify(newItems));
  };

  const { data: remoteItems = [], isLoading } = useQuery({
    queryKey: ['cart-items', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('cart')
        .select(`
          id, variant_id, lens_type_id, lens_package_id, prescription, quantity,
          product_variants (
            id, product_id, color, frame_size, sku, selling_price, mrp,
            products ( product_name ),
            product_images ( image_url, is_primary )
          ),
          lens_options ( id, lens_name, additional_price ),
          lens_packages ( id, name, price )
        `)
        .eq('user_id', user.id);

      if (error) throw error;

      return (data || []).map((row: any): CartItem => {
        const variant = Array.isArray(row.product_variants) ? row.product_variants[0] : row.product_variants;
        const product = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
        const images = variant?.product_images || [];
        const primaryImg = images.find((img: any) => img.is_primary)?.image_url || images[0]?.image_url;

        const lensOpt = row.lens_options ? (Array.isArray(row.lens_options) ? row.lens_options[0] : row.lens_options) : null;
        const lensPkg = row.lens_packages ? (Array.isArray(row.lens_packages) ? row.lens_packages[0] : row.lens_packages) : null;

        return {
          id: row.id,
          variantId: row.variant_id,
          quantity: row.quantity,
          lensTypeId: row.lens_type_id || undefined,
          lensPackageId: row.lens_package_id || undefined,
          prescription: row.prescription || undefined,
          variant: {
            id: variant?.id,
            productId: variant?.product_id,
            color: variant?.color,
            frameSize: variant?.frame_size,
            sku: variant?.sku,
            sellingPrice: variant?.selling_price,
            mrp: variant?.mrp,
            productName: product?.product_name,
            imageUrl: primaryImg,
          },
          lensOption: lensOpt ? {
            id: lensOpt.id,
            lensName: lensOpt.lens_name,
            additionalPrice: lensOpt.additional_price,
          } : undefined,
          lensPackage: lensPkg ? {
            id: lensPkg.id,
            name: lensPkg.name,
            price: lensPkg.price,
          } : undefined,
        };
      });
    },
    enabled: !!user,
  });

  const items = user ? remoteItems : localItems;

  const addItemMutation = useMutation({
    mutationFn: async (item: Omit<CartItem, 'id' | 'variant'> & { variant?: any }) => {
      if (!user) {
        const existing = localItems.find((i: CartItem) =>
          i.variantId === item.variantId &&
          i.lensTypeId === item.lensTypeId &&
          i.lensPackageId === item.lensPackageId &&
          JSON.stringify(i.prescription) === JSON.stringify(item.prescription)
        );

        if (existing) {
          saveLocal(localItems.map((i: CartItem) => i.id === existing.id ? { ...i, quantity: i.quantity + item.quantity } : i));
        } else {
          saveLocal([...localItems, { ...item, id: crypto.randomUUID() } as CartItem]);
        }
        return;
      }

      const existing = items.find((i: CartItem) =>
        i.variantId === item.variantId &&
        i.lensTypeId === item.lensTypeId &&
        i.lensPackageId === item.lensPackageId &&
        JSON.stringify(i.prescription) === JSON.stringify(item.prescription)
      );

      if (existing) {
        const { error } = await supabase
          .from('cart')
          .update({ quantity: existing.quantity + item.quantity })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('cart')
          .insert({
            user_id: user.id,
            variant_id: item.variantId,
            quantity: item.quantity,
            lens_type_id: item.lensTypeId || null,
            lens_package_id: item.lensPackageId || null,
            prescription: item.prescription || null,
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart-items'] });
      toast.success('Added to cart');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to add to cart.');
    }
  });

  const updateQuantityMutation = useMutation({
    mutationFn: async ({ id, quantity }: { id: string; quantity: number }) => {
      if (quantity < 1) return;
      if (!user) {
        saveLocal(localItems.map((i: CartItem) => i.id === id ? { ...i, quantity } : i));
        return;
      }
      const { error } = await supabase
        .from('cart')
        .update({ quantity })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart-items'] }),
    onError: () => toast.error('Failed to update quantity.')
  });

  const removeItemMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!user) {
        saveLocal(localItems.filter((i: CartItem) => i.id !== id));
        return;
      }
      const { error } = await supabase
        .from('cart')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart-items'] });
      toast('Removed from cart', {
        style: {
          background: '#FFFFFF',
          color: '#D4AF37', // Premium Gold text
          borderColor: '#D4AF37', // Premium Gold border
          fontWeight: '600',
        },
      });
    },
    onError: () => toast.error('Failed to remove item.')
  });

  const clearCartMutation = useMutation({
    mutationFn: async () => {
      if (!user) {
        saveLocal([]);
        return;
      }
      const { error } = await supabase
        .from('cart')
        .delete()
        .eq('user_id', user.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart-items'] }),
    onError: () => toast.error('Failed to clear cart.')
  });

  const itemCount = useMemo(() => items.reduce((sum: number, i: CartItem) => sum + i.quantity, 0), [items]);

  // 1. Calculate the final total (which now already includes GST)
  const inclusiveTotal = useMemo(
    () =>
      items.reduce((sum: number, i: CartItem) => {
        if (!i) return sum;
        const price = i.variant?.sellingPrice ?? 0;
        const lensOptPrice = i.lensOption?.additionalPrice ?? 0;
        const lensPkgPrice = i.lensPackage?.price ?? 0;
        return sum + (i.quantity || 0) * (price + lensOptPrice + lensPkgPrice);
      }, 0),
    [items]
  );

  // 2. Reverse-calculate the base price and GST (Assuming 18% GST)
  const baseTotal = useMemo(() => inclusiveTotal / 1.18, [inclusiveTotal]);
  const gstAmount = useMemo(() => inclusiveTotal - baseTotal, [inclusiveTotal, baseTotal]);

  return (
    <CartContext.Provider
      value={{
        items,
        isLoading,
        addItem: (item) => addItemMutation.mutate(item),
        updateQuantity: (id, quantity) => updateQuantityMutation.mutate({ id, quantity }),
        removeItem: (id) => removeItemMutation.mutate(id),
        clearCart: () => clearCartMutation.mutate(),
        itemCount,
        inclusiveTotal,
        baseTotal,
        gstAmount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}


export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}

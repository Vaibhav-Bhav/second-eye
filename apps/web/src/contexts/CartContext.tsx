import {
  createContext,
  useContext,
  useMemo,
  useState,
  useEffect,
  type ReactNode,
} from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { toast } from 'sonner';
import type { ProductVariant, LensOption } from '@secondeye/types';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface CartItem {
  id: string; // Cart item ID
  variantId: string;
  quantity: number;
  lensTypeId?: string;
  lensPackageId?: string;
  prescriptionType?: string;
  prescriptionId?: string;
  prescription?: any;
  prescriptions?: any;
  // Denormalized for display — populated from backend API query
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
  addToCart: (item: any) => Promise<void>;
  updateQuantity: (id: string, quantity: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
  itemCount: number;
  inclusiveTotal: number; // The final price the customer pays
  baseTotal: number;      // The price before GST
  gstAmount: number;      // The 5% GST tax cut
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
    if (newItems.length === 0) {
      localStorage.removeItem('cart');
    } else {
      localStorage.setItem('cart', JSON.stringify(newItems));
    }
  };

  const { data: remoteItems = [], isLoading } = useQuery({
    queryKey: ['cart-items', user?.id],
    queryFn: async () => {
      if (!user) return [];
      try {
        const data = await apiClient.get<CartItem[]>('/cart');
        return data || [];
      } catch (err) {
        console.error('[CartContext] Fetch Error:', err);
        return [];
      }
    },
    enabled: !!user,
  });

  // Sync local cart items to backend when user logs in if local items exist
  useEffect(() => {
    if (user && localItems.length > 0) {
      const syncLocalCartToDatabase = async () => {
        for (const item of localItems) {
          try {
            await apiClient.post('/cart', {
              variantId: item.variantId,
              lensTypeId: item.lensTypeId && item.lensTypeId.trim() !== '' ? item.lensTypeId : undefined,
              lensPackageId: item.lensPackageId && item.lensPackageId.trim() !== '' ? item.lensPackageId : undefined,
              prescriptionId: item.prescriptionId && item.prescriptionId.trim() !== '' ? item.prescriptionId : undefined,
              prescriptionType: item.prescriptionType || undefined,
              quantity: item.quantity || 1,
            });
          } catch (e) {
            console.error('[CartContext] Failed to sync local cart item to backend:', e);
          }
        }
        saveLocal([]);
        queryClient.invalidateQueries({ queryKey: ['cart-items', user.id] });
      };
      syncLocalCartToDatabase();
    }
  }, [user]);

  const items = user ? remoteItems : localItems;

  const addItemMutation = useMutation({
    mutationFn: async (item: Omit<CartItem, 'id' | 'variant'> & { variant?: any }) => {
      if (!user) {
        const existing = localItems.find((i: CartItem) =>
          i.variantId === item.variantId &&
          i.lensTypeId === item.lensTypeId &&
          i.lensPackageId === item.lensPackageId &&
          i.prescriptionType === item.prescriptionType &&
          i.prescriptionId === item.prescriptionId
        );

        if (existing) {
          saveLocal(localItems.map((i: CartItem) => i.id === existing.id ? { ...i, quantity: i.quantity + item.quantity } : i));
        } else {
          saveLocal([...localItems, { ...item, id: crypto.randomUUID() } as CartItem]);
        }
        return;
      }

      await apiClient.post('/cart', {
        variantId: item.variantId,
        lensTypeId: item.lensTypeId && item.lensTypeId.trim() !== '' ? item.lensTypeId : undefined,
        lensPackageId: item.lensPackageId && item.lensPackageId.trim() !== '' ? item.lensPackageId : undefined,
        prescriptionId: item.prescriptionId && item.prescriptionId.trim() !== '' ? item.prescriptionId : undefined,
        prescriptionType: item.prescriptionType || undefined,
        quantity: item.quantity || 1,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart-items'] });
      toast.success('Added to cart');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to add to cart.');
    }
  });

  const addItem = (item: Omit<CartItem, 'id' | 'variant'> & { variant?: any }) => addItemMutation.mutate(item);

  // Direct helper to add item (including serialized pending cart item) to database or local state
  const addToCart = async (itemOrPending: any) => {
    const variantId = itemOrPending.variantId || itemOrPending.variant_id;
    const lensPackageId = itemOrPending.lensPackageId || itemOrPending.lens_package_id || itemOrPending.lensCustomization?.package_id;
    const lensTypeId = itemOrPending.lensTypeId || itemOrPending.lens_type_id || itemOrPending.lensCustomization?.power_type_id;
    const prescriptionId = itemOrPending.prescriptionId || itemOrPending.prescription_id;
    const prescriptionType = itemOrPending.prescriptionType || itemOrPending.lensCustomization?.prescription_mode;
    const customization = itemOrPending.lensCustomization || itemOrPending.customization;

    let prescription = itemOrPending.prescription;
    if (!prescription && customization?.prescription) {
      const p = customization.prescription;
      prescription = {
        name: p.patient_name ? `Prescription - ${p.patient_name}` : 'Prescription',
        type: customization.prescription_mode === 'upload' ? 'upload' : 'manual',
        file_url: p.file_url,
        image_url: p.file_url,
        details: {
          odSph: p.od?.sph || '',
          odCyl: p.od?.cyl || '',
          odAxis: p.od?.axis || '',
          odAdd: p.od?.add || '',
          osSph: p.os?.sph || '',
          osCyl: p.os?.cyl || '',
          osAxis: p.os?.axis || '',
          osAdd: p.os?.add || '',
          patientName: p.patient_name || '',
          patientPhone: p.patient_phone || '',
          ...p,
        },
      };
    }

    const hasAuth = !!user || !!localStorage.getItem('accessToken');

    if (!hasAuth) {
      addItem({
        variantId,
        quantity: itemOrPending.quantity || 1,
        lensTypeId: lensTypeId && String(lensTypeId).trim() !== '' ? lensTypeId : undefined,
        lensPackageId: lensPackageId && String(lensPackageId).trim() !== '' ? lensPackageId : undefined,
        prescriptionType: prescriptionType || undefined,
        prescriptionId: prescriptionId && String(prescriptionId).trim() !== '' ? prescriptionId : undefined,
        variant: itemOrPending.variant || {
          id: variantId,
          productId: itemOrPending.productId || itemOrPending.product_id,
          color: itemOrPending.color,
          sku: itemOrPending.sku,
          sellingPrice: itemOrPending.price || 0,
          mrp: itemOrPending.price || 0,
          productName: itemOrPending.productName || itemOrPending.product_name || 'Frame',
          imageUrl: itemOrPending.image,
        },
      });
      return;
    }

    await apiClient.post('/cart', {
      variantId,
      lensTypeId: lensTypeId && String(lensTypeId).trim() !== '' ? lensTypeId : undefined,
      lensPackageId: lensPackageId && String(lensPackageId).trim() !== '' ? lensPackageId : undefined,
      prescriptionId: prescriptionId && String(prescriptionId).trim() !== '' ? prescriptionId : undefined,
      prescriptionType: prescriptionType || undefined,
      prescription,
      quantity: itemOrPending.quantity || 1,
      customization,
    });

    queryClient.invalidateQueries({ queryKey: ['cart-items'] });
    queryClient.invalidateQueries({ queryKey: ['cart'] });
  };

  // Safety Fallback on Auth State Change (OTP / Google OAuth / Magic Link)
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        const pendingRaw = localStorage.getItem('secondeye_pending_cart_item');
        if (pendingRaw) {
          try {
            const item = JSON.parse(pendingRaw);
            await addToCart(item);
            localStorage.removeItem('secondeye_pending_cart_item');
            const target = localStorage.getItem('secondeye_auth_redirect');
            if (target) {
              localStorage.removeItem('secondeye_auth_redirect');
              window.location.href = target;
            }
          } catch (e) {
            console.error('Failed to sync pending item on auth state change:', e);
          }
        }
      }
    });

    return () => subscription.unsubscribe();
  }, [user]);

  // Secondary Fallback when user object becomes available
  useEffect(() => {
    if (!user) return;
    const pendingRaw = localStorage.getItem('secondeye_pending_cart_item');
    if (pendingRaw) {
      try {
        const item = JSON.parse(pendingRaw);
        addToCart(item).then(() => {
          localStorage.removeItem('secondeye_pending_cart_item');
          const target = localStorage.getItem('secondeye_auth_redirect');
          if (target) {
            localStorage.removeItem('secondeye_auth_redirect');
            if (!window.location.pathname.includes('/checkout')) {
              window.location.href = target;
            }
          }
        });
      } catch (e) {
        console.error('[CartContext] Failed to sync pending item on user change:', e);
      }
    }
  }, [user]);

  const updateQuantityMutation = useMutation({
    mutationFn: async ({ id, quantity }: { id: string; quantity: number }) => {
      if (quantity < 1) return;
      if (!user) {
        saveLocal(localItems.map((i: CartItem) => i.id === id ? { ...i, quantity } : i));
        return;
      }
      await apiClient.put(`/cart/${id}`, { quantity });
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
      await apiClient.delete(`/cart/${id}`);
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
      saveLocal([]);
      if (!user) return;
      await apiClient.delete('/cart');
    },
    onSuccess: () => {
      saveLocal([]);
      queryClient.invalidateQueries({ queryKey: ['cart-items'] });
    },
    onError: () => toast.error('Failed to clear cart.')
  });

  const itemCount = useMemo(() => items.reduce((sum: number, i: CartItem) => sum + i.quantity, 0), [items]);

  // 1. Calculate the final total (Festive Offer: Frame is ₹0, lens package is charged)
  const inclusiveTotal = useMemo(
    () =>
      items.reduce((sum: number, i: CartItem) => {
        if (!i) return sum;
        const framePrice = 0; // Festive Offer: Frame is ₹0
        const lensOptPrice = i.lensOption?.additionalPrice ?? 0;
        const lensPkgPrice = i.lensPackage?.price ?? 0;
        return sum + (i.quantity || 0) * (framePrice + lensOptPrice + lensPkgPrice);
      }, 0),
    [items]
  );

  // 2. Reverse-calculate the base price and GST (5% GST total)
  const baseTotal = useMemo(() => inclusiveTotal / 1.05, [inclusiveTotal]);
  const gstAmount = useMemo(() => inclusiveTotal - baseTotal, [inclusiveTotal, baseTotal]);

  return (
    <CartContext.Provider
      value={{
        items,
        isLoading,
        addItem: (item) => addItemMutation.mutate(item),
        addToCart,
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

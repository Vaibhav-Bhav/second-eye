import {
  createContext,
  useContext,
  useMemo,
  useState,
  useEffect,
  type ReactNode,
} from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { toast } from 'sonner';
import type { ProductVariant, LensOption } from '@secondeye/types';
import { sanitizeUuid } from '../lib/sanitize-uuid';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface CartItem {
  id: string; // Cart item ID
  variantId?: string;
  variant_id?: string;
  productId?: string;
  product_id?: string;
  quantity: number;
  price?: number;
  imageUrl?: string;
  image?: string;
  lensTypeId?: string;
  lens_type_id?: string;
  lensPackageId?: string;
  lens_package_id?: string;
  prescriptionType?: string;
  prescription_type?: string;
  prescriptionId?: string;
  prescription_id?: string;
  prescription?: any;
  prescriptionData?: any;
  prescriptions?: any;
  lensCustomization?: any;
  lens_customization?: any;
  // Denormalized for display
  variant?: Pick<ProductVariant, 'id' | 'productId' | 'color' | 'frameSize' | 'sku' | 'sellingPrice' | 'mrp'> & {
    productName?: string;
    imageUrl?: string;
  };
  product?: any;
  lensOption?: Pick<LensOption, 'id' | 'lensName' | 'additionalPrice'>;
  lensPackage?: { id: string; name: string; price: number };
}

interface CartState {
  items: CartItem[];
  isLoading: boolean;
  addItem: (item: any) => void;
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

let isSyncingPending = false;

export async function restorePendingCartItem(addToCartFn: (item: any) => Promise<void>) {
  if (isSyncingPending) return;

  const rawPending = localStorage.getItem('secondeye_pending_cart_item');
  if (!rawPending) return;

  localStorage.removeItem('secondeye_pending_cart_item');
  isSyncingPending = true;

  try {
    const pendingItem = JSON.parse(rawPending);
    await addToCartFn(pendingItem);
  } catch (err) {
    console.error('Failed to parse/restore pending item:', err);
  } finally {
    isSyncingPending = false;
  }
}

/* ------------------------------------------------------------------ */
/* Provider                                                            */
/* ------------------------------------------------------------------ */

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const stored = localStorage.getItem('cart');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [isLoading, setIsLoading] = useState(false);

  // Sync guest cart changes to localStorage
  useEffect(() => {
    if (!user) {
      if (cartItems.length === 0) {
        localStorage.removeItem('cart');
      } else {
        localStorage.setItem('cart', JSON.stringify(cartItems));
      }
    }
  }, [cartItems, user]);

  // 1. Auto-Deduplicate in fetchCart
  const fetchCart = async () => {
    if (!user) return;

    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('cart')
        .select(`
          *,
          product:products(*),
          variant:product_variants(
            *,
            product_images(*)
          )
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Group and find duplicates
      const seenVariants = new Set<string>();
      const uniqueItems: any[] = [];
      const duplicateIds: string[] = [];

      (data || []).forEach((item: any) => {
        const key = `${item.variant_id || item.product_id}`;
        if (seenVariants.has(key)) {
          duplicateIds.push(item.id);
        } else {
          seenVariants.add(key);
          uniqueItems.push(item);
        }
      });

      // Asynchronously purge duplicate rows from Supabase
      if (duplicateIds.length > 0) {
        await supabase.from('cart').delete().in('id', duplicateIds);
      }

      // Format uniqueItems for UI consumers (Cart, Checkout)
      const formattedItems: CartItem[] = uniqueItems.map((item: any) => {
        const v = item.variant || {};
        const p = item.product || {};
        const cust = item.lens_customization || item.lensCustomization;
        const pkg = item.lens_packages || item.lensPackage;
        const opt = item.lens_options || item.lensOption;

        const primaryImg =
          (Array.isArray(v.product_images)
            ? (v.product_images.find((img: any) => img.is_primary)?.image_url || v.product_images[0]?.image_url)
            : v.product_images?.image_url) ||
          cust?.image_url ||
          cust?.image ||
          item.image ||
          item.imageUrl ||
          v.imageUrl ||
          v.image_url;

        const rxData = item.prescription || cust?.prescription || cust?.prescription_data;

        return {
          id: item.id,
          variantId: item.variant_id || item.variantId || v.id,
          productId: item.product_id || item.productId || p.id,
          quantity: item.quantity || 1,
          price: item.price,
          imageUrl: primaryImg,
          image: primaryImg,
          lensTypeId: item.lens_type_id || item.lensTypeId,
          lensPackageId: item.lens_package_id || item.lensPackageId,
          prescriptionId: item.prescription_id || item.prescriptionId,
          prescriptionType: item.prescription_type || item.prescriptionType || cust?.prescription_mode,
          prescription: rxData,
          prescriptionData: rxData,
          prescriptions: item.prescriptions,
          lensCustomization: cust,
          variant: {
            id: v.id || item.variant_id,
            productId: item.product_id || p.id || v.product_id,
            color: v.color || cust?.color || item.color || '',
            frameSize: v.frame_size || v.frameSize || '',
            sku: v.sku || item.sku || '',
            sellingPrice: Number(v.selling_price || 0),
            mrp: Number(v.mrp || 0),
            productName: p.product_name || p.name || v.productName || item.productName || 'Eyewear Frame',
            imageUrl: primaryImg,
          },
          lensOption: opt ? {
            id: opt.id,
            lensName: opt.lens_name || opt.name,
            additionalPrice: Number(opt.additional_price || 0),
          } : undefined,
          lensPackage: pkg ? {
            id: pkg.id,
            name: pkg.name,
            price: Number(pkg.price || 0),
          } : (cust?.package_name ? {
            id: cust.package_id || '',
            name: cust.package_name,
            price: Number(cust.package_price || 0),
          } : undefined),
        };
      });

      setCartItems(formattedItems);
    } catch (err) {
      console.error('[CartContext fetchCart error]:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch cart whenever authenticated user changes
  useEffect(() => {
    if (user) {
      fetchCart();
    }
  }, [user]);

  // 2. Upsert Prevention in addToCart
  const addToCart = async (item: any) => {
    if (!user) {
      // When guest, only save in local state without duplication
      setCartItems((prev) => {
        const exists = prev.some((i) => i.variantId === item.variantId || i.productId === item.productId);
        if (exists) {
          return prev.map((i) =>
            i.variantId === item.variantId || i.productId === item.productId ? { ...i, ...item, quantity: 1 } : i
          );
        }
        return [...prev, item];
      });
      return;
    }

    try {
      const variantId = sanitizeUuid(item.variantId || item.variant_id);
      if (!variantId) {
        throw new Error('Valid variant ID is required to add to cart.');
      }
      const productId = sanitizeUuid(item.productId || item.product_id);
      const lensPackageId = sanitizeUuid(item.lensPackageId || item.lens_package_id || item.lensCustomization?.package_id);
      const lensTypeId = sanitizeUuid(item.lensTypeId || item.lens_type_id || item.lensCustomization?.power_type_id);
      const prescriptionId = sanitizeUuid(item.prescriptionId || item.prescription_id);
      const rawCust = (item.lensCustomization || item.customization) || {};
      const imgUrl = item.image || item.imageUrl || item.image_url || rawCust?.image_url || rawCust?.image || null;
      const prescription = item.prescription || item.prescriptionData || rawCust?.prescription || rawCust?.prescription_data || null;
      const addonName = rawCust?.addon_name || item.lensCustomization?.addon_name || null;
      const addonPrice = Number(rawCust?.addon_price ?? item.lensCustomization?.addon_price ?? 0);
      const pkgPrice = Number(rawCust?.package_price ?? item.lensPackage?.price ?? 0);
      const calculatedItemPrice = Number(rawCust?.calculated_item_price ?? (pkgPrice + addonPrice));
      const price = Number(item.price ?? calculatedItemPrice ?? (pkgPrice + addonPrice));

      const customization = {
        ...rawCust,
        addon_name: addonName,
        addon_price: addonPrice,
        package_price: pkgPrice,
        calculated_item_price: price,
        image_url: imgUrl,
        image: imgUrl,
        color: item.color || rawCust?.color || null,
        product_name: item.productName || item.product_name || rawCust?.product_name || null,
        prescription,
        prescription_mode: item.prescriptionType || item.prescription_type || rawCust?.prescription_mode || null,
      };

      // Check if this variant already exists in the user's DB cart
      const { data: existing, error: selectErr } = await supabase
        .from('cart')
        .select('id')
        .eq('user_id', user.id)
        .eq('variant_id', variantId)
        .maybeSingle();

      if (selectErr) {
        console.warn('[CartContext] Existing item check warning:', selectErr);
      }

      if (existing) {
        // Update existing cart item rather than creating a duplicate row
        const { error: updateError } = await supabase
          .from('cart')
          .update({
            quantity: 1,
            price,
            lens_customization: customization,
            lens_package_id: lensPackageId,
            lens_type_id: lensTypeId,
            prescription_id: prescriptionId,
            prescription,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existing.id);

        if (updateError) {
          console.error('[CartContext] Cart update failed:', updateError);
          throw new Error(updateError.message || 'Failed to update item in cart.');
        }
      } else {
        // Insert new item
        const { error: insertError } = await supabase.from('cart').insert({
          user_id: user.id,
          product_id: productId,
          variant_id: variantId,
          quantity: 1,
          price,
          lens_customization: customization,
          lens_package_id: lensPackageId,
          lens_type_id: lensTypeId,
          prescription_id: prescriptionId,
          prescription,
        });

        if (insertError) {
          console.error('[CartContext] Cart insert failed:', insertError);
          throw new Error(insertError.message || 'Failed to insert item into cart.');
        }
      }

      await fetchCart();
    } catch (err: any) {
      console.error('[CartContext addToCart error]:', err);
      toast.error(err.message || 'Failed to add item to cart.');
      throw err;
    }
  };

  // 3. Atomic Pending-Cart Restorer
  useEffect(() => {
    if (!user || isSyncingPending) return;

    const rawPending = localStorage.getItem('secondeye_pending_cart_item');
    if (!rawPending) return;

    // Remove immediately before starting the async call to prevent duplicate executions
    localStorage.removeItem('secondeye_pending_cart_item');
    isSyncingPending = true;

    const restore = async () => {
      try {
        const pendingItem = JSON.parse(rawPending);
        await addToCart(pendingItem);
      } catch (e) {
        console.error('Failed to parse/restore pending item:', e);
      } finally {
        isSyncingPending = false;
      }
    };

    restore();
  }, [user]);

  const updateQuantity = async (id: string, quantity: number) => {
    if (quantity < 1) return;
    if (!user) {
      setCartItems((prev) => prev.map((i) => (i.id === id ? { ...i, quantity } : i)));
      return;
    }
    await supabase.from('cart').update({ quantity, updated_at: new Date().toISOString() }).eq('id', id);
    await fetchCart();
  };

  const removeItem = async (id: string) => {
    if (!user) {
      setCartItems((prev) => prev.filter((i) => i.id !== id));
      return;
    }
    await supabase.from('cart').delete().eq('id', id);
    await fetchCart();
    toast('Removed from cart', {
      style: {
        background: '#FFFFFF',
        color: '#D4AF37', // Premium Gold text
        borderColor: '#D4AF37', // Premium Gold border
        fontWeight: '600',
      },
    });
  };

  const clearCart = async () => {
    if (!user) {
      setCartItems([]);
      return;
    }
    await supabase.from('cart').delete().eq('user_id', user.id);
    await fetchCart();
  };

  const itemCount = useMemo(
    () => cartItems.reduce((sum: number, i: CartItem) => sum + (i.quantity || 1), 0),
    [cartItems]
  );

  // 1. Calculate the final total (normal frame selling price + lens option + lens package + treatment)
  const inclusiveTotal = useMemo(
    () =>
      cartItems.reduce((sum: number, i: CartItem) => {
        if (!i) return sum;
        const cust = i.lensCustomization || (i as any).lens_customization;
        const framePrice = Number(i.variant?.sellingPrice ?? (i as any).sellingPrice ?? 0);
        const lensOptPrice = i.lensOption?.additionalPrice ?? 0;
        const lensPkgPrice = i.lensPackage?.price ?? (cust?.package_price ? Number(cust.package_price) : 0);
        const addonPrice = cust?.addon_price ? Number(cust.addon_price) : 0;
        return sum + (i.quantity || 1) * (framePrice + lensOptPrice + lensPkgPrice + addonPrice);
      }, 0),
    [cartItems]
  );

  // 2. Reverse-calculate base price and GST based on product rate (2.5%, 5%, 9%, 18%)
  const { baseTotal, gstAmount } = useMemo(() => {
    let calculatedBase = 0;
    let calculatedGst = 0;
    cartItems.forEach((i: CartItem) => {
      if (!i) return;
      const cust = i.lensCustomization || (i as any).lens_customization;
      const framePrice = Number(i.variant?.sellingPrice ?? (i as any).sellingPrice ?? 0);
      const lensOptPrice = i.lensOption?.additionalPrice ?? 0;
      const lensPkgPrice = i.lensPackage?.price ?? (cust?.package_price ? Number(cust.package_price) : 0);
      const addonPrice = cust?.addon_price ? Number(cust.addon_price) : 0;
      const lineInclusive = (i.quantity || 1) * (framePrice + lensOptPrice + lensPkgPrice + addonPrice);

      const rawGst = Number(
        (i.product as any)?.gst_rate ??
        (i.product as any)?.gstRate ??
        (i as any).gst_rate ??
        (i as any).gstRate ??
        (cust?.gst_rate ?? cust?.gstRate)
      );
      const category = (
        i.product?.categoryName ||
        (i.product as any)?.category_name ||
        (i.product as any)?.category ||
        (i as any).category ||
        ''
      ).toLowerCase();
      const gstPercent = [2.5, 5, 9, 18].includes(rawGst)
        ? rawGst
        : (rawGst <= 1 && rawGst > 0 ? rawGst * 100 : (category.includes('sunglass') ? 18 : 5));
      const rate = 1 + gstPercent / 100;
      const lineBase = lineInclusive / rate;
      calculatedBase += lineBase;
      calculatedGst += lineInclusive - lineBase;
    });
    return { baseTotal: calculatedBase, gstAmount: calculatedGst };
  }, [cartItems]);

  return (
    <CartContext.Provider
      value={{
        items: cartItems,
        isLoading,
        addItem: (item) => addToCart(item),
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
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

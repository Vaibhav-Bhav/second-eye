import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { apiClient } from '../lib/api-client';

export function useWishlistIds() {
  const { user } = useAuth();

  const { data: wishlistIds = [], isLoading } = useQuery({
    queryKey: ['wishlistIds', user?.id],
    queryFn: async () => {
      if (!user) return [];
      try {
        const res = await apiClient.get<any[]>('/wishlist');
        const items = Array.isArray(res) ? res : (res as any)?.data || [];
        return items.map((item: any) => ({
          id: item.id,
          variant_id: item.variant_id || item.variantId || item.product_variants?.id || item.product_variant?.id,
        }));
      } catch (err) {
        console.warn('API wishlist fetch failed, falling back to Supabase:', err);
        const { data, error } = await supabase
          .from('wishlists')
          .select('id, variant_id')
          .eq('user_id', user.id);

        if (error) throw error;
        return data || [];
      }
    },
    enabled: !!user,
  });

  return { wishlistIds, isLoading };
}

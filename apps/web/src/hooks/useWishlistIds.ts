import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

export function useWishlistIds() {
  const { user } = useAuth();

  const { data: wishlistIds = [], isLoading } = useQuery({
    queryKey: ['wishlistIds', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('wishlists')
        .select('id, variant_id')
        .eq('user_id', user.id);
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!user,
  });

  return { wishlistIds, isLoading };
}

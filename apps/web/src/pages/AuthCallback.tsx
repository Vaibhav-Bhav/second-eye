import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { supabase } from '../lib/supabase';
import { apiClient } from '../lib/api-client';

export default function AuthCallback() {
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;

    const handleAuthCallback = async () => {
      try {
        let { data: { session }, error } = await supabase.auth.getSession();

        if (!session && !error) {
          // Allow brief window for Supabase client to parse URL OAuth hash fragment
          await new Promise<void>((resolve) => {
            const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
              if (s) {
                session = s;
                subscription.unsubscribe();
                resolve();
              }
            });
            setTimeout(() => {
              subscription.unsubscribe();
              resolve();
            }, 2500);
          });
        }

        if (error || !session) {
          if (isMounted) navigate('/login', { replace: true });
          return;
        }

        // Sync with backend to ensure JWT and customer profile exist
        try {
          const syncRes: any = await apiClient.post('/auth/google-sync', {
            email: session.user.email,
            name: session.user.user_metadata?.full_name || session.user.user_metadata?.name,
            avatar: session.user.user_metadata?.avatar_url || session.user.user_metadata?.picture,
            phone: session.user.user_metadata?.phone,
          });
          if (syncRes?.data?.accessToken) {
            localStorage.setItem('accessToken', syncRes.data.accessToken);
            localStorage.setItem('authUser', JSON.stringify(syncRes.data.user));
          } else if (syncRes?.accessToken) {
            localStorage.setItem('accessToken', syncRes.accessToken);
            localStorage.setItem('authUser', JSON.stringify(syncRes.user));
          }
        } catch (syncErr) {
          console.warn('[AuthCallback] Backend google-sync warning:', syncErr);
        }

        // 1. Determine redirect target (prioritizing /checkout if pending item exists)
        const searchParams = new URLSearchParams(window.location.search);
        const queryRedirect = searchParams.get('redirect');
        const storedRedirect = localStorage.getItem('secondeye_auth_redirect');
        const target = queryRedirect || storedRedirect || '/checkout';

        // 2. Check for pending customized item
        const pendingRaw = localStorage.getItem('secondeye_pending_cart_item');
        if (pendingRaw) {
          try {
            const pendingItem = JSON.parse(pendingRaw);
            localStorage.removeItem('secondeye_pending_cart_item');

            const variantId = pendingItem.variantId || pendingItem.variant_id;
            const productId = pendingItem.productId || pendingItem.product_id || null;
            const lensPackageId = pendingItem.lensPackageId || pendingItem.lens_package_id || pendingItem.lensCustomization?.package_id || null;
            const lensTypeId = pendingItem.lensTypeId || pendingItem.lens_type_id || pendingItem.lensCustomization?.power_type_id || null;
            const prescriptionId = pendingItem.prescriptionId || pendingItem.prescription_id || null;
            const customization = pendingItem.lensCustomization || pendingItem.customization || null;

            // Check if item already exists in cart before inserting
            const { data: existing } = await supabase
              .from('cart')
              .select('id')
              .eq('user_id', session.user.id)
              .eq('variant_id', variantId)
              .maybeSingle();

            if (existing) {
              await supabase
                .from('cart')
                .update({
                  quantity: 1,
                  price: pendingItem.price,
                  lens_customization: customization,
                  lens_package_id: lensPackageId,
                  lens_type_id: lensTypeId,
                  prescription_id: prescriptionId,
                  prescription: pendingItem.prescription || customization?.prescription || null,
                  updated_at: new Date().toISOString(),
                })
                .eq('id', existing.id);
            } else {
              await supabase.from('cart').insert({
                user_id: session.user.id,
                product_id: productId,
                variant_id: variantId,
                quantity: 1,
                price: pendingItem.price,
                lens_customization: customization,
                lens_package_id: lensPackageId,
                lens_type_id: lensTypeId,
                prescription_id: prescriptionId,
                prescription: pendingItem.prescription || customization?.prescription || null,
              });
            }
          } catch (e) {
            console.error('[OAuth Pending Cart Restore Error]:', e);
          }
        }

        // 3. Clear redirect tracker and navigate to target
        localStorage.removeItem('secondeye_auth_redirect');
        if (isMounted) {
          navigate(target, { replace: true });
        }
      } catch (err) {
        console.error('[AuthCallback Error]:', err);
        if (isMounted) {
          navigate('/checkout', { replace: true });
        }
      }
    };

    handleAuthCallback();

    return () => {
      isMounted = false;
    };
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-4">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-3 border-[#3B0B24] border-t-transparent" />
        <h2 className="font-display text-xl font-bold text-neutral-900">
          Completing sign-in…
        </h2>
        <p className="text-sm text-neutral-500 max-w-sm">
          Restoring your custom eyewear order and heading to checkout.
        </p>
      </div>
    </div>
  );
}

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// CORS headers are strictly required for browsers to accept the response
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 1. Get the shapes from the frontend request
    const { shapes } = await req.json()

    if (!shapes || !Array.isArray(shapes) || shapes.length === 0) {
      return new Response(JSON.stringify({ products: [] }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      })
    }

    // 2. Initialize Supabase client (using Service Role Key to safely bypass frontend RLS)
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // 3. Execute the exact database query you used to have on the frontend
    const { data, error } = await supabase
      .from('products')
      .select(`*, brands (*), categories (*), product_variants!inner (*, product_images (*))`)
      .eq('is_active', true)
      .or(shapes.map((s) => `frame_shape.ilike.%${s}%`).join(','))
      .order('created_at', { ascending: false })
      .limit(12);

    if (error) throw error;

    // 4. Transform/Map the raw database rows into the UIProduct format
    const FALLBACK_IMG = 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&q=80&w=400&h=400';

    const mappedProducts = (data || []).map((row: any) => {
      const variants = row.product_variants || [];
      const firstVariant = variants[0] || {};
      const images = firstVariant.product_images || [];
      const primaryImg = images.find((i: any) => i.is_primary)?.image_url || images[0]?.image_url || FALLBACK_IMG;
      
      const price = firstVariant.selling_price || 0;
      const originalPrice = firstVariant.mrp || 0;
      const discount = originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;
      const colors = [...new Set(variants.map((v: any) => v.color).filter(Boolean))] as string[];

      return {
        id: row.id,
        name: row.product_name,
        brand: row.brands?.brand_name || 'Unknown Brand',
        price,
        originalPrice,
        discount,
        rating: row.average_rating || 4.5,
        reviewCount: row.review_count || 12,
        frameWidth: firstVariant.frame_size || '135mm',
        faceWidth: 'Medium',
        colors,
        category: row.categories?.category_name || 'Category',
        gender: row.gender || 'Unisex',
        shape: row.frame_shape || 'Square',
        tags: row.is_featured ? ['Bestseller'] : [],
        imageUrl: primaryImg,
        _raw: row,
        defaultVariantId: firstVariant.id,
      };
    });

    // 5. Send the perfectly formatted data back to the React UI
    return new Response(JSON.stringify({ products: mappedProducts }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
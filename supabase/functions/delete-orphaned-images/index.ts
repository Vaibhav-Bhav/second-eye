import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.7.1'

serve(async (req) => {
  console.log("⚡ Edge Function Woke Up!");

  try {
    // 1. Parse the incoming webhook payload
    const payload = await req.json();
    console.log("📦 Payload Received:", JSON.stringify(payload, null, 2));

    // 2. Ensure it's a DELETE event and has the old record
    if (payload.type !== 'DELETE' || !payload.old_record) {
      console.log("⚠️ Not a valid DELETE event. Skipping.");
      return new Response("Ignored", { status: 200 });
    }

    const imageUrl = payload.old_record.image_url;
    if (!imageUrl) {
      console.log("⚠️ No image URL found in the deleted row. Skipping.");
      return new Response("No URL", { status: 200 });
    }

    console.log("🔍 Extracting path from URL:", imageUrl);

    // 3. Extract the exact bucket path from the public URL
    // This splits the URL and grabs everything after 'public/product-images/'
    const urlParts = imageUrl.split('/public/product-images/');
    if (urlParts.length !== 2) {
      console.error("❌ Could not extract storage path. Is the bucket name correct?");
      return new Response("Invalid URL", { status: 400 });
    }
    
    const storagePath = urlParts[1];
    console.log("🗑️ Attempting to delete file at path:", storagePath);

    // 4. Initialize Supabase Admin client (bypasses Row Level Security)
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const supabaseAdmin = createClient(supabaseUrl, supabaseKey);

    // 5. Delete the file from the bucket
    const { data, error } = await supabaseAdmin.storage
      .from('product-images')
      .remove([storagePath]);

    if (error) {
      console.error("❌ Supabase Storage Error:", error);
      return new Response(JSON.stringify({ error }), { status: 500 });
    }

    console.log("✅ Successfully deleted file from bucket!", data);
    return new Response(JSON.stringify({ success: true }), { 
      headers: { "Content-Type": "application/json" } 
    });

  } catch (err: any) {
    console.error("❌ Catastrophic Function Error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
})
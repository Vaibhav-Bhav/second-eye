import { createClient } from '@supabase/supabase-js';
import * as xlsx from 'xlsx';
import 'dotenv/config';

// 1. Initialize Supabase using your Service Role Key (bypasses RLS for admin scripts)
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY; 
const supabase = createClient(supabaseUrl, supabaseKey);

// 2. Helper function to enforce Title Case and trim whitespace
const formatText = (str) => {
  if (!str) return null;
  return String(str)
    .trim()
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

async function importProducts() {
  console.log('Reading Excel file...');
  
  // 3. Load the Excel file
  const workbook = xlsx.readFile('./Second EYE VIMAN NAGAR PRODUCTS.xlsx');
  const sheetName = workbook.SheetNames[0];
  
  // Convert sheet to JSON. 
  // NOTE: If you deleted the first 3 demo rows, leave this as is. 
  // If the demo rows are still there and the real headers start on row 4, use { range: 3 }
  const rawData = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);
  
  // 4. Group variants by Model Number
  const productsMap = new Map();

  for (const row of rawData) {
    // Skip empty rows or the demo rows (if they were left in)
    if (!row['Model Number'] || row['Model Number'] === 'M-1005' || row['Model Number'] === 'M-1006') continue;

    const modelNumber = String(row['Model Number']).trim();

    if (!productsMap.has(modelNumber)) {
      productsMap.set(modelNumber, {
        // Map to your `products` table columns
        name: formatText(row['Product Name']),
        brand: formatText(row['Brand']),
        category: formatText(row['Category']),
        gender: formatText(row['Gender']),
        frame_shape: formatText(row['Frame Shape']),
        frame_material: formatText(row['Frame Material']),
        is_active: true,
        variants: []
      });
    }

    // Add this SKU to the parent model's variant list
    productsMap.get(modelNumber).variants.push({
      // Map to your `product_variants` table columns
      sku: String(row['SKU']).trim(),
      color: formatText(row['Color']),
      frame_size: String(row['Frame Size']).trim(),
      selling_price: Number(row['Selling Price (₹)']),
      mrp: Number(row['MRP (₹)']),
      stock_quantity: Number(row['Branch 1 Qty']) || 0 // Assuming Viman Nagar inventory goes here
    });
  }

  console.log(`Found ${productsMap.size} unique models to import...`);

  // 5. Insert into Supabase sequentially to avoid overwhelming the database
  for (const [modelNumber, productData] of productsMap.entries()) {
    const { variants, ...parentProduct } = productData;

    try {
      // Step A: Find or Create the Parent Product
      const { data: existingProduct } = await supabase
        .from('products')
        .select('id')
        .eq('model_number', modelNumber)
        .maybeSingle();

      let productId = existingProduct?.id;

      if (productId) {
        await supabase
          .from('products')
          .update({
            product_name: parentProduct.name,
            gender: parentProduct.gender || 'Unisex',
            frame_shape: parentProduct.frame_shape,
            frame_material: parentProduct.frame_material,
            is_active: true,
            updated_at: new Date().toISOString()
          })
          .eq('id', productId);
      } else {
        const { data: insertedProduct, error: productError } = await supabase
          .from('products')
          .insert([{
            model_number: modelNumber,
            product_name: parentProduct.name,
            gender: parentProduct.gender || 'Unisex',
            frame_shape: parentProduct.frame_shape,
            frame_material: parentProduct.frame_material,
            is_active: true
          }])
          .select('id')
          .single();

        if (productError) throw productError;
        productId = insertedProduct.id;
      }

      // Step B: Attach the product_id to all variants
      const variantsToInsert = variants.map(v => ({
        ...v,
        product_id: productId
      }));

      // Step C: Upsert all variants for this product by SKU
      const { error: variantError } = await supabase
        .from('product_variants')
        .upsert(variantsToInsert, { onConflict: 'sku' });

      if (variantError) throw variantError;

      console.log(`✅ Successfully imported ${modelNumber} with ${variants.length} variants.`);
      
    } catch (err) {
      console.error(`❌ Error importing ${modelNumber}:`, err.message);
    }
  }
  
  console.log('🎉 Import Complete!');
}

importProducts();
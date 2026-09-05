import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function main() {
  console.log('Fixing mock payment statuses...');

  // Update Pending orders
  const { data: pendingData, error: pendingError } = await supabaseAdmin
    .from('orders')
    .update({ payment_status: 'Pending' })
    .eq('order_status', 'Pending')
    .select();

  if (pendingError) {
    console.error('Error updating Pending orders:', pendingError);
  } else {
    console.log(`Successfully updated ${pendingData?.length ?? 0} Pending orders.`);
  }

  // Update Cancelled orders
  const { data: cancelledData, error: cancelledError } = await supabaseAdmin
    .from('orders')
    .update({ payment_status: 'Failed' })
    .eq('order_status', 'Cancelled')
    .select();

  if (cancelledError) {
    console.error('Error updating Cancelled orders:', cancelledError);
  } else {
    console.log(`Successfully updated ${cancelledData?.length ?? 0} Cancelled orders.`);
  }

  console.log('Mock payment fix complete.');
}

main().catch((err) => {
  console.error('Script failed:', err);
  process.exit(1);
});

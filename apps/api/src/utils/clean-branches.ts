import * as dotenv from 'dotenv';
import { resolve } from 'path';

// Load env before importing supabaseAdmin
dotenv.config({ path: resolve(__dirname, '../../.env') });

import { supabaseAdmin } from '../config/supabase';

async function cleanBranches() {
  console.log('Starting branch deduplication...');

  const { data: branches, error: fetchErr } = await supabaseAdmin
    .from('branches')
    .select('*')
    .order('created_at', { ascending: true });

  if (fetchErr) {
    console.error('Error fetching branches:', fetchErr);
    return;
  }

  // Group by branch_name
  const grouped: Record<string, typeof branches> = {};
  for (const b of branches) {
    const name = b.branch_name.trim().toLowerCase();
    if (!grouped[name]) grouped[name] = [];
    grouped[name].push(b);
  }

  for (const [name, group] of Object.entries(grouped)) {
    if (group.length <= 1) continue;

    console.log(`Found ${group.length} branches for name "${name}"`);
    const primary = group[0];
    const duplicates = group.slice(1);

    for (const dup of duplicates) {
      console.log(`  Merging duplicate ${dup.id} into primary ${primary.id}`);

      // 1. Update Users
      await supabaseAdmin.from('users').update({ branch_id: primary.id }).eq('branch_id', dup.id);
      
      // 2. Update Orders
      await supabaseAdmin.from('orders').update({ branch_id: primary.id }).eq('branch_id', dup.id);

      // 3. Update Stock Transfers
      await supabaseAdmin.from('stock_transfers').update({ source_branch_id: primary.id }).eq('source_branch_id', dup.id);
      await supabaseAdmin.from('stock_transfers').update({ destination_branch_id: primary.id }).eq('destination_branch_id', dup.id);

      // 4. Handle branch_inventory
      const { data: dupInventory } = await supabaseAdmin.from('branch_inventory').select('id, variant_id').eq('branch_id', dup.id);
      if (dupInventory && dupInventory.length > 0) {
        for (const inv of dupInventory) {
          const { error: invErr } = await supabaseAdmin
            .from('branch_inventory')
            .update({ branch_id: primary.id })
            .eq('id', inv.id);
            
          if (invErr) {
            console.log(`    Conflict for inventory ${inv.id} (variant ${inv.variant_id}). Deleting duplicate row.`);
            await supabaseAdmin.from('branch_inventory').delete().eq('id', inv.id);
          }
        }
      }

      // 5. Delete duplicate branch
      const { error: delErr } = await supabaseAdmin.from('branches').delete().eq('id', dup.id);
      if (delErr) {
        console.error(`    Error deleting branch ${dup.id}:`, delErr);
      } else {
        console.log(`    Successfully deleted duplicate branch ${dup.id}`);
      }
    }
  }

  console.log('Branch deduplication completed.');
}

cleanBranches().catch(console.error);

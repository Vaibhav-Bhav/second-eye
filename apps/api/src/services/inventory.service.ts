import { supabaseAdmin } from '../config/supabase';

/**
 * Automatically replenishes branch inventory when an order is cancelled.
 * Features an idempotency guard so multiple cancellations/status changes never double-restock.
 */
export async function replenishOrderInventory(orderId: string, performedBy?: string | null): Promise<boolean> {
  try {
    if (!orderId) return false;

    // 1. Fetch order details to know the branch
    const { data: order, error: orderErr } = await supabaseAdmin
      .from('orders')
      .select('id, branch_id, order_number')
      .eq('id', orderId)
      .maybeSingle();

    if (orderErr || !order) {
      console.warn(`[Inventory Restock] Order ${orderId} not found:`, orderErr?.message);
      return false;
    }

    // 2. Idempotency Guard: Ensure stock is only replenished once if status updated multiple times
    const { data: existingRestock } = await supabaseAdmin
      .from('inventory_transactions')
      .select('id')
      .eq('reference_id', order.id)
      .in('transaction_type', ['RESTOCK', 'ORDER_CANCELLED', 'RETURN', 'RETURN_RESTOCK'])
      .limit(1);

    if (existingRestock && existingRestock.length > 0) {
      console.log(`[Inventory Restock] Idempotency guard: Order #${order.order_number || order.id} has already been restocked. Skipping.`);
      return true;
    }

    // 3. Query order line items
    const { data: orderItems, error: itemsErr } = await supabaseAdmin
      .from('order_items')
      .select('*')
      .eq('order_id', order.id);

    if (itemsErr || !orderItems || orderItems.length === 0) {
      console.log(`[Inventory Restock] No order items found for order ${order.id}.`);
      return false;
    }

    let restockedCount = 0;

    for (const item of orderItems) {
      const variantId = item.variant_id;
      if (!variantId) {
        // Skip custom in-shop items or items without a catalog variant
        continue;
      }

      const qty = Math.max(1, Number(item.quantity || 1));

      // 4. Locate or initialize branch inventory
      let { data: bi } = await supabaseAdmin
        .from('branch_inventory')
        .select('id, available_quantity')
        .eq('branch_id', order.branch_id)
        .eq('variant_id', variantId)
        .maybeSingle();

      if (!bi) {
        // Initialize if somehow missing
        const { data: newBi, error: initErr } = await supabaseAdmin
          .from('branch_inventory')
          .insert({
            branch_id: order.branch_id,
            variant_id: variantId,
            available_quantity: 0,
            reserved_quantity: 0,
          })
          .select('id, available_quantity')
          .single();

        if (initErr || !newBi) {
          console.error(`[Inventory Restock] Failed to initialize inventory for variant ${variantId}:`, initErr);
          continue;
        }
        bi = newBi;
      }

      const prevQty = bi.available_quantity ?? 0;

      // 5. Insert audit transaction record with 'RESTOCK'
      // The Postgres trigger `apply_inventory_transaction` will automatically increment available_quantity
      const { error: txnErr } = await supabaseAdmin
        .from('inventory_transactions')
        .insert({
          branch_inventory_id: bi.id,
          transaction_type: 'RESTOCK',
          quantity: qty,
          reference_id: order.id,
          performed_by: performedBy || null,
          remarks: `Auto restock: Order #${order.order_number || order.id} cancelled`,
        });

      if (txnErr) {
        console.error(`[Inventory Restock Error] Failed to insert transaction for variant ${variantId}:`, txnErr.message);
        // Fallback manual increment if trigger was bypassed
        await supabaseAdmin
          .from('branch_inventory')
          .update({
            available_quantity: prevQty + qty,
            updated_at: new Date().toISOString(),
          })
          .eq('id', bi.id);
      }

      restockedCount++;
      console.log(`[Inventory Restock] Successfully restored ${qty} unit(s) of variant ${variantId} to branch ${order.branch_id}.`);
    }

    return restockedCount > 0;
  } catch (err: any) {
    console.error('[Inventory Restock Exception]:', err.message || err);
    return false;
  }
}

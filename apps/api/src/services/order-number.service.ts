import { supabaseAdmin } from '../config/supabase';

/**
 * Generates the next atomic sequential order number from Postgres sequence `order_number_seq`.
 * Returns formatted order numbers: SE-0001, SE-0002, etc.
 * Resilient fallback is applied if RPC encounters an error.
 */
export async function getNextOrderNumber(): Promise<string> {
  try {
    const { data: orderNumberData, error: seqError } = await supabaseAdmin.rpc('generate_unified_order_number');
    if (seqError || !orderNumberData) {
      console.error('[OrderNumber] Sequence RPC error, using fallback:', seqError?.message || seqError);
      return `SE-${String(Date.now()).slice(-4)}`;
    }
    return orderNumberData;
  } catch (err: any) {
    console.error('[OrderNumber] Exception generating order number:', err?.message || err);
    return `SE-${String(Date.now()).slice(-4)}`;
  }
}

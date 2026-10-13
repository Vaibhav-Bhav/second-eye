import { supabaseAdmin } from '../config/supabase';
import { calculateGstSplit, generateInvoiceNumber } from '@secondeye/utils';
import { ApiError } from '../middleware/error.middleware';

/**
 * Shared invoice generation — used by both offline-sale (admin) and
 * online checkout (web/Claude's lane). Single source of truth so the
 * GST-sum invariant (orders.gst === invoices.cgst + sgst + igst) is
 * enforced in exactly one place.
 */
export async function generateInvoice(
  orderId: string,
  subtotal: number,
  gstRatePercent: number,
  isIntraState: boolean,
  paymentMethod?: string,
  taxSplit?: { cgst: number; sgst: number; igst: number; total?: number }
): Promise<{
  invoiceId: string;
  invoiceNumber: string;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
}> {
  // Determine next invoice sequence number
  const { count } = await supabaseAdmin
    .from('invoices')
    .select('id', { count: 'exact', head: true });

  const sequence = (count ?? 0) + 1;
  const invoiceNumber = generateInvoiceNumber(sequence);

  // Calculate GST split
  const gst = taxSplit
    ? {
        cgst: Number(taxSplit.cgst.toFixed(2)),
        sgst: Number(taxSplit.sgst.toFixed(2)),
        igst: Number(taxSplit.igst.toFixed(2)),
        total: Number((taxSplit.total ?? (taxSplit.cgst + taxSplit.sgst + taxSplit.igst)).toFixed(2)),
      }
    : calculateGstSplit(subtotal, gstRatePercent, isIntraState);

  // Insert invoice
  const invoicePayload: any = {
    order_id: orderId,
    invoice_number: invoiceNumber,
    cgst: gst.cgst,
    sgst: gst.sgst,
    igst: gst.igst,
  };
  if (paymentMethod) {
    invoicePayload.payment_method = paymentMethod;
  }

  let { data: invoice, error } = await supabaseAdmin
    .from('invoices')
    .insert(invoicePayload)
    .select()
    .single();

  if (error && error.message?.includes('payment_method')) {
    delete invoicePayload.payment_method;
    const retry = await supabaseAdmin
      .from('invoices')
      .insert(invoicePayload)
      .select()
      .single();
    invoice = retry.data;
    error = retry.error;
  }

  if (error) {
    throw new ApiError(500, 'INVOICE_ERROR', error.message);
  }

  // Enforce the GST sum invariant: update orders.gst to match
  const { error: updateErr } = await supabaseAdmin
    .from('orders')
    .update({ gst: gst.total })
    .eq('id', orderId);

  if (updateErr) {
    throw new ApiError(500, 'GST_SYNC_ERROR', updateErr.message);
  }

  return {
    invoiceId: invoice.id,
    invoiceNumber,
    cgst: gst.cgst,
    sgst: gst.sgst,
    igst: gst.igst,
    totalGst: gst.total,
  };
}

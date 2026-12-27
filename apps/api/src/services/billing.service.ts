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
  taxSplit?: { cgst: number; sgst: number; igst: number; total?: number },
  paymentDetails?: { amountPaid?: number; balanceDue?: number; paymentStatus?: string },
  discountDetails?: { couponCode?: string | null; discountAmount?: number }
): Promise<{
  invoiceId: string;
  invoiceNumber: string;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
}> {
  // Determine next invoice sequence number dynamically
  const year = new Date().getFullYear();
  const { count } = await supabaseAdmin
    .from('invoices')
    .select('*', { count: 'exact', head: true });

  let nextNumber = String((count || 0) + 1).padStart(6, '0');
  let invoiceNumber = `INV-${year}-${nextNumber}`;

  // Collision safety: if count is offset by pre-seeded or deleted rows
  const { data: existing } = await supabaseAdmin
    .from('invoices')
    .select('invoice_number')
    .eq('invoice_number', invoiceNumber)
    .maybeSingle();

  if (existing) {
    const { data: latestInvoices } = await supabaseAdmin
      .from('invoices')
      .select('invoice_number')
      .like('invoice_number', `INV-${year}-%`)
      .order('invoice_number', { ascending: false })
      .limit(1);

    if (latestInvoices && latestInvoices.length > 0) {
      const match = latestInvoices[0].invoice_number.match(/INV-\d{4}-(\d+)/);
      if (match) {
        const nextSeq = parseInt(match[1], 10) + 1;
        invoiceNumber = `INV-${year}-${String(nextSeq).padStart(6, '0')}`;
      }
    }
  }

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
  if (paymentDetails) {
    if (paymentDetails.amountPaid !== undefined) {
      invoicePayload.amount_paid = paymentDetails.amountPaid;
    }
    if (paymentDetails.balanceDue !== undefined) {
      invoicePayload.balance_due = paymentDetails.balanceDue;
    }
    if (paymentDetails.paymentStatus) {
      invoicePayload.payment_status = paymentDetails.paymentStatus;
    }
  }
  if (discountDetails) {
    if (discountDetails.couponCode) {
      invoicePayload.coupon_code = discountDetails.couponCode;
    }
    if (discountDetails.discountAmount !== undefined) {
      invoicePayload.discount_amount = Number(discountDetails.discountAmount.toFixed(2));
    }
  }

  let { data: invoice, error } = await supabaseAdmin
    .from('invoices')
    .insert(invoicePayload)
    .select()
    .single();

  if (error && (error.message?.includes('coupon_code') || error.message?.includes('discount_amount'))) {
    delete invoicePayload.coupon_code;
    delete invoicePayload.discount_amount;
    const retry = await supabaseAdmin
      .from('invoices')
      .insert(invoicePayload)
      .select()
      .single();
    invoice = retry.data;
    error = retry.error;
  }

  if (error && (error.message?.includes('amount_paid') || error.message?.includes('balance_due') || error.message?.includes('payment_status'))) {
    delete invoicePayload.amount_paid;
    delete invoicePayload.balance_due;
    delete invoicePayload.payment_status;
    const retry = await supabaseAdmin
      .from('invoices')
      .insert(invoicePayload)
      .select()
      .single();
    invoice = retry.data;
    error = retry.error;
  }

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

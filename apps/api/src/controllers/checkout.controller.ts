import { Request, Response, NextFunction } from 'express';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase';
import { env } from '../config/env';

const razorpay = new Razorpay({
  key_id: env.RAZORPAY_KEY_ID,
  key_secret: env.RAZORPAY_KEY_SECRET,
});

/**
 * POST /api/v1/payments/razorpay/order
 * Creates a Razorpay order based on the user's current DB cart.
 * Calculates the total server-side to prevent frontend tampering.
 */
export async function createRazorpayOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;

    // Fetch cart with joined prices
    const { data: cartItems, error: cartError } = await supabaseAdmin
      .from('cart')
      .select(`
        id, variant_id, lens_type_id, lens_package_id, prescription, quantity,
        product_variants ( selling_price ),
        lens_options ( additional_price ),
        lens_packages ( price )
      `)
      .eq('user_id', userId);

    if (cartError) throw cartError;
    if (!cartItems || cartItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Cart is empty.',
        error: { code: 'EMPTY_CART' },
      });
    }

    // Calculate subtotal from DB data
    let subtotal = 0;
    for (const item of cartItems) {
      const variant = Array.isArray(item.product_variants)
        ? item.product_variants[0]
        : (item.product_variants as any);
      const lensOpt = item.lens_options
        ? (Array.isArray(item.lens_options) ? item.lens_options[0] : item.lens_options)
        : null;
      const lensPkg = item.lens_packages
        ? (Array.isArray(item.lens_packages) ? item.lens_packages[0] : item.lens_packages)
        : null;

      const framePrice = (variant as any)?.selling_price ?? 0;
      const lensOptPrice = (lensOpt as any)?.additional_price ?? 0;
      const lensPkgPrice = (lensPkg as any)?.price ?? 0;

      subtotal += (framePrice + lensOptPrice + lensPkgPrice) * item.quantity;
    }

    // Prices are GST-inclusive — extract the GST component for display purposes
    const gstRatePreview = 0.18; // GST_DEFAULT_RATE_PERCENT / 100
    const gst = Math.round((subtotal - subtotal / (1 + gstRatePreview)) * 100) / 100;
    const grandTotal = subtotal;
    const amountInPaise = Math.round(grandTotal * 100);

    // Create Razorpay order
    const order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt: `se_${Date.now()}`,
    });

    res.json({
      success: true,
      message: 'Razorpay order created.',
      data: {
        razorpayOrderId: order.id,
        amount: amountInPaise,
        currency: 'INR',
        subtotal,
        gst,
        grandTotal,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/payments/razorpay/verify
 * Verifies the Razorpay payment signature, creates the order, and clears the cart.
 */
export async function verifyPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, address_id } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !address_id) {
      return res.status(400).json({
        success: false,
        message: 'Missing required payment verification fields.',
        error: { code: 'MISSING_FIELDS' },
      });
    }

    // 1. Verify HMAC signature
    const expectedSignature = crypto
      .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: 'Payment signature verification failed.',
        error: { code: 'SIGNATURE_MISMATCH' },
      });
    }

    // 2. Fetch cart with joined prices (server-side recalculation)
    const { data: cartItems, error: cartError } = await supabaseAdmin
      .from('cart')
      .select(`
        id, variant_id, lens_type_id, lens_package_id, prescription, quantity,
        product_variants ( selling_price ),
        lens_options ( additional_price ),
        lens_packages ( price )
      `)
      .eq('user_id', userId);

    if (cartError) throw cartError;
    if (!cartItems || cartItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Cart is empty — cannot verify.',
        error: { code: 'EMPTY_CART' },
      });
    }

    // 3. Recalculate totals
    let subtotal = 0;
    const orderItemsData: any[] = [];

    for (const item of cartItems) {
      const variant = Array.isArray(item.product_variants)
        ? item.product_variants[0]
        : (item.product_variants as any);
      const lensOpt = item.lens_options
        ? (Array.isArray(item.lens_options) ? item.lens_options[0] : item.lens_options)
        : null;
      const lensPkg = item.lens_packages
        ? (Array.isArray(item.lens_packages) ? item.lens_packages[0] : item.lens_packages)
        : null;

      const framePrice = (variant as any)?.selling_price ?? 0;
      const lensOptPrice = (lensOpt as any)?.additional_price ?? 0;
      const lensPkgPrice = (lensPkg as any)?.price ?? 0;
      const unitPrice = framePrice + lensOptPrice + lensPkgPrice;
      const totalPrice = unitPrice * item.quantity;
      subtotal += totalPrice;

      orderItemsData.push({
        variant_id: item.variant_id,
        lens_type_id: item.lens_type_id,
        lens_package_id: item.lens_package_id,
        prescription: item.prescription,
        quantity: item.quantity,
        unit_price: unitPrice,
        total_price: totalPrice,
      });
    }

    // Prices are GST-inclusive — back-calculate the GST component to store it
    const gstRate = 0.18; // GST_DEFAULT_RATE_PERCENT / 100  
    const gst = Math.round((subtotal - subtotal / (1 + gstRate)) * 100) / 100;
    const grandTotal = subtotal;

    // Generate order number
    const orderNumber = `SE-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // 4. Get a default branch (first active branch for online orders)
    const { data: branches } = await supabaseAdmin
      .from('branches')
      .select('id')
      .eq('is_active', true)
      .limit(1);

    const branchId = branches?.[0]?.id;
    if (!branchId) {
      return res.status(500).json({
        success: false,
        message: 'No active branch found for order assignment.',
        error: { code: 'NO_BRANCH' },
      });
    }

    // 5. Insert order
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .insert({
        order_number: orderNumber,
        user_id: userId,
        branch_id: branchId,
        address_id: address_id,
        subtotal,
        discount: 0,
        gst,
        delivery_charge: 0,
        grand_total: grandTotal,
        order_status: 'Confirmed',
        payment_status: 'Success',
        razorpay_order_id,
        razorpay_payment_id,
      })
      .select('id')
      .single();

    if (orderError) throw orderError;

    // 6. Insert order items
    const items = orderItemsData.map((item) => ({
      ...item,
      order_id: order.id,
    }));

    const { error: itemsError } = await supabaseAdmin.from('order_items').insert(items);
    if (itemsError) throw itemsError;

    // 7. Insert payment transaction
    const { error: paymentError } = await supabaseAdmin.from('payment_transactions').insert({
      order_id: order.id,
      payment_method: 'razorpay',
      transaction_id: razorpay_payment_id,
      amount: grandTotal,
      payment_status: 'Success',
      paid_at: new Date().toISOString(),
    });
    if (paymentError) console.error('Payment transaction insert warning:', paymentError);

    // 8. Clear user's cart
    const { error: clearError } = await supabaseAdmin.from('cart').delete().eq('user_id', userId);
    if (clearError) console.error('Cart clear warning:', clearError);

    res.json({
      success: true,
      message: 'Payment verified and order created.',
      data: {
        orderId: order.id,
        orderNumber,
        grandTotal,
      },
    });
  } catch (err) {
    next(err);
  }
}

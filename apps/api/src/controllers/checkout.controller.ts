import { Request, Response, NextFunction } from 'express';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase';
import { env } from '../config/env';
import { NotificationService } from '../services/notification.service';
import { sendOrderConfirmationEmails } from '../services/resend.service';
import { ApiError } from '../middleware/error.middleware';
import { getNextOrderNumber } from '../services/order-number.service';

const notifier = new NotificationService();

const razorpay = new Razorpay({
  key_id: env.RAZORPAY_KEY_ID,
  key_secret: env.RAZORPAY_KEY_SECRET,
});

function calculateCouponDiscount(cartItems: any[], couponCode?: string): number {
  if (!couponCode) return 0;
  const code = couponCode.trim().toUpperCase();

  if (code === 'NAVRATRI') {
    let discount = 0;
    for (const item of cartItems) {
      const hasLens = Boolean(item.lens_package_id || item.lens_packages || item.lens_type_id || item.lens_options);
      if (hasLens) {
        const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
        const framePrice = Number(variant?.selling_price || 0);
        discount += framePrice * item.quantity;
      }
    }
    return discount;
  }

  if (code === 'DIWALI') {
    const framePrices: number[] = [];
    for (const item of cartItems) {
      const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
      const p = Number(variant?.selling_price || 0);
      for (let q = 0; q < item.quantity; q++) framePrices.push(p);
    }
    if (framePrices.length >= 2) {
      framePrices.sort((a, b) => a - b);
      const freeCount = Math.floor(framePrices.length / 2);
      return framePrices.slice(0, freeCount).reduce((sum, p) => sum + p, 0);
    }
  }

  return 0;
}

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
        id,
        user_id,
        variant_id,
        lens_type_id,
        lens_package_id,
        prescription_id,
        prescription,
        price,
        lens_customization,
        quantity,
        product_variants (
          id,
          selling_price,
          products ( id, name:product_name )
        ),
        lens_options ( id, name:lens_name, additional_price ),
        lens_packages ( id, name, price ),
        prescriptions!cart_prescription_id_fkey (
          id,
          prescription_type,
          customer_name,
          details,
          image_url,
          name
        )
      `)
      .eq('user_id', userId);

    console.log('Razorpay Order Init - User ID:', userId, 'Found Items:', cartItems?.length);

    if (cartError) throw cartError;
    if (!cartItems || cartItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Cart is empty.',
        error: { code: 'EMPTY_CART' },
      });
    }

    // Check variant inventory before creating order
    const variantIds = cartItems.map((ci) => ci.variant_id).filter(Boolean);
    if (variantIds.length > 0) {
      const { data: invRecords, error: invError } = await supabaseAdmin
        .from('branch_inventory')
        .select('variant_id, available_quantity')
        .in('variant_id', variantIds);

      if (invError) {
        console.error('Inventory check error:', invError);
      }

      for (const item of cartItems) {
        if (!item.variant_id) continue;
        const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
        const product = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
        const variantName = (product as any)?.name || (product as any)?.product_name || 'Frame';

        const matchingInv = (invRecords || []).filter((r: any) => r.variant_id === item.variant_id);
        const totalStock = matchingInv.reduce((sum: number, r: any) => sum + (Number(r.available_quantity) || 0), 0);

        if (matchingInv.length === 0 || totalStock <= 0 || totalStock < item.quantity) {
          return res.status(400).json({
            success: false,
            message: `"${variantName}" is out of stock. Please remove it from your cart to proceed.`,
            error: { code: 'OUT_OF_STOCK' },
          });
        }
      }
    }

    // Mandatory Lens Policy: Frames are free (₹0); standalone frame purchases are blocked.
    for (const item of cartItems) {
      if (!item.lens_package_id) {
        return res.status(400).json({
          success: false,
          message: 'Frames are free with lens selection! A lens package is required for all frames.',
          error: { code: 'LENS_PACKAGE_REQUIRED' },
        });
      }
    }

    // Calculate subtotal from DB data (Festive Offer: frame is ₹0)
    let subtotal = 0;
    for (const item of cartItems) {
      const lensOpt = item.lens_options
        ? (Array.isArray(item.lens_options) ? item.lens_options[0] : item.lens_options)
        : null;
      const lensPkg = item.lens_packages
        ? (Array.isArray(item.lens_packages) ? item.lens_packages[0] : item.lens_packages)
        : null;
      const cust = (item.lens_customization as any) || {};

      const framePrice = 0; // Festive Offer: Frame is ₹0
      const lensOptPrice = Number((lensOpt as any)?.additional_price ?? 0);
      const lensPkgPrice = Number((lensPkg as any)?.price ?? cust?.package_price ?? 0);
      const addonPrice = Number(cust?.addon_price ?? 0);
      const unitPrice = framePrice + lensOptPrice + lensPkgPrice + addonPrice;

      subtotal += unitPrice * item.quantity;
    }

    // Calculate festive discounts and totals
    const couponCode = req.body?.coupon_code || req.body?.coupon;
    const discount = calculateCouponDiscount(cartItems, couponCode);
    const grandTotal = Math.max(0, subtotal - discount);

    // Prices are GST-inclusive (5% GST total) — extract the GST component for display purposes
    const gstRatePreview = 0.05; // 5% GST (2.5% CGST + 2.5% SGST)
    const gst = Math.round((grandTotal - grandTotal / (1 + gstRatePreview)) * 100) / 100;
    const amountInPaise = Math.round(grandTotal * 100);

    // Create Razorpay order
    const order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt: `se_${Date.now()}`,
    });

    return res.json({
      success: true,
      message: 'Razorpay order created.',
      data: {
        orderId: order.id,
        razorpayOrderId: order.id,
        amount: order.amount,
        currency: order.currency || 'INR',
        keyId: process.env.RAZORPAY_KEY_ID || env.RAZORPAY_KEY_ID, // Guarantees 100% match with backend order creator
        subtotal,
        discount,
        gst,
        grandTotal,
        order: {
          id: order.id,
          amount: order.amount,
          currency: order.currency || 'INR',
        },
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
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    let address_id = req.body.address_id || req.body.addressId;

    if (!address_id) {
      const { data: defaultAddr } = await supabaseAdmin
        .from('addresses')
        .select('id')
        .eq('user_id', userId)
        .order('is_default', { ascending: false })
        .limit(1)
        .maybeSingle();
      address_id = defaultAddr?.id;
    }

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
        id,
        user_id,
        variant_id,
        lens_type_id,
        lens_package_id,
        prescription_id,
        prescription,
        price,
        lens_customization,
        quantity,
        product_variants (
          id,
          selling_price,
          products ( id, name:product_name, gst_rate, categories(category_name) ),
          product_images ( image_url )
        ),
        lens_options ( id, name:lens_name, additional_price ),
        lens_packages ( id, name, price ),
        prescriptions!cart_prescription_id_fkey (
          id,
          prescription_type,
          customer_name,
          details,
          image_url,
          name
        )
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

    // Mandatory Lens Policy: Frames are free (₹0); standalone frame purchases are blocked.
    for (const item of cartItems) {
      if (!item.lens_package_id) {
        return res.status(400).json({
          success: false,
          message: 'Frames are free with lens selection! A lens package is required for all frames.',
          error: { code: 'LENS_PACKAGE_REQUIRED' },
        });
      }
    }

    // 3. Recalculate totals and determine prescription status per item
    let subtotal = 0;
    let totalOrderGst = 0;
    const orderItemsData: any[] = [];

    for (const item of cartItems) {
      const variant = Array.isArray(item.product_variants)
        ? item.product_variants[0]
        : (item.product_variants as any);
      const prod = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
      const catName = prod?.categories?.category_name || '';
      const rawGst = Number(prod?.gst_rate ?? (catName.toLowerCase().includes('sunglass') ? 18 : 5));
      const itemGst = [2.5, 5, 9, 18].includes(rawGst) ? rawGst : (rawGst <= 1 && rawGst > 0 ? rawGst * 100 : 5);
      const rateMultiplier = 1 + itemGst / 100;

      const lensOpt = item.lens_options
        ? (Array.isArray(item.lens_options) ? item.lens_options[0] : item.lens_options)
        : null;
      const lensPkg = item.lens_packages
        ? (Array.isArray(item.lens_packages) ? item.lens_packages[0] : item.lens_packages)
        : null;
      const cust = (item.lens_customization as any) || {};

      const framePrice = 0; // Festive Offer: Frame is ₹0
      const lensOptPrice = Number((lensOpt as any)?.additional_price ?? 0);
      const lensPkgPrice = Number((lensPkg as any)?.price ?? cust?.package_price ?? 0);
      const addonPrice = Number(cust?.addon_price ?? 0);
      const unitPrice = framePrice + lensOptPrice + lensPkgPrice + addonPrice;
      const totalPrice = unitPrice * item.quantity;
      subtotal += totalPrice;

      const lineBase = totalPrice / rateMultiplier;
      const lineTax = totalPrice - lineBase;
      totalOrderGst += lineTax;

      // Determine item prescription status
      const prescObj = Array.isArray(item.prescriptions) ? item.prescriptions[0] : (item as any).prescriptions;
      const rxData = item.prescription || cust?.prescription || cust?.prescription_data || prescObj?.details || prescObj || null;
      const pType = cust?.prescription_mode || prescObj?.prescription_type || (item as any).prescription_type;
      const itemPrescriptionStatus = pType === 'later'
        ? 'Pending Submission'
        : (item.prescription_id || pType === 'upload' || pType === 'manual' || pType === 'saved' || rxData)
        ? 'Pending Review'
        : 'Not Applicable';

      const finalLensCustomization = {
        ...cust,
        power_type: cust?.power_type || (lensOpt as any)?.name || (lensOpt as any)?.lens_name || '',
        lens_name: cust?.lens_name || (lensOpt as any)?.name || (lensOpt as any)?.lens_name || '',
        package_name: cust?.package_name || (lensPkg as any)?.name || '',
        package_price: lensPkgPrice,
        addon_name: cust?.addon_name || '',
        addon_price: addonPrice,
        prescription: rxData,
        gst_rate: itemGst,
      };

      orderItemsData.push({
        variant_id: item.variant_id,
        lens_type_id: item.lens_type_id,
        lens_package_id: item.lens_package_id,
        prescription_id: item.prescription_id,
        prescription: rxData,
        prescription_status: itemPrescriptionStatus,
        lens_customization: finalLensCustomization,
        quantity: item.quantity,
        unit_price: unitPrice,
        total_price: totalPrice,
        gst_rate: itemGst,
        cgst_amount: Math.round((lineTax / 2) * 100) / 100,
        sgst_amount: Math.round((lineTax / 2) * 100) / 100,
      });
    }

    // Determine overall order prescription status
    const itemStatuses = orderItemsData.map((i) => i.prescription_status);
    const overallPrescriptionStatus = itemStatuses.includes('Pending Submission')
      ? 'Pending Submission'
      : itemStatuses.includes('Pending Review')
      ? 'Pending Review'
      : 'Not Applicable';

    // Calculate festive discount
    const couponCode = req.body?.coupon_code || req.body?.coupon;
    const discount = calculateCouponDiscount(cartItems, couponCode);
    const grandTotal = Math.max(0, subtotal - discount);

    // GST calculation matching configured product rates
    const gst = Math.round(totalOrderGst * 100) / 100;

    // Generate unified sequential order number (SE-0001, etc.)
    const orderNumber = await getNextOrderNumber();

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

    // 5. Insert order (with resilient prescription_status handling)
    const orderPayload: any = {
      order_number: orderNumber,
      user_id: userId,
      branch_id: branchId,
      address_id: address_id,
      subtotal,
      discount,
      gst,
      delivery_charge: 0,
      grand_total: grandTotal,
      order_status: 'Confirmed',
      payment_status: 'Success',
      razorpay_order_id,
      razorpay_payment_id,
      prescription_status: overallPrescriptionStatus,
    };

    let { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .insert(orderPayload)
      .select('id')
      .single();

    if (orderError && orderError.message?.includes('prescription_status')) {
      delete orderPayload.prescription_status;
      const retry = await supabaseAdmin.from('orders').insert(orderPayload).select('id').single();
      order = retry.data;
      orderError = retry.error;
    }

    if (orderError) throw orderError;
    if (!order) throw new Error('Failed to create order record.');

    // 6. Insert order items (with resilient prescription_status handling)
    const items = orderItemsData.map((item) => ({
      ...item,
      order_id: order.id,
    }));

    let { error: itemsError } = await supabaseAdmin.from('order_items').insert(items);
    if (itemsError && itemsError.message?.includes('prescription_status')) {
      const itemsWithoutStatus = items.map(({ prescription_status, ...rest }) => rest);
      const retry = await supabaseAdmin.from('order_items').insert(itemsWithoutStatus);
      itemsError = retry.error;
    }
    if (itemsError) throw itemsError;

    // 6.5 Deduct Inventory
    try {
      // Extract variant_ids from cartItems
      const variantIds = cartItems.map((item) => item.variant_id).filter(Boolean);

      if (variantIds.length > 0) {
        // Query branch_inventory for matching branchId and variant_ids
        const { data: inventoryRecords, error: inventoryFetchError } = await supabaseAdmin
          .from('branch_inventory')
          .select('id, variant_id')
          .eq('branch_id', branchId)
          .in('variant_id', variantIds);

        if (inventoryFetchError) {
          console.error('Failed to fetch branch inventory for deduction:', inventoryFetchError);
        } else if (inventoryRecords && inventoryRecords.length > 0) {
          // Construct transaction objects
          const transactionsToInsert = [];

          for (const item of cartItems) {
            if (!item.variant_id || item.quantity <= 0) continue;

            const inventoryRecord = inventoryRecords.find(r => r.variant_id === item.variant_id);
            
            if (inventoryRecord) {
              transactionsToInsert.push({
                branch_inventory_id: inventoryRecord.id,
                transaction_type: 'ONLINE_SALE',
                quantity: item.quantity,
                reference_id: order.id,
                remarks: 'Automated deduction via online checkout',
                performed_by: userId
              });
            } else {
              console.warn(`No branch_inventory found for branch ${branchId}, variant ${item.variant_id}`);
            }
          }

          if (transactionsToInsert.length > 0) {
            const { error: deductionError } = await supabaseAdmin
              .from('inventory_transactions')
              .insert(transactionsToInsert);

            if (deductionError) {
              console.error('Failed to insert inventory_transactions:', deductionError);
            }
          }
        }
      }
    } catch (invError) {
      console.error('INVENTORY DEDUCTION CRASH:', invError);
    }

    // 7. Insert payment transaction
    let exactMethod = 'Online';
    try {
      // Force initialize Razorpay here to guarantee it doesn't crash
      const Razorpay = require('razorpay');
      const rzp = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET
      });
      
      const paymentDetails = await rzp.payments.fetch(razorpay_payment_id);
      exactMethod = paymentDetails.method || 'Online';
    } catch (e: any) {
      console.error('Failed to fetch Razorpay details:', e.message);
    }

    const { error: paymentError } = await supabaseAdmin.from('payment_transactions').insert({
      order_id: order.id,
      payment_method: exactMethod, // <-- This forces the real method (upi, card, etc.) into the DB
      transaction_id: razorpay_payment_id,
      amount: grandTotal,
      payment_status: 'Success',
      paid_at: new Date().toISOString()
      // gateway_response removed to fix the PGRST204 schema error
    });
    
    if (paymentError) console.error('Payment transaction insert warning:', paymentError);

    // Save resolved method into orders if column exists
    try {
      const { error: ordMethodErr } = await supabaseAdmin
        .from('orders')
        .update({ payment_method: exactMethod })
        .eq('id', order.id);
      if (ordMethodErr && !ordMethodErr.message?.includes('payment_method')) {
        console.warn('Orders payment_method update warning:', ordMethodErr.message);
      }
    } catch (ordErr) {
      // payment_method column might not exist on orders table yet
    }

    // 8. Clear user's cart
    const { error: clearError } = await supabaseAdmin.from('cart').delete().eq('user_id', userId);
    if (clearError) console.error('Cart clear warning:', clearError);

    // 9. Send Notifications
    try {
      // Fetch all columns to avoid strict schema mismatch failures
      const { data: userRecord, error: userErr } = await supabaseAdmin.from('users').select('*').eq('id', userId).single();
      const { data: addressRecord, error: addrErr } = await supabaseAdmin.from('addresses').select('*').eq('id', address_id).single();

      // Explicitly log if Supabase fails to find the records
      if (userErr) console.error('Supabase User Fetch Error:', userErr.message);
      if (addrErr) console.error('Supabase Address Fetch Error:', addrErr.message);

      if (userRecord && addressRecord) {
        // Safely fallback depending on what the column is actually named in the DB
        const customerName = userRecord.full_name || userRecord.name || userRecord.first_name || 'Customer';

        const emailItems = cartItems.map((item: any) => {
          const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
          const product = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
          const framePrice = 0; // Festive Offer: Frame is ₹0
          const lensOptPrice = item.lens_options ? (Array.isArray(item.lens_options) ? item.lens_options[0].additional_price : item.lens_options.additional_price) : 0;
          const lensPkgPrice = item.lens_packages ? (Array.isArray(item.lens_packages) ? item.lens_packages[0].price : item.lens_packages.price) : 0;
          
          const imagesArray = variant?.product_images ? (Array.isArray(variant.product_images) ? variant.product_images : [variant.product_images]) : [];
          const imageUrl = imagesArray.length > 0 ? imagesArray[0].image_url : '';

          const prescObj = Array.isArray(item.prescriptions) ? item.prescriptions[0] : item.prescriptions;
          const pType = item.prescription_type || prescObj?.prescription_type;
          const prescriptionMode = pType === 'later'
            ? 'Submit Power Later'
            : pType === 'manual'
            ? 'Manual Entry'
            : pType === 'upload'
            ? 'Uploaded File'
            : pType === 'saved'
            ? 'Saved Vault'
            : 'Standard';

          return {
            name: product?.product_name || 'Eyewear Product',
            imageUrl: imageUrl,
            quantity: item.quantity,
            price: framePrice + lensOptPrice + lensPkgPrice,
            prescription_id: item.prescription_id,
            prescription_type: item.prescription_type,
            prescriptionMode: prescriptionMode,
            prescriptionDetails: prescObj?.details || null,
            prescription: prescObj || null,
            lensPackage: item.lens_packages ? (Array.isArray(item.lens_packages) ? item.lens_packages[0].name : item.lens_packages.name) : 'Frame Only',
            lensOption: item.lens_options ? (Array.isArray(item.lens_options) ? item.lens_options[0].lens_name : item.lens_options.lens_name) : '',
          };
        });

        // Customer order confirmation email is handled via sendOrderConfirmationEmails (Rich template) below.

        // 9b. Send Customer WhatsApp Confirmation
        if (userRecord.phone) {
          // Automatically format the Indian phone number
          let formattedPhone = userRecord.phone.replace(/\D/g, '');
          if (formattedPhone.length === 10) {
            formattedPhone = `91${formattedPhone}`;
          }
          
          notifier.sendWhatsAppConfirmation(
            formattedPhone, 
            orderNumber, 
            customerName
          ).catch(err => console.error('Background WhatsApp failed:', err));
        } else {
          console.log('Notice: User has no phone number. WhatsApp skipped.');
        }

        // 9c. Send Owner WhatsApp Order Alert
        let primaryPrescriptionMode = 'No Prescription / Zero Power';
        if (itemStatuses.includes('Pending Submission')) {
          primaryPrescriptionMode = 'Submit Power Later';
        } else if (itemStatuses.includes('Pending Review')) {
          const modeItem: any = cartItems.find((i: any) => i.prescription_type || i.prescription_id || i.prescriptions);
          const prescObj: any = Array.isArray(modeItem?.prescriptions) ? modeItem.prescriptions[0] : modeItem?.prescriptions;
          const pType = modeItem?.prescription_type || prescObj?.prescription_type;
          if (pType === 'manual') primaryPrescriptionMode = 'Manual Entry';
          else if (pType === 'upload') primaryPrescriptionMode = 'Uploaded File';
          else if (pType === 'saved') primaryPrescriptionMode = 'Saved Vault';
          else primaryPrescriptionMode = 'Pending Review';
        }

        const ownerPhones = NotificationService.getOwnerWhatsAppNumbers();
        if (ownerPhones.length > 0) {
          Promise.allSettled(
            ownerPhones.map((ownerNum) =>
              notifier.sendOwnerOrderAlert(ownerNum, {
                orderNumber,
                customerName,
                customerPhone: userRecord.phone || addressRecord.phone || '',
                items: emailItems,
                prescriptionMode: primaryPrescriptionMode,
                grandTotal,
              })
            )
          ).catch(err => console.error('Owner WhatsApp Alert failed:', err));
        } else {
          console.log('Notice: OWNER_WHATSAPP_NUMBER_1/2 not configured in environment.');
        }
      } else {
        console.log('Notice: Skipping notifications because userRecord or addressRecord is null.');
      }
    } catch (notifErr) {
      console.error('Failed to trigger notifications:', notifErr);
    }

    // Trigger Resend confirmation emails
    await sendOrderConfirmationEmails(order.id);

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

/**
 * POST /api/v1/payments/cod/order
 * Places a Cash on Delivery (COD) order.
 * Sets payment_status to 'Pending' so Shiprocket and OMS treat it as COD.
 */
export async function createCodOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { address_id } = req.body;

    if (!address_id) {
      throw new ApiError(400, 'BAD_REQUEST', 'Delivery address is required');
    }

    // 1. Resolve the Active Branch from branches
    const { data: activeBranch, error: branchError } = await supabaseAdmin
      .from('branches')
      .select('id')
      .eq('is_active', true)
      .is('deleted_at', null)
      .limit(1)
      .single();

    if (branchError || !activeBranch) {
      throw new ApiError(500, 'NO_BRANCH', 'No active store branch found to fulfill the order');
    }
    const branchId = activeBranch.id;

    // 2. Clean Cart Query (no branch_id joined on product_variants)
    const { data: cartItems, error: cartError } = await supabaseAdmin
      .from('cart')
      .select(`
        id,
        user_id,
        variant_id,
        lens_type_id,
        lens_package_id,
        prescription_id,
        prescription,
        price,
        lens_customization,
        quantity,
        product_variants (
          id,
          sku,
          color,
          selling_price,
          mrp,
          products ( id, name:product_name, gst_rate, categories(category_name) )
        ),
        lens_options (*),
        lens_packages (*),
        prescriptions!cart_prescription_id_fkey (
          id,
          prescription_type,
          customer_name,
          details,
          image_url,
          name
        )
      `)
      .eq('user_id', userId);

    if (cartError) throw cartError;
    if (!cartItems || cartItems.length === 0) {
      throw new ApiError(400, 'EMPTY_CART', 'Cart is empty');
    }

    // 3. Pre-order Inventory Guard (Scoped to active branch)
    const inventoryMap = new Map<string, string>(); // variant_id -> branch_inventory.id

    for (const item of cartItems) {
      const { data: inv } = await supabaseAdmin
        .from('branch_inventory')
        .select('id, available_quantity')
        .eq('variant_id', item.variant_id)
        .eq('branch_id', branchId)
        .single();

      const variant: any = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;

      if (!inv || inv.available_quantity < item.quantity) {
        throw new ApiError(400, 'OUT_OF_STOCK', `Item out of stock: SKU ${variant?.sku || item.variant_id}`);
      }

      inventoryMap.set(item.variant_id, inv.id);
    }

    // 4. Calculate Totals (GST-inclusive, subtotal, grand total)
    let subtotal = 0;
    let totalOrderGst = 0;
    const orderItemsData = cartItems.map((item: any) => {
      const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
      const prod = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
      const catName = prod?.categories?.category_name || '';
      const rawGst = Number(prod?.gst_rate ?? (catName.toLowerCase().includes('sunglass') ? 18 : 5));
      const itemGst = [2.5, 5, 9, 18].includes(rawGst) ? rawGst : (rawGst <= 1 && rawGst > 0 ? rawGst * 100 : 5);
      const rateMultiplier = 1 + itemGst / 100;

      const lensOpt = Array.isArray(item.lens_options) ? item.lens_options[0] : item.lens_options;
      const lensPkg = Array.isArray(item.lens_packages) ? item.lens_packages[0] : item.lens_packages;
      const cust = (item.lens_customization as any) || {};

      const framePrice = 0; // Festive Offer: Frame is ₹0
      const lensTypePrice = Number(lensOpt?.additional_price || 0);
      const lensPkgPrice = Number(lensPkg?.price || cust?.package_price || 0);
      const addonPrice = Number(cust?.addon_price || 0);
      const unitPrice = framePrice + lensTypePrice + lensPkgPrice + addonPrice;
      const totalPrice = unitPrice * item.quantity;

      subtotal += totalPrice;

      const lineBase = totalPrice / rateMultiplier;
      const lineTax = totalPrice - lineBase;
      totalOrderGst += lineTax;

      const prescObj = Array.isArray(item.prescriptions) ? item.prescriptions[0] : item.prescriptions;
      const rxData = item.prescription || cust?.prescription || cust?.prescription_data || prescObj?.details || prescObj || null;
      const pType = cust?.prescription_mode || prescObj?.prescription_type || item.prescription_type;
      const rxStatus = pType === 'later'
        ? 'Pending Submission'
        : (item.prescription_id || (pType && pType !== 'none') || rxData)
        ? 'Pending Review'
        : 'Not Applicable';

      const finalLensCustomization = {
        ...cust,
        power_type: cust?.power_type || lensOpt?.lens_name || '',
        lens_name: cust?.lens_name || lensOpt?.lens_name || '',
        package_name: cust?.package_name || lensPkg?.name || '',
        package_price: lensPkgPrice,
        addon_name: cust?.addon_name || '',
        addon_price: addonPrice,
        prescription: rxData,
        gst_rate: itemGst,
      };

      return {
        variant_id: item.variant_id,
        lens_type_id: item.lens_type_id || null,
        lens_package_id: item.lens_package_id || null,
        prescription_id: item.prescription_id || null,
        prescription: rxData,
        prescription_status: rxStatus,
        lens_customization: finalLensCustomization,
        quantity: item.quantity,
        unit_price: unitPrice,
        total_price: totalPrice,
        gst_rate: itemGst,
        cgst_amount: Math.round((lineTax / 2) * 100) / 100,
        sgst_amount: Math.round((lineTax / 2) * 100) / 100,
      };
    });

    const itemStatuses = orderItemsData.map((i) => i.prescription_status);
    const defaultStatus = itemStatuses.includes('Pending Submission')
      ? 'Pending Submission'
      : itemStatuses.includes('Pending Review')
      ? 'Pending Review'
      : 'Not Applicable';

    const couponCode = req.body?.coupon_code || req.body?.coupon;
    const discount = calculateCouponDiscount(cartItems, couponCode);
    const grandTotal = Math.max(0, subtotal - discount);

    const gst = Math.round(totalOrderGst * 100) / 100;
    const deliveryCharge = 0;
    // Generate unified sequential order number (SE-0001, etc.)
    const orderNumber = await getNextOrderNumber();

    // 5. Insert order with resolved branchId (payment_status stays 'Pending' for COD)
    const orderPayload: any = {
      order_number: orderNumber,
      user_id: userId,
      branch_id: branchId,
      address_id,
      subtotal,
      discount,
      gst,
      delivery_charge: deliveryCharge,
      grand_total: grandTotal,
      order_status: 'Confirmed',
      payment_status: 'Pending', // <-- CRITICAL FOR COD
      prescription_status: defaultStatus,
    };

    let { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .insert(orderPayload)
      .select('id')
      .single();

    if (orderError && orderError.message?.includes('prescription_status')) {
      delete orderPayload.prescription_status;
      const retry = await supabaseAdmin.from('orders').insert(orderPayload).select('id').single();
      order = retry.data;
      orderError = retry.error;
    }

    if (orderError || !order) {
      throw new ApiError(500, 'ORDER_CREATION_FAILED', orderError?.message || 'Failed to create order record.');
    }

    // 6. Insert order items
    const items = orderItemsData.map((item) => ({
      ...item,
      order_id: order.id,
    }));

    let { error: itemsError } = await supabaseAdmin.from('order_items').insert(items);
    if (itemsError && itemsError.message?.includes('prescription_status')) {
      const itemsWithoutStatus = items.map(({ prescription_status, ...rest }) => rest);
      const retry = await supabaseAdmin.from('order_items').insert(itemsWithoutStatus);
      itemsError = retry.error;
    }
    if (itemsError) throw itemsError;

    // 7. Deduct Inventory (Link to inv.id from branch_inventory)
    try {
      const transactionsToInsert = [];
      for (const item of cartItems) {
        const branchInventoryId = inventoryMap.get(item.variant_id);
        if (branchInventoryId) {
          transactionsToInsert.push({
            branch_inventory_id: branchInventoryId,
            transaction_type: 'ONLINE_SALE',
            quantity: item.quantity,
            reference_id: order.id,
            remarks: 'Order placed via COD',
            performed_by: userId,
          });
        }
      }

      if (transactionsToInsert.length > 0) {
        await supabaseAdmin.from('inventory_transactions').insert(transactionsToInsert);
      }
    } catch (invError) {
      console.error('COD INVENTORY DEDUCTION WARNING:', invError);
    }

    // 8. Record Payment Transaction entry
    await supabaseAdmin.from('payment_transactions').insert({
      order_id: order.id,
      payment_method: 'COD',
      amount: grandTotal,
      payment_status: 'Pending',
    });

    // 9. Clear user's cart
    await supabaseAdmin.from('cart').delete().eq('user_id', userId);

    // 10. Send Notifications (Async)
    try {
      const { data: userRecord } = await supabaseAdmin.from('users').select('*').eq('id', userId).single();
      const { data: addressRecord } = await supabaseAdmin.from('addresses').select('*').eq('id', address_id).single();

      if (userRecord && addressRecord) {
        const customerName = userRecord.full_name || userRecord.name || 'Customer';

        // Customer order confirmation email is handled via sendOrderConfirmationEmails (Rich template) below.
        if (userRecord.phone) {
          notifier.sendWhatsAppConfirmation(userRecord.phone, orderNumber, customerName)
            .catch(err => console.error('COD WhatsApp Confirmation failed:', err));
        }

        // Send Owner WhatsApp Alert for COD orders too
        const codItems = cartItems.map((item: any) => {
          const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants;
          const product = variant?.products ? (Array.isArray(variant.products) ? variant.products[0] : variant.products) : null;
          const prescObj = Array.isArray(item.prescriptions) ? item.prescriptions[0] : item.prescriptions;
          const pType = item.prescription_type || prescObj?.prescription_type;
          const prescriptionMode = pType === 'later'
            ? 'Submit Power Later'
            : pType === 'manual'
            ? 'Manual Entry'
            : pType === 'upload'
            ? 'Uploaded File'
            : pType === 'saved'
            ? 'Saved Vault'
            : 'Standard';
          return {
            name: product?.product_name || 'Eyewear Product',
            quantity: item.quantity,
            prescription_id: item.prescription_id,
            prescription_type: item.prescription_type,
            prescriptionMode,
            prescriptionDetails: prescObj?.details || null,
            prescription: prescObj || null,
            lensPackage: item.lens_packages ? (Array.isArray(item.lens_packages) ? item.lens_packages[0].name : item.lens_packages.name) : 'Frame Only',
          };
        });

        let codRxMode = 'No Prescription / Zero Power';
        if (itemStatuses.includes('Pending Submission')) {
          codRxMode = 'Submit Power Later';
        } else if (itemStatuses.includes('Pending Review')) {
          codRxMode = codItems.find((i) => i.prescriptionMode !== 'Standard')?.prescriptionMode || 'Pending Review';
        }

        const ownerPhones = NotificationService.getOwnerWhatsAppNumbers();
        if (ownerPhones.length > 0) {
          Promise.allSettled(
            ownerPhones.map((ownerNum) =>
              notifier.sendOwnerOrderAlert(ownerNum, {
                orderNumber,
                customerName,
                customerPhone: userRecord.phone || addressRecord.phone || '',
                items: codItems,
                prescriptionMode: codRxMode,
                grandTotal,
              })
            )
          ).catch(err => console.error('COD Owner WhatsApp Alert failed:', err));
        }
      }
    } catch (notifErr) {
      console.error('COD Notification Warning:', notifErr);
    }

    // Trigger Resend confirmation emails
    await sendOrderConfirmationEmails(order.id);

    return res.status(201).json({
      success: true,
      message: 'COD Order placed successfully',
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

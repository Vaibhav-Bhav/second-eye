import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { generateInvoice } from '../services/billing.service';
import { calculateLineGst } from '@secondeye/utils';
import { GST_DEFAULT_RATE_PERCENT, getGstRatePercentForCategory } from '@secondeye/config';
import { NotificationService, resend } from '../services/notification.service';
import { generateAndStoreOrderInvoicePdf } from '../services/pdf.service';
import { renderTaxInvoiceHtml } from '../services/invoice-template.service';
import { sendOfflineInvoiceEmail } from '../services/email.service';
import { getNextOrderNumber } from '../services/order-number.service';
import { ShiprocketService } from '../services/shiprocket.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanUuid(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed !== '' ? trimmed : null;
}

function cleanOptionalUuid(val: unknown, fieldLabel: string): string | null {
  const cleaned = cleanUuid(val);
  if (cleaned !== null && !UUID_REGEX.test(cleaned)) {
    throw new ApiError(400, 'BAD_REQUEST', `Invalid ${fieldLabel} UUID format.`);
  }
  return cleaned;
}

function assertValidUuid(val: unknown, fieldLabel: string): string {
  const cleaned = cleanUuid(val);
  if (!cleaned || !UUID_REGEX.test(cleaned)) {
    throw new ApiError(400, 'BAD_REQUEST', `A valid ${fieldLabel} is required.`);
  }
  return cleaned;
}

// ── POST /billing/offline-sale ───────────────────────────────────────
// Walk-in sale by Branch Manager or Owner.
export async function createOfflineSale(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    
    // FIX 1: Fallbacks to match whatever the frontend is sending
    const customerName = req.body.customerName || req.body.name;
    const customerPhone = req.body.customerPhone || req.body.phone;
    const customerEmail = req.body.customerEmail || req.body.email;
    const { items } = req.body;
    const branchId = assertValidUuid(req.body.branchId ?? req.body.branch_id, 'branch_id');
    const requestedCustomerId = cleanOptionalUuid(req.body.customerId ?? req.body.customer_id, 'customer_id');
    const orderOfferId = cleanOptionalUuid(req.body.offerId ?? req.body.offer_id, 'offer_id');
    const orderPrescriptionId = cleanOptionalUuid(req.body.prescriptionId ?? req.body.prescription_id, 'prescription_id');
    const rawDeliveryMethod = req.body.delivery_method || req.body.deliveryMethod || 'STORE_PICKUP';
    const isHomeDelivery = rawDeliveryMethod === 'HOME_DELIVERY' || rawDeliveryMethod === 'SHIPROCKET';
    const deliveryMethod = isHomeDelivery ? 'SHIPROCKET' : 'STORE_PICKUP';
    const rawShippingAddress = req.body.shipping_address || req.body.shippingAddress || null;
    const rawPaymentMethod = req.body.payment_method || req.body.paymentMethod || 'Cash';
    const isCod = rawPaymentMethod.trim().toUpperCase() === 'COD';
    const formattedPaymentMethod =
      isCod
        ? 'COD'
        : rawPaymentMethod.toLowerCase() === 'card'
        ? 'Debit / Credit Card'
        : rawPaymentMethod;
    const initialPaymentStatus = isCod ? 'Pending' : 'Success';

    if (!customerName || !customerPhone) {
      throw new ApiError(400, 'BAD_REQUEST', 'Customer name and phone are required.');
    }

    if (!Array.isArray(items) || items.length === 0) {
      throw new ApiError(400, 'BAD_REQUEST', 'At least one item is required.');
    }

    if (user.role === 'Branch Manager' && user.branchId !== branchId) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only create sales for your own branch.');
    }

    const { data: branchRecord, error: branchErr } = await supabaseAdmin
      .from('branches')
      .select('id, address, city, state, pincode')
      .eq('id', branchId)
      .is('deleted_at', null)
      .maybeSingle();

    if (branchErr || !branchRecord) {
      throw new ApiError(400, 'BAD_REQUEST', 'Selected store branch does not exist.');
    }

    let customerId: string;
    const realEmail = customerEmail && customerEmail.trim() !== '' ? customerEmail.trim() : null;

    // ── 1. Find / Update / Create walk-in customer ───────────────────────────
    let existingUser = null;

    if (requestedCustomerId) {
      const { data: byId } = await supabaseAdmin
        .from('users')
        .select('id, email, phone')
        .eq('id', requestedCustomerId)
        .is('deleted_at', null)
        .maybeSingle();
      existingUser = byId;
    }

    // A. Look up by phone first
    if (!existingUser) {
      const { data: byPhone } = await supabaseAdmin
        .from('users')
        .select('id, email, phone')
        .eq('phone', customerPhone)
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle();

      existingUser = byPhone;
    }

    // B. Look up by email only if phone missed and email exists
    if (!existingUser && realEmail) {
      const { data: byEmail } = await supabaseAdmin
        .from('users')
        .select('id, email, phone')
        .eq('email', realEmail)
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle();
      existingUser = byEmail;
    }

    if (existingUser) {
      customerId = existingUser.id;
      const updates: any = {};
      let needsAuthUpdate = false;

      // C. Merge: upgrade dummy email to real email
      const hasDummyEmail = existingUser.email?.startsWith('walkin_');
      if (realEmail && hasDummyEmail) {
        updates.email = realEmail;
        needsAuthUpdate = true;
      }

      // Backfill phone if they were found by email but phone was missing
      if (!existingUser.phone) {
        updates.phone = customerPhone;
      }

      if (Object.keys(updates).length > 0) {
        await supabaseAdmin.from('users').update(updates).eq('id', customerId);
        
        if (needsAuthUpdate) {
          await supabaseAdmin.auth.admin.updateUserById(customerId, { 
            email: realEmail, 
            email_confirm: true 
          });
        }
      }
    } else {
      // ── D. New walk-in customer ───────────────────────────────────────────────
      const CUSTOMER_ROLE_ID = '8392c06a-7f67-4346-88df-94ce51b88301';
      const { data: customerRole, error: roleError } = await supabaseAdmin
        .from('roles')
        .select('id')
        .eq('role_name', 'Customer')
        .maybeSingle();

      if (roleError) {
        console.warn('[Billing] Customer role query warning:', roleError);
      }

      const roleId = customerRole?.id || CUSTOMER_ROLE_ID;

      const targetEmail = realEmail ?? `walkin_${customerPhone}@offline.secondeye.local`;

      // Create Supabase Auth
      const tempPassword = `SE_walkin_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      
      const { data: authByEmail } = await supabaseAdmin.auth.admin.listUsers();
      let authUser = authByEmail?.users.find((u) => u.email === targetEmail);

      if (!authUser) {
        const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
          email: targetEmail,
          password: tempPassword,
          email_confirm: true,
        });
        if (authErr || !authData.user) throw new ApiError(500, 'USER_CREATE_ERROR', authErr?.message ?? 'Could not create walk-in customer.');
        authUser = authData.user;
      }

      customerId = authUser.id;

      // FIX 2: Explicitly pass phone to ensure it saves
      const { error: upsertErr } = await supabaseAdmin.from('users').upsert({
        id: customerId,
        role_id: roleId,
        full_name: customerName,
        email: targetEmail,
        phone: customerPhone, 
      });

      if (upsertErr) {
        console.error('[Billing] Failed to upsert walk-in customer:', upsertErr);
      }
    }

    // ── 2. Create Address ────────────────────────────────────────────────────
    let addressRecord: any = null;
    let addressId: string;

    if (isHomeDelivery) {
      const addrLine1 = (rawShippingAddress?.addressLine1 || rawShippingAddress?.address_line1 || '').trim();
      const addrLine2 = (rawShippingAddress?.addressLine2 || rawShippingAddress?.address_line2 || '').trim();
      const city = (rawShippingAddress?.city || '').trim();
      const state = (rawShippingAddress?.state || '').trim();
      const rawPincode = (rawShippingAddress?.pincode || '').trim();
      const rawRecPhone = (rawShippingAddress?.phone || customerPhone || '').replace(/\D/g, '').slice(-10);
      const recipientName = (rawShippingAddress?.fullName || rawShippingAddress?.full_name || customerName).trim();

      if (!addrLine1 || addrLine1.length < 3) {
        throw new ApiError(400, 'BAD_REQUEST', 'Delivery address line 1 must be at least 3 characters.');
      }
      if (!city || city.length < 2) {
        throw new ApiError(400, 'BAD_REQUEST', 'Delivery city must be at least 2 characters.');
      }
      if (!state || state.length < 2) {
        throw new ApiError(400, 'BAD_REQUEST', 'Delivery state must be at least 2 characters.');
      }
      if (!/^[1-9][0-9]{5}$/.test(rawPincode)) {
        throw new ApiError(400, 'BAD_REQUEST', 'Delivery PIN code must be a valid 6-digit Indian postal code.');
      }
      if (rawRecPhone.length !== 10) {
        throw new ApiError(400, 'BAD_REQUEST', 'Recipient phone number must be a valid 10-digit number.');
      }

      const { data: newAddr, error: addrErr } = await supabaseAdmin
        .from('addresses')
        .insert({
          user_id: customerId,
          full_name: recipientName,
          phone: rawRecPhone,
          address_line1: addrLine1,
          address_line2: addrLine2 || null,
          city,
          state,
          pincode: rawPincode,
          address_type: 'Home',
          is_default: true,
        })
        .select('*')
        .single();

      if (addrErr || !newAddr) {
        throw new ApiError(500, 'INSERT_ERROR', addrErr?.message ?? 'Failed to create shipping address.');
      }
      addressId = newAddr.id;
      addressRecord = newAddr;
    } else {
      const { data: addr } = await supabaseAdmin
        .from('addresses')
        .select('*')
        .eq('user_id', customerId)
        .limit(1)
        .maybeSingle();

      if (addr) {
        addressId = addr.id;
        addressRecord = addr;
      } else {
        const { data: newAddr, error: addrErr } = await supabaseAdmin
          .from('addresses')
          .insert({
            user_id: customerId,
            full_name: customerName,
            phone: customerPhone,
            address_line1: branchRecord?.address ?? 'Walk-in',
            city: branchRecord?.city ?? 'Unknown',
            state: branchRecord?.state ?? 'Unknown',
            pincode: branchRecord?.pincode ?? '000000',
            address_type: 'Other',
            is_default: true,
          })
          .select('*')
          .single();

        if (addrErr || !newAddr) throw new ApiError(500, 'INSERT_ERROR', addrErr?.message ?? 'Failed to create address.');
        addressId = newAddr.id;
        addressRecord = newAddr;
      }
    }

    // ── 3. Build Order & Items ───────────────────────────────────────────────
    let totalGross = 0;
    let totalExtractedCgst = 0;
    let totalExtractedSgst = 0;
    let totalExtractedGst = 0;
    let totalBaseAmount = 0;
    const orderItems: any[] = [];
    const taxTiers = new Map<number, { base: number; cgst: number; sgst: number; totalTax: number }>();

    for (const item of items) {
      const isCustom = Boolean(item.is_custom || item.isCustom);
      const quantity = Math.max(1, Number(item.quantity || item.qty || 1));

      // Sanitize all optional UUID fields up front before any DB queries or inserts
      const variantId = isCustom ? null : cleanOptionalUuid(item.variant_id ?? item.variantId, 'variant_id');
      cleanOptionalUuid(item.product_id ?? item.productId, 'product_id');
      const lensTypeId = cleanOptionalUuid(
        item.lens_type_id ?? item.lensTypeId ?? item.lens_id ?? item.lensId,
        'lens_type_id'
      );
      const pkgId = cleanOptionalUuid(
        item.lens_package_id ?? item.lensPackageId ?? item.prescription?.lensPackageId ?? item.prescription?.lens_package_id,
        'lens_package_id'
      );
      cleanOptionalUuid(item.offer_id ?? item.offerId, 'offer_id');
      const itemPrescriptionId =
        cleanOptionalUuid(item.prescription_id ?? item.prescriptionId ?? item.prescription?.id, 'prescription_id') ??
        orderPrescriptionId;

      const sanitizedPrescription = item.prescription
        ? {
            ...item.prescription,
            ...(item.prescription.lensPackageId !== undefined
              ? { lensPackageId: cleanUuid(item.prescription.lensPackageId) }
              : {}),
            ...(item.prescription.lens_package_id !== undefined
              ? { lens_package_id: cleanUuid(item.prescription.lens_package_id) }
              : {}),
          }
        : null;

      let unitPrice = 0;
      let appliedGstRate = 5;
      let categoryName = '';

      if (isCustom) {
        unitPrice = Number(item.price || item.unit_price || 0);
        const itemName = (item.item_name || item.name || item.custom_item_name || 'Custom In-Shop Item').trim();
        const totalPrice = unitPrice * quantity;
        totalGross += totalPrice;

        const rawCustomGst = Number(item.gst_rate ?? item.gstRate);
        if ([2.5, 5, 9, 18].includes(rawCustomGst)) {
          appliedGstRate = rawCustomGst;
        } else if (rawCustomGst === 0.025) {
          appliedGstRate = 2.5;
        } else if (rawCustomGst === 0.05) {
          appliedGstRate = 5;
        } else if (rawCustomGst === 0.09) {
          appliedGstRate = 9;
        } else if (rawCustomGst === 0.18) {
          appliedGstRate = 18;
        } else {
          appliedGstRate = 5;
        }

        const lineTax = calculateLineGst(totalPrice, appliedGstRate, true);
        totalBaseAmount += lineTax.basePrice;
        totalExtractedCgst += lineTax.cgst;
        totalExtractedSgst += lineTax.sgst;
        totalExtractedGst += lineTax.totalGst;

        const tier = taxTiers.get(appliedGstRate) || { base: 0, cgst: 0, sgst: 0, totalTax: 0 };
        tier.base += lineTax.basePrice;
        tier.cgst += lineTax.cgst;
        tier.sgst += lineTax.sgst;
        tier.totalTax += lineTax.totalGst;
        taxTiers.set(appliedGstRate, tier);

        let customPkgName = '';
        let customPkgPrice = 0;
        if (pkgId) {
          const { data: pkgData } = await supabaseAdmin
            .from('lens_packages')
            .select('id, name, price')
            .eq('id', pkgId)
            .maybeSingle();
          if (pkgData) {
            customPkgPrice = Number(pkgData.price || 0);
            customPkgName = pkgData.name;
          }
        }

        orderItems.push({
          variant_id: null,
          lens_type_id: lensTypeId,
          lens_package_id: pkgId,
          prescription_id: itemPrescriptionId,
          custom_item_name: itemName,
          custom_name: itemName,
          quantity,
          unit_price: unitPrice,
          total_price: totalPrice,
          gst_rate: appliedGstRate,
          cgst_amount: Math.round(lineTax.cgst * 100) / 100,
          sgst_amount: Math.round(lineTax.sgst * 100) / 100,
          prescription: sanitizedPrescription,
          prescription_status: sanitizedPrescription ? 'Attached' : 'Not Applicable',
          lens_customization: {
            gst_rate: appliedGstRate,
            package_id: pkgId,
            package_name: customPkgName || undefined,
            package_price: customPkgPrice || undefined,
            addon_name: item.addon_name || undefined,
            addon_price: Number(item.addon_price || 0) || undefined,
            cgst: lineTax.cgst,
            sgst: lineTax.sgst,
            base_price: lineTax.basePrice,
          },
        });
      } else {
        if (!variantId) {
          throw new ApiError(400, 'BAD_REQUEST', 'Variant ID is required for catalog items.');
        }

        const { data: variant } = await supabaseAdmin
          .from('product_variants')
          .select('selling_price, products(category_id, gst_rate, categories(category_name))')
          .eq('id', variantId)
          .single();

        if (!variant) throw new ApiError(404, 'NOT_FOUND', `Variant ${variantId} not found.`);

        let lensPkgPrice = 0;
        let lensPkgName = '';
        if (pkgId) {
          const { data: pkgData } = await supabaseAdmin
            .from('lens_packages')
            .select('id, name, price')
            .eq('id', pkgId)
            .maybeSingle();
          if (pkgData) {
            lensPkgPrice = Number(pkgData.price || 0);
            lensPkgName = pkgData.name;
          }
        }

        const baseVariantPrice = Number(variant.selling_price || 0);
        unitPrice = Number(item.price != null && Number(item.price) > 0 ? item.price : (baseVariantPrice + lensPkgPrice));
        const totalPrice = unitPrice * quantity;
        totalGross += totalPrice;

        const prod = Array.isArray(variant.products) ? variant.products[0] : variant.products;
        const cat = prod?.categories ? (Array.isArray(prod.categories) ? prod.categories[0] : prod.categories) : null;
        categoryName = cat?.category_name || item.category || '';

        const rawCatalogGst = Number(item.gst_rate ?? item.gstRate);
        if ([2.5, 5, 9, 18].includes(rawCatalogGst)) {
          appliedGstRate = rawCatalogGst;
        } else if (rawCatalogGst === 0.025) {
          appliedGstRate = 2.5;
        } else if (rawCatalogGst === 0.05) {
          appliedGstRate = 5;
        } else if (rawCatalogGst === 0.09) {
          appliedGstRate = 9;
        } else if (rawCatalogGst === 0.18) {
          appliedGstRate = 18;
        } else if (prod?.gst_rate != null) {
          appliedGstRate = Number(prod.gst_rate);
        } else {
          appliedGstRate = getGstRatePercentForCategory(categoryName);
        }

        const lineTax = calculateLineGst(totalPrice, appliedGstRate, true);
        totalBaseAmount += lineTax.basePrice;
        totalExtractedCgst += lineTax.cgst;
        totalExtractedSgst += lineTax.sgst;
        totalExtractedGst += lineTax.totalGst;

        const tier = taxTiers.get(appliedGstRate) || { base: 0, cgst: 0, sgst: 0, totalTax: 0 };
        tier.base += lineTax.basePrice;
        tier.cgst += lineTax.cgst;
        tier.sgst += lineTax.sgst;
        tier.totalTax += lineTax.totalGst;
        taxTiers.set(appliedGstRate, tier);

        orderItems.push({
          variant_id: variantId,
          lens_type_id: lensTypeId,
          lens_package_id: pkgId,
          prescription_id: itemPrescriptionId,
          quantity,
          unit_price: unitPrice,
          total_price: totalPrice,
          gst_rate: appliedGstRate,
          cgst_amount: Math.round(lineTax.cgst * 100) / 100,
          sgst_amount: Math.round(lineTax.sgst * 100) / 100,
          prescription: sanitizedPrescription,
          prescription_status: sanitizedPrescription ? 'Attached' : 'Not Applicable',
          lens_customization: {
            gst_rate: appliedGstRate,
            category: categoryName,
            package_id: pkgId,
            package_name: lensPkgName || undefined,
            package_price: lensPkgPrice || undefined,
            addon_name: item.addon_name || undefined,
            addon_price: Number(item.addon_price || 0) || undefined,
            cgst: lineTax.cgst,
            sgst: lineTax.sgst,
            base_price: lineTax.basePrice,
          },
        });
      }
    }

    const orderNumber = await getNextOrderNumber();
    const orderStatus = isHomeDelivery ? 'Confirmed' : 'Delivered';
    const structuredShippingAddress = isHomeDelivery && addressRecord
      ? {
          full_name: addressRecord.full_name,
          phone: addressRecord.phone,
          address_line1: addressRecord.address_line1,
          address_line2: addressRecord.address_line2 || '',
          city: addressRecord.city,
          state: addressRecord.state,
          pincode: addressRecord.pincode,
        }
      : null;

    const orderPayload: any = {
      order_number: orderNumber,
      user_id: customerId,
      branch_id: branchId, // Correctly tying the branch to the order, not the user
      address_id: addressId,
      subtotal: Math.round(totalBaseAmount * 100) / 100,
      discount: 0,
      discount_amount: 0,
      gst: Math.round(totalExtractedGst * 100) / 100,
      delivery_charge: 0,
      grand_total: totalGross,
      order_status: orderStatus,
      payment_status: initialPaymentStatus,
      payment_method: formattedPaymentMethod,
      channel: 'OFFLINE',
      delivery_method: deliveryMethod,
      shipping_address: structuredShippingAddress,
    };

    let { data: order, error: orderErr } = await supabaseAdmin
      .from('orders')
      .insert(orderPayload)
      .select()
      .single();

    if (orderErr && (orderErr.message?.includes('delivery_method') || orderErr.message?.includes('shipping_address'))) {
      delete orderPayload.delivery_method;
      delete orderPayload.shipping_address;
      const retry = await supabaseAdmin
        .from('orders')
        .insert(orderPayload)
        .select()
        .single();
      order = retry.data;
      orderErr = retry.error;
    }

    if (orderErr && orderErr.message?.includes('payment_method')) {
      delete orderPayload.payment_method;
      const retry = await supabaseAdmin
        .from('orders')
        .insert(orderPayload)
        .select()
        .single();
      order = retry.data;
      orderErr = retry.error;
    }

    if (orderErr) throw new ApiError(500, 'ORDER_ERROR', orderErr.message);

    const itemsWithOrder = orderItems.map((oi) => ({ ...oi, order_id: order.id }));
    const { error: itemsInsertErr } = await supabaseAdmin.from('order_items').insert(itemsWithOrder);
    if (itemsInsertErr) {
      console.error('Failed to insert order items:', itemsInsertErr);
      throw new ApiError(500, 'ORDER_ITEMS_ERROR', itemsInsertErr.message);
    }

    // ── 4. Inventory Transactions (Deduct Catalog Items from Branch Stock) ─────
    for (const item of items) {
      const isCustom = Boolean(item.is_custom || item.isCustom);
      const variantId = isCustom ? null : cleanUuid(item.variant_id ?? item.variantId);
      if (isCustom || !variantId) {
        // Skip branch_inventory lookup/deduction for custom in-shop items
        continue;
      }
      const quantitySold = Number(item.quantity || item.qty || 1);

      const { data: bi } = await supabaseAdmin
        .from('branch_inventory')
        .select('id, available_quantity')
        .eq('branch_id', branchId)
        .eq('variant_id', variantId)
        .maybeSingle();

      if (bi) {
        // The trigger trg_apply_inventory_transaction deducts quantity upon OFFLINE_SALE insertion
        const { error: txnErr } = await supabaseAdmin.from('inventory_transactions').insert({
          branch_inventory_id: bi.id,
          transaction_type: 'OFFLINE_SALE',
          quantity: quantitySold,
          reference_id: order.id,
          performed_by: user.id,
          remarks: `Offline sale #${orderNumber}`,
        });

        if (txnErr) {
          if (txnErr.code === '23514') {
            throw new ApiError(422, 'INSUFFICIENT_STOCK', `Not enough stock for variant ${variantId}.`);
          }
          console.error('[Billing] Inventory transaction insert error:', txnErr.message);
          // Fallback manual deduction if trigger was bypassed
          await supabaseAdmin
            .from('branch_inventory')
            .update({
              available_quantity: Math.max(0, (bi.available_quantity || 0) - quantitySold),
              updated_at: new Date().toISOString(),
            })
            .eq('id', bi.id);
        }
      }
    }

    // ── 5. Invoice & Payments ────────────────────────────────────────────────
    // Selling prices are GST-inclusive, grand_total = totalGross.
    const grandTotal = totalGross;
    const extractedGst = Math.round(totalExtractedGst * 100) / 100;
    const baseSubtotal = Math.round(totalBaseAmount * 100) / 100;

    let predominantRate = 5;
    let maxTaxInTier = -1;
    for (const [rate, t] of taxTiers.entries()) {
      if (t.totalTax > maxTaxInTier) {
        maxTaxInTier = t.totalTax;
        predominantRate = rate;
      }
    }

    const invoiceAmountPaid = isCod ? 0 : grandTotal;
    const invoiceBalanceDue = isCod ? grandTotal : 0;
    const invoicePaymentStatus = isCod ? 'COD (DUE ON DELIVERY)' : 'PAID IN FULL';

    const invoice = await generateInvoice(
      order.id,
      baseSubtotal,
      predominantRate,
      true,
      formattedPaymentMethod,
      {
        cgst: totalExtractedCgst,
        sgst: totalExtractedSgst,
        igst: 0,
        total: extractedGst,
      },
      {
        amountPaid: invoiceAmountPaid,
        balanceDue: invoiceBalanceDue,
        paymentStatus: invoicePaymentStatus,
      }
    );

    const orderUpdate: any = {
      grand_total: grandTotal,
      subtotal: baseSubtotal,
      gst: extractedGst,
      payment_method: formattedPaymentMethod,
      payment_status: initialPaymentStatus,
    };
    const { error: ordUpdateErr } = await supabaseAdmin
      .from('orders')
      .update(orderUpdate)
      .eq('id', order.id);

    if (ordUpdateErr && ordUpdateErr.message?.includes('payment_method')) {
      await supabaseAdmin
        .from('orders')
        .update({ grand_total: grandTotal, subtotal: baseSubtotal, gst: extractedGst, payment_status: initialPaymentStatus })
        .eq('id', order.id);
    }

    await supabaseAdmin.from('payment_transactions').insert({
      order_id: order.id,
      payment_method: formattedPaymentMethod,
      amount: grandTotal,
      payment_status: initialPaymentStatus,
      paid_at: isCod ? null : new Date().toISOString(),
    });

    if (invoice?.invoiceId) {
      try {
        await supabaseAdmin
          .from('invoices')
          .update({
            payment_method: formattedPaymentMethod,
            amount_paid: invoiceAmountPaid,
            balance_due: invoiceBalanceDue,
            payment_status: invoicePaymentStatus,
            cgst_amount: Math.round(totalExtractedCgst * 100) / 100,
            sgst_amount: Math.round(totalExtractedSgst * 100) / 100,
            gst_rate: predominantRate,
          } as any)
          .eq('id', invoice.invoiceId);
      } catch (e) {
        // invoices.payment_method might not exist yet
      }
    }

    // customer_purchase_history is a Postgres VIEW (not a table) computed
    // directly from the orders rows we just inserted — it auto-updates.
    // No manual write needed here.

    const tiersObj: Record<string, any> = {};
    for (const [rate, t] of taxTiers.entries()) {
      tiersObj[String(rate)] = {
        base: Math.round(t.base * 100) / 100,
        cgst: Math.round(t.cgst * 100) / 100,
        sgst: Math.round(t.sgst * 100) / 100,
        totalTax: Math.round(t.totalTax * 100) / 100,
      };
    }
    const tier5 = taxTiers.get(5) || { base: 0, cgst: 0, sgst: 0, totalTax: 0 };
    const tier18 = taxTiers.get(18) || { base: 0, cgst: 0, sgst: 0, totalTax: 0 };
    const tier9 = taxTiers.get(9) || { base: 0, cgst: 0, sgst: 0, totalTax: 0 };
    const tier2_5 = taxTiers.get(2.5) || { base: 0, cgst: 0, sgst: 0, totalTax: 0 };

    // ── 6. Shiprocket Dispatch (if HOME_DELIVERY / SHIPROCKET) ───────────────
    let courierWarning: string | null = null;
    let shiprocketData: any = null;

    if (deliveryMethod === 'SHIPROCKET') {
      try {
        const orderForShiprocket = {
          ...order,
          payment_method: formattedPaymentMethod,
          payment_status: initialPaymentStatus,
          grand_total: grandTotal,
          users: {
            full_name: customerName,
            phone: customerPhone,
            email: realEmail || `customer_${customerPhone}@secondeye.in`,
          },
        };

        shiprocketData = await ShiprocketService.createOrder(
          orderForShiprocket,
          addressRecord,
          orderItems
        );

        if (shiprocketData?.shipment_id) {
          await supabaseAdmin
            .from('orders')
            .update({
              shipment_id: String(shiprocketData.shipment_id),
              awb_code: shiprocketData.awb_code || null,
              courier_status: 'Order Placed on Shiprocket',
            })
            .eq('id', order.id);
        }
      } catch (shipErr: any) {
        console.error('[Billing] Shiprocket order creation error:', shipErr?.response?.data || shipErr.message);
        const resData = shipErr?.response?.data;
        let errorDetails = resData?.message || resData?.error || shipErr.message || 'Courier service unavailable';
        if (resData?.errors && typeof resData.errors === 'object') {
          errorDetails = Object.entries(resData.errors)
            .map(([field, msgs]: [string, any]) => {
              const cleanField = field.replace(/^billing_|^shipping_/, '').replace(/_/g, ' ');
              const msgStr = Array.isArray(msgs) ? msgs.join(', ') : String(msgs);
              return `${cleanField}: ${msgStr}`;
            })
            .join('; ');
        }
        courierWarning = `Shiprocket Notice: ${errorDetails}`;

        await supabaseAdmin
          .from('orders')
          .update({
            courier_status: 'Shipment Failed - Needs Review',
          })
          .eq('id', order.id);
      }
    }

    res.status(201).json({
      success: true,
      message: courierWarning
        ? `Offline sale completed. Note: ${courierWarning}`
        : 'Offline sale completed.',
      data: {
        orderId: order.id,
        invoiceId: invoice.invoiceId,
        orderNumber,
        subtotal: baseSubtotal,
        gst: invoice.totalGst,
        grandTotal,
        totalCgst: Math.round(totalExtractedCgst * 100) / 100,
        totalSgst: Math.round(totalExtractedSgst * 100) / 100,
        deliveryMethod,
        shippingAddress: structuredShippingAddress,
        courierStatus: courierWarning ? 'Shipment Failed - Needs Review' : (shiprocketData ? 'Order Placed on Shiprocket' : null),
        courierWarning,
        shipmentId: shiprocketData?.shipment_id ? String(shiprocketData.shipment_id) : null,
        paymentMethod: formattedPaymentMethod,
        paymentStatus: initialPaymentStatus,
        amountPaid: invoiceAmountPaid,
        balanceDue: invoiceBalanceDue,
        taxBreakdown: {
          has18: (taxTiers.get(18)?.totalTax ?? 0) > 0,
          has5: (taxTiers.get(5)?.totalTax ?? 0) > 0,
          has9: (taxTiers.get(9)?.totalTax ?? 0) > 0,
          has2_5: (taxTiers.get(2.5)?.totalTax ?? 0) > 0,
          tier5: {
            base: Math.round(tier5.base * 100) / 100,
            cgst: Math.round(tier5.cgst * 100) / 100,
            sgst: Math.round(tier5.sgst * 100) / 100,
            totalTax: Math.round(tier5.totalTax * 100) / 100,
          },
          tier18: {
            base: Math.round(tier18.base * 100) / 100,
            cgst: Math.round(tier18.cgst * 100) / 100,
            sgst: Math.round(tier18.sgst * 100) / 100,
            totalTax: Math.round(tier18.totalTax * 100) / 100,
          },
          tier9: {
            base: Math.round(tier9.base * 100) / 100,
            cgst: Math.round(tier9.cgst * 100) / 100,
            sgst: Math.round(tier9.sgst * 100) / 100,
            totalTax: Math.round(tier9.totalTax * 100) / 100,
          },
          tier2_5: {
            base: Math.round(tier2_5.base * 100) / 100,
            cgst: Math.round(tier2_5.cgst * 100) / 100,
            sgst: Math.round(tier2_5.sgst * 100) / 100,
            totalTax: Math.round(tier2_5.totalTax * 100) / 100,
          },
          tiers: tiersObj,
        },
        invoice: {
          id: invoice.invoiceId,
          invoiceNumber: invoice.invoiceNumber,
          cgst: invoice.cgst,
          sgst: invoice.sgst,
          igst: invoice.igst,
          amountPaid: invoiceAmountPaid,
          balanceDue: invoiceBalanceDue,
          paymentStatus: invoicePaymentStatus,
          paymentMethod: formattedPaymentMethod,
          cgst_amount: Math.round(totalExtractedCgst * 100) / 100,
          sgst_amount: Math.round(totalExtractedSgst * 100) / 100,
          gst_rate: predominantRate,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// ── GET /billing/invoices/:id ────────────────────────────────────────
export async function getInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const rawId = String(req.params.id || '').trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);

    const invoiceSelect = `
      *,
      orders (
        order_number, subtotal, discount, gst, grand_total, user_id, delivery_method, courier_status, shipping_address,
        users(full_name, email, phone),
        addresses(*),
        order_items(*, prescriptions!order_items_prescription_id_fkey(*), product_variants(*, products(*, categories(category_name))))
      )
    `;

    let data = null;
    let error = null;

    if (isUuid) {
      const res1 = await supabaseAdmin
        .from('invoices')
        .select(invoiceSelect)
        .eq('id', rawId)
        .maybeSingle();

      data = res1.data;
      error = res1.error;

      if (!data) {
        const res2 = await supabaseAdmin
          .from('invoices')
          .select(invoiceSelect)
          .eq('order_id', rawId)
          .maybeSingle();
        data = res2.data;
        error = res2.error;
      }
    } else {
      // Non-UUID: could be invoice_number (e.g. INV-...) or order_number (e.g. SE-...)
      const resInvNum = await supabaseAdmin
        .from('invoices')
        .select(invoiceSelect)
        .eq('invoice_number', rawId)
        .maybeSingle();

      if (resInvNum.data) {
        data = resInvNum.data;
      } else {
        const { data: order } = await supabaseAdmin
          .from('orders')
          .select('id')
          .eq('order_number', rawId)
          .maybeSingle();

        if (order?.id) {
          const resOrder = await supabaseAdmin
            .from('invoices')
            .select(invoiceSelect)
            .eq('order_id', order.id)
            .maybeSingle();
          data = resOrder.data;
          error = resOrder.error;
        }
      }
    }

    if (error || !data) throw new ApiError(404, 'NOT_FOUND', 'Invoice not found.');

    res.json({ success: true, message: 'Invoice retrieved.', data });
  } catch (err) {
    next(err);
  }
}

// ── POST /billing/invoices/:id/share ─────────────────────────────────
export async function shareInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const rawId = String(req.params.id || '').trim();
    const { channel } = req.body;

    if (!channel || (channel !== 'whatsapp' && channel !== 'email')) {
      throw new ApiError(400, 'BAD_REQUEST', 'Channel must be "whatsapp" or "email".');
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId);
    let orderId: string | null = null;

    if (isUuid) {
      const { data: invRecord } = await supabaseAdmin
        .from('invoices')
        .select('order_id')
        .eq('id', rawId)
        .maybeSingle();

      orderId = invRecord?.order_id || rawId;
    } else {
      // Try resolving by order_number
      const { data: order } = await supabaseAdmin
        .from('orders')
        .select('id')
        .eq('order_number', rawId)
        .maybeSingle();

      if (order?.id) {
        orderId = order.id;
      } else {
        const { data: invRecord } = await supabaseAdmin
          .from('invoices')
          .select('order_id')
          .eq('invoice_number', rawId)
          .maybeSingle();
        orderId = invRecord?.order_id || null;
      }
    }

    if (!orderId) {
      throw new ApiError(404, 'NOT_FOUND', 'Order or Invoice not found.');
    }

    // 2. Query the complete order with explicit foreign key constraints
    const { data: order, error } = await supabaseAdmin
      .from('orders')
      .select(`
        *,
        users(email, phone, full_name),
        addresses(*),
        order_items(
          *,
          prescriptions!order_items_prescription_id_fkey(*),
          product_variants(*, products(*, categories(category_name))),
          lens_packages(name),
          lens_options(lens_name)
        ),
        invoices(*),
        payment_transactions(*)
      `)
      .eq('id', orderId)
      .maybeSingle();

    if (error || !order) {
      throw new ApiError(404, 'NOT_FOUND', 'Order or Invoice not found.');
    }

    const customerName = order.users?.full_name || 'Customer';
    const customerPhone = order.users?.phone || '';
    const customerEmail = order.users?.email || '';

    const itemsList = (order.order_items || [])
      .map((item: any, idx: number) => {
        const name = item.custom_name || item.custom_item_name || item.product_variants?.products?.product_name || 'Custom Store Item';
        const color = item.product_variants?.color ? ` (${item.product_variants.color})` : '';
        const qty = item.quantity || 1;
        const price = item.total_price || (item.unit_price * qty);
        return `${idx + 1}. ${qty}x ${name}${color} - ₹${price}`;
      })
      .join('\n');

    const cleanPhone = customerPhone.replace(/\D/g, '').slice(-10);
    const isCod =
      order.payment_method?.toUpperCase() === 'COD' ||
      order.invoices?.payment_method?.toUpperCase() === 'COD' ||
      order.invoices?.payment_status === 'COD (DUE ON DELIVERY)' ||
      order.payment_transactions?.some((t: any) => t.payment_method?.toUpperCase() === 'COD');
    const paymentLabel = isCod
      ? `COD (Due on Delivery: ₹${order.grand_total})`
      : 'Paid (In Store)';
    const invoiceMessage = `👓 *SECONDEYE OPTICAL - TAX INVOICE* 👓\n*Order #:* ${order.order_number}\n*Customer:* ${customerName}\n*Total Amount:* ₹${order.grand_total}\n*Payment:* ${paymentLabel}\n\n*Items:*\n${itemsList}\n\nThank you for your visit! Your warranty & aftercare are now active.`;
    const whatsappUrl = `https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(invoiceMessage)}`;
    let invoiceUrl = `/orders/${order.id}/invoice`;

    // 3. Channel: whatsapp
    if (channel === 'whatsapp') {
      if (!customerPhone) {
        throw new ApiError(400, 'BAD_REQUEST', 'Customer phone number is required to send invoice via WhatsApp.');
      }

      try {
        const { pdfUrl, filename } = await generateAndStoreOrderInvoicePdf(order, {
          reuseExisting: true,
          fallbackId: rawId,
        });
        if (pdfUrl) {
          invoiceUrl = pdfUrl;
          await NotificationService.sendPosInvoicePdfWhatsApp(customerPhone, {
            pdfUrl,
            filename,
            customerName,
            orderNumber: order.order_number,
            grandTotal: order.grand_total,
            paymentStatus: paymentLabel,
          });
          console.log('[WhatsApp] Offline invoice PDF template sent to', customerPhone, pdfUrl);
        } else {
          console.warn('[WhatsApp] Invoice PDF R2 URL unavailable; skipping Cloud API send, fallback link returned.');
        }
      } catch (waErr) {
        console.warn('[WhatsApp] Gateway failed, fallback link available:', waErr);
      }
    }
    // 4. Channel: email
    else if (channel === 'email') {
      if (!customerEmail) {
        throw new ApiError(400, 'BAD_REQUEST', 'Customer email is required to send invoice via email');
      }

      const invRecord = Array.isArray(order.invoices) ? order.invoices[0] : order.invoices;
      const invoiceNumber = invRecord?.invoice_number || `INV-${order.order_number}`;

      const emailItems = (order.order_items || []).map((it: any) => {
        const name = it.custom_name || it.custom_item_name || it.product_variants?.products?.product_name || 'Store Item';
        const rawGst = Number(it.gst_rate ?? it.lens_customization?.gst_rate ?? 5);
        const resolvedGst = rawGst <= 1 && rawGst > 0 ? rawGst * 100 : rawGst;
        return {
          name,
          quantity: it.quantity || 1,
          price: Number(it.total_price || (it.unit_price * (it.quantity || 1))),
          gstRate: resolvedGst,
          cgst: Number(it.cgst_amount ?? it.lens_customization?.cgst ?? 0),
          sgst: Number(it.sgst_amount ?? it.lens_customization?.sgst ?? 0),
        };
      });

      await sendOfflineInvoiceEmail({
        customerEmail,
        customerName,
        orderNumber: order.order_number,
        invoiceNumber,
        date: new Date(order.created_at || Date.now()).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
        grandTotal: Number(order.grand_total),
        subtotal: Number(order.subtotal),
        totalGst: Number(order.gst),
        cgst: Number(invRecord?.cgst ?? order.gst / 2),
        sgst: Number(invRecord?.sgst ?? order.gst / 2),
        downloadUrl: `https://api.secondeye.in/api/v1/invoices/${order.id}/download`,
        items: emailItems,
        paymentMethod: isCod ? 'COD' : (order.payment_method || 'Cash'),
        paymentStatus: isCod ? 'COD (DUE ON DELIVERY)' : 'PAID IN FULL',
      });

      console.log('[Email] Offline invoice email sent to', customerEmail);
    }

    // 5. Return success with whatsappUrl and invoiceUrl
    return res.json({
      success: true,
      message: 'Invoice shared successfully via ' + channel,
      whatsappUrl,
      invoiceUrl,
      data: {
        whatsappUrl,
        invoiceUrl,
      },
    });
  } catch (err) {
    next(err);
  }
}

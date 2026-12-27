import { Resend } from 'resend';
import { supabase, supabaseAdmin } from '../config/supabase';
import { getOrderTaxDetails } from '@secondeye/utils';

const resend = new Resend(process.env.RESEND_API_KEY || 're_mock_key');

const SECONDEYE_LOGO_URL = 'https://secondeye.in/logo.png';
const OWNER_EMAIL = 'secondeye.co@gmail.com';

export async function sendOrderConfirmationEmails(orderId: string) {
  try {
    const dbClient = supabaseAdmin || supabase;
    const { data: order, error } = await dbClient
      .from('orders')
      .select(`
        *,
        addresses (*),
        users (*),
        payment_transactions (*),
        order_items (
          *,
          product_variants (
            id,
            sku,
            color,
            selling_price,
            products (id, product_name, gst_rate),
            product_images (image_url, is_primary)
          ),
          lens_packages (*),
          lens_options (*),
          prescriptions (*)
        )
      `)
      .eq('id', orderId)
      .single();

    if (error || !order) {
      console.warn('[Resend] Order not found for email confirmation:', orderId, error?.message);
      return;
    }

    const shippingAddress = Array.isArray(order.addresses) ? order.addresses[0] : (order.addresses || {});
    const customer = Array.isArray(order.users) ? order.users[0] : (order.users || {});
    const recipientEmail = order.customer_email || shippingAddress?.email || customer?.email;
    const orderNumber = order.order_number || order.id.slice(0, 8);
    const customerName = shippingAddress?.full_name || shippingAddress?.name || customer?.full_name || 'Valued Customer';
    const customerPhone = shippingAddress?.phone || customer?.phone || 'N/A';

    const grandTotal = Number(order.grand_total || order.total_amount || 0);
    const discountAmount = Number(order.discount_amount ?? order.discount ?? 0);
    const couponCode = order.coupon_code || null;
    const taxDetails = getOrderTaxDetails(order);
    const gstAmount = Number(order.gst ?? (grandTotal - grandTotal / (1 + (taxDetails.effectiveRate ?? 5) / 100)));
    const grossItemsTotal = (order.order_items || []).reduce(
      (sum: number, it: any) => sum + Number(it.total_price || Number(it.unit_price || 0) * (it.quantity || 1)),
      0
    );
    const subtotalExGst = Math.max(0, grandTotal - gstAmount);
    const cgst = gstAmount / 2;
    const sgst = gstAmount / 2;

    const paymentMethodDisplay = (order.payment_method || (order.payment_status === 'Pending' ? 'Cash on Delivery (COD)' : 'Online')).toUpperCase();

    // ── Build Item Cards for Customer & Admin ──
    const customerItemCards = (order.order_items || []).map((it: any) => {
      const v = Array.isArray(it.product_variants) ? it.product_variants[0] : it.product_variants;
      const prodName = it.custom_name || it.custom_item_name || v?.products?.product_name || 'Eyewear Frame';
      const color = v?.color || it.lens_customization?.color || 'Standard';
      const sku = v?.sku || 'N/A';
      const price = Number(it.total_price || (it.unit_price ? it.unit_price * (it.quantity || 1) : 0));

      // Resolve Absolute HTTPS Image URL
      let img = it.lens_customization?.image_url || it.lens_customization?.image;
      if (!img && v?.product_images) {
        const primary = Array.isArray(v.product_images)
          ? (v.product_images.find((i: any) => i.is_primary)?.image_url || v.product_images[0]?.image_url)
          : v.product_images?.image_url;
        if (primary) img = primary;
      }
      if (img && !img.startsWith('http')) {
        img = `https://secondeye.in${img.startsWith('/') ? '' : '/'}${img}`;
      }
      const itemThumbnail = img || SECONDEYE_LOGO_URL;

      const cust = it.lens_customization || {};
      const hasLens = Boolean(it.lens_package_id || it.lens_packages?.name || cust.package_name || it.lens_type_id || it.lens_options?.lens_name);
      const pkgName = it.lens_packages?.name || cust.package_name || (hasLens ? 'Standard Package' : 'Frame Only');
      const powerType = hasLens ? (cust.power_type || it.lens_options?.lens_name || 'Single Vision') : 'None';
      const addonName = cust.addon_name ? cust.addon_name : (hasLens ? 'Clear Lens' : '—');
      const addonPrice = Number(cust.addon_price || 0);
      const treatmentDisplay = hasLens ? (addonPrice > 0 ? `${addonName} (+₹${addonPrice.toLocaleString('en-IN')})` : addonName) : '—';

      // Extract Prescription details
      let rx = it.prescription || cust.prescription || cust.prescription_data || it.prescriptions?.details || it.prescriptions || null;
      if (typeof rx === 'string') {
        try { rx = JSON.parse(rx); } catch {}
      }
      const rxDetails = rx?.details || rx || {};
      const odSph = rxDetails.od?.sph ?? rxDetails.odSph ?? rxDetails.od_sph ?? rxDetails.rightSph ?? '';
      const odCyl = rxDetails.od?.cyl ?? rxDetails.odCyl ?? rxDetails.od_cyl ?? rxDetails.rightCyl ?? '';
      const odAxis = rxDetails.od?.axis ?? rxDetails.odAxis ?? rxDetails.od_axis ?? rxDetails.rightAxis ?? '';
      const odAdd = rxDetails.od?.add ?? rxDetails.odAdd ?? rxDetails.od_add ?? rxDetails.rightAdd ?? '';

      const osSph = rxDetails.os?.sph ?? rxDetails.osSph ?? rxDetails.os_sph ?? rxDetails.leftSph ?? '';
      const osCyl = rxDetails.os?.cyl ?? rxDetails.osCyl ?? rxDetails.os_cyl ?? rxDetails.leftCyl ?? '';
      const osAxis = rxDetails.os?.axis ?? rxDetails.osAxis ?? rxDetails.os_axis ?? rxDetails.leftAxis ?? '';
      const osAdd = rxDetails.os?.add ?? rxDetails.osAdd ?? rxDetails.os_add ?? rxDetails.leftAdd ?? '';

      const pd = rxDetails.pd ?? rxDetails.pupillaryDistance ?? '';
      const fileUrl = rxDetails.file_url || rxDetails.fileUrl || rxDetails.image_url || rxDetails.imageUrl || cust.file_url || '';
      const pType = cust.prescription_mode || it.prescription_type || '';
      const isZeroPower = cust.power_type === 'Zero Power' || pType === 'zero_power' || pType === 'none';
      const isSubmitLater = pType === 'later';
      const hasNumbers = Boolean(odSph || odCyl || odAxis || osSph || osCyl || osAxis);

      let prescriptionHtml = '';
      if (isZeroPower) {
        prescriptionHtml = `<p style="margin: 4px 0 0; font-size: 11px; color: #047857; font-weight: 600;">Power: Zero Power (Blue Light / Anti-Glare)</p>`;
      } else if (isSubmitLater) {
        prescriptionHtml = `<p style="margin: 4px 0 0; font-size: 11px; color: #b45309; font-weight: 600;">Prescription: To be provided after checkout</p>`;
      } else if (hasNumbers) {
        prescriptionHtml = `
          <div style="margin-top: 6px; padding: 8px 10px; background: #faf6f0; border: 1px solid #e7ded4; border-radius: 6px; font-size: 11px; font-family: monospace; color: #3b0b24;">
            <div><strong>OD (Right):</strong> SPH ${odSph || '0.00'} | CYL ${odCyl || '0.00'} | AXIS ${odAxis || '0'}${odAdd ? ` | ADD ${odAdd}` : ''}</div>
            <div><strong>OS (Left):</strong> SPH ${osSph || '0.00'} | CYL ${osCyl || '0.00'} | AXIS ${osAxis || '0'}${osAdd ? ` | ADD ${osAdd}` : ''}</div>
            ${pd ? `<div><strong>PD:</strong> ${pd} mm</div>` : ''}
          </div>
        `;
      }
      if (fileUrl) {
        prescriptionHtml += `
          <p style="margin: 6px 0 0; font-size: 11px;">
            <a href="${fileUrl}" target="_blank" style="color: #3b0b24; font-weight: bold; text-decoration: underline;">
              📎 View Uploaded Prescription Slip &rarr;
            </a>
          </p>
        `;
      }

      return `
        <div style="display: flex; gap: 14px; padding: 14px 0; border-bottom: 1px solid #e5e7eb;">
          <img src="${itemThumbnail}" alt="${prodName}" style="width: 76px; height: 76px; object-fit: contain; border-radius: 8px; border: 1px solid #eee; background-color: #ffffff; padding: 2px; flex-shrink: 0;" />
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start;">
              <h4 style="margin: 0; color: #111827; font-size: 14px; font-weight: 700;">${prodName}</h4>
              <span style="font-weight: 700; color: #3b0b24; font-size: 14px; white-space: nowrap; margin-left: 10px;">₹${price.toLocaleString('en-IN')}</span>
            </div>
            <p style="margin: 2px 0 4px 0; font-size: 11px; color: #6b7280;">Color: ${color} • SKU: ${sku} • Qty: ${it.quantity || 1}</p>
            <div style="margin-top: 4px; font-size: 12px; color: #374151; background: #f9fafb; padding: 6px 8px; border-radius: 6px;">
              <div><strong>Lens:</strong> ${powerType} • ${pkgName}</div>
              <div><strong>Treatment:</strong> ${treatmentDisplay}</div>
            </div>
            ${prescriptionHtml}
          </div>
        </div>
      `;
    }).join('');

    // ── Build Admin Order Items List ──
    const adminItemDetails = (order.order_items || []).map((it: any, idx: number) => {
      const v = Array.isArray(it.product_variants) ? it.product_variants[0] : it.product_variants;
      const prodName = it.custom_name || it.custom_item_name || v?.products?.product_name || 'Eyewear Frame';
      const color = v?.color || it.lens_customization?.color || 'Standard';
      const sku = v?.sku || 'N/A';
      const cust = it.lens_customization || {};
      const hasLens = Boolean(it.lens_package_id || it.lens_packages?.name || cust.package_name || it.lens_type_id || it.lens_options?.lens_name);
      const pkgName = it.lens_packages?.name || cust.package_name || (hasLens ? 'Standard Package' : 'Frame Only');
      const powerType = hasLens ? (cust.power_type || it.lens_options?.lens_name || 'Single Vision') : 'Frame Only';
      const addonName = cust.addon_name ? cust.addon_name : (hasLens ? 'Clear Lens' : '—');
      const addonPrice = Number(cust.addon_price || 0);

      let rx = it.prescription || cust.prescription || cust.prescription_data || it.prescriptions?.details || it.prescriptions || null;
      if (typeof rx === 'string') {
        try { rx = JSON.parse(rx); } catch {}
      }
      const rxDetails = rx?.details || rx || {};
      const odSph = rxDetails.od?.sph ?? rxDetails.odSph ?? rxDetails.od_sph ?? rxDetails.rightSph ?? '';
      const odCyl = rxDetails.od?.cyl ?? rxDetails.odCyl ?? rxDetails.od_cyl ?? rxDetails.rightCyl ?? '';
      const odAxis = rxDetails.od?.axis ?? rxDetails.odAxis ?? rxDetails.od_axis ?? rxDetails.rightAxis ?? '';
      const odAdd = rxDetails.od?.add ?? rxDetails.odAdd ?? rxDetails.od_add ?? rxDetails.rightAdd ?? '';

      const osSph = rxDetails.os?.sph ?? rxDetails.osSph ?? rxDetails.os_sph ?? rxDetails.leftSph ?? '';
      const osCyl = rxDetails.os?.cyl ?? rxDetails.osCyl ?? rxDetails.os_cyl ?? rxDetails.leftCyl ?? '';
      const osAxis = rxDetails.os?.axis ?? rxDetails.osAxis ?? rxDetails.os_axis ?? rxDetails.leftAxis ?? '';
      const osAdd = rxDetails.os?.add ?? rxDetails.osAdd ?? rxDetails.os_add ?? rxDetails.leftAdd ?? '';

      const pd = rxDetails.pd ?? rxDetails.pupillaryDistance ?? '';
      const fileUrl = rxDetails.file_url || rxDetails.fileUrl || rxDetails.image_url || rxDetails.imageUrl || cust.file_url || '';
      const price = Number(it.total_price || (it.unit_price ? it.unit_price * (it.quantity || 1) : 0));

      return `
        <div style="border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-bottom: 12px; background: #ffffff;">
          <p style="margin: 0 0 6px 0; font-size: 14px; font-weight: bold; color: #111827;">
            ${idx + 1}. ${prodName} (Qty: ${it.quantity || 1}) — ₹${price.toLocaleString('en-IN')}
          </p>
          <p style="margin: 0 0 6px 0; font-size: 12px; color: #4b5563;">
            SKU: <strong>${sku}</strong> | Color: <strong>${color}</strong>
          </p>
          <p style="margin: 0 0 6px 0; font-size: 12px; color: #4b5563;">
            Lens: <strong>${powerType}</strong> | Package: <strong>${pkgName}</strong> | Treatment: <strong>${addonName} (${addonPrice > 0 ? `+₹${addonPrice}` : 'Free'})</strong>
          </p>
          <div style="background: #faf6f0; border: 1px solid #e7ded4; border-radius: 6px; padding: 8px 10px; font-size: 11px; font-family: monospace; color: #3b0b24; margin-top: 6px;">
            <div><strong>OD:</strong> SPH ${odSph || '0.00'} | CYL ${odCyl || '0.00'} | AXIS ${odAxis || '0'}${odAdd ? ` | ADD ${odAdd}` : ''}</div>
            <div><strong>OS:</strong> SPH ${osSph || '0.00'} | CYL ${osCyl || '0.00'} | AXIS ${osAxis || '0'}${osAdd ? ` | ADD ${osAdd}` : ''}</div>
            ${pd ? `<div><strong>PD:</strong> ${pd} mm</div>` : ''}
          </div>
          ${fileUrl ? `
            <p style="margin: 6px 0 0; font-size: 12px;">
              📎 <strong>Prescription Upload:</strong> <a href="${fileUrl}" target="_blank" style="color: #3b0b24; font-weight: bold;">View/Download File</a>
            </p>
          ` : ''}
        </div>
      `;
    }).join('');

    // ── 1. Customer Confirmation Email ──
    if (recipientEmail) {
      const customerHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Order Confirmed #${orderNumber}</title>
        </head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f9fafb; margin: 0; padding: 24px 0; color: #1f2937;">
          <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
            
            <!-- Centered Header with Official SecondEye Logo -->
            <div style="padding: 24px 20px 16px; text-align: center; border-bottom: 1px solid #f3f4f6;">
              <img src="${SECONDEYE_LOGO_URL}" alt="SecondEye Opticals" style="max-height: 44px; width: auto; margin: 0 auto; display: block;" />
              <p style="margin: 6px 0 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #6b7280; font-weight: 600;">PRECISION EYEWEAR & OPTICAL LAB</p>
            </div>

            <!-- Dark Banner -->
            <div style="background-color: #3B0B24; color: #ffffff; padding: 18px 24px; text-align: center;">
              <h2 style="margin: 0; font-size: 18px; font-weight: 700; letter-spacing: 0.3px;">Thank you for your order!</h2>
              <p style="margin: 6px 0 0 0; font-size: 13px; color: #fbcfe8;">It will be dispatched from our end within 2 Days.</p>
            </div>

            <div style="padding: 24px;">
              <!-- Order Header Details -->
              <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #f3f4f6; padding-bottom: 14px; margin-bottom: 16px;">
                <div>
                  <p style="margin: 0; font-size: 14px; color: #4b5563;">Hello <strong>${customerName}</strong>,</p>
                  <p style="margin: 2px 0 0 0; font-size: 12px; color: #6b7280;">Your order has been received and verified by our optometrists.</p>
                </div>
                <div style="text-align: right;">
                  <span style="font-family: monospace; font-size: 13px; font-weight: bold; background: #f3f4f6; padding: 4px 8px; border-radius: 6px; color: #3b0b24;">#${orderNumber}</span>
                </div>
              </div>

              <!-- Item Breakdown Cards -->
              <div style="margin-bottom: 20px;">
                <h3 style="margin: 0 0 8px 0; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: #3B0B24; font-weight: 700;">Item Breakdown</h3>
                ${customerItemCards}
              </div>

              <!-- Financial Summary Table -->
              <div style="background: #fafafa; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
                <h3 style="margin: 0 0 12px 0; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: #3B0B24; font-weight: 700;">Financial Summary</h3>
                ${grossItemsTotal > 0 && discountAmount > 0 ? `
                <div style="display: flex; justify-content: space-between; font-size: 13px; color: #4b5563; margin-bottom: 6px;">
                  <span>Items Total (Incl. GST)</span>
                  <span>₹${grossItemsTotal.toFixed(2)}</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 13px; color: #15803d; font-weight: 600; margin-bottom: 6px;">
                  <span>Promo Discount${couponCode ? ` (${couponCode})` : ''}</span>
                  <span>-₹${discountAmount.toFixed(2)}</span>
                </div>
                ` : ''}
                <div style="display: flex; justify-content: space-between; font-size: 13px; color: #4b5563; margin-bottom: 6px;">
                  <span>Subtotal (Excl. GST)</span>
                  <span>₹${subtotalExGst.toFixed(2)}</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 13px; color: #4b5563; margin-bottom: 6px;">
                  <span>${taxDetails.gstLabel}</span>
                  <span>₹${gstAmount.toFixed(2)}</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 11px; color: #9ca3af; margin-bottom: 6px; padding-left: 8px;">
                  <span>${taxDetails.splitLabel}</span>
                  <span>₹${cgst.toFixed(2)} each</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 13px; color: #15803d; font-weight: 600; margin-bottom: 10px;">
                  <span>Delivery</span>
                  <span>FREE</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 16px; font-weight: bold; color: #111827; border-top: 2px solid #e5e7eb; padding-top: 10px;">
                  <span>Total Amount</span>
                  <span style="color: #3B0B24;">₹${grandTotal.toLocaleString('en-IN')}</span>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 12px; color: #6b7280; margin-top: 6px;">
                  <span>Payment Method</span>
                  <span>${paymentMethodDisplay}</span>
                </div>
              </div>

              <!-- Customer Delivery Information -->
              <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin-bottom: 24px; font-size: 13px; color: #4b5563;">
                <h3 style="margin: 0 0 8px 0; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: #3B0B24; font-weight: 700;">Delivery Information</h3>
                <p style="margin: 0; font-weight: bold; color: #111827;">${customerName}</p>
                <p style="margin: 2px 0;">Phone: <strong>${customerPhone}</strong></p>
                <p style="margin: 2px 0;">
                  ${shippingAddress?.address_line1 || shippingAddress?.street || ''}
                  ${shippingAddress?.address_line2 ? `, ${shippingAddress.address_line2}` : ''}
                </p>
                <p style="margin: 2px 0;">
                  ${shippingAddress?.city || ''}${shippingAddress?.state ? `, ${shippingAddress.state}` : ''} - ${shippingAddress?.pincode || shippingAddress?.zip_code || ''}
                </p>
              </div>

              <!-- Track Order CTA -->
              <div style="text-align: center; margin: 24px 0 12px;">
                <a href="https://secondeye.in/orders/${orderNumber}" style="display: inline-block; padding: 13px 32px; background-color: #3B0B24; color: #ffffff; text-decoration: none; border-radius: 8px; font-size: 14px; font-weight: 700;">
                  Track Order Status &rarr;
                </a>
              </div>
            </div>

            <!-- Footer with Customer Support WhatsApp and Socials -->
            <div style="background-color: #f9fafb; border-top: 1px solid #e5e7eb; padding: 20px 24px; text-align: center; font-size: 12px; color: #6b7280;">
              <p style="margin: 0 0 10px 0;">Need help or have questions about your prescription lenses?</p>
              <div style="margin-bottom: 14px;">
                <a href="https://wa.me/917030654027?text=Hi%20SecondEye%2C%20I%20have%20a%20query%20regarding%20my%20order%20${orderNumber}" style="display: inline-block; background-color: #25D366; color: #ffffff; padding: 8px 18px; border-radius: 6px; font-size: 12px; font-weight: bold; text-decoration: none;">
                  💬 Chat on WhatsApp (+91 70306 54027)
                </a>
              </div>
              <div style="margin: 10px 0; color: #9ca3af;">
                <a href="https://instagram.com/secondeye.in" target="_blank" style="color: #3B0B24; font-weight: 600; text-decoration: none; margin: 0 8px;">Instagram: @secondeye.in</a> • 
                <a href="https://secondeye.in" target="_blank" style="color: #3B0B24; font-weight: 600; text-decoration: none; margin: 0 8px;">secondeye.in</a>
              </div>
              <p style="margin: 8px 0 0 0; font-size: 11px; color: #9ca3af;">
                SecondEye Opticals • Shop No. 3, Neco Garden Society, Viman Nagar, Pune, Maharashtra 411014
              </p>
            </div>

          </div>
        </body>
        </html>
      `;

      const { data: custData, error: custErr } = await resend.emails.send({
        from: 'SecondEye Opticals <orders@secondeye.in>',
        to: recipientEmail,
        subject: `Order Confirmed: #${orderNumber} - SecondEye Opticals`,
        html: customerHtml,
      });
      if (custErr) {
        console.error('[Resend Error] Customer order confirmation failed:', custErr);
      } else {
        console.log(`[Resend] Customer order confirmation sent to ${recipientEmail} for order #${orderNumber}, id:`, custData?.id);
      }
    }

    // ── 2. Admin / Owner Alert Email ──
    const adminHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>New Order #${orderNumber}</title>
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f3f4f6; padding: 24px 0; color: #111827;">
        <div style="max-width: 640px; margin: 0 auto; background: #ffffff; border: 1px solid #d1d5db; border-radius: 8px; overflow: hidden; padding: 24px;">
          
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #3B0B24; padding-bottom: 12px; margin-bottom: 16px;">
            <div>
              <h2 style="margin: 0; color: #3B0B24; font-size: 20px;">🚨 NEW CUSTOMER ORDER</h2>
              <p style="margin: 4px 0 0; font-size: 14px; font-weight: bold; font-family: monospace;">Order #${orderNumber}</p>
            </div>
            <div style="text-align: right;">
              <span style="font-size: 16px; font-weight: bold; color: #15803d;">₹${grandTotal.toLocaleString('en-IN')}</span><br/>
              <span style="font-size: 11px; font-weight: bold; background: #e5e7eb; padding: 2px 6px; border-radius: 4px;">${paymentMethodDisplay}</span>
            </div>
          </div>

          <!-- Customer Details -->
          <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; padding: 12px 14px; margin-bottom: 16px; font-size: 13px;">
            <p style="margin: 0 0 4px 0;"><strong>Customer Name:</strong> ${customerName}</p>
            <p style="margin: 0 0 4px 0;"><strong>Phone:</strong> <a href="tel:${customerPhone}" style="color: #3b0b24; font-weight: bold;">${customerPhone}</a> (<a href="https://wa.me/91${customerPhone.replace(/\D/g, '')}" target="_blank" style="color: #15803d;">WhatsApp Customer</a>)</p>
            <p style="margin: 0 0 4px 0;"><strong>Email:</strong> ${recipientEmail || 'N/A'}</p>
            <p style="margin: 0;"><strong>Shipping Destination:</strong> ${shippingAddress?.address_line1 || shippingAddress?.street || ''}, ${shippingAddress?.city || ''}, ${shippingAddress?.state || ''} - ${shippingAddress?.pincode || ''}</p>
            ${discountAmount > 0 ? `<p style="margin: 4px 0 0; color: #15803d;"><strong>Promo Applied:</strong> ${couponCode || 'Discount'} (-₹${discountAmount.toFixed(2)})</p>` : ''}
          </div>

          <!-- Optical Items & Prescription Parameters Breakdown -->
          <div style="margin-bottom: 20px;">
            <h3 style="margin: 0 0 10px 0; font-size: 14px; text-transform: uppercase; color: #3B0B24; font-weight: bold;">Optical Lab Fulfillment Details</h3>
            ${adminItemDetails}
          </div>

          <!-- Action CTA -->
          <div style="text-align: center; margin-top: 20px; border-top: 1px solid #e5e7eb; padding-top: 16px;">
            <a href="https://admin.secondeye.in/orders" style="display: inline-block; background-color: #3B0B24; color: #ffffff; padding: 12px 28px; border-radius: 6px; font-size: 14px; font-weight: bold; text-decoration: none;">
              Open Order in OMS Admin &rarr;
            </a>
          </div>

        </div>
      </body>
      </html>
    `;

    const { data: ownerData, error: ownerErr } = await resend.emails.send({
      from: 'SecondEye OMS Alert <alerts@secondeye.in>',
      to: OWNER_EMAIL,
      subject: `🚨 [NEW ORDER] #${orderNumber} - ₹${grandTotal.toLocaleString('en-IN')} (${paymentMethodDisplay})`,
      html: adminHtml,
    });
    if (ownerErr) {
      console.error('[Resend Error] Owner alert email failed:', ownerErr);
    } else {
      console.log(`[Resend] Owner alert email sent to ${OWNER_EMAIL} for order #${orderNumber}, id:`, ownerData?.id);
    }
  } catch (err: any) {
    console.error('[Resend Error] Failed to send order emails:', err.message);
  }
}

import fs from 'fs';
import path from 'path';

/**
 * Official SecondEye GST Tax Invoice HTML template generator.
 * Used for both printable PDF/HTML delivery and email receipts.
 */
export function renderTaxInvoiceHtml(order: any): string {
  const address = Array.isArray(order.addresses) ? order.addresses[0] : order.addresses;
  const customerName = order.users?.full_name || 'Customer';

  const isShiprocket = order.delivery_method === 'SHIPROCKET' || Boolean(order.shipping_address);
  const shipAddr = order.shipping_address || (order.delivery_method === 'SHIPROCKET' ? address : null);
  const shipDestName = shipAddr?.full_name || shipAddr?.fullName || customerName;
  const shipDestPhone = shipAddr?.phone || order.users?.phone || address?.phone || '';
  const shipDestLine1 = shipAddr?.address_line1 || shipAddr?.addressLine1 || address?.address_line1 || '';
  const shipDestLine2 = shipAddr?.address_line2 || shipAddr?.addressLine2 || address?.address_line2 || '';
  const shipDestCity = shipAddr?.city || address?.city || 'Pune';
  const shipDestState = shipAddr?.state || address?.state || 'Maharashtra';
  const shipDestPincode = shipAddr?.pincode || address?.pincode || '';

  // Invoice Math
  let totalCgst = 0;
  let totalSgst = 0;
  let grossTotal = 0;

  const taxTiers = new Map<number, { base: number; cgst: number; sgst: number; totalTax: number }>();

  let itemsHtml = '';
  let prescriptionsHtml = '';

  (order.order_items || []).forEach((item: any) => {
    const cust = item.lens_customization || {};
    const hasLens = Boolean(item.lens_package_id || item.lens_packages?.name || cust.package_name || item.lens_type_id || item.lens_options?.lens_name);
    const pkgName = item.lens_packages?.name || cust.package_name || (item.custom_name || item.custom_item_name ? 'In-Shop Custom Item' : (hasLens ? 'Standard' : 'Frame Only'));
    const optName = item.lens_options?.lens_name || cust.power_type || cust.lens_name || '';
    const addonName = cust.addon_name ? `+ Treatment: ${cust.addon_name}` : '';
    const customizations = [pkgName, optName ? `(${optName})` : '', addonName]
      .filter(Boolean)
      .join(' ');
    const sku = item.product_variants?.sku || (item.custom_name || item.custom_item_name ? 'CUSTOM' : 'N/A');

    const itemCategory = (
      item.category ||
      item.category_name ||
      item.categories?.category_name ||
      item.product_variants?.products?.categories?.category_name ||
      item.product_variants?.products?.category ||
      item.lens_customization?.category ||
      ''
    ).toString().trim().toLowerCase();

    let gstPercentage = 5;
    const rawGst = Number(item.gst_rate ?? item.gstRate ?? item.lens_customization?.gst_rate);
    if ([2.5, 5, 9, 18].includes(rawGst)) {
      gstPercentage = rawGst;
    } else if (rawGst === 0.025) {
      gstPercentage = 2.5;
    } else if (rawGst === 0.05) {
      gstPercentage = 5;
    } else if (rawGst === 0.09) {
      gstPercentage = 9;
    } else if (rawGst === 0.18) {
      gstPercentage = 18;
    } else if (itemCategory.includes('sunglass')) {
      gstPercentage = 18;
    }
    const rateMultiplier = 1 + gstPercentage / 100;
    const splitPercentage = (gstPercentage / 2).toFixed(2).replace(/\.00$/, '');

    const totalPrice = Number(item.total_price || Number(item.unit_price || 0) * (item.quantity || 1));
    grossTotal += totalPrice;

    const basePrice = totalPrice / rateMultiplier;
    const totalTaxForLine = totalPrice - basePrice;
    const cgst = totalTaxForLine / 2;
    const sgst = totalTaxForLine / 2;

    totalCgst += cgst;
    totalSgst += sgst;

    const tier = taxTiers.get(gstPercentage) || { base: 0, cgst: 0, sgst: 0, totalTax: 0 };
    tier.base += basePrice;
    tier.cgst += cgst;
    tier.sgst += sgst;
    tier.totalTax += totalTaxForLine;
    taxTiers.set(gstPercentage, tier);

    const itemName = item.custom_name || item.custom_item_name || item.product_variants?.products?.product_name || 'Custom Store Item';

    itemsHtml += `
      <tr>
        <td>
          <strong>${itemName}</strong><br/>
          <span style="font-size: 10px; color: #6b7280;">SKU: ${sku}</span>
        </td>
        <td>${customizations}</td>
        <td class="center">${item.quantity || 1}</td>
        <td class="right">₹${basePrice.toFixed(2)}</td>
        <td class="right">₹0.00</td>
        <td class="right">₹${basePrice.toFixed(2)}</td>
        <td class="right">₹${cgst.toFixed(2)}<br><small>(${splitPercentage}%)</small></td>
        <td class="right">₹${sgst.toFixed(2)}<br><small>(${splitPercentage}%)</small></td>
        <td class="right">₹${totalPrice.toFixed(2)}</td>
      </tr>
    `;

    let rx = item.prescription || cust.prescription || cust.prescription_data || item.prescriptions?.details || item.prescriptions || null;
    if (typeof rx === 'string') {
      try {
        rx = JSON.parse(rx);
      } catch {
        // ignore
      }
    }

    if (rx && typeof rx === 'object') {
      const rxDetails = rx.details || rx;

      const odSph = rxDetails.od?.sph ?? rxDetails.odSph ?? rxDetails.od_sph ?? rxDetails.rightSph ?? rxDetails.right_sph ?? '';
      const odCyl = rxDetails.od?.cyl ?? rxDetails.odCyl ?? rxDetails.od_cyl ?? rxDetails.rightCyl ?? rxDetails.right_cyl ?? '';
      const odAxis = rxDetails.od?.axis ?? rxDetails.odAxis ?? rxDetails.od_axis ?? rxDetails.rightAxis ?? rxDetails.right_axis ?? '';
      const odAdd = rxDetails.od?.add ?? rxDetails.odAdd ?? rxDetails.od_add ?? rxDetails.rightAdd ?? rxDetails.right_add ?? '';

      const osSph = rxDetails.os?.sph ?? rxDetails.osSph ?? rxDetails.os_sph ?? rxDetails.leftSph ?? rxDetails.left_sph ?? '';
      const osCyl = rxDetails.os?.cyl ?? rxDetails.osCyl ?? rxDetails.os_cyl ?? rxDetails.leftCyl ?? rxDetails.left_cyl ?? '';
      const osAxis = rxDetails.os?.axis ?? rxDetails.osAxis ?? rxDetails.os_axis ?? rxDetails.leftAxis ?? rxDetails.left_axis ?? '';
      const osAdd = rxDetails.os?.add ?? rxDetails.osAdd ?? rxDetails.os_add ?? rxDetails.leftAdd ?? rxDetails.left_add ?? '';

      const pd = rxDetails.pd ?? rxDetails.pupillaryDistance ?? rxDetails.pd_distance ?? '';
      const patientName = rxDetails.patient_name || rxDetails.patientName || cust.patient_name || '';
      const fileUrl = rxDetails.file_url || rxDetails.fileUrl || rxDetails.image_url || rxDetails.imageUrl || cust.file_url || cust.image_url || '';

      const pType = cust.prescription_mode || item.prescription_type || rx.prescription_type || rx.type || '';
      const isZeroPower = cust.power_type === 'Zero Power' || pType === 'zero_power' || pType === 'none';
      const isSubmitLater = pType === 'later';
      const hasNumbers = Boolean(odSph || odCyl || odAxis || osSph || osCyl || osAxis);

      if (hasNumbers || isZeroPower) {
        prescriptionsHtml += `
          <div style="margin-bottom: 20px; border: 1px solid #e5e7eb; border-radius: 6px; padding: 12px 16px; background: #fafafa;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px;">
              <p style="font-weight: bold; color: #5A0A2B; margin: 0; font-size: 13px;">
                Prescription For: ${itemName} <span style="font-size: 11px; color: #6b7280; font-weight: normal;">(SKU: ${sku})</span>
              </p>
              ${patientName ? `<span style="font-size: 11px; color: #374151;"><strong>Patient:</strong> ${patientName}</span>` : ''}
            </div>

            ${hasNumbers ? `
            <div style="display: flex; justify-content: space-between; gap: 16px; margin-bottom: 8px;">
              <table style="width: 48%; border-collapse: collapse; text-align: center; font-size: 11px; margin-bottom: 0;">
                <thead>
                  <tr><th colspan="4" style="background-color: #5A0A2B; color: #ffffff; font-weight: bold; border: 1px solid #5A0A2B; padding: 5px; text-align: center;">Right (OD)</th></tr>
                  <tr style="background-color: #f3f4f6; color: #374151;">
                    <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center; background-color: #f3f4f6; color: #374151;">SPH</th>
                    <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center; background-color: #f3f4f6; color: #374151;">CYL</th>
                    <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center; background-color: #f3f4f6; color: #374151;">AXIS</th>
                    <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center; background-color: #f3f4f6; color: #374151;">ADD</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${odSph || '0.00'}</td>
                    <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${odCyl || '0.00'}</td>
                    <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${odAxis || '0'}</td>
                    <td style="border: 1px solid #d1d5db; padding: 6px;">${odAdd || '-'}</td>
                  </tr>
                </tbody>
              </table>
              <table style="width: 48%; border-collapse: collapse; text-align: center; font-size: 11px; margin-bottom: 0;">
                <thead>
                  <tr><th colspan="4" style="background-color: #5A0A2B; color: #ffffff; font-weight: bold; border: 1px solid #5A0A2B; padding: 5px; text-align: center;">Left (OS)</th></tr>
                  <tr style="background-color: #f3f4f6; color: #374151;">
                    <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center; background-color: #f3f4f6; color: #374151;">SPH</th>
                    <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center; background-color: #f3f4f6; color: #374151;">CYL</th>
                    <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center; background-color: #f3f4f6; color: #374151;">AXIS</th>
                    <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center; background-color: #f3f4f6; color: #374151;">ADD</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${osSph || '0.00'}</td>
                    <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${osCyl || '0.00'}</td>
                    <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${osAxis || '0'}</td>
                    <td style="border: 1px solid #d1d5db; padding: 6px;">${osAdd || '-'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            ${pd ? `<p style="margin: 4px 0 0; font-size: 11px; color: #4b5563;"><strong>Pupillary Distance (PD):</strong> ${pd} mm</p>` : ''}
            ` : isZeroPower ? `
            <div style="font-size: 11px; color: #047857; padding: 4px 0;">
              <strong>Power:</strong> Zero Power (Plano) Blue Light / Anti-Glare Protection
            </div>
            ` : ''}
          </div>
        `;
      }
    }
  });

  const invoiceObj = Array.isArray(order.invoices) ? order.invoices[0] : order.invoices;
  const orderDiscount = Number(order.discount_amount ?? order.discount ?? invoiceObj?.discount_amount ?? 0);
  const couponCode = order.coupon_code || invoiceObj?.coupon_code || null;
  const grandTotal = Math.max(0, Math.round((grossTotal - orderDiscount) * 100) / 100);
  if (orderDiscount > 0 && grossTotal > 0) {
    const discountRatio = grandTotal / grossTotal;
    totalCgst = Math.round(totalCgst * discountRatio * 100) / 100;
    totalSgst = Math.round(totalSgst * discountRatio * 100) / 100;
    for (const [rate, t] of taxTiers.entries()) {
      t.base = Math.round(t.base * discountRatio * 100) / 100;
      t.cgst = Math.round(t.cgst * discountRatio * 100) / 100;
      t.sgst = Math.round(t.sgst * discountRatio * 100) / 100;
      t.totalTax = Math.round((t.cgst + t.sgst) * 100) / 100;
      taxTiers.set(rate, t);
    }
  }

  const orderDate = new Date(order.created_at || Date.now());
  const formattedDate = orderDate.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const formattedTime = orderDate.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });

  const getLogoBase64 = (filename: string, mimeType: string) => {
    const possiblePaths = [
      path.join(process.cwd(), 'apps', 'api', 'public', filename),
      path.join(process.cwd(), 'public', filename),
      path.join(__dirname, '..', '..', 'public', filename),
      path.join(__dirname, '..', '..', '..', 'public', filename),
      `D:/SecondEye/second-eye/secondeye-oms/apps/api/public/${filename}`,
    ];

    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        return `data:${mimeType};base64,${fs.readFileSync(p).toString('base64')}`;
      }
    }
    return '';
  };

  const headerLogoBase64 = getLogoBase64('logo2.jpg', 'image/jpeg');
  const watermarkLogoBase64 = getLogoBase64('logo.png', 'image/png');

  // Check if order was COD
  const isCod =
    order.payment_method?.toUpperCase() === 'COD' ||
    order.invoices?.payment_method?.toUpperCase() === 'COD' ||
    order.invoices?.payment_status === 'COD (DUE ON DELIVERY)' ||
    order.payment_transactions?.some((t: any) => t.payment_method?.toUpperCase() === 'COD') ||
    ((order.payment_status === 'Pending' || order.payment_status === 'pending') &&
      order.order_status !== 'Delivered' &&
      order.payment_status !== 'Success' &&
      order.payment_status !== 'success');

  // Resolve dynamic payment method
  let displayPaymentMethod = isCod ? 'Cash on Delivery (COD)' : 'Cash';
  if (!isCod) {
    // Check payment_transactions or order.payment_method
    const primaryTx = Array.isArray(order.payment_transactions)
      ? (order.payment_transactions.find((t: any) => (t.payment_status === 'Success' || t.payment_status === 'success') && !t.payment_method?.toLowerCase().includes('refund')) || order.payment_transactions[0])
      : order.payment_transactions;
    const rawMethod = primaryTx?.payment_method || order.payment_method || (order.razorpay_payment_id ? 'Online' : 'Cash');

    const methodMap: Record<string, string> = {
      upi: 'UPI',
      card: 'Debit / Credit Card',
      netbanking: 'Netbanking',
      wallet: 'Wallet',
      cash: 'Cash',
      cod: 'Cash on Delivery (COD)',
      'debit / credit card': 'Debit / Credit Card',
      'debit card': 'Debit / Credit Card',
      'credit card': 'Debit / Credit Card',
      online: 'Online',
    };

    displayPaymentMethod = methodMap[rawMethod?.toLowerCase()] || rawMethod;
  }

  const primaryTx = Array.isArray(order.payment_transactions)
    ? (order.payment_transactions.find((t: any) => (t.payment_status === 'Success' || t.payment_status === 'success') && !t.payment_method?.toLowerCase().includes('refund')) || order.payment_transactions[0])
    : order.payment_transactions;
  const refId =
    order.razorpay_payment_id ||
    (primaryTx?.transaction_id && primaryTx.transaction_id !== 'offline' ? primaryTx.transaction_id : null);

  const amountPaid = isCod ? 0 : Number(order.invoices?.amount_paid ?? (order.grand_total || grandTotal));
  const amountDue = isCod ? Number(order.invoices?.balance_due ?? (order.grand_total || grandTotal)) : 0;
  const invoiceNumber =
    order.invoices?.[0]?.invoice_number ||
    order.invoices?.invoice_number ||
    order.order_number ||
    order.id;

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <style>
        body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #333; margin: 0; padding: 40px; }
        .header { display: flex; justify-content: space-between; border-bottom: 2px solid #000; border-top: 6px solid #5A0A2B; padding-top: 15px; padding-bottom: 20px; margin-bottom: 20px; }
        .logo-section h1 { color: #000; margin: 0; font-size: 24px; font-weight: bold; }
        .logo-section p { margin: 2px 0; font-size: 11px; color: #444; }
        .invoice-title { text-align: right; }
        .invoice-title h2 { margin: 0; color: #5A0A2B; font-size: 20px; letter-spacing: 1px; }
        .invoice-title p { margin: 4px 0; font-size: 12px; font-weight: bold; }
        
        .details-section { display: flex; justify-content: space-between; margin-bottom: 20px; }
        .details-box p { margin: 2px 0; font-size: 12px; }
        
        table { width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 20px; font-size: 11px; }
        th { background-color: #5A0A2B; color: #ffffff; padding: 8px 4px; text-align: left; border-bottom: 1px solid #e5e7eb; font-weight: bold; white-space: normal; word-wrap: break-word; overflow-wrap: break-word; }
        td { padding: 8px 4px; border-bottom: 1px solid #e5e7eb; white-space: normal; word-wrap: break-word; overflow-wrap: break-word; }
        th.right, td.right { text-align: right; }
        th.center, td.center { text-align: center; }
        
        .totals-section { width: 100%; text-align: right; font-size: 12px; }
        .total-row { display: flex; justify-content: flex-end; gap: 40px; padding: 4px 0; }
        .total-row.grand { font-size: 14px; font-weight: bold; padding-top: 10px; margin-top: 5px; border-top: 1px solid #e5e7eb; }
        
        .footer { margin-top: 40px; font-size: 10px; color: #000; }
        .footer h4 { margin: 0 0 5px 0; text-decoration: underline; }
        .footer p { margin: 2px 0; }
      </style>
    </head>
    <body>
      ${
        watermarkLogoBase64
          ? `
      <div style="position: fixed; top: 40%; left: 50%; transform: translate(-50%, -50%); z-index: -1; opacity: 0.08; text-align: center; width: 100%; pointer-events: none;">
        <img src="${watermarkLogoBase64}" alt="Watermark" style="width: 600px; max-width: 80%;" />
      </div>`
          : ''
      }
      <div class="header">
        <div class="logo-section">
          ${
            headerLogoBase64
              ? `
            <div style="margin-bottom: 15px;">
              <img src="${headerLogoBase64}" alt="Second Eye Logo" style="max-height: 60px;" />
              <div style="color: #5A0A2B; font-size: 22px; font-weight: 900; margin-top: 5px; letter-spacing: 1px; font-family: sans-serif;">SECOND EYE</div>
            </div>
          `
              : `<h1>SECOND EYE</h1>`
          }
          <p>Proprietor: Mayur Namdev Durkar</p>
          <p>Shop No. 3, Neco Garden Society - Tulip,</p>
          <p>Viman Nagar, Pune, Maharashtra 411014</p>
          <p>GST NO: 27GAFPD5620A1Z9</p>
          <p>Mobile: 7030654027 | <span>Email: <!--email_off-->secondeye.co@gmail.com<!--/email_off--></span></p>
        </div>
        <div class="invoice-title">
          <h2>TAX INVOICE</h2>
          <p>Invoice No: ${invoiceNumber}</p>
          <p style="font-weight: normal;">Date: ${formattedDate} ${formattedTime}</p>
        </div>
      </div>


      <div class="details-section">
        <div class="details-box">
          <p><strong>Billed To:</strong> ${customerName}</p>
          <p>Mobile: ${order.users?.phone || address?.phone || ''}</p>
          <p>${address?.address_line1 || 'In-Store Walk-in Customer'}, ${address?.city || 'Pune'}</p>
          <p style="font-size: 10px; color: #5A0A2B; font-weight: bold; margin-top: 4px;">
            Fulfillment: ${isShiprocket ? 'Home Delivery (Shiprocket)' : 'In-Store Walk-in Handover'}
          </p>
        </div>
        ${
          isShiprocket
            ? `
        <div class="details-box" style="text-align: right;">
          <p><strong>Billed & Shipped To (Delivery Destination):</strong></p>
          <p>${shipDestName}</p>
          <p>Mobile: ${shipDestPhone}</p>
          <p>${shipDestLine1}${shipDestLine2 ? ', ' + shipDestLine2 : ''}</p>
          <p>${shipDestCity}, ${shipDestState} - ${shipDestPincode}</p>
        </div>
            `
            : ''
        }
      </div>
      ${
        prescriptionsHtml
          ? `
        <div class="prescriptions-section" style="margin-bottom: 30px;">
          <h3 style="color: #5A0A2B; border-bottom: 2px solid #5A0A2B; padding-bottom: 5px; margin-bottom: 15px;">Prescription Details</h3>
          ${prescriptionsHtml}
        </div>
      `
          : ''
      }

      <table>
        <thead>
          <tr>
            <th style="width: 22%;">Item / SKU</th>
            <th style="width: 20%;">Customizations</th>
            <th class="center" style="width: 6%;">Qty</th>
            <th class="right" style="width: 10%;">Rate</th>
            <th class="right" style="width: 8%;">Discount</th>
            <th class="right" style="width: 10%;">SubTotal</th>
            <th class="right" style="width: 12%;">CGST</th>
            <th class="right" style="width: 12%;">SGST</th>
            <th class="right" style="width: 10%;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div style="display: flex; justify-content: flex-end; margin-top: 20px;">
        <table style="width: 320px; text-align: right; font-size: 12px; border-collapse: collapse;">
          ${
            orderDiscount > 0
              ? `
          <tr>
            <td style="padding: 4px 0; color: #555;">Items Total (Incl. GST):</td>
            <td style="padding: 4px 0;">₹${grossTotal.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #15803d; font-weight: 600;">Promo Discount${couponCode ? ` (${couponCode})` : ''}:</td>
            <td style="padding: 4px 0; color: #15803d; font-weight: 600;">-₹${orderDiscount.toFixed(2)}</td>
          </tr>
              `
              : ''
          }
          <tr>
            <td style="padding: 4px 0;">Subtotal (Taxable Value):</td>
            <td style="padding: 4px 0;">₹${(grandTotal - totalCgst - totalSgst).toFixed(2)}</td>
          </tr>
          ${
            taxTiers.size > 1
              ? `
          ${Array.from(taxTiers.entries())
            .sort(([a], [b]) => a - b)
            .map(([rate, t]) => {
              const half = (rate / 2).toFixed(2).replace(/\.00$/, '');
              return `
          <tr>
            <td style="padding: 4px 0; color: #555;">GST ${rate}% Tier (Base: ₹${t.base.toFixed(2)}):</td>
            <td style="padding: 4px 0;">₹${t.totalTax.toFixed(2)} <small style="color: #666;">(CGST ${half}%: ₹${t.cgst.toFixed(2)}, SGST ${half}%: ₹${t.sgst.toFixed(2)})</small></td>
          </tr>
              `;
            }).join('')}
          <tr>
            <td style="padding: 4px 0; font-weight: 600;">Total CGST:</td>
            <td style="padding: 4px 0; font-weight: 600;">₹${totalCgst.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; font-weight: 600;">Total SGST:</td>
            <td style="padding: 4px 0; font-weight: 600;">₹${totalSgst.toFixed(2)}</td>
          </tr>
          `
              : (() => {
                  const singleRate = taxTiers.size === 1 ? Array.from(taxTiers.keys())[0] : 5;
                  const singleHalf = (singleRate / 2).toFixed(2).replace(/\.00$/, '');
                  return `
          <tr>
            <td style="padding: 4px 0;">CGST (${singleHalf}%):</td>
            <td style="padding: 4px 0;">₹${totalCgst.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0;">SGST (${singleHalf}%):</td>
            <td style="padding: 4px 0;">₹${totalSgst.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #555;">Total GST (${singleRate}%):</td>
            <td style="padding: 4px 0; font-weight: 600;">₹${(totalCgst + totalSgst).toFixed(2)}</td>
          </tr>
                  `;
                })()
          }
          <tr style="border-top: 2px solid #5A0A2B; color: #5A0A2B; font-weight: 800; font-size: 16px;">
            <td style="padding: 8px 0;">Grand Total:</td>
            <td style="padding: 8px 0;">₹${grandTotal.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #666;">Amount Paid:</td>
            <td style="padding: 4px 0; color: #666;">₹${amountPaid.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #666;">Balance Due on Delivery:</td>
            <td style="padding: 4px 0; color: ${isCod ? '#b45309' : '#666'}; font-weight: ${isCod ? 'bold' : 'normal'};">
              ${isCod ? `<span style="background-color: #fef3c7; color: #b45309; padding: 2px 6px; border-radius: 4px; border: 1px solid #fde68a; font-weight: bold;">₹${amountDue.toFixed(2)}</span>` : `₹${amountDue.toFixed(2)}`}
            </td>
          </tr>
          <tr>
            <td style="padding: 6px 12px; color: #555; font-size: 13px;">Payment Status:</td>
            <td style="padding: 6px 12px; text-align: right; font-weight: bold; font-size: 13px;">
              ${isCod
                ? `<span style="display: inline-block; background-color: #fef3c7; color: #b45309; border: 1px solid #fde68a; padding: 3px 8px; border-radius: 4px; font-weight: 700; font-size: 11px; letter-spacing: 0.5px;">COD - DUE ON DELIVERY</span>`
                : `<span style="display: inline-block; background-color: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; padding: 3px 8px; border-radius: 4px; font-weight: 700; font-size: 11px; letter-spacing: 0.5px;">PAID IN FULL</span>`
              }
            </td>
          </tr>
          <tr>
            <td style="padding: 6px 12px; color: #555; font-size: 13px;">Payment By:</td>
            <td style="padding: 6px 12px; text-align: right; font-size: 13px; font-weight: 600; color: #111;">
              ${displayPaymentMethod}${refId ? `<br/><span style="font-size: 10px; color: #777; font-weight: normal; font-family: monospace;">Ref: ${refId}</span>` : ''}
            </td>
          </tr>
        </table>
      </div>

      <div class="footer">
        <h4>Terms & Conditions</h4>
        <p>1. No Return once sold. No Cash Refund.</p>
        <p>2. Free Computerized EYES Testing Facility Available.</p>
      </div>
    </body>
    </html>
  `;
}

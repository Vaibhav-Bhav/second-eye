import fs from 'fs';
import path from 'path';

/**
 * Official SecondEye GST Tax Invoice HTML template generator.
 * Used for both printable PDF/HTML delivery and email receipts.
 */
export function renderTaxInvoiceHtml(order: any): string {
  const address = Array.isArray(order.addresses) ? order.addresses[0] : order.addresses;
  const customerName = order.users?.full_name || 'Customer';

  // Invoice Math
  let totalCgst = 0;
  let totalSgst = 0;
  let grandTotal = 0;

  let itemsHtml = '';
  let prescriptionsHtml = '';

  (order.order_items || []).forEach((item: any) => {
    const customizations = [
      item.lens_packages?.name || (item.custom_name || item.custom_item_name ? 'In-Shop Custom Item' : 'Standard'),
      item.lens_options?.lens_name ? '+ ' + item.lens_options.lens_name : '',
    ]
      .filter(Boolean)
      .join(' ');
    const sku = item.product_variants?.sku || (item.custom_name || item.custom_item_name ? 'CUSTOM' : 'N/A');

    const rate = Number(item.gst_rate || 18) === 5 ? 1.05 : 1.18;
    const gstPercentage = Number(item.gst_rate || 18) === 5 ? 5 : 18;
    const splitPercentage = gstPercentage / 2;

    const totalPrice = Number(item.total_price || Number(item.unit_price || 0) * (item.quantity || 1));
    grandTotal += totalPrice;

    const basePrice = totalPrice / rate;
    const totalTaxForLine = totalPrice - basePrice;
    const cgst = totalTaxForLine / 2;
    const sgst = totalTaxForLine / 2;

    totalCgst += cgst;
    totalSgst += sgst;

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

    const rx = item.prescriptions?.details || item.prescription || null;
    if (rx && Object.keys(rx).length > 0) {
      const odSph = rx.odSph || rx.rightSph || '-';
      const odCyl = rx.odCyl || rx.rightCyl || '-';
      const odAxis = rx.odAxis || rx.rightAxis || '-';
      const odAdd = rx.odAdd || rx.rightAdd || '-';

      const osSph = rx.osSph || rx.leftSph || '-';
      const osCyl = rx.osCyl || rx.leftCyl || '-';
      const osAxis = rx.osAxis || rx.leftAxis || '-';
      const osAdd = rx.osAdd || rx.leftAdd || '-';

      prescriptionsHtml += `
        <div style="margin-bottom: 20px;">
          <p style="font-weight: bold; color: #5A0A2B; margin-bottom: 5px;">Prescription For: ${itemName} (SKU: ${sku})</p>
          <div style="display: flex; justify-content: space-between; gap: 20px; padding: 10px 15px; background: #fafafa; border: 1px solid #e5e7eb; border-radius: 4px;">
            <table style="width: 48%; border-collapse: collapse; text-align: center; font-size: 11px;">
              <thead>
                <tr><th colspan="4" style="background-color: #e5e7eb; color: #5A0A2B; font-weight: bold; border: 1px solid #d1d5db; padding: 4px; text-align: center;">Right (OD)</th></tr>
                <tr>
                  <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">SPH</th>
                  <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">CYL</th>
                  <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">AXIS</th>
                  <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">ADD</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">${odSph}</td>
                  <td style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">${odCyl}</td>
                  <td style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">${odAxis}</td>
                  <td style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">${odAdd}</td>
                </tr>
              </tbody>
            </table>
            <table style="width: 48%; border-collapse: collapse; text-align: center; font-size: 11px;">
              <thead>
                <tr><th colspan="4" style="background-color: #e5e7eb; color: #5A0A2B; font-weight: bold; border: 1px solid #d1d5db; padding: 4px; text-align: center;">Left (OS)</th></tr>
                <tr>
                  <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">SPH</th>
                  <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">CYL</th>
                  <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">AXIS</th>
                  <th style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">ADD</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">${osSph}</td>
                  <td style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">${osCyl}</td>
                  <td style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">${osAxis}</td>
                  <td style="border: 1px solid #d1d5db; padding: 4px; text-align: center;">${osAdd}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      `;
    }
  });

  const orderDate = new Date(order.created_at || Date.now());
  const formattedDate = orderDate.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const formattedTime = orderDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });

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

  // Resolve dynamic payment method
  let displayPaymentMethod = 'Cash on Delivery';

  // Check if order was COD
  const isCod =
    (order.payment_status === 'Pending' ||
      order.payment_transactions?.some((t: any) => t.payment_method === 'COD')) &&
    order.order_status !== 'Delivered' &&
    order.payment_status !== 'Success';

  if (isCod) {
    displayPaymentMethod = 'Cash on Delivery (COD)';
  } else {
    // Check payment_transactions or order.payment_method
    const primaryTx = Array.isArray(order.payment_transactions)
      ? (order.payment_transactions.find((t: any) => t.payment_status === 'Success' && !t.payment_method?.toLowerCase().includes('refund')) || order.payment_transactions[0])
      : order.payment_transactions;
    const rawMethod = primaryTx?.payment_method || order.payment_method || (order.razorpay_payment_id ? 'Online' : 'Cash');

    const methodMap: Record<string, string> = {
      upi: 'UPI',
      card: 'Debit / Credit Card',
      netbanking: 'Netbanking',
      wallet: 'Wallet',
      cash: 'Cash',
      cod: 'Cash on Delivery',
      'debit / credit card': 'Debit / Credit Card',
      'debit card': 'Debit / Credit Card',
      'credit card': 'Debit / Credit Card',
      online: 'Online',
    };

    displayPaymentMethod = methodMap[rawMethod?.toLowerCase()] || rawMethod;
  }

  const primaryTx = Array.isArray(order.payment_transactions)
    ? (order.payment_transactions.find((t: any) => t.payment_status === 'Success' && !t.payment_method?.toLowerCase().includes('refund')) || order.payment_transactions[0])
    : order.payment_transactions;
  const refId =
    order.razorpay_payment_id ||
    (primaryTx?.transaction_id && primaryTx.transaction_id !== 'offline' ? primaryTx.transaction_id : null);

  const amountPaid = isCod ? 0 : Number(order.grand_total || grandTotal);
  const amountDue = isCod ? Number(order.grand_total || grandTotal) : 0;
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
          <p>Mobile: ${order.users?.phone || ''}</p>
          <p>${address?.address_line1 || 'In-Store Walk-in Customer'}, ${address?.city || 'Pune'}</p>
        </div>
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
            <th class="right" style="width: 12%;">CGST (Amt & %)</th>
            <th class="right" style="width: 12%;">SGST (Amt & %)</th>
            <th class="right" style="width: 10%;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div style="display: flex; justify-content: flex-end; margin-top: 20px;">
        <table style="width: 320px; text-align: right; font-size: 12px; border-collapse: collapse;">
          <tr>
            <td style="padding: 4px 0;">Subtotal:</td>
            <td style="padding: 4px 0;">₹${(grandTotal - totalCgst - totalSgst).toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0;">Total CGST:</td>
            <td style="padding: 4px 0;">₹${totalCgst.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0;">Total SGST:</td>
            <td style="padding: 4px 0;">₹${totalSgst.toFixed(2)}</td>
          </tr>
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
            <td style="padding: 4px 0; color: ${amountDue > 0 ? '#b91c1c' : '#666'}; font-weight: ${amountDue > 0 ? 'bold' : 'normal'};">₹${amountDue.toFixed(2)}</td>
          </tr>
          <tr>
            <td style="padding: 6px 12px; color: #555; font-size: 13px;">Payment Status:</td>
            <td style="padding: 6px 12px; text-align: right; font-weight: bold; font-size: 13px; color: ${isCod ? '#c026d3' : '#15803d'};">
              ${isCod ? 'PENDING (CASH ON DELIVERY)' : 'PAID IN FULL'}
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

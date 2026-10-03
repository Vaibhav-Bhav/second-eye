import { Request, Response, NextFunction } from 'express';
import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

// ── GET /orders ───────────────────────────────────────────────────────
// List orders. Customer: scoped to themselves. Manager: scoped to their branch. Owner: all.
export async function listOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const statusFilter = req.query.status as string | undefined;
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('orders')
      .select('*, addresses(*), users(full_name, email, phone)', { count: 'exact' });

    if (user.role === 'Customer') {
      query = query.eq('user_id', user.id);
    } else if (user.role === 'Branch Manager') {
      if (!user.branchId) throw new ApiError(403, 'FORBIDDEN', 'Manager is not assigned to a branch.');
      query = query.eq('branch_id', user.branchId);
    }
    // Owner role doesn't get branch filtering, they see all orders

    if (statusFilter) {
      query = query.eq('order_status', statusFilter);
    }

    query = query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);

    const { data, count, error } = await query;
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    res.json({
      success: true,
      message: 'Orders retrieved.',
      data: { orders: data ?? [], total: count ?? 0, page, limit },
    });
  } catch (err) {
    next(err);
  }
}

// ── GET /orders/:id/invoice ──────────────────────────────────────────
export async function downloadInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const user = req.user!;

    let query = supabaseAdmin
      .from('orders')
      .select('*, addresses(*), users(*), payment_transactions(*), order_items(*, product_variants(sku, products(product_name)), lens_packages(name), lens_options(lens_name), prescriptions(*))')
      .eq('id', id);

    if (user.role === 'Customer') {
      query = query.eq('user_id', user.id);
    }

    const { data: order, error: dbError } = await query.single();

    if (dbError) {
      console.error("SUPABASE INVOICE QUERY ERROR:", dbError);
    }

    if (dbError || !order) {
      throw new ApiError(404, 'NOT_FOUND', 'Order not found.');
    }

    if (user.role === 'Customer' && order.user_id !== user.id) throw new ApiError(403, 'FORBIDDEN', 'Access denied.');
    if (user.role === 'Branch Manager' && order.branch_id !== user.branchId) throw new ApiError(403, 'FORBIDDEN', 'Access denied.');

    const address = Array.isArray(order.addresses) ? order.addresses[0] : order.addresses;
    const customerName = order.users?.full_name || 'Customer';

    // Invoice Math
    let totalCgst = 0;
    let totalSgst = 0;
    let grandTotal = 0;

    let itemsHtml = '';
    let prescriptionsHtml = '';
    
    (order.order_items || []).forEach((item: any) => {
      const customizations = [item.lens_packages?.name || 'Standard', item.lens_options?.lens_name ? '+ ' + item.lens_options.lens_name : ''].filter(Boolean).join(' ');
      const sku = item.product_variants?.sku || 'N/A';

      const rate = Number(item.gst_rate || 18) === 5 ? 1.05 : 1.18;
      const gstPercentage = Number(item.gst_rate || 18) === 5 ? 5 : 18;
      const splitPercentage = gstPercentage / 2;

      const totalPrice = Number(item.total_price);
      grandTotal += totalPrice;

      const basePrice = totalPrice / rate;
      const totalTaxForLine = totalPrice - basePrice;
      const cgst = totalTaxForLine / 2;
      const sgst = totalTaxForLine / 2;
      
      totalCgst += cgst;
      totalSgst += sgst;
      
      const itemName = item.product_variants?.products?.product_name || 'Optical Frame';

      itemsHtml += `
        <tr>
          <td>
            <strong>${itemName}</strong><br/>
            <span style="font-size: 10px; color: #6b7280;">SKU: ${sku}</span>
          </td>
          <td>${customizations}</td>
          <td class="center">${item.quantity}</td>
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
        const odVa = rx.odVa || rx.rightVa || '-';
        
        const osSph = rx.osSph || rx.leftSph || '-';
        const osCyl = rx.osCyl || rx.leftCyl || '-';
        const osAxis = rx.osAxis || rx.leftAxis || '-';
        const osAdd = rx.osAdd || rx.leftAdd || '-';
        const osVa = rx.osVa || rx.leftVa || '-';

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

    // Format date/time
    const orderDate = new Date(order.created_at);
    const formattedDate = orderDate.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const formattedTime = orderDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });

    const txnId = order.payment_transactions?.[0]?.transaction_id || order.transaction_id || 'N/A';
    
    const pt = order.payment_transactions?.[0];
    let rawMethod = null;

    // 1. Check if the exact method is buried in a JSON column (gateway_response, raw_response, etc.)
    if (pt) {
      const rawJson = pt.gateway_response || pt.raw_response || pt.razorpay_response || {};
      // Razorpay webhook structure: payload.payment.entity.method
      rawMethod = rawJson?.payload?.payment?.entity?.method || rawJson?.method;

      // 2. Fallback to the standard column if JSON doesn't have it
      if (!rawMethod) {
        rawMethod = pt.payment_method;
      }
    }

    // 3. Prevent "Razorpay" from showing up. If it still says Razorpay, fallback to Online.
    if (!rawMethod || rawMethod.toLowerCase() === 'razorpay') {
      rawMethod = 'Online';
    }

    const formatMethod = (m: string) => {
      const map: Record<string, string> = { upi: 'UPI', card: 'Card', netbanking: 'Netbanking', wallet: 'Wallet', emi: 'EMI', cash: 'Cash' };
      return map[m.toLowerCase()] || m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();
    };
    const payMethod = formatMethod(rawMethod);

    const getLogoBase64 = (filename: string, mimeType: string) => {
      const possiblePaths = [
        path.join(process.cwd(), 'apps', 'api', 'public', filename),
        path.join(process.cwd(), 'public', filename),
        path.join(__dirname, '..', '..', 'public', filename),
        path.join(__dirname, '..', '..', '..', 'public', filename),
        `D:/SecondEye/second-eye/secondeye-oms/apps/api/public/${filename}` // Fallback for local dev
      ];

      for (const p of possiblePaths) {
        if (fs.existsSync(p)) {
          return `data:${mimeType};base64,${fs.readFileSync(p).toString('base64')}`;
        }
      }
      console.warn(`Logo not found: ${filename}`);
      return '';
    };

    const headerLogoBase64 = getLogoBase64('logo2.jpg', 'image/jpeg');
    const watermarkLogoBase64 = getLogoBase64('logo.png', 'image/png');

    const htmlContent = `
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
        <div style="position: fixed; top: 40%; left: 50%; transform: translate(-50%, -50%); z-index: -1; opacity: 0.08; text-align: center; width: 100%; pointer-events: none;">
          <img src="${watermarkLogoBase64}" alt="Watermark" style="width: 600px; max-width: 80%;" />
        </div>
        <div class="header">
          <div class="logo-section">
            ${headerLogoBase64 ? `
              <div style="margin-bottom: 15px;">
                <img src="${headerLogoBase64}" alt="Second Eye Logo" style="max-height: 60px;" />
                <div style="color: #5A0A2B; font-size: 22px; font-weight: 900; margin-top: 5px; letter-spacing: 1px; font-family: sans-serif;">SECOND EYE</div>
              </div>
            ` : `<h1>SECOND EYE</h1>`}
            <p>Proprietor: Mayur Namdev Durkar</p>
            <p>Shop No. 3, Neco Garden Society - Tulip,</p>
            <p>Viman Nagar, Pune, Maharashtra 411014</p>
            <p>GST NO: 27GAFPD5620A1Z9</p>
            <p>Mobile: 7719945915 | Email: secondeye.co@gmail.com</p>
          </div>
          <div class="invoice-title">
            <h2>TAX INVOICE</h2>
            <p>Invoice No: ${order.order_number || id}</p>
            <p style="font-weight: normal;">Date: ${formattedDate} ${formattedTime}</p>
          </div>
        </div>

        <div class="details-section">
          <div class="details-box">
            <p><strong>Billed To:</strong> ${customerName}</p>
            <p>Mobile: ${order.users?.phone || ''}</p>
            <p>${address?.address_line1 || ''}, ${address?.city || ''}</p>
          </div>
        </div>
        ${prescriptionsHtml ? `
          <div class="prescriptions-section" style="margin-bottom: 30px;">
            <h3 style="color: #5A0A2B; border-bottom: 2px solid #5A0A2B; padding-bottom: 5px; margin-bottom: 15px;">Prescription Details</h3>
            ${prescriptionsHtml}
          </div>
        ` : ''}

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
          <table style="width: 300px; text-align: right; font-size: 12px; border-collapse: collapse;">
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
              <td style="padding: 4px 0; color: #666;">₹${grandTotal.toFixed(2)}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #666;">Payment By:</td>
              <td style="padding: 4px 0; color: #666;">
                <span style="font-weight: 500;">${payMethod}</span>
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

    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
    const page = await browser.newPage();
    await page.setContent(htmlContent, { waitUntil: 'load' });
    const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
    await browser.close();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Invoice-${order.order_number || id}.pdf"`);
    res.send(Buffer.from(pdfBuffer));
  } catch (err) {
    next(err);
  }
}


import { Resend } from 'resend';

// Initialize Resend client with API key from environment
export const resend = new Resend(process.env.RESEND_API_KEY || 're_mock_key');

const SECONDEYE_LOGO_URL = 'https://secondeye.in/logo.png';

export interface InvoiceEmailItem {
  name: string;
  quantity: number;
  price: number;
  gstRate?: number;
  basePrice?: number;
  cgst?: number;
  sgst?: number;
}

export interface SendOfflineInvoiceEmailParams {
  customerEmail: string;
  customerName?: string;
  orderNumber: string;
  invoiceNumber?: string;
  date?: string;
  grandTotal: number;
  subtotal?: number;
  totalGst?: number;
  cgst?: number;
  sgst?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  amountPaid?: number;
  balanceDue?: number;
  downloadUrl?: string;
  items?: InvoiceEmailItem[];
  taxBreakdown?: any;
}

export interface SendPrescriptionEmailParams {
  customerEmail: string;
  patientName?: string;
  prescriptionRef: string;
  date?: string;
  branchName?: string;
  branchAddress?: string;
  branchPhone?: string;
  optometristName?: string;
  sphOd?: string;
  cylOd?: string;
  axisOd?: string;
  addOd?: string;
  sphOs?: string;
  cylOs?: string;
  axisOs?: string;
  addOs?: string;
  pd?: string;
  notes?: string;
  downloadUrl?: string;
}

/**
 * Generates compact, email-safe HTML for Tax Invoice (< 25 KB).
 * Uses strictly standard HTML tables and inline styles to prevent Gmail clipping.
 */
export function renderOfflineInvoiceEmailHtml(params: SendOfflineInvoiceEmailParams): string {
  const customerName = params.customerName || 'Valued Customer';
  const orderNumber = params.orderNumber || 'N/A';
  const invoiceNumber = params.invoiceNumber || `INV-${orderNumber}`;
  const date = params.date || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const grandTotal = Number(params.grandTotal || 0);
  const paymentMethod = params.paymentMethod || 'In-Store Payment';
  const downloadUrl = params.downloadUrl || `https://api.secondeye.in/api/v1/invoices/${orderNumber}/download`;

  const items = params.items || [];

  // Dynamic GST tier aggregation
  const itemTiers = new Map<number, { base: number; cgst: number; sgst: number; totalTax: number }>();

  let itemsHtml = '';
  if (items.length > 0) {
    items.forEach((item, idx) => {
      const qty = Math.max(1, Number(item.quantity || 1));
      const totalLinePrice = Number(item.price || 0);
      const rawGst = Number(item.gstRate ?? (item as any).gst_rate ?? 5);
      const ratePercent = [2.5, 5, 9, 18].includes(rawGst)
        ? rawGst
        : (rawGst <= 1 && rawGst > 0 ? rawGst * 100 : (rawGst === 18 ? 18 : 5));
      const rateMultiplier = 1 + ratePercent / 100;
      const baseLinePrice = item.basePrice ?? (totalLinePrice / rateMultiplier);
      const taxLinePrice = totalLinePrice - baseLinePrice;
      const lineCgst = item.cgst ?? (taxLinePrice / 2);
      const lineSgst = item.sgst ?? (taxLinePrice / 2);

      const existingTier = itemTiers.get(ratePercent) || { base: 0, cgst: 0, sgst: 0, totalTax: 0 };
      existingTier.base += baseLinePrice;
      existingTier.cgst += lineCgst;
      existingTier.sgst += lineSgst;
      existingTier.totalTax += taxLinePrice;
      itemTiers.set(ratePercent, existingTier);

      const bgRow = idx % 2 === 0 ? '#ffffff' : '#f9fafb';
      itemsHtml += `
        <tr style="background-color: ${bgRow};">
          <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #1f2937; font-weight: 500;">
            ${item.name || 'Store Item'}
          </td>
          <td align="center" style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #4b5563;">
            ${qty}
          </td>
          <td align="center" style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; font-size: 12px; color: ${ratePercent === 18 ? '#7c2d12' : '#047857'}; font-weight: 600;">
            ${ratePercent}%
          </td>
          <td align="right" style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #111827; font-weight: 600;">
            ₹${totalLinePrice.toFixed(2)}
          </td>
        </tr>
      `;
    });
  } else {
    itemsHtml = `
      <tr>
        <td colspan="4" style="padding: 14px 12px; text-align: center; color: #6b7280; font-size: 13px;">
          Offline Store Purchase (#${orderNumber})
        </td>
      </tr>
    `;
  }

  let totalTierBase = 0;
  let totalTierTax = 0;
  for (const t of itemTiers.values()) {
    totalTierBase += t.base;
    totalTierTax += t.totalTax;
  }

  const calculatedSubtotal = params.subtotal ?? (totalTierBase > 0 ? totalTierBase : grandTotal / 1.05);
  const calculatedTotalGst = params.totalGst ?? (totalTierTax > 0 ? totalTierTax : grandTotal - calculatedSubtotal);

  // Generate dynamic tax breakdown rows
  let taxBreakdownRows = '';
  if (itemTiers.size > 1) {
    taxBreakdownRows = Array.from(itemTiers.entries())
      .sort(([a], [b]) => a - b)
      .map(([rate, t]) => {
        const half = (rate / 2).toFixed(2).replace(/\.00$/, '');
        return `
      <tr>
        <td style="padding: 4px 0; font-size: 12px; color: #4b5563;">${rate}% GST (${half}% CGST + ${half}% SGST):</td>
        <td align="right" style="padding: 4px 0; font-size: 12px; color: #111827; font-weight: 600;">₹${t.totalTax.toFixed(2)}</td>
      </tr>
        `;
      }).join('');
  } else {
    const singleRate = itemTiers.size === 1 ? Array.from(itemTiers.keys())[0] : (params.taxBreakdown?.has18 ? 18 : 5);
    const half = (singleRate / 2).toFixed(2).replace(/\.00$/, '');
    const cgstAmt = params.cgst ?? (itemTiers.get(singleRate)?.cgst ?? calculatedTotalGst / 2);
    const sgstAmt = params.sgst ?? (itemTiers.get(singleRate)?.sgst ?? calculatedTotalGst / 2);
    taxBreakdownRows = `
      <tr>
        <td style="padding: 4px 0; font-size: 12px; color: #4b5563;">CGST (${half}%):</td>
        <td align="right" style="padding: 4px 0; font-size: 12px; color: #111827; font-weight: 600;">₹${cgstAmt.toFixed(2)}</td>
      </tr>
      <tr>
        <td style="padding: 4px 0; font-size: 12px; color: #4b5563;">SGST (${half}%):</td>
        <td align="right" style="padding: 4px 0; font-size: 12px; color: #111827; font-weight: 600;">₹${sgstAmt.toFixed(2)}</td>
      </tr>
    `;
  }

  const isCod =
    paymentMethod?.toUpperCase().includes('COD') ||
    params.paymentStatus?.toUpperCase().includes('COD') ||
    params.paymentStatus?.toUpperCase() === 'PENDING';
  const displayPaymentMethod = isCod ? 'Cash on Delivery (COD)' : paymentMethod;
  const amountPaid = params.amountPaid ?? (isCod ? 0 : grandTotal);
  const amountDue = params.balanceDue ?? (isCod ? grandTotal : 0);

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GST Tax Invoice - ${invoiceNumber}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f3f4f6; padding: 24px 0;">
    <tr>
      <td align="center">
        <!-- Main Container -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e5e7eb; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
          <!-- Top Accent Bar -->
          <tr>
            <td height="6" style="background-color: #3B0B24; line-height: 6px; font-size: 6px;">&nbsp;</td>
          </tr>
          <!-- Header -->
          <tr>
            <td style="padding: 24px 28px 20px; border-bottom: 1px solid #f3f4f6;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <img src="${SECONDEYE_LOGO_URL}" alt="SecondEye Optical" width="160" height="40" style="display: block; width: 160px; max-width: 160px; height: auto; border: 0;" />
                  </td>
                  <td align="right" valign="middle">
                    <span style="display: inline-block; background-color: #fdf2f4; color: #3B0B24; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; padding: 4px 10px; border-radius: 20px; border: 1px solid #fce7f3;">
                      Tax Invoice
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Summary Card -->
          <tr>
            <td style="padding: 20px 28px 16px;">
              <p style="margin: 0 0 14px 0; font-size: 15px; color: #1f2937;">
                Hi <strong>${customerName}</strong>,
              </p>
              <p style="margin: 0 0 20px 0; font-size: 13px; line-height: 20px; color: #4b5563;">
                Thank you for visiting SecondEye Optical. Your purchase is confirmed and registered with full manufacturer warranty and optical aftercare.
              </p>

              <!-- Order Info Card -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #fdf8fa; border-radius: 8px; border: 1px solid #fae8ef; padding: 16px; margin-bottom: 20px;">
                <tr>
                  <td width="50%" valign="top" style="padding-bottom: 8px;">
                    <span style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; display: block;">Invoice Number</span>
                    <strong style="font-size: 13px; color: #3B0B24; font-family: monospace;">${invoiceNumber}</strong>
                  </td>
                  <td width="50%" valign="top" style="padding-bottom: 8px;" align="right">
                    <span style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; display: block;">Order Number</span>
                    <strong style="font-size: 13px; color: #111827; font-family: monospace;">#${orderNumber}</strong>
                  </td>
                </tr>
                <tr>
                  <td width="50%" valign="top">
                    <span style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; display: block;">Date</span>
                    <strong style="font-size: 13px; color: #111827;">${date}</strong>
                  </td>
                  <td width="50%" valign="top" align="right">
                    <span style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; display: block;">Grand Total</span>
                    <strong style="font-size: 15px; color: #047857;">₹${grandTotal.toFixed(2)}</strong>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Items Table -->
          <tr>
            <td style="padding: 0 28px 20px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
                <thead>
                  <tr style="background-color: #3B0B24; color: #ffffff;">
                    <th align="left" style="padding: 10px 12px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Item</th>
                    <th align="center" style="padding: 10px 12px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; width: 40px;">Qty</th>
                    <th align="center" style="padding: 10px 12px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; width: 60px;">GST</th>
                    <th align="right" style="padding: 10px 12px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; width: 90px;">Total</th>
                  </tr>
                </thead>
                <tbody>
                  ${itemsHtml}
                </tbody>
              </table>
            </td>
          </tr>

          <!-- Totals Breakdown -->
          <tr>
            <td style="padding: 0 28px 24px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="45%" valign="top" style="font-size: 12px; color: #6b7280; line-height: 18px;">
                    <strong style="color: #111827;">Payment Method:</strong><br />
                    ${displayPaymentMethod}<br />
                    <div style="margin-top: 6px;">
                      ${isCod
                        ? `<span style="display: inline-block; background-color: #fef3c7; color: #b45309; border: 1px solid #fde68a; padding: 2px 8px; border-radius: 4px; font-weight: 700; font-size: 11px;">COD - DUE ON DELIVERY</span>`
                        : `<span style="display: inline-block; background-color: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; padding: 2px 8px; border-radius: 4px; font-weight: 700; font-size: 11px;">PAID IN FULL</span>`
                      }
                    </div>
                  </td>
                  <td width="55%" valign="top">
                    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size: 13px;">
                      <tr>
                        <td style="padding: 4px 0; font-size: 12px; color: #4b5563;">Subtotal (Taxable Value):</td>
                        <td align="right" style="padding: 4px 0; font-size: 12px; color: #111827; font-weight: 600;">₹${calculatedSubtotal.toFixed(2)}</td>
                      </tr>
                      ${taxBreakdownRows}
                      <tr style="border-top: 1px solid #e5e7eb;">
                        <td style="padding: 6px 0 4px; font-size: 12px; color: #4b5563;">Total Extracted GST:</td>
                        <td align="right" style="padding: 6px 0 4px; font-size: 12px; color: #111827; font-weight: 600;">₹${calculatedTotalGst.toFixed(2)}</td>
                      </tr>
                      <tr style="border-top: 2px solid #3B0B24;">
                        <td style="padding: 8px 0; font-size: 14px; font-weight: bold; color: #3B0B24;">Grand Total:</td>
                        <td align="right" style="padding: 8px 0; font-size: 16px; font-weight: bold; color: #3B0B24;">₹${grandTotal.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td style="padding: 4px 0; font-size: 12px; color: #4b5563;">Amount Paid:</td>
                        <td align="right" style="padding: 4px 0; font-size: 12px; color: #111827; font-weight: 600;">₹${amountPaid.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td style="padding: 4px 0; font-size: 12px; color: #4b5563;">Balance Due on Delivery:</td>
                        <td align="right" style="padding: 4px 0; font-size: 12px; color: ${isCod ? '#b45309' : '#111827'}; font-weight: ${isCod ? 'bold' : '600'};">
                          ${isCod ? `<span style="background-color: #fef3c7; color: #b45309; padding: 2px 6px; border-radius: 4px; border: 1px solid #fde68a; font-weight: bold;">₹${amountDue.toFixed(2)}</span>` : `₹${amountDue.toFixed(2)}`}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Action Button -->
          <tr>
            <td align="center" style="padding: 10px 28px 30px;">
              <table cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="border-radius: 8px; background-color: #3B0B24;">
                    <a href="${downloadUrl}" target="_blank" style="display: inline-block; background-color: #3B0B24; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: bold; font-size: 14px; letter-spacing: 0.5px; border: 1px solid #3B0B24;">
                      📄 Download Official Tax Invoice (PDF)
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 12px 0 0 0; font-size: 11px; color: #6b7280;">
                Click above to instantly view or download your official GST invoice.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #faf5f7; border-top: 1px solid #f3e8ee; padding: 20px 28px; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: bold; color: #3B0B24;">
                SecondEye Optical & Clinic
              </p>
              <p style="margin: 0 0 8px 0; font-size: 11px; color: #6b7280; line-height: 16px;">
                Shop no 3, Ground Floor, Solitaire Business Hub, nearby Neco Garden Road, Clover Park, Viman Nagar, Pune, Maharashtra 411014 • Help & Support: +91 70306 54027
              </p>
              <p style="margin: 0; font-size: 10px; color: #9ca3af;">
                GSTIN: 27AASCS3920M1ZH • Terms: Exchange within 7 days with original invoice.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Generates compact, email-safe HTML for Clinical Eye Checkup Slip (< 25 KB).
 * Uses strictly standard HTML tables and inline styles to prevent Gmail clipping.
 */
export function renderPrescriptionEmailHtml(params: SendPrescriptionEmailParams): string {
  const patientName = params.patientName || 'Valued Patient';
  const prescriptionRef = params.prescriptionRef || `RX-${Date.now()}`;
  const date = params.date || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const optometristName = params.optometristName || 'Dr. Mayur (Senior Optometrist)';
  const branchName = params.branchName || 'SecondEye Optical — Flagship Clinic';
  const branchAddress = params.branchAddress || 'Shop no 3, Ground Floor, Solitaire Business Hub, nearby Neco Garden Road, Clover Park, Viman Nagar, Pune, Maharashtra 411014';
  const branchPhone = params.branchPhone || '+91 70306 54027';
  const downloadUrl = params.downloadUrl || `https://api.secondeye.in/api/v1/prescriptions/${prescriptionRef}/print`;

  const sphOd = params.sphOd || '0.00';
  const cylOd = params.cylOd || '0.00';
  const axisOd = params.axisOd ? `${params.axisOd}°` : '0°';
  const addOd = params.addOd || '+0.00';

  const sphOs = params.sphOs || '0.00';
  const cylOs = params.cylOs || '0.00';
  const axisOs = params.axisOs ? `${params.axisOs}°` : '0°';
  const addOs = params.addOs || '+0.00';

  const pd = params.pd ? `${params.pd} mm` : '64 mm';
  const notes = params.notes;

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Eye Examination & Prescription - ${prescriptionRef}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f3f4f6; padding: 24px 0;">
    <tr>
      <td align="center">
        <!-- Main Container -->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e5e7eb; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
          <!-- Top Accent Bar -->
          <tr>
            <td height="6" style="background-color: #3B0B24; line-height: 6px; font-size: 6px;">&nbsp;</td>
          </tr>
          <!-- Header -->
          <tr>
            <td style="padding: 24px 28px 20px; border-bottom: 1px solid #f3f4f6;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <img src="${SECONDEYE_LOGO_URL}" alt="SecondEye Optical" width="160" height="40" style="display: block; width: 160px; max-width: 160px; height: auto; border: 0;" />
                    <span style="font-size: 11px; color: #6b7280; display: block; margin-top: 4px;">
                      Optical Clinic & Prescription Record
                    </span>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display: inline-block; background-color: #fdf2f4; color: #3B0B24; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; padding: 4px 10px; border-radius: 20px; border: 1px solid #fce7f3;">
                      Eye Checkup
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Patient & Exam Meta -->
          <tr>
            <td style="padding: 20px 28px 16px;">
              <p style="margin: 0 0 14px 0; font-size: 15px; color: #1f2937;">
                Dear <strong>${patientName}</strong>,
              </p>
              <p style="margin: 0 0 20px 0; font-size: 13px; line-height: 20px; color: #4b5563;">
                Your digital optical examination is complete and verified. Below are your clinical power readings, safely saved to your SecondEye patient record.
              </p>

              <!-- Examination Details Card -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #fdf8fa; border-radius: 8px; border: 1px solid #fae8ef; padding: 14px 16px; margin-bottom: 20px;">
                <tr>
                  <td width="50%" valign="top" style="padding-bottom: 6px;">
                    <span style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; display: block;">Report Ref #</span>
                    <strong style="font-size: 13px; color: #3B0B24; font-family: monospace;">${prescriptionRef}</strong>
                  </td>
                  <td width="50%" valign="top" style="padding-bottom: 6px;" align="right">
                    <span style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; display: block;">Examination Date</span>
                    <strong style="font-size: 13px; color: #111827;">${date}</strong>
                  </td>
                </tr>
                <tr>
                  <td width="50%" valign="top">
                    <span style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; display: block;">Optometrist</span>
                    <strong style="font-size: 13px; color: #111827;">${optometristName}</strong>
                  </td>
                  <td width="50%" valign="top" align="right">
                    <span style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; display: block;">Clinic Location</span>
                    <strong style="font-size: 12px; color: #111827;">${branchName}</strong>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Clinical Power Comparison Table -->
          <tr>
            <td style="padding: 0 28px 20px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; text-align: center;">
                <thead>
                  <tr style="background-color: #3B0B24; color: #ffffff;">
                    <th align="left" style="padding: 10px 14px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Eye / Side</th>
                    <th style="padding: 10px 10px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">SPH</th>
                    <th style="padding: 10px 10px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">CYL</th>
                    <th style="padding: 10px 10px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">AXIS</th>
                    <th style="padding: 10px 10px; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">ADD</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style="background-color: #ffffff;">
                    <td align="left" style="padding: 12px 14px; border-bottom: 1px solid #e5e7eb; font-size: 13px; font-weight: 700; color: #3B0B24;">
                      OD (Right Eye)
                    </td>
                    <td style="padding: 12px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; font-weight: 600; color: #111827; font-family: monospace;">
                      ${sphOd}
                    </td>
                    <td style="padding: 12px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #111827; font-family: monospace;">
                      ${cylOd}
                    </td>
                    <td style="padding: 12px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #111827; font-family: monospace;">
                      ${axisOd}
                    </td>
                    <td style="padding: 12px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #111827; font-family: monospace;">
                      ${addOd}
                    </td>
                  </tr>
                  <tr style="background-color: #f9fafb;">
                    <td align="left" style="padding: 12px 14px; border-bottom: 1px solid #e5e7eb; font-size: 13px; font-weight: 700; color: #3B0B24;">
                      OS (Left Eye)
                    </td>
                    <td style="padding: 12px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; font-weight: 600; color: #111827; font-family: monospace;">
                      ${sphOs}
                    </td>
                    <td style="padding: 12px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #111827; font-family: monospace;">
                      ${cylOs}
                    </td>
                    <td style="padding: 12px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #111827; font-family: monospace;">
                      ${axisOs}
                    </td>
                    <td style="padding: 12px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; color: #111827; font-family: monospace;">
                      ${addOs}
                    </td>
                  </tr>
                </tbody>
              </table>

              <!-- PD & Notes Card -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 12px; font-size: 12px;">
                <tr>
                  <td style="color: #4b5563;">
                    <strong>Pupillary Distance (PD):</strong> <span style="font-weight: 600; color: #111827;">${pd}</span>
                  </td>
                </tr>
                ${notes ? `
                <tr>
                  <td style="color: #6b7280; padding-top: 6px; font-style: italic;">
                    <strong>Clinical Notes:</strong> ${notes}
                  </td>
                </tr>
                ` : ''}
              </table>
            </td>
          </tr>

          <!-- Action Button -->
          <tr>
            <td align="center" style="padding: 10px 28px 30px;">
              <table cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" style="border-radius: 8px; background-color: #3B0B24;">
                    <a href="${downloadUrl}" target="_blank" style="display: inline-block; background-color: #3B0B24; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: bold; font-size: 14px; letter-spacing: 0.5px; border: 1px solid #3B0B24;">
                      👓 View / Download Prescription Slip
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin: 12px 0 0 0; font-size: 11px; color: #6b7280;">
                Valid for optical eyewear fabrication and contact lens dispensing for 12 months.
              </p>
            </td>
          </tr>

          <!-- Clinic Footer -->
          <tr>
            <td style="background-color: #faf5f7; border-top: 1px solid #f3e8ee; padding: 20px 28px; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: bold; color: #3B0B24;">
                SecondEye Optical & Clinic
              </p>
              <p style="margin: 0 0 8px 0; font-size: 11px; color: #6b7280; line-height: 16px;">
                ${branchAddress} • Appointments & Queries: ${branchPhone}
              </p>
              <p style="margin: 0; font-size: 10px; color: #9ca3af;">
                Show this digital report in-store or visit secondeye.co anytime to order frames with your exact power.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Sends a lightweight, responsive offline tax invoice email to a customer (< 25 KB).
 */
export async function sendOfflineInvoiceEmail(params: SendOfflineInvoiceEmailParams): Promise<void> {
  const { customerEmail, invoiceNumber, orderNumber } = params;
  if (!customerEmail) {
    console.warn('[Email] Skipping invoice email: no customer email provided.');
    return;
  }

  const html = renderOfflineInvoiceEmailHtml(params);

  if (process.env.RESEND_API_KEY && !process.env.RESEND_API_KEY.includes('mock')) {
    const { data, error } = await resend.emails.send({
      from: 'SecondEye Opticals <invoices@secondeye.in>',
      to: customerEmail,
      subject: `GST Tax Invoice - ${invoiceNumber || orderNumber}`,
      html,
    });

    if (error) {
      console.error('[Resend Error] Offline invoice email dispatch failed:', error);
      throw new Error(`Resend email failed: ${error.message}`);
    }

    console.log('[Email] Offline invoice email successfully sent to', customerEmail, 'id:', data?.id);
  } else {
    console.log(`[Email Preview] Offline invoice email for ${invoiceNumber || orderNumber} would be sent to ${customerEmail}`);
  }
}

/**
 * Sends a lightweight, responsive eye checkup prescription slip email (< 25 KB).
 */
export async function sendPrescriptionEmail(params: SendPrescriptionEmailParams): Promise<void> {
  const { customerEmail, prescriptionRef } = params;
  if (!customerEmail) {
    console.warn('[Email] Skipping prescription email: no customer email provided.');
    return;
  }

  const html = renderPrescriptionEmailHtml(params);

  if (process.env.RESEND_API_KEY && !process.env.RESEND_API_KEY.includes('mock')) {
    const { data, error } = await resend.emails.send({
      from: 'SecondEye Opticals <prescriptions@secondeye.in>',
      to: customerEmail,
      subject: `Official Eye Prescription Report - ${prescriptionRef}`,
      html,
    });

    if (error) {
      console.error('[Resend Error] Prescription email dispatch failed:', error);
      throw new Error(`Resend email failed: ${error.message}`);
    }

    console.log('[Email] Prescription report email successfully sent to', customerEmail, 'id:', data?.id);
  } else {
    console.log(`[Email Preview] Prescription email for ${prescriptionRef} would be sent to ${customerEmail}`);
  }
}

import { Resend } from 'resend';

// Initialize Resend
export const resend = new Resend(process.env.RESEND_API_KEY || 're_mock_key');

export const OWNER_EMAIL = 'secondeye.co@gmail.com';

export interface CustomerOrderWhatsAppParams {
  name: string;
  orderNumber: string;
  trackingUrl?: string;
}

export interface OwnerOrderWhatsAppParams {
  orderNumber: string;
  name: string;
  total: number | string;
  adminUrl?: string;
}

export interface CancellationWhatsAppParams {
  orderNumber: string;
  total: number | string;
}

export class NotificationService {
  // ============================================================================
  // WHATSAPP TEMPLATES & GENERATOR
  // ============================================================================

  /**
   * Generates formatted WhatsApp message for Customer Order Confirmation
   */
  public static generateCustomerOrderWhatsApp(params: CustomerOrderWhatsAppParams): string {
    const trackingUrl = params.trackingUrl || `https://secondeye.co/orders/${params.orderNumber}`;
    return `👓 *SecondEye Opticals*\n\nHi ${params.name}, your order *#${params.orderNumber}* is confirmed!\n\n📦 *Track Order:* ${trackingUrl}\n\nThank you for choosing SecondEye.`;
  }

  /**
   * Generates formatted WhatsApp message for Store Owner Alert
   */
  public static generateOwnerOrderAlertWhatsApp(params: OwnerOrderWhatsAppParams): string {
    const adminUrl = params.adminUrl || `https://admin.secondeye.co/orders`;
    return `🚨 *New Order Alert*\nOrder #${params.orderNumber} placed by ${params.name} for ₹${params.total}.\nCheck OMS Admin: ${adminUrl}`;
  }

  /**
   * Generates formatted WhatsApp message for Order Cancellation
   */
  public static generateCancellationWhatsApp(params: CancellationWhatsAppParams): string {
    return `❌ *SecondEye Opticals*\nYour order #${params.orderNumber} has been cancelled. Your refund of ₹${params.total} has been initiated.`;
  }

  // Instance aliases for backwards compatibility
  public generateCustomerOrderWhatsApp(params: CustomerOrderWhatsAppParams): string {
    return NotificationService.generateCustomerOrderWhatsApp(params);
  }
  public generateOwnerOrderAlertWhatsApp(params: OwnerOrderWhatsAppParams): string {
    return NotificationService.generateOwnerOrderAlertWhatsApp(params);
  }
  public generateCancellationWhatsApp(params: CancellationWhatsAppParams): string {
    return NotificationService.generateCancellationWhatsApp(params);
  }

  // ============================================================================
  // WHATSAPP SENDER
  // ============================================================================

  /**
   * Send WhatsApp plain text message via WhatsApp Cloud API
   */
  public static async sendTextMessage(phone: string, message: string): Promise<any> {
    const token = process.env.WHATSAPP_CLOUD_API_TOKEN;
    const phoneId = process.env.WHATSAPP_CLOUD_API_PHONE_ID;

    let formattedPhone = phone.replace(/\D/g, '');
    if (formattedPhone.length === 10) {
      formattedPhone = `91${formattedPhone}`;
    }

    if (!token || !phoneId) {
      console.log(`[WhatsApp Preview to ${formattedPhone}]:\n${message}`);
      return { success: true, simulated: true };
    }

    try {
      const response = await fetch(`https://graph.facebook.com/v25.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: formattedPhone,
          type: 'text',
          text: {
            preview_url: false,
            body: message,
          },
        }),
      });

      const data = await response.json();
      console.log('WhatsApp Meta Graph API Response:', data);
      return data;
    } catch (error) {
      console.error('Error sending WhatsApp message:', error);
      throw error;
    }
  }

  public async sendTextMessage(phone: string, message: string): Promise<any> {
    return NotificationService.sendTextMessage(phone, message);
  }

  /**
   * Send WhatsApp Confirmation template
   */
  public async sendWhatsAppConfirmation(phone: string, orderId: string, name: string): Promise<any> {
    const token = process.env.WHATSAPP_CLOUD_API_TOKEN;
    const phoneId = process.env.WHATSAPP_CLOUD_API_PHONE_ID;

    if (!token || !phoneId) {
      const msg = NotificationService.generateCustomerOrderWhatsApp({ name, orderNumber: orderId });
      return NotificationService.sendTextMessage(phone, msg);
    }

    try {
      let formattedPhone = phone.replace(/\D/g, '');
      if (formattedPhone.length === 10) formattedPhone = `91${formattedPhone}`;

      const response = await fetch(`https://graph.facebook.com/v25.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: formattedPhone,
          type: 'template',
          template: {
            name: 'secondeye_order_rich',
            language: { code: 'en_US' },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: name },
                  { type: 'text', text: orderId },
                ],
              },
            ],
          },
        }),
      });

      const data = await response.json();
      console.log('WhatsApp Meta Graph API Response:', data);
      return data;
    } catch (error) {
      console.error('Error sending WhatsApp confirmation:', error);
    }
  }

  /**
   * Send WhatsApp Owner Order Alert
   */
  public async sendOwnerOrderAlert(ownerPhone: string, orderData: any): Promise<void> {
    const {
      orderNumber,
      customerName,
      customerPhone,
      items = [],
      prescriptionMode = 'Standard',
      grandTotal,
    } = orderData;

    let messageText = `👓 *NEW ORDER RECEIVED - SECONDEYE* 👓\n\n`;
    messageText += `*Order #:* ${orderNumber}\n`;
    messageText += `*Customer:* ${customerName}\n`;
    messageText += `*Phone:* ${customerPhone || 'N/A'}\n`;
    if (grandTotal) {
      messageText += `*Total Amount:* ₹${grandTotal}\n`;
    }
    messageText += `\n*Items & Lens Package:*\n`;

    let hasSubmitLater = (prescriptionMode || '').toLowerCase().includes('later');

    items.forEach((item: any, idx: number) => {
      const itemName = item.name || item.productName || 'Eyewear Frame';
      const qty = item.quantity || 1;
      const lensPkg = item.lensPackage || item.lensPackageName || item.lens_package || 'None';

      const rawPType = (
        item.prescription_type ||
        item.prescriptionType ||
        item.prescriptionMode ||
        item.prescription?.prescription_type ||
        item.prescription?.type ||
        ''
      ).toLowerCase();

      let itemPowerMode = item.prescriptionMode || 'Zero Power';
      if (rawPType.includes('later')) {
        itemPowerMode = 'Submit Later';
        hasSubmitLater = true;
      } else if (rawPType.includes('manual')) {
        itemPowerMode = 'Manual Entry';
      } else if (rawPType.includes('upload')) {
        itemPowerMode = 'Uploaded File';
      } else if (rawPType.includes('saved')) {
        itemPowerMode = 'Saved Vault';
      } else if (item.prescription_id || item.prescription) {
        itemPowerMode = 'Attached Prescription';
      }

      let itemStr = `${idx + 1}. ${qty}x ${itemName} (Lens: ${lensPkg}, Power: ${itemPowerMode})`;

      const d = item.prescriptionDetails || item.prescription?.details || (typeof item.prescription === 'object' && item.prescription !== null && (item.prescription.odSph || item.prescription.osSph || item.prescription.od_sph) ? item.prescription : null);
      if (d && (d.odSph || d.osSph || d.od_sph || d.os_sph)) {
        const odSph = d.odSph || d.od_sph || '0.00';
        const odCyl = d.odCyl || d.od_cyl || '0.00';
        const odAxis = d.odAxis || d.od_axis || '0';

        const osSph = d.osSph || d.os_sph || '0.00';
        const osCyl = d.osCyl || d.os_cyl || '0.00';
        const osAxis = d.osAxis || d.os_axis || '0';

        itemStr += `\n   ↳ OD (Right): SPH ${odSph} | CYL ${odCyl} | AXIS ${odAxis}`;
        itemStr += `\n   ↳ OS (Left): SPH ${osSph} | CYL ${osCyl} | AXIS ${osAxis}`;
        if (d.pd) {
          itemStr += `\n   ↳ PD: ${d.pd}`;
        }
      }

      messageText += `${itemStr}\n`;
    });

    if (hasSubmitLater) {
      messageText += `\n⚠️ *ATTENTION: Customer opted to submit power later. Please call customer for details.* ⚠️\n`;
    }

    await NotificationService.sendTextMessage(ownerPhone, messageText);
  }

  // ============================================================================
  // EMAIL HANDLERS (VIA RESEND)
  // ============================================================================

  /**
   * Legacy Order Confirmation Email (DEPRECATED & REMOVED).
   * Order confirmation is handled with full product & lens breakdown via sendOrderConfirmationEmails() in resend.service.ts.
   */
  public static async sendOrderEmail(email: string, orderData: any): Promise<void> {
    console.log(`[NotificationService] sendOrderEmail is deprecated. Rich order confirmation is sent via sendOrderConfirmationEmails for order #${orderData?.orderId || 'N/A'}`);
  }

  public async sendOrderEmail(email: string, orderData: any): Promise<void> {
    return NotificationService.sendOrderEmail(email, orderData);
  }

  /**
   * 2. Eye Checkup Appointment Confirmation (Customer + Owner)
   */
  public static async sendEyeCheckupAppointmentEmail(customerEmail: string, appointmentData: any): Promise<void> {
    try {
      const {
        patientName = 'Patient',
        patientPhone = '',
        branchName = 'Flagship Store',
        branchAddress = 'Viman Nagar, Pune',
        requestedDate = 'Upcoming Date',
        referenceId = 'APT-' + Date.now(),
        patientConcerns = '',
      } = appointmentData;

      const customerHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
          <div style="text-align: center; margin-bottom: 20px;">
            <h1 style="color: #3B0B24; margin: 0; font-size: 22px;">👓 SecondEye Opticals</h1>
            <p style="color: #6b7280; font-size: 13px; margin: 4px 0 0 0;">Free Eye Examination Appointment</p>
          </div>
          <p>Hi <strong>${patientName}</strong>,</p>
          <p>Your eye checkup appointment at <strong>${branchName}</strong> has been scheduled successfully!</p>
          <div style="background-color: #fdf2f8; border-left: 4px solid #3B0B24; padding: 14px; margin: 16px 0; border-radius: 4px;">
            <p style="margin: 0; font-size: 14px;"><strong>Appointment Ref:</strong> #${referenceId}</p>
            <p style="margin: 4px 0 0 0; font-size: 14px;"><strong>Requested Date & Time:</strong> ${requestedDate}</p>
            <p style="margin: 4px 0 0 0; font-size: 14px;"><strong>Location:</strong> ${branchName} (${branchAddress})</p>
          </div>
          <p style="font-size: 13px; color: #4b5563;">Our certified optometrists look forward to assisting you with precision vision testing and frame styling.</p>
        </div>
      `;

      if (customerEmail && process.env.RESEND_API_KEY && !process.env.RESEND_API_KEY.includes('mock')) {
        const { data: sendData, error: sendErr } = await resend.emails.send({
          from: 'SecondEye Opticals <appointments@secondeye.in>',
          to: customerEmail,
          subject: `Eye Checkup Appointment Confirmed - SecondEye Opticals`,
          html: customerHtml,
        });
        if (sendErr) {
          console.error('[Resend Error] Appointment email failed:', sendErr);
        } else {
          console.log('[Email] Appointment email sent to', customerEmail, 'id:', sendData?.id);
        }
      }

      // Owner alert
      const ownerHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
          <h2 style="color: #3B0B24; margin-top: 0;">🚨 New Eye Examination Request</h2>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr><td style="padding: 6px 0; font-weight: bold;">Patient:</td><td>${patientName}</td></tr>
            <tr><td style="padding: 6px 0; font-weight: bold;">Phone:</td><td>${patientPhone}</td></tr>
            <tr><td style="padding: 6px 0; font-weight: bold;">Email:</td><td>${customerEmail || 'N/A'}</td></tr>
            <tr><td style="padding: 6px 0; font-weight: bold;">Branch:</td><td>${branchName}</td></tr>
            <tr><td style="padding: 6px 0; font-weight: bold;">Date:</td><td>${requestedDate}</td></tr>
            <tr><td style="padding: 6px 0; font-weight: bold;">Concerns:</td><td>${patientConcerns || 'None'}</td></tr>
          </table>
        </div>
      `;

      if (process.env.RESEND_API_KEY && !process.env.RESEND_API_KEY.includes('mock')) {
        const { data: alertData, error: alertErr } = await resend.emails.send({
          from: 'SecondEye System <alerts@secondeye.in>',
          to: OWNER_EMAIL,
          subject: `🚨 New Eye Test Request: ${patientName} (${branchName})`,
          html: ownerHtml,
        });
        if (alertErr) {
          console.error('[Resend Error] Appointment owner alert failed:', alertErr);
        } else {
          console.log('[Email] Appointment alert sent to owner id:', alertData?.id);
        }
      }
    } catch (err) {
      console.error('Error sending eye checkup emails:', err);
    }
  }

  /**
   * 3. Prescription Ready Notification to Customer
   */
  public static async sendPrescriptionReadyEmail(customerEmail: string, rxData: any): Promise<void> {
    try {
      const {
        patientName = 'Valued Customer',
        prescriptionRef = 'RX-' + Date.now(),
        sphOD = '0.00',
        cylOD = '0.00',
        axisOD = '0°',
        addOD = '+0.00',
        sphOS = '0.00',
        cylOS = '0.00',
        axisOS = '0°',
        addOS = '+0.00',
        pd = '64 mm',
        notes = '',
        downloadUrl = `https://secondeye.co/profile`,
      } = rxData;

      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
          <div style="background-color: #3B0B24; color: #ffffff; padding: 20px; border-radius: 8px; text-align: center;">
            <h2 style="margin: 0; font-size: 20px;">SecondEye Opticals — Your Prescription is Ready</h2>
            <p style="margin: 4px 0 0 0; font-size: 13px; color: #fbcfe8;">Ref #${prescriptionRef}</p>
          </div>
          <p style="margin-top: 18px;">Hi <strong>${patientName}</strong>,</p>
          <p>Your digital optical prescription is now verified and saved to your SecondEye profile.</p>

          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px; text-align: center; border: 1px solid #e5e7eb;">
            <thead>
              <tr style="background-color: #f9fafb;">
                <th style="padding: 8px; border: 1px solid #e5e7eb;">Eye</th>
                <th style="padding: 8px; border: 1px solid #e5e7eb;">SPH</th>
                <th style="padding: 8px; border: 1px solid #e5e7eb;">CYL</th>
                <th style="padding: 8px; border: 1px solid #e5e7eb;">AXIS</th>
                <th style="padding: 8px; border: 1px solid #e5e7eb;">ADD</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="padding: 8px; border: 1px solid #e5e7eb; font-weight: bold;">OD (Right)</td>
                <td style="padding: 8px; border: 1px solid #e5e7eb;">${sphOD}</td>
                <td style="padding: 8px; border: 1px solid #e5e7eb;">${cylOD}</td>
                <td style="padding: 8px; border: 1px solid #e5e7eb;">${axisOD}</td>
                <td style="padding: 8px; border: 1px solid #e5e7eb;">${addOD}</td>
              </tr>
              <tr>
                <td style="padding: 8px; border: 1px solid #e5e7eb; font-weight: bold;">OS (Left)</td>
                <td style="padding: 8px; border: 1px solid #e5e7eb;">${sphOS}</td>
                <td style="padding: 8px; border: 1px solid #e5e7eb;">${cylOS}</td>
                <td style="padding: 8px; border: 1px solid #e5e7eb;">${axisOS}</td>
                <td style="padding: 8px; border: 1px solid #e5e7eb;">${addOS}</td>
              </tr>
            </tbody>
          </table>
          <p style="font-size: 13px;"><strong>Pupillary Distance (PD):</strong> ${pd}</p>
          ${notes ? `<p style="font-size: 13px; color: #6b7280;"><strong>Notes:</strong> ${notes}</p>` : ''}

          <div style="text-align: center; margin: 24px 0 10px;">
            <a href="${downloadUrl}" style="background-color: #3B0B24; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold; font-size: 14px; display: inline-block;">
              View & Order Frames with this Power
            </a>
          </div>
        </div>
      `;

      if (process.env.RESEND_API_KEY && !process.env.RESEND_API_KEY.includes('mock')) {
        const { data: rxData, error: rxErr } = await resend.emails.send({
          from: 'SecondEye Opticals <prescriptions@secondeye.in>',
          to: customerEmail,
          subject: `Your Optical Prescription #${prescriptionRef} is Ready`,
          html,
        });
        if (rxErr) {
          console.error('[Resend Error] Prescription ready email failed:', rxErr);
        } else {
          console.log('[Email] Prescription ready email sent to', customerEmail, 'id:', rxData?.id);
        }
      } else {
        console.log(`[Email Preview] Prescription ready email would be sent to ${customerEmail}`);
      }
    } catch (err) {
      console.error('Error sending prescription ready email:', err);
    }
  }

  /**
   * 4. Offline / Digital Tax Invoice to Customer
   */
  public static async sendOfflineInvoiceEmail(customerEmail: string, invoiceData: any): Promise<void> {
    try {
      const {
        customerName = 'Valued Customer',
        invoiceNumber,
        grandTotal,
        invoiceHtml,
      } = invoiceData;

      const html = invoiceHtml || `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
          <h2 style="color: #3B0B24; margin-top: 0;">Tax Invoice — ${invoiceNumber}</h2>
          <p>Hi <strong>${customerName}</strong>,</p>
          <p>Thank you for visiting SecondEye Opticals. Please find your official GST Tax Invoice below.</p>
          <p><strong>Total Amount:</strong> ₹${grandTotal}</p>
          <p>Your frames and lenses include full manufacturer warranty and optical aftercare.</p>
        </div>
      `;

      if (process.env.RESEND_API_KEY && !process.env.RESEND_API_KEY.includes('mock')) {
        const { data: invData, error: invErr } = await resend.emails.send({
          from: 'SecondEye Opticals <invoices@secondeye.in>',
          to: customerEmail,
          subject: `GST Tax Invoice - ${invoiceNumber}`,
          html,
        });
        if (invErr) {
          console.error('[Resend Error] Offline invoice email failed:', invErr);
        } else {
          console.log('[Email] Invoice email sent to', customerEmail, 'id:', invData?.id);
        }
      } else {
        console.log(`[Email Preview] Invoice email for ${invoiceNumber} would be sent to ${customerEmail}`);
      }
    } catch (err) {
      console.error('Error sending offline invoice email:', err);
    }
  }

  /**
   * 5. Order Cancellation Email (Customer + Owner)
   */
  public static async sendOrderCancellationEmail(customerEmail: string, orderData: any): Promise<void> {
    try {
      const {
        customerName = 'Valued Customer',
        orderNumber,
        grandTotal,
        isPrepaid = false,
      } = orderData;

      const customerHtml = `
        <div style="font-family: Arial, sans-serif; color: #1a1a1a; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
          <h2 style="color: #3B0B24; margin-top: 0;">Order #${orderNumber} Cancelled</h2>
          <p>Hello ${customerName},</p>
          <p>Your order #${orderNumber} placed on SecondEye Opticals has been cancelled successfully.</p>
          <p><strong>Total Amount:</strong> ₹${grandTotal}</p>
          <p>${isPrepaid ? 'A full refund of ₹' + grandTotal + ' has been initiated and will reflect in your account within 5–7 working days.' : 'As this was an unpaid order, no charges were deducted.'}</p>
          <p>If you have any questions, feel free to reply to this email or reach us on WhatsApp at +91 7030654027.</p>
          <p>Warm regards,<br><strong>SecondEye Optical Team</strong></p>
        </div>
      `;

      if (customerEmail && process.env.RESEND_API_KEY && !process.env.RESEND_API_KEY.includes('mock')) {
        const { data: cancelCust, error: cancelErr } = await resend.emails.send({
          from: 'SecondEye Opticals <orders@secondeye.in>',
          to: customerEmail,
          subject: `Order #${orderNumber} Cancelled - SecondEye Opticals`,
          html: customerHtml,
        });
        if (cancelErr) {
          console.error('[Resend Error] Cancellation email to customer failed:', cancelErr);
        } else {
          console.log('[Email] Cancellation email sent to', customerEmail, 'id:', cancelCust?.id);
        }
      }

      const ownerHtml = `
        <div style="font-family: Arial, sans-serif; color: #1a1a1a; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
          <h2 style="color: #c53030; margin-top: 0;">⚠️ Order #${orderNumber} Cancelled</h2>
          <p><strong>Customer:</strong> ${customerName} (${customerEmail || 'N/A'})</p>
          <p><strong>Amount:</strong> ₹${grandTotal}</p>
          <p><strong>Refund Status:</strong> ${isPrepaid ? 'Initiated via Razorpay' : 'No refund required'}</p>
          <p><strong>Inventory:</strong> Restocked back to fulfilling branch.</p>
        </div>
      `;

      if (process.env.RESEND_API_KEY && !process.env.RESEND_API_KEY.includes('mock')) {
        const { data: cancelOwner, error: ownerErr } = await resend.emails.send({
          from: 'SecondEye System <alerts@secondeye.in>',
          to: OWNER_EMAIL,
          subject: `⚠️ Order #${orderNumber} Cancelled`,
          html: ownerHtml,
        });
        if (ownerErr) {
          console.error('[Resend Error] Cancellation alert to owner failed:', ownerErr);
        } else {
          console.log('[Email] Cancellation alert sent to owner id:', cancelOwner?.id);
        }
      }
    } catch (err) {
      console.error('Error sending order cancellation emails:', err);
    }
  }
}

export { sendOrderConfirmationEmails } from './resend.service';
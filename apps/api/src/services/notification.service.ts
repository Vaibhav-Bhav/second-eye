import { Resend } from 'resend';
import { sendOfflineInvoiceEmail, sendPrescriptionEmail } from './email.service';

export { sendOfflineInvoiceEmail, sendPrescriptionEmail } from './email.service';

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

export type WhatsAppTemplateParameter =
  | { type: 'text'; text: string }
  | { type: 'image'; image: { link: string } }
  | { type: 'document'; document: { link: string; filename?: string } };

export interface WhatsAppTemplateComponent {
  type: 'header' | 'body' | 'button';
  sub_type?: 'url';
  index?: string;
  parameters: WhatsAppTemplateParameter[];
}

export interface SendWhatsAppTemplateOptions {
  to: string;
  templateName: string;
  languageCode?: string;
  components?: WhatsAppTemplateComponent[];
}

const GRAPH_API_VERSION = 'v25.0';

/**
 * Strips newlines, tabs, and consecutive whitespace (>1 space) so Meta Cloud API
 * never rejects template parameters with error 132018.
 */
export function sanitizeWhatsAppParam(value: unknown, fallback = 'N/A'): string {
  const cleaned = String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.length > 900 ? `${cleaned.slice(0, 897)}...` : cleaned;
}

export function formatWhatsAppPhone(phone: string): string {
  let digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  return digits;
}

export class NotificationService {
  // ============================================================================
  // WHATSAPP TEMPLATES & GENERATOR
  // ============================================================================

  /**
   * Generates formatted WhatsApp preview text for Customer Order Confirmation
   */
  public static generateCustomerOrderWhatsApp(params: CustomerOrderWhatsAppParams): string {
    const trackingUrl = params.trackingUrl || `https://secondeye.in/orders/${params.orderNumber}`;
    return `👓 *SecondEye Opticals*\n\nHi ${params.name}, your order *#${params.orderNumber}* is confirmed!\n\n📦 *Track Order:* ${trackingUrl}\n\nThank you for choosing SecondEye.`;
  }

  /**
   * Generates formatted WhatsApp preview text for Store Owner Alert
   */
  public static generateOwnerOrderAlertWhatsApp(params: OwnerOrderWhatsAppParams): string {
    const adminUrl = params.adminUrl || `https://admin.secondeye.in/orders`;
    return `🚨 *New Order Alert*\nOrder #${params.orderNumber} placed by ${params.name} for ₹${params.total}.\nCheck OMS Admin: ${adminUrl}`;
  }

  /**
   * Generates formatted WhatsApp preview text for Order Cancellation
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
  // WHATSAPP SENDER (META CLOUD API)
  // ============================================================================

  /**
   * Returns deduplicated configured owner WhatsApp numbers formatted for E.164.
   */
  public static getOwnerWhatsAppNumbers(): string[] {
    const candidates = [
      process.env.OWNER_WHATSAPP_NUMBER_1,
      process.env.OWNER_WHATSAPP_NUMBER_2,
      process.env.ADMIN_WHATSAPP_PHONE,
      process.env.OWNER_WHATSAPP_PHONE,
    ];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of candidates) {
      if (!raw) continue;
      const formatted = formatWhatsAppPhone(raw);
      if (formatted && !seen.has(formatted)) {
        seen.add(formatted);
        result.push(formatted);
      }
    }
    return result;
  }

  /**
   * Sends a structured Meta WhatsApp Message Template (`type: "template"`).
   * Required for all business-initiated messages outside the 24h customer window.
   */
  public static async sendTemplateMessage({
    to,
    templateName,
    languageCode = 'en_US',
    components = [],
  }: SendWhatsAppTemplateOptions): Promise<any> {
    const token = process.env.WHATSAPP_CLOUD_API_TOKEN;
    const phoneId = process.env.WHATSAPP_CLOUD_API_PHONE_ID;
    const formattedPhone = formatWhatsAppPhone(to);

    if (!formattedPhone) {
      console.warn(`[WhatsApp] Skipping template "${templateName}" — invalid recipient phone.`);
      return { success: false, skipped: true };
    }

    const sanitizedComponents = components.map((comp) => ({
      ...comp,
      parameters: comp.parameters.map((param) =>
        param.type === 'text'
          ? { type: 'text' as const, text: sanitizeWhatsAppParam(param.text) }
          : param
      ),
    }));

    const payload = {
      messaging_product: 'whatsapp',
      to: formattedPhone,
      type: 'template',
      template: {
        name: templateName,
        language: { code: languageCode },
        ...(sanitizedComponents.length > 0 ? { components: sanitizedComponents } : {}),
      },
    };

    if (!token || !phoneId) {
      console.log(`[WhatsApp Template Preview -> ${formattedPhone}] ${templateName}:`, JSON.stringify(payload));
      return { success: true, simulated: true };
    }

    const response = await fetch(`https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data: any = await response.json().catch(() => ({}));
    if (!response.ok || data?.error) {
      console.error(`[WhatsApp Template Error] ${templateName} -> ${formattedPhone} (${response.status}):`, data);
      throw new Error(data?.error?.message || `WhatsApp Cloud API failed with status ${response.status}`);
    }

    console.log(`[WhatsApp Template Sent] ${templateName} -> ${formattedPhone}:`, data?.messages?.[0]?.id || data);
    return data;
  }

  public async sendTemplateMessage(options: SendWhatsAppTemplateOptions): Promise<any> {
    return NotificationService.sendTemplateMessage(options);
  }

  /**
   * Legacy plain-text sender (only permitted inside an active 24h inbound user window).
   */
  public static async sendTextMessage(phone: string, message: string): Promise<any> {
    const token = process.env.WHATSAPP_CLOUD_API_TOKEN;
    const phoneId = process.env.WHATSAPP_CLOUD_API_PHONE_ID;
    const formattedPhone = formatWhatsAppPhone(phone);

    if (!token || !phoneId) {
      console.log(`[WhatsApp Preview to ${formattedPhone}]:\n${message}`);
      return { success: true, simulated: true };
    }

    try {
      const response = await fetch(`https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneId}/messages`, {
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
   * 1. Customer Online Order Confirmation (`secondeye_order_rich`)
   */
  public async sendWhatsAppConfirmation(phone: string, orderId: string, name: string): Promise<any> {
    return NotificationService.sendTemplateMessage({
      to: phone,
      templateName: 'secondeye_order_rich',
      languageCode: 'en_US',
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: name || 'Customer' },
            { type: 'text', text: orderId },
          ],
        },
        {
          type: 'button',
          sub_type: 'url',
          index: '0',
          parameters: [{ type: 'text', text: orderId }],
        },
      ],
    });
  }

  /**
   * 2. Owner New Order Alert (`secondeye_owner_new_order_alert`)
   */
  public async sendOwnerOrderAlert(ownerPhone: string, orderData: any): Promise<any> {
    const {
      orderNumber,
      customerName,
      customerPhone,
      items = [],
      prescriptionMode = 'Standard',
      grandTotal = 0,
    } = orderData;

    let hasSubmitLater = (prescriptionMode || '').toLowerCase().includes('later');

    const itemSummaries = (items as any[]).map((item: any, idx: number) => {
      const itemName = item.name || item.productName || 'Eyewear Frame';
      const qty = item.quantity || 1;
      const lensPkg = item.lensPackage || item.lensPackageName || item.lens_package || 'Frame Only';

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
        itemPowerMode = 'Attached Rx';
      }

      let itemStr = `${idx + 1}. ${qty}x ${itemName} (Lens: ${lensPkg}, Power: ${itemPowerMode})`;

      const d =
        item.prescriptionDetails ||
        item.prescription?.details ||
        (typeof item.prescription === 'object' &&
        item.prescription !== null &&
        (item.prescription.odSph || item.prescription.osSph || item.prescription.od_sph)
          ? item.prescription
          : null);
      if (d && (d.odSph || d.osSph || d.od_sph || d.os_sph)) {
        const odSph = d.odSph || d.od_sph || '0.00';
        const odCyl = d.odCyl || d.od_cyl || '0.00';
        const odAxis = d.odAxis || d.od_axis || '0';
        const osSph = d.osSph || d.os_sph || '0.00';
        const osCyl = d.osCyl || d.os_cyl || '0.00';
        const osAxis = d.osAxis || d.os_axis || '0';
        itemStr += ` [OD ${odSph}/${odCyl}x${odAxis} | OS ${osSph}/${osCyl}x${osAxis}${d.pd ? ` | PD ${d.pd}` : ''}]`;
      }

      return itemStr;
    });

    const itemsLine = itemSummaries.length > 0 ? itemSummaries.join(' ; ') : 'Standard Eyewear Order';
    const actionNote = hasSubmitLater
      ? 'ATTENTION: Customer opted to submit power later - call customer for details'
      : `Prescription mode: ${prescriptionMode}`;

    return NotificationService.sendTemplateMessage({
      to: ownerPhone,
      templateName: 'secondeye_owner_new_order_alert',
      languageCode: 'en_US',
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: orderNumber },
            { type: 'text', text: customerName || 'Customer' },
            { type: 'text', text: customerPhone || 'N/A' },
            { type: 'text', text: String(grandTotal ?? 0) },
            { type: 'text', text: itemsLine },
            { type: 'text', text: actionNote },
          ],
        },
      ],
    });
  }

  /**
   * 3. Order Status / Shiprocket Update (`secondeye_order_status_update`)
   */
  public static async sendOrderStatusUpdateWhatsApp(
    phone: string,
    params: {
      customerName: string;
      orderNumber: string;
      status: string;
      trackingDetails: string;
    }
  ): Promise<any> {
    return NotificationService.sendTemplateMessage({
      to: phone,
      templateName: 'secondeye_order_status_update',
      languageCode: 'en_US',
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: params.customerName || 'Valued Customer' },
            { type: 'text', text: params.orderNumber },
            { type: 'text', text: params.status },
            { type: 'text', text: params.trackingDetails },
          ],
        },
        {
          type: 'button',
          sub_type: 'url',
          index: '0',
          parameters: [{ type: 'text', text: params.orderNumber }],
        },
      ],
    });
  }

  /**
   * 4. Customer Order Cancellation (`secondeye_order_cancelled_customer`)
   */
  public static async sendOrderCancellationWhatsApp(
    phone: string,
    params: {
      customerName: string;
      orderNumber: string;
      amount: number | string;
      refundNote: string;
    }
  ): Promise<any> {
    return NotificationService.sendTemplateMessage({
      to: phone,
      templateName: 'secondeye_order_cancelled_customer',
      languageCode: 'en_US',
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: params.customerName || 'Valued Customer' },
            { type: 'text', text: params.orderNumber },
            { type: 'text', text: String(params.amount ?? 0) },
            { type: 'text', text: params.refundNote },
          ],
        },
      ],
    });
  }

  /**
   * 5. Owner Order Cancellation Alert (`secondeye_owner_order_cancelled`)
   */
  public static async sendOwnerOrderCancellationWhatsApp(
    ownerPhone: string,
    params: {
      orderNumber: string;
      customerName: string;
      customerPhone: string;
      amount: number | string;
      systemAction: string;
    }
  ): Promise<any> {
    return NotificationService.sendTemplateMessage({
      to: ownerPhone,
      templateName: 'secondeye_owner_order_cancelled',
      languageCode: 'en_US',
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: params.orderNumber },
            { type: 'text', text: params.customerName || 'Valued Customer' },
            { type: 'text', text: params.customerPhone || 'N/A' },
            { type: 'text', text: String(params.amount ?? 0) },
            { type: 'text', text: params.systemAction },
          ],
        },
      ],
    });
  }

  /**
   * 6. Customer Eye Test Booking Confirmation (`secondeye_eye_test_booking_customer`)
   */
  public static async sendEyeTestCustomerWhatsApp(
    phone: string,
    params: {
      patientName: string;
      referenceId: string;
      branchName: string;
      requestedDate: string;
      branchAddress: string;
    }
  ): Promise<any> {
    return NotificationService.sendTemplateMessage({
      to: phone,
      templateName: 'secondeye_eye_test_booking_customer',
      languageCode: 'en_US',
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: params.patientName || 'Patient' },
            { type: 'text', text: params.referenceId },
            { type: 'text', text: params.branchName },
            { type: 'text', text: params.requestedDate },
            { type: 'text', text: params.branchAddress },
          ],
        },
      ],
    });
  }

  /**
   * 7. Owner Eye Test Booking Alert (`secondeye_owner_eye_test_alert`)
   */
  public static async sendEyeTestOwnerWhatsApp(
    ownerPhone: string,
    params: {
      referenceId: string;
      patientName: string;
      patientPhone: string;
      branchName: string;
      requestedDate: string;
      concerns: string;
    }
  ): Promise<any> {
    return NotificationService.sendTemplateMessage({
      to: ownerPhone,
      templateName: 'secondeye_owner_eye_test_alert',
      languageCode: 'en_US',
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: params.referenceId },
            { type: 'text', text: params.patientName || 'Patient' },
            { type: 'text', text: params.patientPhone || 'N/A' },
            { type: 'text', text: params.branchName },
            { type: 'text', text: params.requestedDate },
            { type: 'text', text: params.concerns || 'None specified' },
          ],
        },
      ],
    });
  }

  /**
   * 8. POS / Tax Invoice PDF Share (`secondeye_pos_invoice_pdf`)
   */
  public static async sendPosInvoicePdfWhatsApp(
    phone: string,
    params: {
      pdfUrl: string;
      filename: string;
      customerName: string;
      orderNumber: string;
      grandTotal: number | string;
      paymentStatus: string;
    }
  ): Promise<any> {
    return NotificationService.sendTemplateMessage({
      to: phone,
      templateName: 'secondeye_pos_invoice_pdf',
      languageCode: 'en_US',
      components: [
        {
          type: 'header',
          parameters: [
            {
              type: 'document',
              document: {
                link: params.pdfUrl,
                filename: params.filename,
              },
            },
          ],
        },
        {
          type: 'body',
          parameters: [
            { type: 'text', text: params.customerName || 'Customer' },
            { type: 'text', text: params.orderNumber },
            { type: 'text', text: String(params.grandTotal ?? 0) },
            { type: 'text', text: params.paymentStatus },
          ],
        },
      ],
    });
  }

  /**
   * 9. Eye Prescription Report PDF Share (`secondeye_prescription_report_pdf`)
   */
  public static async sendPrescriptionPdfWhatsApp(
    phone: string,
    params: {
      pdfUrl: string;
      filename: string;
      patientName: string;
      prescriptionRef: string;
      examDate: string;
      odPower: string;
      osPower: string;
      pd: string;
    }
  ): Promise<any> {
    return NotificationService.sendTemplateMessage({
      to: phone,
      templateName: 'secondeye_prescription_report_pdf',
      languageCode: 'en_US',
      components: [
        {
          type: 'header',
          parameters: [
            {
              type: 'document',
              document: {
                link: params.pdfUrl,
                filename: params.filename,
              },
            },
          ],
        },
        {
          type: 'body',
          parameters: [
            { type: 'text', text: params.patientName || 'Valued Patient' },
            { type: 'text', text: params.prescriptionRef },
            { type: 'text', text: params.examDate },
            { type: 'text', text: params.odPower },
            { type: 'text', text: params.osPower },
            { type: 'text', text: params.pd },
          ],
        },
      ],
    });
  }

  /**
   * 10. Prescription Review / Verification Update (`secondeye_prescription_update`)
   */
  public static async sendPrescriptionUpdateWhatsApp(
    phone: string,
    params: {
      customerName: string;
      orderNumber: string;
      status: string;
      labNote: string;
    }
  ): Promise<any> {
    return NotificationService.sendTemplateMessage({
      to: phone,
      templateName: 'secondeye_prescription_update',
      languageCode: 'en_US',
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: params.customerName || 'Valued Customer' },
            { type: 'text', text: params.orderNumber },
            { type: 'text', text: params.status },
            { type: 'text', text: params.labNote },
          ],
        },
        {
          type: 'button',
          sub_type: 'url',
          index: '0',
          parameters: [{ type: 'text', text: params.orderNumber }],
        },
      ],
    });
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
   * 3. Prescription Ready Notification to Customer (< 25 KB lightweight template)
   */
  public static async sendPrescriptionReadyEmail(customerEmail: string, rxData: any): Promise<void> {
    try {
      const {
        patientName = 'Valued Patient',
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
        downloadUrl,
      } = rxData;

      await sendPrescriptionEmail({
        customerEmail,
        patientName,
        prescriptionRef,
        sphOd: sphOD,
        cylOd: cylOD,
        axisOd: axisOD,
        addOd: addOD,
        sphOs: sphOS,
        cylOs: cylOS,
        axisOs: axisOS,
        addOs: addOS,
        pd,
        notes,
        downloadUrl,
      });
    } catch (err) {
      console.error('Error sending prescription ready email:', err);
    }
  }

  public static async sendPrescriptionEmail(params: any): Promise<void> {
    return sendPrescriptionEmail(params);
  }

  /**
   * 4. Offline / Digital Tax Invoice to Customer (< 25 KB lightweight template)
   */
  public static async sendOfflineInvoiceEmail(customerEmail: string, invoiceData: any): Promise<void> {
    try {
      if (invoiceData && typeof invoiceData === 'object' && !invoiceData.customerEmail) {
        invoiceData.customerEmail = customerEmail;
      }
      await sendOfflineInvoiceEmail(invoiceData);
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
import { Resend } from 'resend';

// Initialize Resend
export const resend = new Resend(process.env.RESEND_API_KEY || 're_mock_key');

export class NotificationService {
  /**
   * Send WhatsApp plain text message via WhatsApp Cloud API
   */
  public static async sendTextMessage(phone: string, message: string) {
    const token = process.env.WHATSAPP_CLOUD_API_TOKEN;
    const phoneId = process.env.WHATSAPP_CLOUD_API_PHONE_ID;

    let formattedPhone = phone.replace(/\D/g, '');
    if (formattedPhone.length === 10) {
      formattedPhone = `91${formattedPhone}`;
    }

    if (!token || !phoneId) {
      console.log('Notice: WhatsApp API credentials missing. Offline invoice message preview:\n', message);
      return;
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
    } catch (error) {
      console.error('Error sending WhatsApp message:', error);
    }
  }

  public async sendTextMessage(phone: string, message: string) {
    return NotificationService.sendTextMessage(phone, message);
  }

  /**
   * Send WhatsApp Confirmation using WhatsApp Cloud API
   */
  public async sendWhatsAppConfirmation(phone: string, orderId: string, name: string) {
    const token = process.env.WHATSAPP_CLOUD_API_TOKEN;
    const phoneId = process.env.WHATSAPP_CLOUD_API_PHONE_ID;

    if (!token || !phoneId) {
      throw new Error('WhatsApp API credentials missing.');
    }

    try {
      const response = await fetch(`https://graph.facebook.com/v25.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          "messaging_product": "whatsapp",
          "to": phone,
          "type": "template",
          "template": {
            "name": "secondeye_order_rich",
            "language": {
              "code": "en_US"
            },
            "components": [
              {
                "type": "header",
                "parameters": [
                  {
                    "type": "image",
                    "image": {
                      "link": "https://img.freepik.com/free-vector/bird-colorful-logo-gradient-vector_343694-1365.jpg"
                    }
                  }
                ]
              },
              {
                "type": "body",
                "parameters": [
                  {
                    "type": "text",
                    "text": name
                  },
                  {
                    "type": "text",
                    "text": orderId
                  }
                ]
              }
            ]
          }
        })
      });

      const data = await response.json();
      console.log('WhatsApp Meta Graph API Response:', data);
    } catch (error) {
      console.error('Error sending WhatsApp message:', error);
    }
  }

  /**
   * Send WhatsApp Owner Order Alert
   */
  public async sendOwnerOrderAlert(ownerPhone: string, orderData: any) {
    const token = process.env.WHATSAPP_CLOUD_API_TOKEN;
    const phoneId = process.env.WHATSAPP_CLOUD_API_PHONE_ID;

    const {
      orderNumber,
      customerName,
      customerPhone,
      items = [],
      prescriptionMode = 'Standard',
      grandTotal,
    } = orderData;

    // Check if customer opted to submit power later
    const isSubmitLater =
      (prescriptionMode || '').toLowerCase().includes('later') ||
      items.some((i: any) =>
        (i.prescriptionType || i.prescription_type || '').toLowerCase().includes('later')
      );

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

    let formattedPhone = ownerPhone.replace(/\D/g, '');
    if (formattedPhone.length === 10) {
      formattedPhone = `91${formattedPhone}`;
    }

    console.log(`[Owner Alert] Preparing WhatsApp alert for ${formattedPhone}, Order #${orderNumber}`);

    if (!token || !phoneId) {
      console.log('Notice: WhatsApp API credentials missing. Owner WhatsApp Alert preview:\n', messageText);
      return;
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
            body: messageText,
          },
        }),
      });

      const data = await response.json();
      console.log('Owner WhatsApp Alert Meta Response:', data);
    } catch (error) {
      console.error('Error sending Owner WhatsApp Alert:', error);
    }
  }

  /**
   * Send Email Receipt using Resend SDK
   */
  public async sendOrderEmail(email: string, orderData: any) {
    try {
      // Added a fallback to an empty array so map() doesn't crash during basic testing
      const { customerName, orderId, items = [], subtotal = 0, shipping = 0, total = 0, shippingAddress = {} } = orderData; 
      
      const itemsHtml = items.map((item: any) => {
        let prescriptionHtml = '';
        if (item.prescription_id || item.prescription) {
          const sphOD = item.prescription?.odSph || item.prescription?.details?.odSph || item.prescription?.od_sph || 0;
          const sphOS = item.prescription?.osSph || item.prescription?.details?.osSph || item.prescription?.os_sph || 0;
          prescriptionHtml = `<p style="margin: 4px 0; font-size: 12px; color: #6b7280; font-weight: 500;">Prescription: OD ${sphOD} | OS ${sphOS}</p>`;
        }

        return `
          <div style="display: flex; margin-bottom: 16px; border-bottom: 1px solid #e5e7eb; padding-bottom: 16px;">
            <img src="${item.imageUrl || ''}" alt="${item.name}" style="width: 80px; height: 80px; object-fit: cover; border-radius: 8px; margin-right: 16px;" />
            <div style="flex: 1;">
              <h4 style="margin: 0 0 4px 0; color: #111827;">${item.name}</h4>
              ${prescriptionHtml}
              <p style="margin: 0; font-size: 14px; color: #4b5563;">Qty: ${item.quantity}</p>
            </div>
            <div style="font-weight: bold; color: #111827;">
              ₹${item.price}
            </div>
          </div>
        `;
      }).join('');

      const html = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
          <div style="text-align: center; padding: 24px 0;">
            <img src="https://secondeye.com/logo.png" alt="SecondEye Logo" style="height: 40px;" />
          </div>
          
          <div style="background-color: #111827; color: white; padding: 24px; text-align: center; border-radius: 8px 8px 0 0;">
            <h2 style="margin: 0; font-size: 20px;">Thank you for your order!</h2>
            <p style="margin: 8px 0 0 0; font-size: 14px;">It will be dispatched from our end within 2 Days.</p>
          </div>

          <div style="padding: 24px; border: 1px solid #e5e7eb; border-top: none;">
            <div style="margin-bottom: 24px;">
              <h3 style="margin: 0 0 8px 0;">Order Details</h3>
              <p style="margin: 0; color: #4b5563;">Customer: <strong>${customerName || 'Customer'}</strong></p>
              <p style="margin: 4px 0 0 0; color: #4b5563;">Order ID: <strong>#${orderId}</strong></p>
            </div>

            <div style="margin-bottom: 24px;">
              ${itemsHtml}
            </div>

            <div style="margin-bottom: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb;">
              <h3 style="margin: 0 0 16px 0;">Order Summary</h3>
              <div style="display: flex; justify-content: space-between; margin-bottom: 8px; color: #4b5563;">
                <span>Subtotal</span>
                <span> ₹${subtotal}</span>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 8px; color: #4b5563;">
                <span>Shipping</span>
                <span> ₹${shipping}</span>
              </div>
              <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 16px; margin-top: 16px; padding-top: 16px; border-top: 1px solid #e5e7eb; color: #111827;">
                <span>Total</span>
                <span> ₹${total}</span>
              </div>
            </div>

            <div style="background-color: #f9fafb; padding: 16px; border-radius: 8px;">
              <h3 style="margin: 0 0 8px 0; font-size: 16px; color: #111827;">Customer Information</h3>
              <p style="margin: 0; color: #4b5563;">
                <strong>Shipping Address:</strong><br/>
                ${shippingAddress.street || ''}<br/>
                ${shippingAddress.city || ''}, ${shippingAddress.state || ''} ${shippingAddress.zipCode || ''}<br/>
                ${shippingAddress.country || ''}
              </p>
            </div>
          </div>

          <div style="text-align: center; padding: 24px; color: #6b7280; font-size: 12px;">
            <p style="margin: 0 0 8px 0;">Need help? WhatsApp us at <a href="https://wa.me/919876543210" style="color: #111827;">+91 98765 43210</a></p>
            <p style="margin: 0;">Follow us on <a href="#" style="color: #111827;">Instagram</a> | <a href="#" style="color: #111827;">Facebook</a></p>
          </div>
        </div>
      `;

      await resend.emails.send({
        from: 'SecondEye OMS <onboarding@resend.dev>',
        to: email,
        subject: `Your SecondEye Order #${orderId} is Confirmed!`,
        html: html,
      });

      console.log(`Email receipt sent to ${email}`);
    } catch (error) {
      console.error('Error sending email:', error);
    }
  }
}
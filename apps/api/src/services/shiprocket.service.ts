import axios from 'axios';

const BASE_URL = 'https://apiv2.shiprocket.in/v1/external';

function sanitizeShiprocketPhone(phoneInput?: string | null): string {
  if (!phoneInput) return '9999999999';
  let digits = String(phoneInput).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length > 10) {
    digits = digits.slice(-10);
  }
  return /^[6-9]\d{9}$/.test(digits) ? digits : (digits.length === 10 ? digits : '9999999999');
}

function sanitizeShiprocketPincode(pinInput?: string | null): string {
  if (!pinInput) return '110001';
  const clean = String(pinInput).replace(/\D/g, '').trim();
  return /^[1-9][0-9]{5}$/.test(clean) ? clean : '110001';
}

function sanitizeShiprocketText(textInput?: string | null, fallback = 'City'): string {
  if (!textInput) return fallback;
  const clean = String(textInput).replace(/[^a-zA-Z\s.-]/g, '').trim();
  return clean.length >= 2 ? clean : fallback;
}

export class ShiprocketService {
  private token: string | null = null;
  private tokenExpiry: number = 0;

  private async getAuthToken(): Promise<string> {
    const email = process.env.SHIPROCKET_EMAIL;
    const password = process.env.SHIPROCKET_PASSWORD;

    if (!email || !password) {
      throw new Error('SHIPROCKET_CREDENTIALS_MISSING: SHIPROCKET_EMAIL or SHIPROCKET_PASSWORD is not configured.');
    }

    // Reuse token if still valid (valid for 10 days, refresh after 8)
    if (this.token && Date.now() < this.tokenExpiry) {
      return this.token;
    }

    const res = await axios.post(`${BASE_URL}/auth/login`, {
      email,
      password,
    });

    if (!res.data?.token) {
      throw new Error(`Shiprocket auth failed: ${JSON.stringify(res.data)}`);
    }

    this.token = res.data.token;
    this.tokenExpiry = Date.now() + 8 * 24 * 60 * 60 * 1000;
    return this.token!;
  }

  async checkCourierServiceability(deliveryPincode: string) {
    const token = await this.getAuthToken();
    const pickupPincode = process.env.SHIPROCKET_PICKUP_PINCODE || '411014';

    const url = `${BASE_URL}/courier/serviceability/`;
    const response = await axios.get(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      params: {
        pickup_postcode: pickupPincode,
        delivery_postcode: deliveryPincode,
        weight: '0.5',
        cod: '0',
      },
    });

    const data = response.data?.data;
    const couriers = data?.available_courier_companies || [];

    // If no couriers service this pincode, it is genuinely NOT serviceable or invalid
    if (!couriers || couriers.length === 0) {
      return {
        serviceable: false,
        message: 'Delivery currently unavailable for this pincode.',
      };
    }

    // Pick the courier with the fastest estimated delivery
    const sortedCouriers = [...couriers].sort((a: any, b: any) => {
      const daysA = parseInt(a.estimated_delivery_days, 10) || 99;
      const daysB = parseInt(b.estimated_delivery_days, 10) || 99;
      return daysA - daysB;
    });

    const bestCourier = sortedCouriers[0];
    const estimatedDays = parseInt(bestCourier.estimated_delivery_days, 10) || 4;

    // Format real delivery date based on Shiprocket ETD
    let formattedDate = bestCourier.etd;
    if (!formattedDate || isNaN(Date.parse(formattedDate))) {
      const date = new Date();
      date.setDate(date.getDate() + estimatedDays);
      formattedDate = date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } else {
      formattedDate = new Date(bestCourier.etd).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }

    return {
      serviceable: true,
      courierName: bestCourier.courier_name,
      estimatedDeliveryDays: estimatedDays,
      estimatedDate: formattedDate,
      city: bestCourier.city || data?.destination_city || '',
      state: bestCourier.state || data?.destination_state || '',
    };
  }

  // Legacy & static helpers
  static async checkServiceability(deliveryPostcode: string) {
    return shiprocketService.checkCourierServiceability(deliveryPostcode);
  }

  static async createOrder(orderRecord: any, addressRecord: any, items: any[]) {
    return shiprocketService.createOrder(orderRecord, addressRecord, items);
  }

  async createOrder(orderRecord: any, addressRecord: any, items: any[]) {
    const token = await this.getAuthToken();
    const address = Array.isArray(addressRecord) ? addressRecord[0] : (addressRecord || {});

    const rawFullName = (address.full_name || orderRecord.users?.full_name || 'Customer').trim();
    const nameParts = rawFullName.split(/\s+/);
    const firstName = nameParts[0] || 'Customer';
    const lastName = nameParts.slice(1).join(' ') || '';

    const shiprocketPaymentMethod =
      orderRecord.payment_method?.toUpperCase() === 'COD' ? 'COD' : 'Prepaid';

    const payload = {
      order_id: orderRecord.order_number || orderRecord.id,
      order_date: new Date(orderRecord.created_at || Date.now()).toISOString().split('T')[0],
      pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION || 'Primary',
      billing_customer_name: firstName,
      billing_last_name: lastName,
      billing_address: address.address_line1 || address.address || 'Address Line 1',
      billing_address_2: address.address_line2 || '',
      billing_city: sanitizeShiprocketText(address.city, 'City'),
      billing_pincode: sanitizeShiprocketPincode(address.pincode || address.pin_code),
      billing_state: sanitizeShiprocketText(address.state, 'State'),
      billing_country: 'India',
      billing_email: orderRecord.users?.email || 'customer@secondeye.in',
      billing_phone: sanitizeShiprocketPhone(address.phone || orderRecord.users?.phone),
      shipping_is_billing: true,
      order_items: (items || []).map((item: any) => {
        const productName =
          item.custom_name ||
          item.custom_item_name ||
          item.products?.product_name ||
          item.product_variants?.products?.product_name ||
          item.productName ||
          item.product_name ||
          'Eyewear Frame';
        const color = item.product_variants?.color || item.color;
        const name = color ? `${productName} - ${color}` : productName;
        const sku = item.product_variants?.sku || item.sku || 'EYEWEAR-CUSTOM';
        const units = Number(item.quantity || 1);
        const sellingPrice = Number(item.unit_price || item.total_price || 0);

        return {
          name,
          sku,
          units,
          selling_price: sellingPrice,
        };
      }),
      payment_method: shiprocketPaymentMethod,
      sub_total: Number(orderRecord.grand_total ?? orderRecord.subtotal ?? 0),
      length: 18,
      breadth: 10,
      height: 6,
      weight: 0.3,
    };

    const res = await axios.post(`${BASE_URL}/orders/create/adhoc`, payload, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    return res.data;
  }

  static async trackShipment(awbOrShipmentId: string) {
    return shiprocketService.trackShipment(awbOrShipmentId);
  }

  async trackShipment(awbOrShipmentId: string) {
    try {
      const token = await this.getAuthToken();
      const res = await axios.get(`${BASE_URL}/courier/track/awb/${encodeURIComponent(awbOrShipmentId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data?.tracking_data?.shipment_track_activities || [];
    } catch (err: any) {
      console.error('[Shiprocket] trackShipment error:', err.message || err);
      return null;
    }
  }

  static async cancelOrder(shiprocketOrderId: number | string): Promise<boolean> {
    return shiprocketService.cancelOrder(shiprocketOrderId);
  }

  async cancelOrder(shiprocketOrderId: number | string): Promise<boolean> {
    try {
      const token = await this.getAuthToken();
      const res = await axios.post(
        `${BASE_URL}/orders/cancel`,
        { ids: [Number(shiprocketOrderId)] },
        {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );
      return res.status === 200;
    } catch (error) {
      console.error('[Shiprocket] Error cancelling order:', error);
      return false;
    }
  }
}

export const shiprocketService = new ShiprocketService();

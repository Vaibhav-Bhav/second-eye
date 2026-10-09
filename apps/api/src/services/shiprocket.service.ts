import { env } from '../config/env';

const BASE_URL = 'https://apiv2.shiprocket.in/v1/external';

export class ShiprocketService {
  private static token: string | null = null;
  private static tokenExpiry: Date | null = null;

  // 1. Authenticate & cache token (Tokens usually last 10 days)
  private static async getToken(): Promise<string> {
    if (this.token && this.tokenExpiry && new Date() < this.tokenExpiry) {
      return this.token;
    }

    if (!env.SHIPROCKET_EMAIL || !env.SHIPROCKET_PASSWORD) {
      throw new Error('Shiprocket credentials are not configured in environment variables (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD)');
    }

    const response = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: env.SHIPROCKET_EMAIL,
        password: env.SHIPROCKET_PASSWORD,
      }),
    });

    if (!response.ok) {
      const errBody = await response.text();
      console.error('Shiprocket Authentication Failed:', response.status, errBody);
      throw new Error('Shiprocket Authentication Failed');
    }

    const data = await response.json();
    this.token = data.token;
    // Set expiry to 9 days to be safe
    this.tokenExpiry = new Date(new Date().getTime() + 9 * 24 * 60 * 60 * 1000); 

    return this.token!;
  }

  // 2. Create the Shipment Order
  public static async createOrder(orderRecord: any, addressRecord: any, items: any[]) {
    const token = await this.getToken();

    const address = Array.isArray(addressRecord) ? addressRecord[0] : (addressRecord || {});

    // Mapping SecondEye Schema to Shiprocket Payload
    const payload = {
      order_id: orderRecord.order_number || orderRecord.id, // e.g., SE-1772654321-ABCD
      order_date: new Date(orderRecord.created_at || Date.now()).toISOString().split('T')[0], // YYYY-MM-DD
      pickup_location: env.SHIPROCKET_PICKUP_LOCATION || 'Primary',
      billing_customer_name: address.full_name || orderRecord.users?.full_name || 'Customer',
      billing_last_name: '', // Shiprocket requires this, leave empty if not split
      billing_address: address.address_line1 || address.address || 'Address Line 1',
      billing_address_2: address.address_line2 || '',
      billing_city: address.city || 'City',
      billing_pincode: address.pincode || address.pin_code || '110001',
      billing_state: address.state || 'State',
      billing_country: 'India',
      billing_email: orderRecord.users?.email || 'customer@secondeye.com',
      billing_phone: address.phone || orderRecord.users?.phone || '9999999999',
      shipping_is_billing: true, // Assuming shipping = billing for now
      order_items: (items || []).map((item: any) => {
        const productName =
          item.products?.product_name ||
          item.product_variants?.products?.product_name ||
          item.productName ||
          item.product_name ||
          'Eyewear Frame';
        const color = item.product_variants?.color || item.color;
        const name = color ? `${productName} - ${color}` : productName;
        const sku = item.product_variants?.sku || item.sku || 'SKU-ITEM';
        const units = Number(item.quantity || 1);
        const sellingPrice = Number(item.unit_price || item.total_price || 0);

        return {
          name,
          sku,
          units,
          selling_price: sellingPrice,
        };
      }),
      payment_method: orderRecord.payment_status === 'Success' ? 'Prepaid' : 'COD',
      sub_total: Number(orderRecord.grand_total ?? orderRecord.subtotal ?? 0),
      length: 18, // Standard glasses box dimensions in cm
      breadth: 10,
      height: 6,
      weight: 0.3, // Standard weight in kg
    };

    const response = await fetch(`${BASE_URL}/orders/create/adhoc`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const result = await response.json();

    if (!response.ok) {
      console.error('Shiprocket Error:', result);
      throw new Error(result.message || 'Failed to push order to Shiprocket');
    }

    return result; // Returns Shiprocket order_id and shipment_id
  }

  // 3. Track Shipment using courier AWB
  public static async trackShipment(awbOrShipmentId: string) {
    try {
      const token = await this.getToken();
      const response = await fetch(`${BASE_URL}/courier/track/awb/${encodeURIComponent(awbOrShipmentId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        console.warn(`[Shiprocket] Track request returned status ${response.status}`);
        return null;
      }
      const data = await response.json();
      return data.tracking_data?.shipment_track_activities || [];
    } catch (err: any) {
      console.error('[Shiprocket] trackShipment error:', err.message || err);
      return null;
    }
  }

  // 4. Cancel Order in Shiprocket
  public static async cancelOrder(shiprocketOrderId: number | string): Promise<boolean> {
    try {
      const token = await this.getToken();
      const response = await fetch(`${BASE_URL}/orders/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids: [Number(shiprocketOrderId)] }),
      });

      if (!response.ok) {
        console.error('[Shiprocket] Failed to cancel order in Shiprocket:', await response.text());
        return false;
      }
      console.log(`[Shiprocket] Order ${shiprocketOrderId} successfully cancelled in Shiprocket.`);
      return true;
    } catch (error) {
      console.error('[Shiprocket] Error cancelling order:', error);
      return false;
    }
  }

  // 5. Courier Serviceability
  public static async checkServiceability(
    deliveryPostcode: string,
    pickupPostcode = '411014',
    weight = 0.5,
    cod = 0
  ) {
    try {
      const token = await this.getToken();
      const url = `${BASE_URL}/courier/serviceability/?pickup_postcode=${encodeURIComponent(
        pickupPostcode
      )}&delivery_postcode=${encodeURIComponent(deliveryPostcode)}&weight=${weight}&cod=${cod}`;

      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        console.warn(`[Shiprocket] Serviceability API returned status ${response.status}`);
        return null;
      }

      const data = await response.json();
      return data?.data || data;
    } catch (err: any) {
      console.warn('[Shiprocket] checkServiceability error:', err.message || err);
      return null;
    }
  }
}


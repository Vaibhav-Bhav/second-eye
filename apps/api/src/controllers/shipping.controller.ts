import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ShiprocketService, shiprocketService } from '../services/shiprocket.service';
import { ApiError } from '../middleware/error.middleware';
import { NotificationService } from '../services/notification.service';

export const createShipment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orderId = req.body.orderId || req.body.order_id || req.params.orderId || req.params.id;

    if (!orderId) {
      throw new ApiError(400, 'BAD_REQUEST', 'Order ID is required');
    }

    // 1. Fetch full order with customer, address, and item relations
    const { data: order, error } = await supabaseAdmin
      .from('orders')
      .select(`
        *,
        users(email, full_name, phone),
        addresses(*),
        order_items(
          *,
          product_variants(sku, color, products(product_name))
        )
      `)
      .eq('id', orderId)
      .single();

    if (error || !order) {
      throw new ApiError(404, 'NOT_FOUND', 'Order not found');
    }

    // 2. Call Shiprocket API
    console.log(`[Shiprocket] Pushing order ${order.order_number} to Shiprocket...`);
    let shiprocketData: any;
    try {
      shiprocketData = await ShiprocketService.createOrder(
        order,
        order.addresses,
        order.order_items
      );
    } catch (shipErr: any) {
      console.error('[Shiprocket API Error]:', shipErr.response?.data || shipErr.message);
      const resData = shipErr.response?.data;
      if (resData?.errors && typeof resData.errors === 'object') {
        const errorDetails = Object.entries(resData.errors)
          .map(([field, msgs]: [string, any]) => {
            const cleanField = field.replace(/^billing_|^shipping_/, '').replace(/_/g, ' ');
            const msgStr = Array.isArray(msgs) ? msgs.join(', ') : String(msgs);
            return `${cleanField}: ${msgStr}`;
          })
          .join('; ');
        throw new ApiError(422, 'SHIPROCKET_VALIDATION_ERROR', `Shiprocket rejected shipping address: ${errorDetails}`);
      }
      const genericMsg = resData?.message || resData?.error || shipErr.message || 'Failed to create shipment on Shiprocket';
      throw new ApiError(shipErr.response?.status || 422, 'SHIPROCKET_ERROR', genericMsg);
    }

    console.log('[Shiprocket] Order created successfully:', shiprocketData);

    // 3. Update database with REAL Shiprocket shipment_id and AWB (null until courier assigned)
    const { data: updatedOrder, error: updateError } = await supabaseAdmin
      .from('orders')
      .update({
        order_status: 'Shipped',
        shipment_id: String(shiprocketData.shipment_id),
        awb_code: shiprocketData.awb_code || null
      })
      .eq('id', orderId)
      .select()
      .single();

    if (updateError) {
      throw new ApiError(500, 'UPDATE_ERROR', updateError.message);
    }

    // Notify customer of dispatch via WhatsApp Template (`secondeye_order_status_update`)
    const shipUsers = Array.isArray(order.users) ? order.users[0] : order.users;
    const shipAddr = Array.isArray(order.addresses) ? order.addresses[0] : order.addresses;
    const customerPhone = shipUsers?.phone || shipAddr?.phone || '';
    const customerName = shipUsers?.full_name || shipAddr?.full_name || 'Valued Customer';
    if (customerPhone) {
      const trackingDetails = shiprocketData.awb_code
        ? `AWB: ${shiprocketData.awb_code} (Courier assigned via Shiprocket)`
        : `Shipment #${shiprocketData.shipment_id} scheduled for courier pickup`;
      NotificationService.sendOrderStatusUpdateWhatsApp(customerPhone, {
        customerName,
        orderNumber: order.order_number,
        status: 'Shipped',
        trackingDetails,
      }).catch((waErr) => console.error('[Shiprocket Create WhatsApp Error]:', waErr));
    }

    return res.status(200).json({
      success: true,
      message: 'Shipment created successfully on Shiprocket',
      data: {
        shipmentId: shiprocketData.shipment_id,
        orderId: shiprocketData.order_id,
        order: updatedOrder
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/v1/shipping/track/:orderId
 * Fetches tracking information for an order.
 * If courier AWB exists, pulls live activities from Shiprocket.
 * Falls back to order milestone steps if live scans aren't available yet.
 */
export const getOrderTracking = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orderId = req.params.orderId || req.params.id;

    if (!orderId) {
      throw new ApiError(400, 'BAD_REQUEST', 'Order ID is required');
    }

    // Fetch order from Supabase
    const { data: order, error } = await supabaseAdmin
      .from('orders')
      .select('id, user_id, order_number, order_status, awb_code, created_at, shipment_id')
      .eq('id', orderId)
      .single();

    if (error || !order) {
      throw new ApiError(404, 'NOT_FOUND', 'Order not found');
    }

    const currentUser = req.user;
    if (currentUser && currentUser.role === 'Customer' && order.user_id !== currentUser.id) {
      throw new ApiError(403, 'FORBIDDEN', 'Access denied to this order tracking.');
    }

    const awbCode = order.awb_code;
    let activities: Array<{
      status: string;
      date: string;
      location?: string;
      description?: string;
    }> = [];

    const isRealCourierAwb = Boolean(awbCode && !awbCode.startsWith('SR-') && !awbCode.startsWith('SE-AWB-'));

    if (isRealCourierAwb && awbCode) {
      const shiprocketActivities = await ShiprocketService.trackShipment(awbCode);
      if (Array.isArray(shiprocketActivities) && shiprocketActivities.length > 0) {
        activities = shiprocketActivities.map((act: any) => ({
          status: act.activity || act.status || 'In Transit',
          date: act.date || new Date().toLocaleString('en-IN'),
          location: act.location || '',
          description: act.sr_status_label || act.activity || 'Shipment status updated'
        }));
      }
    }

    // If no real courier activities exist yet, generate milestone fallback based on order_status
    if (activities.length === 0) {
      const orderDate = new Date(order.created_at || Date.now());
      const formattedDate = orderDate.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });

      const milestones: Record<string, Array<{ status: string; date: string; location?: string; description?: string }>> = {
        'Confirmed': [
          {
            status: 'Order Confirmed',
            date: formattedDate,
            location: 'SecondEye System',
            description: 'Order confirmed and verified. Preparing for lens laboratory processing.'
          }
        ],
        'Processing': [
          {
            status: 'Optical Lab Processing',
            date: formattedDate,
            location: 'Central Optical Lab',
            description: 'Lenses being crafted and customized to prescription specifications.'
          },
          {
            status: 'Order Confirmed',
            date: formattedDate,
            location: 'SecondEye System',
            description: 'Order confirmed and verified.'
          }
        ],
        'Ready for Dispatch': [
          {
            status: 'Packed & Quality Verified',
            date: formattedDate,
            location: 'Dispatch Hub',
            description: 'Passed 5-point alignment & UV inspection. Sealed in protective eyewear case.'
          },
          {
            status: 'Optical Lab Processing',
            date: formattedDate,
            location: 'Central Optical Lab',
            description: 'Lenses crafted and mounted.'
          },
          {
            status: 'Order Confirmed',
            date: formattedDate,
            location: 'SecondEye System',
            description: 'Order confirmed and verified.'
          }
        ],
        'Shipped': [
          {
            status: 'In Transit',
            date: formattedDate,
            location: 'Courier Express Hub',
            description: awbCode ? `Handed over to delivery partner (AWB: ${awbCode}). In transit to delivery address.` : 'Handed over to express courier partner.'
          },
          {
            status: 'Packed & Ready for Dispatch',
            date: formattedDate,
            location: 'Dispatch Hub',
            description: 'Package boxed and manifest generated.'
          },
          {
            status: 'Order Confirmed',
            date: formattedDate,
            location: 'SecondEye System',
            description: 'Order confirmed and verified.'
          }
        ],
        'Delivered': [
          {
            status: 'Delivered',
            date: formattedDate,
            location: 'Customer Address',
            description: 'Package delivered successfully to recipient.'
          },
          {
            status: 'Out for Delivery',
            date: formattedDate,
            location: 'Local Delivery Station',
            description: 'Package out with delivery agent.'
          },
          {
            status: 'In Transit',
            date: formattedDate,
            location: 'Courier Express Hub',
            description: 'Dispatched through courier network.'
          },
          {
            status: 'Order Confirmed',
            date: formattedDate,
            location: 'SecondEye System',
            description: 'Order confirmed.'
          }
        ]
      };

      activities = milestones[order.order_status] || [
        {
          status: `Status: ${order.order_status}`,
          date: formattedDate,
          location: 'SecondEye Optical',
          description: `Order is currently in ${order.order_status} stage.`
        }
      ];
    }

    return res.status(200).json({
      success: true,
      data: {
        orderId: order.id,
        orderNumber: order.order_number,
        orderStatus: order.order_status,
        awbCode: order.awb_code,
        shipmentId: order.shipment_id,
        activities
      }
    });
  } catch (err) {
    next(err);
  }
};

// Alias for backwards compatibility with any existing mock callers
export const createMockShipment = createShipment;

/**
 * POST /api/v1/shipping/webhook
 * Receives Shiprocket webhook events (e.g. order.awb_assigned, tracking updates)
 * and updates orders table with real courier awb_code and delivery status.
 */
export const handleShippingWebhook = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const payload = req.body || {};
    console.log('[Shiprocket Webhook] Received payload:', JSON.stringify(payload));

    const shipmentId = payload.shipment_id ? String(payload.shipment_id) : null;
    const awbCode = payload.awb || payload.awb_code || payload.current_awb || null;
    const orderNumberOrId = payload.order_id ? String(payload.order_id) : null;
    const courierStatus = payload.current_status || payload.status || null;

    if (!awbCode && !courierStatus) {
      return res.status(200).json({ success: true, message: 'No AWB or status update in payload' });
    }

    const updateFields: Record<string, any> = {};
    if (awbCode) {
      updateFields.awb_code = awbCode;
    }
    if (courierStatus) {
      const lower = courierStatus.toLowerCase();
      if (lower.includes('deliver')) {
        updateFields.order_status = 'Delivered';
      } else if (lower.includes('in transit') || lower.includes('out for delivery') || lower.includes('shipped')) {
        updateFields.order_status = 'Shipped';
      }
    }

    let matchedOrder = null;

    if (shipmentId) {
      const { data } = await supabaseAdmin
        .from('orders')
        .update(updateFields)
        .eq('shipment_id', shipmentId)
        .select('id, order_number, awb_code, order_status')
        .single();
      matchedOrder = data;
    }

    if (!matchedOrder && orderNumberOrId) {
      const { data } = await supabaseAdmin
        .from('orders')
        .update(updateFields)
        .or(`order_number.eq.${orderNumberOrId},id.eq.${orderNumberOrId}`)
        .select('id, order_number, awb_code, order_status')
        .single();
      matchedOrder = data;
    }

    console.log('[Shiprocket Webhook] Successfully processed order update:', matchedOrder);

    if (matchedOrder?.id && (updateFields.order_status || updateFields.awb_code)) {
      const { data: orderContact } = await supabaseAdmin
        .from('orders')
        .select('order_number, order_status, awb_code, users(full_name, phone), addresses(full_name, phone)')
        .eq('id', matchedOrder.id)
        .maybeSingle();

      const u = Array.isArray(orderContact?.users) ? orderContact?.users[0] : orderContact?.users;
      const a = Array.isArray(orderContact?.addresses) ? orderContact?.addresses[0] : orderContact?.addresses;
      const custPhone = u?.phone || a?.phone || '';
      const custName = u?.full_name || a?.full_name || 'Valued Customer';
      if (custPhone && orderContact?.order_number) {
        const effectiveStatus = updateFields.order_status || orderContact.order_status || 'In Transit';
        const effectiveAwb = awbCode || orderContact.awb_code;
        const trackingDetails = effectiveAwb
          ? `AWB: ${effectiveAwb}${courierStatus ? ` (${courierStatus})` : ''}`
          : String(courierStatus || 'Shipment milestone updated');

        NotificationService.sendOrderStatusUpdateWhatsApp(custPhone, {
          customerName: custName,
          orderNumber: orderContact.order_number,
          status: effectiveStatus,
          trackingDetails,
        }).catch((waErr) => console.error('[Shiprocket Webhook WhatsApp Error]:', waErr));
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Shiprocket webhook processed successfully',
      data: matchedOrder,
    });
  } catch (err) {
    console.error('[Shiprocket Webhook Error]:', err);
    return res.status(200).json({ success: false, error: 'Webhook processing error' });
  }
};

// Valid Indian Postal Prefix Circles
const VALID_PREFIXES = [
  '11', '12', '13', '14', '15', '16', '17', '18', '19', // North
  '20', '21', '22', '24', '25', '26', '27', '28',       // UP & UK (234 does not exist)
  '30', '31', '32', '33', '34', '36', '37', '38', '39', // West (Raj, Guj)
  '40', '41', '42', '43', '44', '45', '46', '47', '48', '49', // Mah, Goa, MP, CG
  '50', '51', '52', '53', '56', '57', '58', '59',       // South (AP, TS, Kar)
  '60', '61', '62', '63', '64', '67', '68', '69',       // TN, Kerala
  '70', '71', '72', '73', '74', '75', '76', '78', '79', // East & NE
  '80', '81', '82', '83', '84', '85',                   // Bihar, Jharkhand
];

/**
 * GET /api/v1/shipping/serviceability?pincode=411014
 * Validates genuine Indian Postal Circles and checks Shiprocket courier serviceability.
 */
export async function checkServiceability(req: Request, res: Response) {
  const pincode = String(req.query.pincode || req.query.delivery_postcode || '').trim();

  // 1. Strict regex and postal circle validation (rejects bogus pins like 234323)
  if (!/^[1-9][0-9]{5}$/.test(pincode) || !VALID_PREFIXES.includes(pincode.slice(0, 2))) {
    return res.json({
      success: true,
      serviceable: false,
      message: 'Invalid Indian PIN code or area unserviceable.',
    });
  }

  // 2. Real courier serviceability check via Shiprocket
  try {
    const courierData = await shiprocketService.checkCourierServiceability(pincode);
    if (!courierData || !courierData.serviceable) {
      return res.json({
        success: true,
        serviceable: false,
        message: 'Delivery currently unavailable for this pincode.',
      });
    }

    return res.json({
      success: true,
      serviceable: true,
      courierName: courierData.courierName,
      estimatedDeliveryDays: courierData.estimatedDeliveryDays,
      estimatedDate: courierData.estimatedDate,
    });
  } catch (err) {
    // 3. Fallback delivery estimate based on geographic distance from Pune (411014)
    const prefix = pincode.slice(0, 2);
    let days = 4;
    let region = 'Standard Courier';

    if (prefix.startsWith('41') || prefix.startsWith('40')) {
      days = 1; // Pune / Mumbai Local
      region = 'Express Surface (Pune/Mumbai)';
    } else if (['42', '43', '44'].includes(prefix)) {
      days = 2; // Maharashtra Intra-state
      region = 'Maharashtra Surface';
    } else if (['11', '56', '50', '60'].includes(prefix)) {
      days = 3; // Metro air connectivity
      region = 'Metro Air Express';
    } else {
      days = 5; // Inter-state standard transit
      region = 'Inter-state Express';
    }

    const deliveryDate = new Date();
    deliveryDate.setDate(deliveryDate.getDate() + days);

    return res.json({
      success: true,
      serviceable: true,
      courierName: region,
      estimatedDeliveryDays: days,
      estimatedDate: deliveryDate.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    });
  }
}



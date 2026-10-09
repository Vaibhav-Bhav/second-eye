import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ShiprocketService } from '../services/shiprocket.service';
import { ApiError } from '../middleware/error.middleware';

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
    const shiprocketData = await ShiprocketService.createOrder(
      order,
      order.addresses,
      order.order_items
    );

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

/**
 * GET /api/v1/shipping/serviceability?pincode=411014
 * 100% public endpoint for checking delivery serviceability.
 * Uses Shiprocket courier serviceability with an ultra-resilient zone fallback for all valid Indian pincodes.
 */
export const checkServiceability = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const deliveryPincode = String(req.query.pincode || req.query.delivery_postcode || '').trim();

    // 1. Validate standard 6-digit Indian PIN code format
    const isValidPin = /^[1-9][0-9]{5}$/.test(deliveryPincode);
    if (!isValidPin) {
      return res.status(400).json({
        success: false,
        serviceable: false,
        message: 'Invalid 6-digit Indian PIN code',
        data: {
          serviceable: false,
          message: 'Invalid 6-digit Indian PIN code',
        },
      });
    }

    // Helper: calculate realistic transit from Pune (411014) based on Indian postal zones
    const calculateFallbackTransit = (pin: string) => {
      const prefix2 = parseInt(pin.substring(0, 2), 10);
      let transitDays = 5; // Default: Rest of India (4-6 business days)

      if (prefix2 >= 40 && prefix2 <= 44) {
        // Maharashtra / Pune / Mumbai
        transitDays = 2; // 2-3 business days
      } else if (
        (prefix2 >= 11 && prefix2 <= 13) || // Delhi / NCR / Haryana / Punjab
        (prefix2 >= 38 && prefix2 <= 39) || // Gujarat
        (prefix2 >= 50 && prefix2 <= 53) || // Telangana / Andhra
        (prefix2 >= 56 && prefix2 <= 60)    // Karnataka / Bangalore / Tamil Nadu
      ) {
        transitDays = 3; // 3-4 business days
      } else {
        // Rest of India (starts with 60-85, including 800013 Patna)
        transitDays = 5; // 4-6 business days
      }

      const target = new Date();
      let added = 0;
      while (added < transitDays) {
        target.setDate(target.getDate() + 1);
        if (target.getDay() !== 0) {
          added++;
        }
      }

      const formatted = target.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      return { transitDays, formattedDate: formatted };
    };

    // 2. Attempt Shiprocket Courier Serviceability query
    try {
      const shiprocketRes = await ShiprocketService.checkServiceability(
        deliveryPincode,
        '411014', // SecondEye Viman Nagar Hub, Pune
        0.5,
        0
      );

      const couriers = shiprocketRes?.available_courier_companies || [];
      if (Array.isArray(couriers) && couriers.length > 0) {
        // Sort by estimated delivery days ascending
        const sorted = [...couriers].sort((a: any, b: any) => {
          const aDays = Number(a.estimated_delivery_days || 99);
          const bDays = Number(b.estimated_delivery_days || 99);
          return aDays - bDays;
        });

        const bestCourier = sorted[0];
        let estimatedDate: string | null = null;

        if (bestCourier.etd) {
          const d = new Date(bestCourier.etd);
          if (!isNaN(d.getTime())) {
            estimatedDate = d.toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });
          }
        }

        if (!estimatedDate && bestCourier.estimated_delivery_days) {
          const d = new Date();
          let added = 0;
          const daysNum = Math.max(1, Number(bestCourier.estimated_delivery_days));
          while (added < daysNum) {
            d.setDate(d.getDate() + 1);
            if (d.getDay() !== 0) added++;
          }
          estimatedDate = d.toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          });
        }

        if (!estimatedDate) {
          estimatedDate = calculateFallbackTransit(deliveryPincode).formattedDate;
        }

        const courierName = bestCourier.courier_name || 'Express Courier';
        const estimatedDays = Number(bestCourier.estimated_delivery_days) || 3;

        return res.json({
          success: true,
          serviceable: true,
          estimatedDate,
          estimatedDays,
          courierName,
          pincode: deliveryPincode,
          message: `Delivery available at ${deliveryPincode} • Estimated Delivery: ${estimatedDate}`,
          data: {
            serviceable: true,
            estimatedDate,
            estimatedDays,
            courierName,
            pincode: deliveryPincode,
            message: `Delivery available at ${deliveryPincode} • Estimated Delivery: ${estimatedDate}`,
          },
        });
      }
    } catch (srErr) {
      console.warn('[Shiprocket Serviceability] Live query error, using resilient fallback:', srErr);
    }

    // 3. Resilient Fail-Safe: Always serviceable for valid 6-digit Indian PIN codes
    const { transitDays: estimatedDays, formattedDate: estimatedDate } = calculateFallbackTransit(deliveryPincode);

    return res.json({
      success: true,
      serviceable: true,
      estimatedDate,
      estimatedDays,
      courierName: 'Standard Express Courier',
      pincode: deliveryPincode,
      fallback: true,
      message: `Delivery available at ${deliveryPincode} • Estimated Delivery: ${estimatedDate}`,
      data: {
        serviceable: true,
        estimatedDate,
        estimatedDays,
        courierName: 'Standard Express Courier',
        pincode: deliveryPincode,
        fallback: true,
        message: `Delivery available at ${deliveryPincode} • Estimated Delivery: ${estimatedDate}`,
      },
    });
  } catch (err) {
    next(err);
  }
};


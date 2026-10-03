import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';

/**
 * POST /api/v1/shipping/mock/create
 * Simulates creating a shipment and generating an AWB code.
 */
export async function createMockShipment(req: Request, res: Response, next: NextFunction) {
  try {
    const { order_id } = req.body;

    if (!order_id) {
      return res.status(400).json({ success: false, message: 'order_id is required' });
    }

    // 1. Fetch order to ensure it exists and is 'Confirmed'
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('id, order_status')
      .eq('id', order_id)
      .single();

    if (orderError || !order) {
      return res.status(404).json({ success: false, message: 'Order not found', error: orderError });
    }

    if (order.order_status !== 'Confirmed') {
      return res.status(400).json({ success: false, message: `Order must be in 'Confirmed' status to ship. Current status: ${order.order_status}` });
    }

    // 2. Simulate API delay
    await new Promise(res => setTimeout(res, 1000));

    // 3. Generate mock tracking number
    const mockAwb = 'SE-AWB-' + Math.floor(Math.random() * 1000000);

    // 4. Update Supabase
    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({
        order_status: 'Shipped',
        awb_code: mockAwb
      })
      .eq('id', order_id);

    if (updateError) {
      console.error('Failed to update order with Mock AWB:', updateError);
      return res.status(500).json({ success: false, message: 'Failed to update order in database' });
    }

    res.json({
      success: true,
      message: 'Mock Shipment created successfully',
      data: {
        awb_code: mockAwb,
        order_status: 'Shipped'
      }
    });

  } catch (error: any) {
    console.error('Mock Shipping Error:', error);
    res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
}

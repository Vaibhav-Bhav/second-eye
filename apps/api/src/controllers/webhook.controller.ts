import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';

/**
 * POST /api/v1/webhooks/mock
 * Simulates a courier webhook status update for testing UI and DB flow.
 */
export async function simulateStatusUpdate(req: Request, res: Response, next: NextFunction) {
  try {
    const { order_id, new_status } = req.body;

    if (!order_id || !new_status) {
      return res.status(400).json({ success: false, message: 'Missing order_id or new_status in payload' });
    }

    // Update Supabase order status directly
    const { error } = await supabaseAdmin
      .from('orders')
      .update({ order_status: new_status })
      .eq('id', order_id);

    if (error) {
      console.error(`Failed to update order ${order_id}:`, error);
      return res.status(500).json({ success: false, message: 'Database update failed' });
    }

    console.log(`Successfully updated order ${order_id} to status: ${new_status}`);
    
    res.status(200).json({ 
      success: true, 
      message: 'Mock webhook processed',
      data: {
        order_id,
        order_status: new_status
      }
    });
  } catch (error) {
    console.error('Mock Webhook Error:', error);
    res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
}

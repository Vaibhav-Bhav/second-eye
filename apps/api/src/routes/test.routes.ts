import { Router } from 'express';
import { NotificationService } from '../services/notification.service';
import { requireAuth, requireRole } from '../middleware/auth.middleware';

const router = Router();
const notifier = new NotificationService();

router.post('/fire-notifications', requireAuth, requireRole('Owner'), async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ success: false, message: 'Test notification endpoint is disabled in production.' });
  }

  try {
    const { name, phone, email, orderId } = req.body;
    
    // 1. Fire WhatsApp
    await notifier.sendWhatsAppConfirmation(phone, orderId, name);
    
    // 2. Fire Email (Pass dummy order data matching your interface)
    await notifier.sendOrderEmail(email, {
       orderId, 
       customerName: name, 
       items: [{ name: "Sun Sport Wrap", price: 1399, qty: 1 }] 
    });

    res.json({ success: true, message: "Notifications fired!" });
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
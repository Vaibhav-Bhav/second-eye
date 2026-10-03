import { Router } from 'express';
import { NotificationService } from '../services/notification.service';

const router = Router();
const notifier = new NotificationService();

router.post('/fire-notifications', async (req, res) => {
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
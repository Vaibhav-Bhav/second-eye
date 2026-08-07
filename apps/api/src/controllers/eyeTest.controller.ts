import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { sendEmail } from '../services/notifications/email.service';
import { notifyOwnerWhatsApp, sendWhatsAppMessage } from '../services/notifications/whatsapp.service';

// Module 16 — stateless: no DB row is created for the request itself.
// Only side effect is notifications + the rate limiter (see rateLimit.middleware.ts).
export async function submitEyeTestRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, phone, email, branchId, preferredDate, notes } = req.body;

    const { data: branch } = await supabaseAdmin
      .from('branches')
      .select('branch_name')
      .eq('id', branchId)
      .single();

    const branchName = branch?.branch_name ?? 'a SecondEye branch';
    const dateLine = preferredDate ? ` on ${preferredDate}` : '';

    const customerMessage =
      `Hi ${name}, thanks for requesting an eye test at ${branchName}${dateLine}. ` +
      `Our team will call you shortly to confirm.`;

    const ownerMessage =
      `New eye test request: ${name} (${phone}) at ${branchName}${dateLine}.` +
      (notes ? ` Notes: ${notes}` : '');

    await Promise.all([
      sendWhatsAppMessage(phone, customerMessage),
      notifyOwnerWhatsApp(ownerMessage),
      email
        ? sendEmail({ to: email, subject: 'Eye Test Request Received', html: `<p>${customerMessage}</p>` })
        : Promise.resolve(),
    ]);

    res.status(200).json({
      success: true,
      message: 'Request received. Our team will contact you shortly.',
    });
  } catch (err) {
    next(err);
  }
}

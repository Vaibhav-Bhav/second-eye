import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { sendEmail } from '../services/notifications/email.service';
import { NotificationService } from '../services/notification.service';

// Module 16 — stateless: no DB row is created for the request itself.
// Only side effect is notifications + the rate limiter (see rateLimit.middleware.ts).
export async function submitEyeTestRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, phone, email, branchId, preferredDate, notes } = req.body;

    const { data: branch } = await supabaseAdmin
      .from('branches')
      .select('branch_name, address')
      .eq('id', branchId)
      .single();

    const branchName = branch?.branch_name ?? 'a SecondEye branch';
    const branchAddress = branch?.address ?? 'SecondEye Optical Store';
    const requestedDate = preferredDate || 'Upcoming Date';
    const referenceId = `APT-${Date.now().toString().slice(-6)}`;
    const dateLine = preferredDate ? ` on ${preferredDate}` : '';

    const customerMessage =
      `Hi ${name}, thanks for requesting an eye test at ${branchName}${dateLine}. ` +
      `Our team will call you shortly to confirm.`;

    const ownerNumbers = NotificationService.getOwnerWhatsAppNumbers();

    await Promise.all([
      NotificationService.sendEyeTestCustomerWhatsApp(phone, {
        patientName: name,
        referenceId,
        branchName,
        requestedDate,
        branchAddress,
      }),
      ...ownerNumbers.map((num) =>
        NotificationService.sendEyeTestOwnerWhatsApp(num, {
          referenceId,
          patientName: name,
          patientPhone: phone,
          branchName,
          requestedDate,
          concerns: notes || 'None specified',
        })
      ),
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

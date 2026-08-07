"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submitEyeTestRequest = submitEyeTestRequest;
const supabase_1 = require("../config/supabase");
const email_service_1 = require("../services/notifications/email.service");
const whatsapp_service_1 = require("../services/notifications/whatsapp.service");
// Module 16 — stateless: no DB row is created for the request itself.
// Only side effect is notifications + the rate limiter (see rateLimit.middleware.ts).
async function submitEyeTestRequest(req, res, next) {
    try {
        const { name, phone, email, branchId, preferredDate, notes } = req.body;
        const { data: branch } = await supabase_1.supabaseAdmin
            .from('branches')
            .select('branch_name')
            .eq('id', branchId)
            .single();
        const branchName = branch?.branch_name ?? 'a SecondEye branch';
        const dateLine = preferredDate ? ` on ${preferredDate}` : '';
        const customerMessage = `Hi ${name}, thanks for requesting an eye test at ${branchName}${dateLine}. ` +
            `Our team will call you shortly to confirm.`;
        const ownerMessage = `New eye test request: ${name} (${phone}) at ${branchName}${dateLine}.` +
            (notes ? ` Notes: ${notes}` : '');
        await Promise.all([
            (0, whatsapp_service_1.sendWhatsAppMessage)(phone, customerMessage),
            (0, whatsapp_service_1.notifyOwnerWhatsApp)(ownerMessage),
            email
                ? (0, email_service_1.sendEmail)({ to: email, subject: 'Eye Test Request Received', html: `<p>${customerMessage}</p>` })
                : Promise.resolve(),
        ]);
        res.status(200).json({
            success: true,
            message: 'Request received. Our team will contact you shortly.',
        });
    }
    catch (err) {
        next(err);
    }
}

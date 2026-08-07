"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendEmail = sendEmail;
const env_1 = require("../../config/env");
// Resend chosen per System_Architecture.docx §4/§6 (Email: Resend/Nodemailer).
// Swap the fetch call below for Nodemailer + SMTP if you'd rather self-host.
async function sendEmail({ to, subject, html }) {
    if (!env_1.env.RESEND_API_KEY) {
        console.warn(`[email] RESEND_API_KEY not set — skipping send to ${to}: "${subject}"`);
        return;
    }
    const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${env_1.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from: 'SecondEye Opticals <no-reply@secondeye.in>',
            to,
            subject,
            html,
        }),
    });
    if (!res.ok) {
        const body = await res.text();
        throw new Error(`Resend email failed (${res.status}): ${body}`);
    }
}

import Razorpay from 'razorpay';
import { env } from '../config/env';

let razorpayInstance: Razorpay | null = null;

export function getRazorpayInstance(): Razorpay {
  if (!razorpayInstance) {
    const keyId = process.env.RAZORPAY_KEY_ID || env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET || env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      throw new Error('RAZORPAY_CREDENTIALS_MISSING: RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is not configured.');
    }
    razorpayInstance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
  }
  return razorpayInstance;
}

export async function processRazorpayRefund(paymentId: string, amountInRupees: number) {
  const razorpay = getRazorpayInstance();
  const refund = await razorpay.payments.refund(paymentId, {
    amount: Math.round(amountInRupees * 100), // Razorpay accepts paise
    notes: {
      reason: 'Order cancelled by customer/admin',
    },
  });
  return refund;
}

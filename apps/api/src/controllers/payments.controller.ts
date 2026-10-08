/**
 * Payments Controller
 * Re-exports payment verification and order creation handlers.
 */
export {
  createRazorpayOrder,
  verifyPayment,
  createCodOrder,
} from './checkout.controller';

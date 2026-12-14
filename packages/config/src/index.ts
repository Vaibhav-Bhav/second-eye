// Shared env schema — apps/api validates process.env against this at boot.
// Frontend apps use the VITE_-prefixed subset via import.meta.env directly
// (Vite only exposes VITE_-prefixed vars to client bundles).
import { z } from 'zod';

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  PORT: z.string().default('5000'),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  RAZORPAY_KEY_ID: z.string().min(1),
  RAZORPAY_KEY_SECRET: z.string().min(1),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  WHATSAPP_CLOUD_API_TOKEN: z.string().optional(),
  WHATSAPP_CLOUD_API_PHONE_ID: z.string().optional(),
  WHATSAPP_VERIFY_TOKEN: z.string().optional(),
  OWNER_WHATSAPP_NUMBER_1: z.string().optional(),
  OWNER_WHATSAPP_NUMBER_2: z.string().optional(),
  CORS_ORIGIN: z.string().optional(),
  SHIPROCKET_EMAIL: z.string().optional(),
  SHIPROCKET_PASSWORD: z.string().optional(),
  SHIPROCKET_PICKUP_LOCATION: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_PUBLIC_DOMAIN: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export const GST_RATE = 0.05; // 5% total (Spectacles, frames, lenses)
export const CGST_RATE = 0.025; // 2.5%
export const SGST_RATE = 0.025; // 2.5%
export const GST_DEFAULT_RATE_PERCENT = 5;

export const GST_SUNGLASSES_RATE = 0.18; // 18% total (Sunglasses)
export const CGST_SUNGLASSES_RATE = 0.09; // 9%
export const SGST_SUNGLASSES_RATE = 0.09; // 9%
export const GST_SUNGLASSES_RATE_PERCENT = 18;

export function getGstRatePercentForCategory(category?: string | null): number {
  if (!category) return GST_DEFAULT_RATE_PERCENT;
  const cat = category.trim().toLowerCase();
  if (cat === 'sunglasses' || cat === 'sunglass') {
    return GST_SUNGLASSES_RATE_PERCENT;
  }
  return GST_DEFAULT_RATE_PERCENT;
}

export const EXCHANGE_WARRANTY_MONTHS = 6;
export const MAX_COMPARISON_PRODUCTS = 4;
export const EYE_TEST_RATE_LIMIT_PER_PHONE_PER_HOUR = 1;

export * from './lens.constants';

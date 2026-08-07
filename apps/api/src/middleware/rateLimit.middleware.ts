import rateLimit from 'express-rate-limit';

// Limits per API_Design.docx §20.
export const loginLimiter = rateLimit({ windowMs: 60_000, max: 5 });
export const registerLimiter = rateLimit({ windowMs: 60_000, max: 5 });
export const forgotPasswordLimiter = rateLimit({ windowMs: 60_000, max: 3 });
export const searchLimiter = rateLimit({ windowMs: 60_000, max: 100 });
export const checkoutLimiter = rateLimit({ windowMs: 60_000, max: 20 });
export const adminLimiter = rateLimit({ windowMs: 60_000, max: 100 });

// Eye Test Request: 1 per phone number per hour (PRD Module 16 business
// rule). express-rate-limit keys by IP by default — this keys by the phone
// number in the request body instead, which is what actually needs limiting.
export const eyeTestLimiter = rateLimit({
  windowMs: 60 * 60_000,
  max: 1,
  keyGenerator: (req) => req.body?.phone ?? req.ip,
  message: {
    success: false,
    message: 'You can only submit one eye test request per hour.',
    error: { code: 'RATE_LIMITED' },
  },
});

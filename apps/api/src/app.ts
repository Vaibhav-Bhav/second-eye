import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import routes from './routes';
import { handleRazorpayWebhook } from './controllers/razorpay-webhook.controller';
import { verifyWhatsAppWebhook, handleWhatsAppWebhook } from './controllers/webhook.controller';
import { errorMiddleware, notFoundMiddleware } from './middleware/error.middleware';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  const allowedOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors(
      allowedOrigins.length > 0
        ? {
            origin(origin, callback) {
              // Permit server-to-server calls (no Origin header) and allowlisted frontend origins
              if (!origin || allowedOrigins.includes(origin)) {
                callback(null, true);
              } else {
                callback(new Error(`Origin ${origin} not allowed by CORS`));
              }
            },
            credentials: true,
          }
        : undefined
    )
  );
  app.use(
    express.json({
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  app.get('/health', (_req, res) => res.json({ success: true, message: 'ok', data: {} }));

  // Aliases for server-to-server webhooks without /api/v1 prefix
  app.post('/orders/razorpay/webhook', handleRazorpayWebhook);
  app.get('/webhooks/whatsapp', verifyWhatsAppWebhook);
  app.post('/webhooks/whatsapp', handleWhatsAppWebhook);

  app.use('/api/v1', routes);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

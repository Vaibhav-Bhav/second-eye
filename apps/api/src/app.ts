import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import routes from './routes';
import { handleRazorpayWebhook } from './controllers/razorpay-webhook.controller';
import { errorMiddleware, notFoundMiddleware } from './middleware/error.middleware';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors());
  app.use(
    express.json({
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  app.get('/health', (_req, res) => res.json({ success: true, message: 'ok', data: {} }));

  // Alias for Razorpay webhook without /api/v1 prefix if configured directly
  app.post('/orders/razorpay/webhook', handleRazorpayWebhook);

  app.use('/api/v1', routes);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

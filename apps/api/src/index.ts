import { env } from './config/env';
import { createApp } from './app';
import { StorageCleanupService } from './services/storage-cleanup.service';

const app = createApp();

app.listen(Number(env.PORT), () => {
  console.log(`SecondEye OMS API listening on port ${env.PORT} [${env.NODE_ENV}]`);
  StorageCleanupService.startPolling(15000);
});

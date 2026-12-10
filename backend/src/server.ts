import app from './app';
import { env } from './config/env';

app.listen(env.PORT, () => {
  console.log(`🚀 Warung Keluarga API berjalan di http://localhost:${env.PORT}`);
  console.log(`   CORS diizinkan untuk: ${env.allowedOrigins.join(', ')}`);
});

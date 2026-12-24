const app = require('./app');
const connectDB = require('./config/db');
const env = require('./config/env');
const seedDefaultUsers = require('./scripts/seedAdmin');
const { getActiveProvider } = require('./utils/storage');

async function start() {
  try {
    await connectDB();
    if (!env.isProd || env.seedDemoUsers) {
      await seedDefaultUsers();
    }

    const storageProvider = getActiveProvider();
    app.listen(env.port, () => {
      console.log(`[API] SecureCloud Drive running on port ${env.port} (${env.nodeEnv})`);
      console.log(
        `[Storage] Active provider: ${storageProvider}${storageProvider === 'local' ? ` (${env.uploadDir})` : ' (Google Drive AES-256-GCM Vault)'}`
      );
    });
  } catch (err) {
    console.error('[Startup Error]', err);
    process.exit(1);
  }
}

start();

const http = require('http');
const app = require('./app');
const connectDB = require('./config/db');
const env = require('./config/env');
const seedDefaultUsers = require('./scripts/seedAdmin');
const { getActiveProvider } = require('./utils/storage');
const { attachWebSocketServer } = require('./utils/wsServer');

async function start() {
  try {
    await connectDB();
    if (!env.isProd || env.seedDemoUsers) {
      await seedDefaultUsers();
    }

    const server = http.createServer(app);
    attachWebSocketServer(server);

    const storageProvider = getActiveProvider();
    server.listen(env.port, () => {
      console.log(`[API] SecureCloud Drive running on port ${env.port} (${env.nodeEnv})`);
      console.log(`[WS] WebSocket real-time endpoint active at /ws`);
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

const http = require('http');
const app = require('./app');
const connectDB = require('./config/db');
const env = require('./config/env');
const seedDefaultUsers = require('./scripts/seedAdmin');
const { attachWebSocketServer } = require('./utils/wsServer');

async function start() {
  try {
    await connectDB();
    await seedDefaultUsers();

    const server = http.createServer(app);
    attachWebSocketServer(server);

    server.listen(env.port, () => {
      console.log(`[API] SecureCloud Drive running on port ${env.port} (${env.nodeEnv})`);
      console.log(`[WS] WebSocket real-time endpoint active at /ws`);
      console.log(`[Storage] Encrypted volume directory: ${env.uploadDir}`);
    });
  } catch (err) {
    console.error('[Startup Error]', err);
    process.exit(1);
  }
}

start();

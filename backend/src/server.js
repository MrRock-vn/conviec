const app = require('./app');
const connectDB = require('./config/db');
const env = require('./config/env');
const seedDefaultUsers = require('./scripts/seedAdmin');

async function start() {
  try {
    await connectDB();
    await seedDefaultUsers();

    app.listen(env.port, () => {
      console.log(`[API] SecureCloud Drive running on port ${env.port} (${env.nodeEnv})`);
      console.log(`[Storage] Encrypted volume directory: ${env.uploadDir}`);
    });
  } catch (err) {
    console.error('[Startup Error]', err);
    process.exit(1);
  }
}

start();

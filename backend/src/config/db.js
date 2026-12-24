const mongoose = require('mongoose');
const env = require('./env');

async function connectDB() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri);
  const maskedUri = env.mongoUri.replace(/(mongodb(?:\+srv)?:\/\/)[^@]+@/i, '$1***@');
  console.log(`[DB] Connected to MongoDB: ${maskedUri}`);
}

module.exports = connectDB;

const RevokedToken = require('../models/RevokedToken');

const memoryBlacklist = new Map();

async function revokeToken(jti, expSeconds) {
  if (!jti) return;
  const expiresAt = expSeconds ? new Date(expSeconds * 1000) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  memoryBlacklist.set(jti, expiresAt.getTime());
  try {
    await RevokedToken.updateOne({ jti }, { $setOnInsert: { jti, expiresAt } }, { upsert: true });
  } catch {
    // Keep memory blacklist active even if DB write fails
  }
}

async function isTokenRevoked(jti) {
  if (!jti) return false;
  const memExp = memoryBlacklist.get(jti);
  if (memExp) {
    if (memExp > Date.now()) return true;
    memoryBlacklist.delete(jti);
  }
  try {
    const found = await RevokedToken.exists({ jti });
    if (found) {
      memoryBlacklist.set(jti, Date.now() + 15 * 60 * 1000);
      return true;
    }
  } catch {
    // Ignore DB errors
  }
  return false;
}

module.exports = {
  revokeToken,
  isTokenRevoked,
};

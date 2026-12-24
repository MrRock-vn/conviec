const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

const JWT_ALGORITHM = 'HS256';

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      type: 'access',
      jti: crypto.randomUUID(),
    },
    env.jwtAccessSecret,
    { algorithm: JWT_ALGORITHM, expiresIn: env.jwtAccessExpires }
  );
}

function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      type: 'refresh',
    },
    env.jwtRefreshSecret,
    { algorithm: JWT_ALGORITHM, expiresIn: env.jwtRefreshExpires }
  );
}

function signTemp2FAToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      type: '2fa_pending',
    },
    env.jwtAccessSecret,
    { algorithm: JWT_ALGORITHM, expiresIn: '5m' }
  );
}

function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: [JWT_ALGORITHM] });
  if (payload.type !== 'access') {
    throw new Error('Invalid token type');
  }
  return payload;
}

function verifyRefreshToken(token) {
  const payload = jwt.verify(token, env.jwtRefreshSecret, { algorithms: [JWT_ALGORITHM] });
  if (payload.type !== 'refresh') {
    throw new Error('Invalid token type');
  }
  return payload;
}

function verifyTemp2FAToken(token) {
  const payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: [JWT_ALGORITHM] });
  if (payload.type !== '2fa_pending') {
    throw new Error('Invalid 2FA token type');
  }
  return payload;
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  signTemp2FAToken,
  verifyAccessToken,
  verifyRefreshToken,
  verifyTemp2FAToken,
};

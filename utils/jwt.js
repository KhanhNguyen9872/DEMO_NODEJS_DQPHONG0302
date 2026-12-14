const jwt = require('jsonwebtoken');
const { ttlSeconds } = require('./auth-config');
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32 || secret.startsWith('THAY_')) {
  throw new Error('Can JWT_SECRET ngau nhien tu 32 ky tu');
}

exports.signToken = (user) => jwt.sign(
  { id: user._id.toString() },
  secret,
  { algorithm: 'HS256', expiresIn: '1d' }
);
exports.verifyToken = (token) => jwt.verify(
  token, secret, { algorithms: ['HS256'] }
);

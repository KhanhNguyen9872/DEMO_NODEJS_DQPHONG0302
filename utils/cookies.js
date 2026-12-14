const { ttlSeconds } = require('./auth-config');
const options = {
  httpOnly: true,
  sameSite: 'lax',
  path: '/'
};
exports.setTokenCookie = (res, token) => {
  res.cookie('token', token, {
    ...options, maxAge: ttlSeconds * 1000
  });
};
exports.clearTokenCookie = (res) => {
  res.clearCookie('token', options);
};

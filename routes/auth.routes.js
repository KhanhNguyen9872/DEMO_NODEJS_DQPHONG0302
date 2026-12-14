const router = require('express').Router();
const c = require('../controller/auth.controller');
const { requireAuth, requireRole, requireSameOrigin } =
  require('../middlewares/auth');
 
//view register / đăng kí
router.get('/register', c.registerForm);
router.post('/register', c.register);


//view login
router.get('/login', c.loginForm);
router.post('/login', c.login);

// logout
router.post('/logout', c.logout);
 
// Trang quản trị
router.get('/admin', requireAuth, requireRole('admin'), (req, res) => {
  res.render('admin/index', { title: 'Trang quản trị' });
});

// Quên mật khẩu & Đặt lại mật khẩu bằng OTP
router.get('/forgot-password', c.forgotPasswordForm);
router.post('/forgot-password', requireSameOrigin, c.sendResetOtp);
router.get('/reset-password', c.resetPasswordForm);
router.post('/reset-password', requireSameOrigin, c.resetPassword);

module.exports = router;


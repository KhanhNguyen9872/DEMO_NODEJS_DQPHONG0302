const User = require('../models/mongoUser');
const { signToken } = require('../utils/jwt');
const { setTokenCookie, clearTokenCookie } = require('../utils/cookies');
const text = (v) => typeof v === 'string' ? v : '';
const emailOf = (v) => text(v).trim().toLowerCase();
const safeNext = (v) => typeof v === 'string' &&
  /^\/admin(?:\/users(?:\/[a-f\d]{24}\/(?:edit|delete)|\/new)?)?$/.test(v) ? v : '/';

const crypto = require('crypto');
const { sendOtpEmail } = require('../config/mailer');
const generateOtp = () => String(crypto.randomInt(100000, 1000000));
const hashOtp = (otp) => crypto.createHash('sha256').update(otp).digest('hex');


//view đăng kí
exports.registerForm = (req, res) => {
  res.render('auth/register', {
    title: 'Đăng ký', error: null, old: {}
  });
};
//view login
exports.loginForm = (req, res) => {
  res.render('auth/login', {
    title: 'Đăng nhập', error: null, old: {},
    nextPath: safeNext(req.query.next),
    message: req.query.reset === 'success' ? 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập.' : null
  });
};



function registerError(old, password, confirm) {
  if (!old.name || old.name.length > 80)
    return 'Họ tên bắt buộc và tối đa 80 ký tự.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(old.email))
    return 'Email không hợp lệ.';
  if (password.length < 8 ||
      Buffer.byteLength(password, 'utf8') > 72)
    return 'Mật khẩu từ 8 ký tự và tối đa 72 byte UTF-8.';
  if (password !== confirm)
    return 'Mật khẩu nhập lại không khớp.';
  return null;
}

// post register
exports.register = async (req, res, next) => {
  const body = req.body || {};
  const old = {
    name: text(body.name).trim(),
    email: emailOf(body.email)
  };
  const password = text(body.password);
  const confirm = text(body.confirm);
  const fail = (message) => res.status(400).render(
    'auth/register', { title: 'Đăng ký', error: message, old }
  );
  const error = registerError(old, password, confirm);
  if (error) return fail(error);
  try {
    if (await User.exists({ email: old.email }))
      return fail('Email đã được sử dụng.');

    // chắn chắn tạo được // gởi lên db
    const user = await User.create({
      name: old.name,
      email: old.email,
      password,
      role: 'user'
    });
    //đã đăng nhập rồi
    // redirect trang login
    setTokenCookie(res, signToken(user));
    return res.redirect(303, '/');
  } catch (err) {
    if (err.code === 11000)
      return fail('Email đã được sử dụng.');
    if (err.name === 'ValidationError')
      return fail('Dữ liệu đăng ký không hợp lệ.');
    return next(err);
  }
};


exports.login = async (req, res, next) => {
  const body = req.body || {};
  // tiền xử lý
  const email = emailOf(body.email);
  const password = text(body.password);
  const nextPath = safeNext(body.next);

  const fail = () => res.status(401).render('auth/login', {
    title: 'Đăng nhập',
    error: 'Email hoặc mật khẩu không đúng.',
    old: { email }, nextPath
  });
  if (!email || !password ||
      Buffer.byteLength(password, 'utf8') > 72) return fail();
  try {
    const currentUser = await User.findOne({ email })
      .select('+password');
    if (!currentUser ||
        !(await currentUser.checkPassword(password))) {
      return fail();
    }
    // đăng nhập thành công
    setTokenCookie(res, signToken(currentUser));
    return res.redirect(303, nextPath);
  } catch (err) {
    return next(err);
  }
}

exports.logout = (req,res) => {
      clearTokenCookie(res);
      return res.redirect(303, '/login');
}

// 1. Hiển thị form nhập email quên mật khẩu
exports.forgotPasswordForm = (req, res) => {
  res.render('auth/forgot-password', {
    title: 'Quên mật khẩu', error: null, message: null, old: {}
  });
};

// Tạo mã mới tối đa một lần mỗi phút cho mỗi tài khoản.
exports.sendResetOtp = async (req, res, next) => {
  const email = emailOf(req.body?.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).render('auth/forgot-password', {
      title: 'Quên mật khẩu', error: 'Vui lòng nhập email hợp lệ.',
      message: null, old: { email }
    });
  }
  const otp = generateOtp();
  const otpHash = hashOtp(otp);
  const now = new Date();
  try {
    const user = await User.findOneAndUpdate({
      email,
      $or: [
        { resetOtpSentAt: { $exists: false } },
        { resetOtpSentAt: { $lte: new Date(now.getTime() - 60000) } }
      ]
    }, {
      $set: {
        resetOtpHash: otpHash,
        resetOtpExpires: new Date(now.getTime() + 5 * 60000),
        resetOtpSentAt: now,
        resetOtpAttempts: 0
      },
      $inc: { __v: 1 }
    }, { returnDocument: 'after' });

    if (user) {
      try {
        await sendOtpEmail(user.email, otp);
      } catch (err) {
        // Chỉ hủy mã của lần gửi thất bại này, giữ nguyên mã mới hơn nếu có.
        await User.updateOne({ _id: user._id, resetOtpHash: otpHash }, {
          $unset: {
            resetOtpHash: 1, resetOtpExpires: 1, resetOtpSentAt: 1
          },
          $inc: { __v: 1 }
        });
        console.error('Không gửi được OTP:', err.code || 'SMTP_ERROR');
        return res.status(503).render('auth/forgot-password', {
          title: 'Quên mật khẩu', error: 'Chưa gửi được email. Vui lòng thử lại sau.',
          message: null, old: { email }
        });
      }
    }
    // Cùng phản hồi khi email không tồn tại hoặc đang trong thời gian chờ.
    return res.redirect(303, `/reset-password?email=${encodeURIComponent(email)}`);
  } catch (err) {
    return next(err);
  }
};

// 3. Hiển thị form nhập OTP và mật khẩu mới
exports.resetPasswordForm = (req, res) => {
  res.render('auth/reset-password', {
    title: 'Đặt lại mật khẩu',
    error: null,
    old: { email: emailOf(req.query.email) }
  });
};

// 4. Kiểm tra OTP -> cập nhật mật khẩu mới
exports.resetPassword = async (req, res, next) => {
  const body = req.body || {};
  const email = emailOf(body.email);
  const otp = text(body.otp).trim();
  const password = text(body.password);
  const confirm = text(body.confirm);

  const fail = (error) => res.status(400).render('auth/reset-password', {
    title: 'Đặt lại mật khẩu', error, old: { email }
  });

  if (!email || !/^[0-9]{6}$/.test(otp))
    return fail('Email hoặc mã OTP 6 chữ số không hợp lệ.');
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72)
    return fail('Mật khẩu mới từ 8 ký tự và tối đa 72 byte UTF-8.');
  if (password !== confirm)
    return fail('Mật khẩu nhập lại không khớp.');

  try {
    // Mỗi lần thử chiếm một lượt ngay tại database, kể cả request đồng thời.
    const user = await User.findOneAndUpdate({
      email,
      resetOtpExpires: { $gt: new Date() },
      resetOtpHash: { $exists: true },
      $or: [
        { resetOtpAttempts: { $lt: 5 } },
        { resetOtpAttempts: { $exists: false } }
      ]
    }, { $inc: { resetOtpAttempts: 1, __v: 1 } }, { returnDocument: 'after' })
      .select('+resetOtpHash +resetOtpExpires +resetOtpAttempts');
    if (!user || user.resetOtpHash !== hashOtp(otp)) {
      return fail('Mã OTP không hợp lệ, đã hết hạn hoặc quá 5 lần thử. Vui lòng yêu cầu lại.');
    }

    // Lưu ý: schema.pre('save') trong mongoUser.js sẽ tự động hash password bằng bcrypt
    user.password = password;
    user.resetOtpHash = undefined;
    user.resetOtpExpires = undefined;
    user.resetOtpAttempts = 0;
    await user.save();

    clearTokenCookie(res);
    return res.redirect(303, '/login?reset=success');
  } catch (err) {
    if (err.name === 'VersionError') {
      return fail('Yêu cầu đã thay đổi. Vui lòng dùng mã mới nhất hoặc yêu cầu lại.');
    }
    return next(err);
  }
};

const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS
  },
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000
});

async function sendOtpEmail(toEmail, otp) {
  const info = await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to: toEmail,
    subject: '[MSHV] Mã OTP khôi phục mật khẩu',
    text: `Mã OTP của bạn là ${otp}. Mã có hiệu lực 5 phút. Không chia sẻ mã này.`,
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6">
        <h2>Khôi phục mật khẩu</h2>
        <p>Mã OTP của bạn là:</p>
        <p style="font-size:28px;font-weight:bold;letter-spacing:6px">${otp}</p>
        <p>Mã có hiệu lực <strong>5 phút</strong>. Không chia sẻ mã này.</p>
        <p>Nếu bạn không yêu cầu khôi phục mật khẩu, hãy bỏ qua email này.</p>
      </div>
    `
  });
  if (!info.accepted?.length) throw new Error('SMTP không chấp nhận địa chỉ nhận.');
  return info;
}

module.exports = { transporter, sendOtpEmail };

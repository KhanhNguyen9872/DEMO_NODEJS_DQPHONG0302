require('dotenv').config({ quiet: true });
const { transporter } = require('../config/mailer');

async function main() {
  try {
    await transporter.verify();
    console.log('Kết nối và xác thực SMTP thành công. Chưa gửi email.');
  } catch (err) {
    console.error('SMTP chưa sẵn sàng:', err.code || 'UNKNOWN');
    process.exitCode = 1;
  } finally {
    transporter.close();
  }
}
main();

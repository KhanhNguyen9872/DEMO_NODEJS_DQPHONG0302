const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
require('dotenv').config({ quiet: true });
process.env.APP_ORIGIN ||= 'http://localhost:3000';
process.env.JWT_SECRET ||= 'test-secret-for-mshv-integration-32-characters';
const mongoose = require('mongoose');
const User = require('../models/mongoUser');
const { signToken } = require('../utils/jwt');
const { transporter } = require('../config/mailer');
const app = require('../app');
const dbName = `mshv_test_${Date.now()}_${process.pid}`;
let server, base, adminCookie, ordinaryCookie, target, sent = [];
const originalSendMail = transporter.sendMail;

before(async () => {
  assert.ok(process.env.MONGO_URI, 'Cần MONGO_URI để chạy integration test.');
  // Luôn dùng database tạm, không ghi vào database ứng dụng.
  await mongoose.connect(process.env.MONGO_URI, { dbName, serverSelectionTimeoutMS: 10000 });
  await User.init();
  const admin = await User.create({ name: 'Test admin', email: 'admin@example.com', password: 'Admin123!', role: 'admin' });
  const user = await User.create({ name: 'Test user', email: 'user@example.com', password: 'User12345!', role: 'user' });
  adminCookie = `token=${signToken(admin)}`;
  ordinaryCookie = `token=${signToken(user)}`;
  transporter.sendMail = async options => {
    sent.push(options);
    return { accepted: [options.to], rejected: [], messageId: 'test-only' };
  };
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  transporter.sendMail = originalSendMail;
  if (server) await new Promise(resolve => server.close(resolve));
  if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

async function request(url, { method = 'GET', body, cookie, origin = process.env.APP_ORIGIN } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (method === 'POST') headers.Origin = origin;
  if (body) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  const res = await fetch(base + url, {
    method, headers, body: body ? new URLSearchParams(body) : undefined, redirect: 'manual'
  });
  return { status: res.status, location: res.headers.get('location'), html: await res.text() };
}
const post = (url, body, cookie = adminCookie) => request(url, { method: 'POST', body, cookie });
const otp = () => sent.at(-1).text.match(/\b\d{6}\b/)[0];
const resetBody = code => ({ email: 'reset@example.com', otp: code, password: 'NewPassword123!', confirm: 'NewPassword123!' });
async function allowResend() {
  await User.updateOne({ email: 'reset@example.com' }, { $unset: { resetOtpSentAt: 1 } });
}

test('Trang admin và CRUD user', async t => {
  await t.test('Chưa đăng nhập chuyển đến login, user không có quyền GET và POST', async () => {
    assert.equal((await request('/admin/users')).status, 302);
    assert.equal((await request('/admin/users', { cookie: ordinaryCookie })).status, 403);
    assert.equal((await post('/admin/users', {}, ordinaryCookie)).status, 403);
  });
  await t.test('Trang admin và bảng dữ liệu MongoDB render được', async () => {
    assert.match((await request('/admin', { cookie: adminCookie })).html, /Quản lý user/);
    assert.match((await request('/admin/users', { cookie: adminCookie })).html, /admin@example.com/);
  });
  await t.test('Chặn nguồn POST khác APP_ORIGIN', async () => {
    assert.equal((await request('/admin/users', { method: 'POST', body: {}, cookie: adminCookie, origin: 'https://wrong.example' })).status, 403);
  });
  await t.test('Thêm user, chuẩn hóa email và không cho nâng quyền từ form', async () => {
    assert.equal((await request('/admin/users/new', { cookie: adminCookie })).status, 200);
    const result = await post('/admin/users', { name: '<script>alert(1)</script>', email: ' NEW@example.com ', password: 'User12345!', role: 'admin' });
    assert.equal(result.status, 303);
    target = await User.findOne({ email: 'new@example.com' }).select('+password');
    assert.equal(target.role, 'user');
    assert.notEqual(target.password, 'User12345!');
    assert.ok(await target.checkPassword('User12345!'));
    const page = await request('/admin/users', { cookie: adminCookie });
    assert.match(page.html, /&lt;script&gt;/);
    assert.doesNotMatch(page.html, /<script>alert\(1\)<\/script>/);
  });
  await t.test('Email trùng, mật khẩu ngắn và vượt 72 byte bị từ chối', async () => {
    for (const body of [
      { name: 'Trùng', email: 'new@example.com', password: 'User12345!' },
      { name: 'Ngắn', email: 'short@example.com', password: '123' },
      { name: 'Dài', email: 'long@example.com', password: 'á'.repeat(40) }
    ]) assert.equal((await post('/admin/users', body)).status, 400);
  });
  await t.test('Sửa không nhập mật khẩu giữ hash, nhập mật khẩu mới băm một lần', async () => {
    assert.equal((await request(`/admin/users/${target.id}/edit`, { cookie: adminCookie })).status, 200);
    await post(`/admin/users/${target.id}/edit`, { name: 'Updated', email: target.email, password: '' });
    let updated = await User.findById(target.id).select('+password');
    assert.equal(updated.name, 'Updated');
    assert.equal(updated.password, target.password);
    await User.updateOne({ _id: target.id }, { $set: {
      resetOtpHash: 'old-reset-hash', resetOtpExpires: new Date(Date.now() + 300000)
    } });
    await post(`/admin/users/${target.id}/edit`, { name: 'Updated', email: target.email, password: 'Changed123!' });
    updated = await User.findById(target.id).select('+password');
    assert.ok(await updated.checkPassword('Changed123!'));
    assert.equal(await updated.checkPassword('User12345!'), false);
    const reset = await User.findById(target.id).select('+resetOtpHash +resetOtpExpires');
    assert.equal(reset.resetOtpHash, undefined);
    assert.equal(reset.resetOtpExpires, undefined);
  });
  await t.test('Sửa email trùng không đổi dữ liệu và không lộ password hash trong HTML', async () => {
    const result = await post(`/admin/users/${target.id}/edit`, { name: 'Wrong name', email: 'admin@example.com', password: '' });
    assert.equal(result.status, 400);
    assert.equal((await User.findById(target.id)).name, 'Updated');
    assert.doesNotMatch(result.html, /\$2[ab]\$/);
  });
  await t.test('Chặn sửa xóa admin; ID sai trả 400, không tồn tại trả 404', async () => {
    const admin = await User.findOne({ role: 'admin' });
    for (const action of ['edit', 'delete']) {
      assert.equal((await request(`/admin/users/${admin.id}/${action}`, { cookie: adminCookie })).status, 403);
      assert.equal((await post(`/admin/users/${admin.id}/${action}`, {})).status, 403);
    }
    assert.equal((await request('/admin/users/abc/edit', { cookie: adminCookie })).status, 400);
    assert.equal((await request(`/admin/users/${new mongoose.Types.ObjectId()}/edit`, { cookie: adminCookie })).status, 404);
  });
  await t.test('GET xác nhận chưa xóa, POST xóa tài khoản và vô hiệu cookie của tài khoản đó', async () => {
    const cookie = `token=${signToken(target)}`;
    const result = await request(`/admin/users/${target.id}/delete`, { cookie: adminCookie });
    assert.equal(result.status, 200);
    assert.ok(await User.exists({ _id: target.id }));
    assert.equal((await post(`/admin/users/${target.id}/delete`, {})).status, 303);
    assert.equal(await User.exists({ _id: target.id }), null);
    assert.equal((await request('/admin/users', { cookie })).status, 302);
  });
  await t.test('Đăng nhập giữ đường dẫn admin và từ chối next bên ngoài', async () => {
    const form = await request('/login?next=/admin/users');
    assert.match(form.html, /name="next" value="\/admin\/users"/);
    assert.equal((await post('/login', { email: 'admin@example.com', password: 'Admin123!', next: '/admin/users' })).location, '/admin/users');
    assert.equal((await post('/login', { email: 'admin@example.com', password: 'Admin123!', next: 'https://evil.example' })).location, '/');
  });
});

test('Nodemailer và đặt lại mật khẩu OTP', async t => {
  await User.create({ name: 'Reset user', email: 'reset@example.com', password: 'OldPassword123!' });
  await t.test('Render hai form, kiểm tra email và nguồn gửi', async () => {
    assert.equal((await request('/forgot-password')).status, 200);
    assert.equal((await request('/reset-password')).status, 200);
    assert.equal((await post('/forgot-password', { email: 'invalid' })).status, 400);
    assert.equal((await request('/forgot-password', { method: 'POST', body: { email: 'reset@example.com' }, origin: 'https://wrong.example' })).status, 403);
  });
  await t.test('Gửi mã, lưu hash 5 phút và giới hạn gửi lại trong 60 giây', async () => {
    assert.equal((await post('/forgot-password', { email: 'RESET@example.com' })).status, 303);
    assert.equal(sent.length, 1);
    const user = await User.findOne({ email: 'reset@example.com' }).select('+resetOtpHash +resetOtpExpires');
    assert.notEqual(user.resetOtpHash, otp());
    assert.equal(user.resetOtpHash.length, 64);
    assert.ok(user.resetOtpExpires.getTime() > Date.now() + 290000);
    await post('/forgot-password', { email: 'reset@example.com' });
    assert.equal(sent.length, 1);
    assert.equal((await post('/forgot-password', { email: 'missing@example.com' })).status, 303);
    assert.equal(sent.length, 1);
  });
  await t.test('Mật khẩu không khớp không tiêu thụ lượt, sai mã bị chặn', async () => {
    assert.equal((await post('/reset-password', { ...resetBody(otp()), confirm: 'WrongConfirm!' })).status, 400);
    let user = await User.findOne({ email: 'reset@example.com' }).select('+resetOtpAttempts');
    assert.equal(user.resetOtpAttempts, 0);
    assert.equal((await post('/reset-password', resetBody('000000'))).status, 400);
  });
  await t.test('Đúng mã đổi password, xóa OTP, mã cũ không dùng lại được', async () => {
    const code = otp();
    assert.equal((await post('/reset-password', resetBody(code))).location, '/login?reset=success');
    const user = await User.findOne({ email: 'reset@example.com' }).select('+password +resetOtpHash +resetOtpExpires');
    assert.ok(await user.checkPassword('NewPassword123!'));
    assert.equal(await user.checkPassword('OldPassword123!'), false);
    assert.equal(user.resetOtpHash, undefined);
    assert.equal(user.resetOtpExpires, undefined);
    assert.equal((await post('/reset-password', resetBody(code))).status, 400);
    assert.match((await request('/login?reset=success')).html, /Đặt lại mật khẩu thành công/);
    assert.equal((await post('/login', { email: user.email, password: 'NewPassword123!' })).status, 303);
  });
  await t.test('Mã hết hạn và quá 5 lần thử không đổi mật khẩu', async () => {
    await allowResend();
    await post('/forgot-password', { email: 'reset@example.com' });
    await User.updateOne({ email: 'reset@example.com' }, { $set: { resetOtpExpires: new Date(0) } });
    assert.equal((await post('/reset-password', resetBody(otp()))).status, 400);
    await allowResend();
    await post('/forgot-password', { email: 'reset@example.com' });
    for (let i = 0; i < 5; i++) assert.equal((await post('/reset-password', resetBody('000000'))).status, 400);
    assert.equal((await post('/reset-password', resetBody(otp()))).status, 400);
  });
  await t.test('Gửi lại thay mã cũ và hai request đồng thời chỉ đổi password một lần', async () => {
    const old = otp();
    await allowResend();
    await post('/forgot-password', { email: 'reset@example.com' });
    assert.notEqual(otp(), old);
    assert.equal((await post('/reset-password', resetBody(old))).status, 400);
    const results = await Promise.all([post('/reset-password', resetBody(otp())), post('/reset-password', resetBody(otp()))]);
    assert.equal(results.filter(r => r.status === 303).length, 1);
    assert.equal(results.filter(r => r.status === 400).length, 1);
  });
  await t.test('Lỗi SMTP trả 503 và xóa mã chưa gửi, có thể thử lại', async () => {
    await allowResend();
    const working = transporter.sendMail;
    transporter.sendMail = async () => { throw Object.assign(new Error('Test SMTP failure'), { code: 'EAUTH' }); };
    try {
      assert.equal((await post('/forgot-password', { email: 'reset@example.com' })).status, 503);
      const user = await User.findOne({ email: 'reset@example.com' }).select('+resetOtpHash +resetOtpSentAt');
      assert.equal(user.resetOtpHash, undefined);
      assert.equal(user.resetOtpSentAt, undefined);
    } finally {
      transporter.sendMail = working;
    }
    assert.equal((await post('/forgot-password', { email: 'reset@example.com' })).status, 303);
  });
});

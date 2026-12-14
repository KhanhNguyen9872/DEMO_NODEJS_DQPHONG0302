const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
require('dotenv').config({ quiet: true });
process.env.APP_ORIGIN = 'http://localhost:3000';
process.env.JWT_SECRET ||= 'test-secret-for-mshv-integration-32-characters';
const mongoose = require('mongoose');
const Book = require('../models/book');
const User = require('../models/mongoUser');
const Cart = require('../models/cart');
const Order = require('../models/order');
const app = require('../app');
const dbName = `mshv_cart_test_${Date.now()}_${process.pid}`;
let server, base, a, b, admin, books;
const password = 'CartTestPassword123!';

async function request(path, body, cookie = a?.cookie, origin = process.env.APP_ORIGIN) {
  const response = await fetch(base + path, {
    method: body ? 'POST' : 'GET', redirect: 'manual',
    headers: { ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded', Origin: origin } : {}) },
    body: body ? new URLSearchParams(body) : undefined
  });
  return { status: response.status, html: await response.text(),
    location: response.headers.get('location'), cookies: response.headers.getSetCookie() };
}
async function login(user) {
  const response = await request('/login', { email: user.email, password }, '');
  assert.equal(response.status, 303);
  return response.cookies.find(x => x.startsWith('token=')).split(';')[0];
}
async function checkoutBody() {
  const response = await request('/cart');
  assert.equal(response.status, 200);
  const value = name => response.html.match(new RegExp(`name="${name}" value="([^"]*)"`))[1]
    .replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
  return { requestId: value('requestId'), items: value('items'), address: '123 Đường kiểm thử' };
}

before(async () => {
  assert.ok(process.env.MONGO_URI);
  await mongoose.connect(process.env.MONGO_URI, { dbName, serverSelectionTimeoutMS: 5000 });
  await Promise.all([Cart.init(), Order.init()]);
  [a, b, admin] = await User.create([
    { name: 'Cart A', email: 'cart-a@example.com', password },
    { name: 'Cart B', email: 'cart-b@example.com', password },
    { name: 'Admin', email: 'cart-admin@example.com', password, role: 'admin' }
  ]);
  books = await Book.create([
    { title: 'Sách A', author: 'A', price: 120000 },
    { title: 'Sách B', author: 'B', price: 95000 },
    { title: 'Chưa có giá', author: 'C' }
  ]);
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://localhost:${server.address().port}`;
  a.cookie = await login(a); b.cookie = await login(b); admin.cookie = await login(admin);
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

test('Giỏ MongoDB và đặt hàng', async t => {
  await t.test('Chặn khách, POST khác nguồn và sách chưa có giá', async () => {
    assert.equal((await request('/cart', null, '')).status, 302);
    assert.equal((await request('/cart/add', { bookId: books[0].id }, a.cookie, 'https://wrong.example')).status, 403);
    assert.equal((await request('/cart/add', { bookId: books[2].id })).status, 400);
    assert.equal(await Cart.countDocuments(), 0);
  });
  await t.test('Thêm đồng thời không mất cập nhật và chỉ tạo một giỏ', async () => {
    const results = await Promise.all([1, 2].map(() => request('/cart/add', { bookId: books[0].id })));
    assert.deepEqual(results.map(x => x.status), [303, 303]);
    assert.equal(await Cart.countDocuments({ user: a._id }), 1);
    const cart = await Cart.findOne({ user: a._id }).lean();
    assert.equal(cart.items[0].qty, 2);
    assert.equal(String(cart.items[0].book), books[0].id);
    assert.equal(cart.items[0].price, undefined);
    assert.ok(results.every(x => !x.cookies.some(c => c.startsWith('bookCart='))));
  });
  await t.test('Đăng xuất rồi đăng nhập giữ giỏ; bỏ qua cookie giỏ cũ', async () => {
    assert.equal((await request('/logout', {})).status, 303);
    a.cookie = await login(a);
    const response = await request('/cart', null, a.cookie + '; bookCart=invalid');
    assert.match(response.html, /240.000/);
    assert.equal((await Cart.findOne({ user: a._id })).items[0].qty, 2);
  });
  await t.test('Sửa, xóa, giới hạn số lượng và tách biệt hai tài khoản', async () => {
    assert.equal((await request('/cart/update', { bookId: books[0].id, qty: '3', userId: b.id })).status, 303);
    for (const qty of ['0', '11', '2.5', 'abc']) {
      assert.equal((await request('/cart/update', { bookId: books[0].id, qty })).status, 400);
    }
    assert.equal((await request('/cart/update', { bookId: books[0].id, qty: '8', userId: a.id }, b.cookie)).status, 400);
    await request('/cart/remove', { bookId: books[0].id, userId: a.id }, b.cookie);
    assert.equal((await Cart.findOne({ user: a._id })).items[0].qty, 3);
    await request('/cart/add', { bookId: books[1].id });
    await request('/cart/remove', { bookId: books[1].id });
    assert.equal((await Cart.findOne({ user: a._id })).items.length, 1);
    assert.match((await request('/cart', null, b.cookie)).html, /Giỏ hàng đang trống/);
  });
  await t.test('Đọc giá mới từ Book; chặn giả nội dung và giữ giỏ khi lỗi', async () => {
    await Book.updateOne({ _id: books[0]._id }, { $set: { price: 130000 } });
    assert.match((await request('/cart')).html, /390.000/);
    const body = await checkoutBody();
    assert.equal((await request('/orders', { ...body, address: 'abc' })).status, 400);
    assert.equal((await request('/orders', { ...body, items: JSON.stringify([{ bookId: books[1].id, qty: 1 }]) })).status, 409);
    await Book.updateOne({ _id: books[0]._id }, { $set: { price: null } });
    assert.equal((await request('/orders', body)).status, 400);
    await Book.updateOne({ _id: books[0]._id }, { $set: { price: 130000 } });
    const create = Order.create;
    try {
      Order.create = async () => { throw new Error('Lỗi lưu đơn giả lập'); };
      assert.equal((await request('/orders', body)).status, 500);
    } finally { Order.create = create; }
    assert.equal(await Order.countDocuments(), 0);
    assert.equal((await Cart.findOne({ user: a._id })).items[0].qty, 3);
  });
  let body, location;
  await t.test('Đặt thành công lưu giá server và xóa đúng giỏ; hai POST không trùng đơn', async () => {
    body = await checkoutBody();
    const results = await Promise.all([1, 2].map(() => request('/orders', { ...body, total: '1', userId: b.id })));
    assert.deepEqual(results.map(x => x.status), [303, 303]);
    assert.equal(results[0].location, results[1].location);
    location = results[0].location;
    assert.equal(await Order.countDocuments(), 1);
    const order = await Order.findOne().lean();
    assert.equal(order.total, 390000);
    assert.equal(String(order.user), a.id);
    assert.equal(order.items[0].unitPrice, 130000);
    assert.equal(await Cart.countDocuments({ user: a._id }), 0);
    assert.equal((await request(location)).status, 200);
    assert.equal((await request(location, null, b.cookie)).status, 404);
  });
  await t.test('Gửi lại đơn cũ không xóa giỏ mới; form cũ bị từ chối sau khi sửa giỏ', async () => {
    await request('/cart/add', { bookId: books[1].id });
    const replay = await request('/orders', body);
    assert.equal(replay.location, location);
    assert.equal((await Cart.findOne({ user: a._id })).items[0].qty, 1);
    const stale = await checkoutBody();
    await request('/cart/update', { bookId: books[1].id, qty: '2' });
    assert.equal((await request('/orders', stale)).status, 409);
    assert.equal((await request('/orders', { ...body, address: 'Địa chỉ thay đổi' })).status, 409);
    assert.equal(await Order.countDocuments(), 1);
    await request('/cart/remove', { bookId: books[1].id });
    assert.match((await request('/cart')).html, /Giỏ hàng đang trống/);
  });
  await t.test('Form admin chặn sai quyền, sai nguồn và trạng thái cũ; khách thấy trạng thái mới', async () => {
    const listPath = '/admin/orders';
    const statusPath = `/admin${location}/status`;
    const confirm = { from: 'pending', to: 'confirmed' };
    assert.equal((await request(listPath, null, '')).status, 302);
    assert.equal((await request(listPath)).status, 403);
    assert.equal((await request(statusPath, confirm)).status, 403);
    const before = await request(listPath, null, admin.cookie);
    assert.equal(before.status, 200);
    assert.match(before.html, /name="from" value="pending"/);
    assert.equal((await request(statusPath, confirm, admin.cookie, 'https://wrong.example')).status, 403);
    const updated = await request(statusPath, confirm, admin.cookie);
    assert.equal(updated.status, 303);
    assert.equal(updated.location, listPath);
    assert.equal((await request(statusPath, { from: 'pending', to: 'cancelled' }, admin.cookie)).status, 409);
    assert.match((await request('/orders')).html, /Đã xác nhận/);
    assert.match((await request(location)).html, /Đã xác nhận/);
    assert.equal((await request(location, null, b.cookie)).status, 404);
    assert.equal((await request(statusPath, { from: 'confirmed', to: 'cancelled' }, admin.cookie)).status, 303);
    const cancelled = await request(listPath, null, admin.cookie);
    assert.match(cancelled.html, /Đã hủy/);
    assert.ok(!cancelled.html.includes(`action="${statusPath}"`));
  });
});

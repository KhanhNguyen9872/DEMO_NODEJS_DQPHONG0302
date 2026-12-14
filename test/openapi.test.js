const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
require('dotenv').config({ quiet: true });
process.env.JWT_SECRET ||= 'test-secret-for-mshv-integration-32-characters';
const mongoose = require('mongoose');
const User = require('../models/mongoUser');
const Book = require('../models/book');
const Order = require('../models/order');
const SwaggerParser = require('@apidevtools/swagger-parser');
const app = require('../app');

const dbName = `mshv_test_openapi_${Date.now()}_${process.pid}`;
const password = 'SwaggerTest123!';
let server, base, admin, a, b, books;

async function request(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body)
  });
  const contentType = response.headers.get('content-type') || '';
  return {
    status: response.status, location: response.headers.get('location'),
    body: contentType.includes('application/json') ? await response.json() : await response.text()
  };
}

async function login(user) {
  const response = await request('/api/v1/login', {
    method: 'POST', body: { email: user.email, password }
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.role, user.role);
  assert.ok(response.body.AccessToken);
  user.token = response.body.AccessToken;
}

before(async () => {
  assert.ok(process.env.MONGO_URI);
  await mongoose.connect(process.env.MONGO_URI, { dbName, serverSelectionTimeoutMS: 10000 });
  await Promise.all([User.init(), Order.init()]);
  [admin, a, b] = await User.create([
    { name: 'Admin', email: 'admin@example.com', password, role: 'admin' },
    { name: 'User A', email: 'a@example.com', password },
    { name: 'User B', email: 'b@example.com', password }
  ]);
  books = await Book.create([
    { title: 'Node.js', author: 'Jane', price: 120000 },
    { title: 'MongoDB', author: 'Jane', price: 80000 },
    { title: 'Chưa có giá', author: 'Jane' }
  ]);
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  await Promise.all([admin, a, b].map(login));
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

test('Swagger UI tải đặc tả hợp lệ và gọi danh mục sản phẩm', async () => {
  const [docs, init, spec, products] = await Promise.all([
    request('/docs/'), request('/docs/swagger-ui-init.js'), request('/openapi.json'),
    request('/api/v1/products')
  ]);
  assert.equal(docs.status, 200);
  assert.match(docs.body, /API Nhà sách MSHV/);
  assert.match(init.body, /openapi\.json/);
  assert.equal(spec.status, 200);
  assert.equal(spec.body.servers[0].url, '/api/v1');
  await SwaggerParser.validate(spec.body, { resolve: { external: false } });
  assert.equal(products.status, 200);
  assert.deepEqual(products.body.data.map(({ _id }) => _id), books.slice(0, 2).map(book => book.id));
  assert.ok(products.body.data.every(product => Number.isSafeInteger(product.price)));
});

test('Tìm và đếm sách, xem chi tiết và sắp xếp sản phẩm theo giá', async () => {
  const booksPath = '/api/v1/books';
  const productsPath = '/api/v1/products';
  const [match, all, literal, repeated, count] = await Promise.all([
    request(booksPath + '?q=NoDe'),
    request(booksPath + '?q='),
    request(booksPath + '?q=.*'),
    request(booksPath + '?q=node&q=mongo'),
    request(booksPath + '/count')
  ]);
  assert.equal(match.status, 200);
  assert.deepEqual(match.body.data.map(book => book.title), ['Node.js']);
  assert.equal(all.status, 200);
  assert.equal(all.body.data.length, books.length);
  assert.equal(literal.status, 200);
  assert.deepEqual(literal.body.data, []);
  assert.equal(repeated.status, 400);
  assert.equal(count.status, 200);
  assert.deepEqual(count.body, { total: books.length });

  const [detail, badId, missing, unpriced, ascending, descending, badSort] = await Promise.all([
    request(productsPath + '/' + books[0].id),
    request(productsPath + '/abc'),
    request(productsPath + '/' + new mongoose.Types.ObjectId()),
    request(productsPath + '/' + books[2].id),
    request(productsPath + '?sort=price_asc'),
    request(productsPath + '?sort=price_desc'),
    request(productsPath + '?sort=title')
  ]);
  assert.equal(detail.status, 200);
  assert.deepEqual(detail.body, { data: { _id: books[0].id, title: 'Node.js', price: 120000 } });
  assert.equal(badId.status, 400);
  assert.equal(missing.status, 404);
  assert.equal(unpriced.status, 404);
  assert.equal(ascending.status, 200);
  assert.deepEqual(ascending.body.data.map(product => product.price), [80000, 120000]);
  assert.equal(descending.status, 200);
  assert.deepEqual(descending.body.data.map(product => product.price), [120000, 80000]);
  assert.equal(badSort.status, 400);
});

test('Đơn hàng kiểm tra JWT, quyền sở hữu, snapshot và gửi lại đồng thời', async () => {
  const post = (body, token = a.token) => request('/api/v1/orders', { method: 'POST', token, body });
  const productId = books[0].id;
  const body = {
    requestId: randomUUID(), address: '123 Đường kiểm thử',
    items: [{ productId, qty: 2, unitPrice: 1 }]
  };
  assert.equal((await post(body, '')).status, 401);
  assert.equal((await post(body, 'invalid-token')).status, 401);
  assert.equal((await post({ ...body, items: [{ productId, qty: 11 }] })).status, 400);
  assert.equal((await post({ ...body, items: [{ productId, qty: 1 }, { productId: productId.toUpperCase(), qty: 1 }] })).status, 400);
  assert.equal((await post({ ...body, items: [{ productId: books[2].id, qty: 1 }] })).status, 400);
  const concurrent = await Promise.all([post(body), post(body)]);
  assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 201]);
  const created = concurrent.find(r => r.status === 201);
  const replay = concurrent.find(r => r.status === 200);
  const order = created.body.data;
  assert.equal(created.body.replayed, false);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.data._id, order._id);
  assert.equal(order.total, 240000);
  assert.deepEqual(order.items, [{ productId, title: 'Node.js', unitPrice: 120000, qty: 2 }]);
  assert.equal(await Order.countDocuments({ requestId: body.requestId }), 1);
  assert.equal((await post({ ...body, items: [{ productId, qty: 1 }] })).status, 409);
  assert.equal((await request('/api/v1/orders/abc', { token: a.token })).status, 400);
  assert.equal((await request(created.location, { token: b.token })).status, 404);
  assert.deepEqual((await request(created.location, { token: a.token })).body.data, order);
  assert.deepEqual((await request('/api/v1/orders', { token: b.token })).body.data, []);
  assert.deepEqual((await request('/api/v1/orders', { token: a.token })).body.data, [order]);
});

test('Admin cập nhật trạng thái qua REST và khách đọc lại đơn của mình', async () => {
  const create = () => request('/api/v1/orders', {
    method: 'POST', token: a.token,
    body: { requestId: randomUUID(), address: '123 Đường kiểm thử', items: [{ productId: books[0].id, qty: 1 }] }
  });
  const created = await create();
  assert.equal(created.status, 201);
  assert.equal(created.body.data.status, 'pending');
  const orderId = created.body.data._id;
  const path = '/api/v1/admin/orders';
  const patch = (from, to, token = admin.token, id = orderId) =>
    request(`${path}/${id}/status`, { method: 'PATCH', token, body: { from, to } });

  assert.equal((await request(path)).status, 401);
  assert.equal((await request(path, { token: a.token })).status, 403);
  const list = await request(path, { token: admin.token });
  assert.equal(list.status, 200);
  const summary = list.body.data.find(order => order._id === orderId);
  assert.deepEqual(Object.keys(summary).sort(), ['_id', 'createdAt', 'status', 'total', 'updatedAt']);
  assert.equal((await patch('pending', 'confirmed', '')).status, 401);
  assert.equal((await patch('pending', 'confirmed', a.token)).status, 403);
  assert.equal((await patch('pending', 'typo')).status, 400);
  assert.equal((await patch('pending', 'confirmed', admin.token, 'abc')).status, 400);
  assert.equal((await patch('pending', 'confirmed', admin.token, new mongoose.Types.ObjectId())).status, 404);
  assert.equal((await patch('pending', 'completed')).status, 409);

  const raced = await Promise.all([patch('pending', 'confirmed'), patch('pending', 'cancelled')]);
  assert.deepEqual(raced.map(result => result.status).sort(), [200, 409]);
  const winner = raced.find(result => result.status === 200).body.data;
  assert.equal(winner.total, created.body.data.total);
  const own = await request(created.location, { token: a.token });
  assert.equal(own.body.data.status, winner.status);
  assert.equal((await request(created.location, { token: b.token })).status, 404);

  const complete = await create();
  const id = complete.body.data._id;
  for (const [from, to] of [['pending', 'confirmed'], ['confirmed', 'shipping'], ['shipping', 'completed']]) {
    const updated = await patch(from, to, admin.token, id);
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.status, to);
  }
  assert.equal((await patch('completed', 'cancelled', admin.token, id)).status, 409);
  assert.equal((await request(complete.location, { token: a.token })).body.data.status, 'completed');
});

test('Books CRUD và Users CRUD tuân thủ quyền admin và mã phản hồi', async () => {
  const write = (method, path, body, token = admin.token) => request(path, { method, token, body });
  const bookInput = { title: 'Sách thử', author: 'An', price: 50000, category: 'IT' };
  assert.equal((await write('POST', '/api/v1/books', bookInput, a.token)).status, 403);
  assert.equal((await request('/api/v1/books/id-sai')).status, 400);
  const book = await write('POST', '/api/v1/books', bookInput);
  assert.equal(book.status, 201);
  assert.equal(book.body.success, true);
  assert.equal(book.location, '/api/v1/books/' + book.body.data._id);
  const replaced = await write('PUT', book.location, { title: 'Tên mới', author: 'An' });
  assert.equal(replaced.status, 200);
  assert.equal(replaced.body.data.category, '');
  assert.equal(replaced.body.data.price, null);
  const deleted = await write('DELETE', book.location);
  assert.equal(deleted.status, 204);
  assert.equal(deleted.body, '');
  assert.equal((await request(book.location)).status, 404);

  const users = '/api/v1/users';
  assert.equal((await request(users)).status, 401);
  assert.equal((await request(users, { token: b.token })).status, 403);
  const input = { name: 'User thử', email: 'new@example.com', password, role: 'admin' };
  const user = await write('POST', users, input);
  assert.equal(user.status, 201);
  assert.equal(user.body.data.role, 'user');
  assert.equal(user.body.data.password, undefined);
  assert.equal((await write('POST', users, input)).status, 409);
  assert.equal((await write('DELETE', users + '/' + admin.id)).status, 403);
  const updated = await write('PUT', user.location, { name: 'Đã sửa', email: input.email, password: 'NewPassword123!' });
  assert.equal(updated.status, 200);
  const saved = await User.findById(user.body.data._id).select('+password');
  assert.ok(await saved.checkPassword('NewPassword123!'));
  assert.equal((await request(user.location, { token: admin.token })).body.data.name, 'Đã sửa');
  assert.equal((await write('DELETE', user.location)).status, 204);
  assert.equal((await request(user.location, { token: admin.token })).status, 404);
});

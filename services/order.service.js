const { createHash } = require('node:crypto');
const mongoose = require('mongoose');
const Book = require('../models/book');
const Order = require('../models/order');
const { invalid, validPrice } = require('../utils/cart');
const { statuses, transitions } = require('../utils/order-status');

const adminOrderFields = 'status total createdAt updatedAt';

function fingerprintFor(rows, address) {
  return createHash('sha256').update(JSON.stringify({ rows, address })).digest('hex');
}

async function createOrder(filter, rows, address, fingerprint) {
  await Order.init();
  const books = await Book.find({ _id: { $in: rows.map(item => item.bookId) } }).lean();
  const byId = new Map(books.map(book => [String(book._id), book]));
  const items = rows.map(item => {
    const book = byId.get(item.bookId);
    if (!book || !validPrice(book.price)) {
      invalid('Có sách đã bị xóa hoặc chưa có giá bán.');
    }
    return { book: book._id, title: book.title, unitPrice: book.price, qty: item.qty };
  });
  const total = items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  if (!Number.isSafeInteger(total)) invalid('Tổng tiền không hợp lệ.');

  try {
    const order = await Order.create({ ...filter, fingerprint, address, items, total });
    return { order, replayed: false };
  } catch (err) {
    if (err.code !== 11000) throw err;
    const order = await Order.findOne(filter);
    if (!order) throw err;
    return { order, replayed: true };
  }
}

function listOrders(user) {
  return Order.find({ user }).select('-fingerprint').sort({ createdAt: -1, _id: -1 }).limit(20).lean();
}

function findOrder(user, id) {
  return Order.findOne({ _id: id, user }).select('-fingerprint').lean();
}

function listAdminOrders() {
  return Order.find().select(adminOrderFields).sort({ createdAt: -1, _id: -1 }).limit(50).lean();
}

async function updateOrderStatus(id, { from, to } = {}) {
  if (!mongoose.isObjectIdOrHexString(id) || !statuses.includes(from) || !statuses.includes(to)) {
    return { status: 400, message: 'Mã đơn hoặc trạng thái không hợp lệ.' };
  }
  if (!transitions[from].includes(to)) {
    return { status: 409, message: 'Bước chuyển trạng thái không được phép.' };
  }

  const order = await Order.findOneAndUpdate(
    { _id: id, status: from },
    { $set: { status: to } },
    { returnDocument: 'after', runValidators: true }
  ).select(adminOrderFields).lean();

  if (order) return { status: 200, order };
  if (!await Order.exists({ _id: id })) {
    return { status: 404, message: 'Không tìm thấy đơn hàng.' };
  }
  return { status: 409, message: 'Đơn đã thay đổi. Hãy tải lại danh sách.' };
}

module.exports = { createOrder, fingerprintFor, listOrders, findOrder, listAdminOrders, updateOrderStatus };

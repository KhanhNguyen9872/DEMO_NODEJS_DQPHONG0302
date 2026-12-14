const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const Cart = require('../models/cart');
function invalid(message) {
  const err = new Error(message); err.status = 400; throw err;
}
function parseItems(raw) {
  let items;
  try { items = JSON.parse(raw); }
  catch { invalid('Giỏ hàng không đúng định dạng.'); }
  return normalizeItems(items);
}

function normalizeItems(items) {
  if (!Array.isArray(items) || items.length > 20) {
    invalid('Giỏ hàng tối đa 20 đầu sách.');
  }
  const rows = items.map(item => {
    if (!item || typeof item.bookId !== 'string' ||
        !mongoose.isObjectIdOrHexString(item.bookId) ||
        !Number.isSafeInteger(item.qty) || item.qty < 1 || item.qty > 10) {
      invalid('Sách hoặc số lượng không hợp lệ.');
    }
    return { bookId: item.bookId.toLowerCase(), qty: item.qty };
  });
  if (new Set(rows.map(x => x.bookId)).size !== rows.length) {
    invalid('Một sách chỉ được xuất hiện một dòng.');
  }
  return rows.sort((a, b) => a.bookId.localeCompare(b.bookId));
}
// Một giỏ cho mỗi tài khoản; unique index xử lý hai yêu cầu tạo cùng lúc.
async function load(user) {
  await Cart.init();
  try {
    return await Cart.findOneAndUpdate({ user },
      { $setOnInsert: { user, items: [], requestId: randomUUID() } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
  } catch (err) {
    if (err.code !== 11000) throw err;
    return Cart.findOne({ user });
  }
}
function serialize(doc) {
  return { requestId: doc.requestId, items: doc.items.map(item => ({
    bookId: String(item.book), qty: item.qty
  })).sort((a, b) => a.bookId.localeCompare(b.bookId)) };
}
async function read(req) {
  return serialize(await load(req.user._id));
}
// Nếu hai tab cùng sửa giỏ, đọc lại bản mới trước khi thử lưu lại.
async function mutate(req, change) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const doc = await load(req.user._id);
    change(doc);
    doc.requestId = randomUUID();
    try { await doc.save(); return; }
    catch (err) { if (err.name !== 'VersionError') throw err; }
  }
  const err = new Error('Giỏ vừa thay đổi. Vui lòng thử lại.');
  err.status = 409; throw err;
}
async function clearIfCurrent(req, requestId) {
  // Không xóa giỏ mới nếu người dùng đã sửa giỏ ở tab khác.
  await Cart.deleteOne({ user: req.user._id, requestId });
}
function validPrice(price) {
  return Number.isSafeInteger(price) && price >= 0;
}
module.exports = { read, mutate, clearIfCurrent, parseItems, normalizeItems, invalid,
  validPrice };

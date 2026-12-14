const router = require('express').Router();
const mongoose = require('mongoose');
const Book = require('../models/book');
const cart = require('../utils/cart');
const { requireAuth, requireSameOrigin } = require('../middlewares/auth');

router.use(requireAuth);

router.get('/', async (req, res) => {
  const current = await cart.read(req);
  const books = await Book.find({
    _id: { $in: current.items.map(x => x.bookId) }
  }).lean();

  const byId = new Map(books.map(x => [String(x._id), x]));
  const rows = current.items.map(item => {
    const book = byId.get(item.bookId);
    const available = Boolean(book && cart.validPrice(book.price));
    return { ...item, title: book?.title || 'Sách đã bị xóa',
      price: available ? book.price : null,
      subtotal: available ? book.price * item.qty : null };
  });
  const total = rows.reduce((sum, x) => sum + (x.subtotal || 0), 0);
  const canCheckout = rows.length > 0 &&
    rows.every(x => x.price !== null) && Number.isSafeInteger(total);
  res.render('cart', { title: 'Giỏ hàng', rows, total, canCheckout,
    requestId: current.requestId, itemsJSON: JSON.stringify(current.items) });
});

router.post('/add', requireSameOrigin, async (req, res) => {
  const id = req.body.bookId;
  if (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) {
    cart.invalid('ID sách không hợp lệ.');
  }
  const book = await Book.findById(id).lean();
  if (!book || !cart.validPrice(book.price)) {
    cart.invalid('Sách không tồn tại hoặc chưa có giá bán.');
  }
  await cart.mutate(req, current => {
    const item = current.items.find(x => String(x.book) === String(book._id));
    if (item) {
      if (item.qty >= 10) cart.invalid('Mỗi sách tối đa 10 cuốn.');
      item.qty += 1;
    } else {
      if (current.items.length >= 20) cart.invalid('Tối đa 20 đầu sách.');
      current.items.push({ book: book._id, qty: 1 });
    }
  });
  res.redirect(303, '/cart');
});

router.post('/update', requireSameOrigin, async (req, res) => {
  const text = req.body.qty;
  if (typeof text !== 'string' || !/^(?:[1-9]|10)$/.test(text)) {
    cart.invalid('Số lượng phải là số nguyên từ 1 đến 10.');
  }
  await cart.mutate(req, current => {
    const item = current.items.find(x => String(x.book) === req.body.bookId);
    if (!item) cart.invalid('Sách không có trong giỏ của bạn.');
    item.qty = Number(text);
  });
  res.redirect(303, '/cart');
});

router.post('/remove', requireSameOrigin, async (req, res) => {
  await cart.mutate(req, current => {
    current.items = current.items.filter(x => String(x.book) !== req.body.bookId);
  });
  res.redirect(303, '/cart');
});

module.exports = router;

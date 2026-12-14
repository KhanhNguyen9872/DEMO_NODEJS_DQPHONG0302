const router = require('express').Router();
const mongoose = require('mongoose');
const Book = require('../../models/book');
const { validPrice } = require('../../utils/cart');

const priceRange = { $gte: 0, $lte: Number.MAX_SAFE_INTEGER };
const productFields = '_id title price';
const priceSort = new Map([
  ['price_asc', { price: 1, _id: 1 }],
  ['price_desc', { price: -1, _id: 1 }]
]);

router.get('/', async (req, res) => {
  const { sort } = req.query;
  if (sort !== undefined && !priceSort.has(sort)) {
    return res.status(400).json({ message: 'sort phải là price_asc hoặc price_desc.' });
  }

  const books = await Book.find({ price: priceRange })
    .select(productFields).sort(priceSort.get(sort) ?? { _id: 1 }).lean();
  const data = books.filter(book => validPrice(book.price));
  return res.json({ data });
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ message: 'ID sản phẩm không hợp lệ.' });
  }

  const product = await Book.findById(id).select(productFields).lean();
  if (!product || !validPrice(product.price)) {
    return res.status(404).json({ message: 'Không tìm thấy sản phẩm có giá bán.' });
  }
  return res.json({ data: product });
});

module.exports = router;

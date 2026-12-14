const Book = require('../models/book');
const result = require('../utils/response');
const mongoose = require('mongoose');

const textLimits = {
  title: 200, author: 200, category: 100, edition: 100,
  description: 5000, url: 2048
};

function readBook(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;

  const book = {};
  for (const [field, limit] of Object.entries(textLimits)) {
    const required = field === 'title' || field === 'author';
    const value = body[field] === undefined && !required ? '' : body[field];
    if (typeof value !== 'string') return null;
    book[field] = value.trim();
    if (book[field].length > limit || (required && !book[field])) return null;
  }

  const { price = null } = body;
  if (price !== null && (!Number.isSafeInteger(price) || price < 0)) return null;
  return { ...book, price };
}

exports.validateId = (req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return result.fail(res, 400, 'ID sách không hợp lệ.');
  }
  return next();
};

exports.list = async (req, res) => {
  const { q = '' } = req.query;
  if (typeof q !== 'string') {
    return result.fail(res, 400, 'q phải là một chuỗi.');
  }

  const keyword = q.trim().replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
  const filter = keyword ? { title: { $regex: keyword, $options: 'i' } } : {};
  return result.ok(res, await Book.find(filter));
};

exports.count = async (req, res) => {
  const total = await Book.countDocuments();
  return res.json({ total });
};

exports.findid = async (req, res) => {
  const book = await Book.findById(req.params.id);
  if (!book) return result.fail(res, 404, 'Không tìm thấy sách.');
  return result.ok(res, book);
};

exports.create = async (req, res) => {
  const data = readBook(req.body);
  if (!data) return result.fail(res, 400, 'Dữ liệu sách không hợp lệ.');

  const book = await Book.create(data);
  res.location('/api/v1/books/' + book.id);
  return result.created(res, book);
};

exports.replace = async (req, res) => {
  const data = readBook(req.body);
  if (!data) return result.fail(res, 400, 'Dữ liệu sách không hợp lệ.');

  const book = await Book.findByIdAndUpdate(req.params.id, { $set: data }, {
    returnDocument: 'after', runValidators: true
  });
  if (!book) return result.fail(res, 404, 'Không tìm thấy sách.');
  return result.ok(res, book);
};

exports.remove = async (req, res) => {
  const book = await Book.findByIdAndDelete(req.params.id);
  if (!book) return result.fail(res, 404, 'Không tìm thấy sách.');
  return res.status(204).end();
};

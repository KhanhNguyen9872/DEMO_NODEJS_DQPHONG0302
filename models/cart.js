const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');

const cartSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User',
    required: true, unique: true },
  items: {
    type: [{
      _id: false,
      book: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
      qty: { type: Number, required: true, min: 1, max: 10,
        validate: Number.isSafeInteger }
    }],
    default: [],
    validate: {
      validator: items => items.length <= 20 &&
        new Set(items.map(item => String(item.book))).size === items.length,
      message: 'Giỏ tối đa 20 đầu sách và không được trùng sách.'
    }
  },
  requestId: { type: String, required: true, default: randomUUID }
}, { timestamps: true, collection: 'carts', optimisticConcurrency: true });

module.exports = mongoose.model('Cart', cartSchema);

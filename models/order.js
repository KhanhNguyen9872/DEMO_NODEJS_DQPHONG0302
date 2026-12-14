const mongoose = require('mongoose');
const { statuses } = require('../utils/order-status');
const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId,
    ref: 'User', required: true, index: true },
  requestId: { type: String, required: true },
  fingerprint: { type: String, required: true },
  address: { type: String, required: true, maxlength: 300 },
  items: [{
    _id: false,
    book: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
    title: { type: String, required: true },
    unitPrice: { type: Number, required: true, min: 0 },
    qty: { type: Number, required: true, min: 1, max: 10 }
  }],
  total: { type: Number, required: true, min: 0 },
  status: { type: String, required: true, enum: statuses, default: 'pending' }
}, { timestamps: true, collection: 'orders' });
orderSchema.index({ user: 1, requestId: 1 }, { unique: true });

module.exports = mongoose.model('Order', orderSchema);

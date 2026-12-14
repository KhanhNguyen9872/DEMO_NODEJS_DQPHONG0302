const router = require('express').Router();
const mongoose = require('mongoose');
const Order = require('../../models/order');
const { requireBearer } = require('../../middlewares/auth');
const { normalizeItems, invalid } = require('../../utils/cart');
const { createOrder, fingerprintFor, listOrders, findOrder } = require('../../services/order.service');

function serialize(order) {
  return {
    _id: order._id,
    owner: order.user,
    requestId: order.requestId,
    address: order.address,
    items: order.items.map(item => ({
      productId: item.book, title: item.title, unitPrice: item.unitPrice, qty: item.qty
    })),
    total: order.total,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt
  };
}

router.use(requireBearer);

router.get('/', async (req, res) => {
  const orders = await listOrders(req.user._id);
  return res.json({ data: orders.map(serialize) });
});

router.get('/:id', async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) invalid('ID đơn hàng không hợp lệ.');
  const order = await findOrder(req.user._id, req.params.id);
  if (!order) return res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });
  return res.json({ data: serialize(order) });
});

router.post('/', async (req, res) => {
  const { requestId, address, items } = req.body || {};
  if (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{16,80}$/.test(requestId) ||
      typeof address !== 'string' || address.trim().length < 5 || address.trim().length > 300 ||
      !Array.isArray(items) || items.length < 1 || items.length > 20) {
    invalid('Kiểm tra mã đặt hàng, địa chỉ và danh sách sản phẩm.');
  }
  const rows = normalizeItems(items.map(item => ({ bookId: item?.productId, qty: item?.qty })));
  const shippingAddress = address.trim();
  const fingerprint = fingerprintFor(rows, shippingAddress);
  const filter = { user: req.user._id, requestId };
  const existing = await Order.findOne(filter);
  const { order, replayed } = existing
    ? { order: existing, replayed: true }
    : await createOrder(filter, rows, shippingAddress, fingerprint);

  if (order.fingerprint !== fingerprint) {
    return res.status(409).json({ message: 'requestId đã dùng cho nội dung khác.' });
  }
  if (!replayed) res.location('/api/v1/orders/' + order.id);
  return res.status(replayed ? 200 : 201).json({ data: serialize(order), replayed });
});

module.exports = router;

const router = require('express').Router();
const mongoose = require('mongoose');
const Order = require('../models/order');
const { createOrder, fingerprintFor, listOrders, findOrder } = require('../services/order.service');
const cart = require('../utils/cart');
const { labels } = require('../utils/order-status');
const { requireAuth, requireSameOrigin } = require('../middlewares/auth');
router.use(requireAuth);


router.get('/', async (req, res) => {
  const orders = await listOrders(req.user._id);
  res.render('orders', { title: 'Đơn hàng của tôi', orders, labels });
});


router.get('/:id', async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    cart.invalid('ID đơn hàng không hợp lệ.');
  }
  const order = await findOrder(req.user._id, req.params.id);
  if (!order) return res.status(404).render('error', {
    title: 'Không tìm thấy đơn hàng', status: 404
  });
  res.render('order-detail', { title: 'Chi tiết đơn hàng', order, labels });
});
router.post('/', requireSameOrigin, async (req, res) => {
  const { requestId, address, items } = req.body;
  if (typeof requestId !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(requestId) ||
      typeof address !== 'string' || address.trim().length < 5 ||
      address.trim().length > 300 || typeof items !== 'string') {
    cart.invalid('Kiểm tra mã đặt hàng, địa chỉ và giỏ hàng.');
  }
  const rows = cart.parseItems(items);
  if (!rows.length) cart.invalid('Giỏ hàng đang trống.');
  const fingerprint = fingerprintFor(rows, address.trim());
  const filter = { user: req.user._id, requestId };
  async function finish(order) {
    if (order.fingerprint !== fingerprint) {
      return res.status(409).render('error', { status: 409,
        title: 'Yêu cầu đặt hàng đã thay đổi',
        message: 'Mở lại giỏ hàng để tạo yêu cầu mới.' });
    }
    await cart.clearIfCurrent(req, requestId);
    return res.redirect(303, '/orders/' + order._id);
  }
  const existing = await Order.findOne(filter);
  if (existing) return finish(existing);
  const current = await cart.read(req);
  if (current.requestId !== requestId ||
      JSON.stringify(current.items) !== JSON.stringify(rows)) {
    return res.status(409).render('error', { status: 409,
      title: 'Giỏ hàng đã thay đổi',
      message: 'Mở lại giỏ hàng và xác nhận lại đơn.' });
  }
  const { order } = await createOrder(filter, rows, address.trim(), fingerprint);
  return finish(order);
});
module.exports = router;

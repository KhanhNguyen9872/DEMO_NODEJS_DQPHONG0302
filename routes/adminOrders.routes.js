const router = require('express').Router();
const { requireAuth, requireRole, requireSameOrigin } = require('../middlewares/auth');
const { listAdminOrders, updateOrderStatus } = require('../services/order.service');
const { labels, transitions } = require('../utils/order-status');

router.use(requireAuth, requireRole('admin'));

router.get('/', async (req, res) => {
  const orders = await listAdminOrders();
  res.render('admin/orders', { title: 'Quản lý đơn hàng', orders, labels, transitions });
});

router.post('/:id/status', requireSameOrigin, async (req, res) => {
  const result = await updateOrderStatus(req.params.id, req.body || {});
  if (result.order) return res.redirect(303, '/admin/orders');

  return res.status(result.status).render('error', {
    title: 'Không thể cập nhật trạng thái đơn hàng',
    status: result.status,
    message: result.message,
    backUrl: '/admin/orders',
    backLabel: 'Về danh sách đơn hàng'
  });
});

module.exports = router;

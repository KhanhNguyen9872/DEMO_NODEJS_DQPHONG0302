const router = require('express').Router();
const { checkAdmin } = require('../../middlewares/auth');
const { listAdminOrders, updateOrderStatus } = require('../../services/order.service');

router.use(checkAdmin);

router.get('/', async (req, res) => {
  res.json({ data: await listAdminOrders() });
});

router.patch('/:id/status', async (req, res) => {
  const result = await updateOrderStatus(req.params.id, req.body || {});
  if (result.order) return res.json({ data: result.order });
  return res.status(result.status).json({ message: result.message });
});

module.exports = router;

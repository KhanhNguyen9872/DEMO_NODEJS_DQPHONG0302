const router = require('express').Router();
const c = require('../controller/adminUser.controller');
const {
  requireAuth, requireRole, requireSameOrigin
} = require('../middlewares/auth');

// Bảo vệ toàn bộ trang và thao tác quản lý user.
router.use(requireAuth, requireRole('admin'));

router.get('/', c.list);
router.get('/new', c.newForm);
router.post('/', requireSameOrigin, c.create);

router.get('/:id/edit', c.loadTarget, c.editForm);
router.post('/:id/edit', requireSameOrigin, c.loadTarget, c.update);

router.get('/:id/delete', c.loadTarget, c.deleteForm);
router.post('/:id/delete', requireSameOrigin, c.loadTarget, c.remove);

module.exports = router;

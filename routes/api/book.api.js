const router = require('express').Router();
const c = require('../../controller/book.api.controller');
const { checkAdmin } = require('../../middlewares/auth');

router.get('/', c.list);
router.get('/count', c.count);
router.get('/:id', c.validateId, c.findid);
router.post('/', checkAdmin, c.create);
router.put('/:id', checkAdmin, c.validateId, c.replace);
router.delete('/:id', checkAdmin, c.validateId, c.remove);

module.exports = router;

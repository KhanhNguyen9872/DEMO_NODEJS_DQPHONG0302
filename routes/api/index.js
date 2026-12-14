const router = require('express').Router();
const User = require('../../models/mongoUser');
const { signToken } = require('../../utils/jwt');
// route /api/v1

// /api/v1/books
router.use('/books', require('./book.api'));
router.use('/products', require('./product.api'));
router.use('/orders', require('./order.api'));
router.use('/admin/orders', require('./adminOrders.api'));
router.use('/integrations', require('./integrations.api'));
// /api/v1/users
router.use('/users', require('./user.api'))
// authen
// /api/v1/login
router.post('/login', async(req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
        return res.status(400).json({ message: 'Nhap email, password' });
    }
    try {
        //tim user
        const user = await User.findOne({ email: email.trim().toLowerCase()})
        .select('+password');
        if (!user || !(await user.checkPassword(password))) {
            return res.status(401).json({ message: 'Sai dang nhap' });
        }
        // đăng nhập thành công
        const token = signToken(user);
        res.json({AccessToken: token, role: user.role });
    } catch (err) {
        res.status(500).json({ message: 'Loi dang nhap' });
    }
})



module.exports = router;

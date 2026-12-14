const router = require('express').Router();
const mongoose = require('mongoose');
const User = require('../../models/mongoUser');
const result = require('../../utils/response');
const { checkAdmin } = require('../../middlewares/auth');
const { readForm, validate, updatePassword } = require('../../utils/admin-user');

const publicFields = '_id name email role createdAt updatedAt';
const serialize = ({ _id, name, email, role, createdAt, updatedAt }) => ({
  _id, name, email, role, createdAt, updatedAt
});

router.use(checkAdmin);

router.param('id', async (req, res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return result.fail(res, 400, 'ID user không hợp lệ.');
  }
  const target = await User.findById(id).select(publicFields + ' __v');
  if (!target) return result.fail(res, 404, 'Không tìm thấy user.');
  if (req.method !== 'GET' && req.method !== 'HEAD' && target.role !== 'user') {
    return result.fail(res, 403, 'Tài khoản admin chỉ được xem.');
  }
  req.targetUser = target;
  return next();
});

router.get('/', async (req, res) => {
  const users = await User.find().select(publicFields).sort({ createdAt: -1, _id: -1 }).lean();
  return result.ok(res, users);
});

router.get('/:id', (req, res) => result.ok(res, serialize(req.targetUser)));

router.post('/', async (req, res) => {
  const data = readForm(req.body);
  const password = req.body?.password;
  const error = validate(data, typeof password === 'string' ? password : '', false);
  if (error) return result.fail(res, 400, error);

  const user = await User.create({ ...data, password, role: 'user' });
  res.location('/api/v1/users/' + user.id);
  return result.created(res, serialize(user));
});

router.put('/:id', async (req, res) => {
  const { targetUser } = req;
  const data = readForm(req.body);
  const password = req.body?.password ?? '';
  if (typeof password !== 'string') {
    return result.fail(res, 400, 'Mật khẩu phải là chuỗi.');
  }
  const error = validate(data, password, true);
  if (error) return result.fail(res, 400, error);

  Object.assign(targetUser, data);
  if (password !== '') updatePassword(targetUser, password);
  await targetUser.save();
  return result.ok(res, serialize(targetUser));
});

router.delete('/:id', async (req, res) => {
  const { deletedCount } = await User.deleteOne({ _id: req.targetUser._id, role: 'user' });
  if (!deletedCount) return result.fail(res, 404, 'Không tìm thấy user.');
  return res.status(204).end();
});

router.use((err, req, res, next) => {
  if (err.code === 11000) return result.fail(res, 409, 'Email đã được sử dụng.');
  if (err.name === 'VersionError') return result.fail(res, 409, 'Tài khoản vừa thay đổi.');
  if (err.name === 'DocumentNotFoundError') return result.fail(res, 404, 'Không tìm thấy user.');
  if (err.name === 'ValidationError') return result.fail(res, 400, 'Dữ liệu user không hợp lệ.');
  return next(err);
});

module.exports = router;

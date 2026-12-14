const mongoose = require('mongoose');
const User = require('../models/mongoUser');

const { text, readForm, validate, updatePassword } = require('../utils/admin-user');

function renderForm(res, data, isEdit, error = null, status = 200) {
  return res.status(status).render('admin/user-form', {
    title: isEdit ? 'Sửa user' : 'Thêm user',
    action: isEdit
      ? '/admin/users/' + data._id + '/edit'
      : '/admin/users',
    isEdit, data, error
  });
}

function formError(err) {
  if (err.code === 11000) return 'Email đã được sử dụng.';
  if (err.name === 'ValidationError') {
    return 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.';
  }
  return null;
}

// Được router gọi trước các route có :id.
exports.loadTarget = async (req, res, next) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).send('ID user không hợp lệ.');
  }
  const target = await User.findById(req.params.id);
  if (!target) return res.status(404).send('Không tìm thấy user.');
  if (target.role !== 'user') {
    return res.status(403).send('Không được sửa hoặc xóa tài khoản admin.');
  }
  req.targetUser = target;
  return next();
};

// READ
exports.list = async (req, res) => {
  const users = await User.find()
    .select('name email role createdAt')
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  const messages = {
    created: 'Thêm user thành công.',
    updated: 'Cập nhật user thành công.',
    deleted: 'Xóa user thành công.'
  };
  const success = Object.hasOwn(messages, req.query.status)
    ? messages[req.query.status] : null;
  return res.render('admin/users', {
    title: 'Quản lý user', users, success
  });
};

exports.newForm = (req, res) => {
  return renderForm(res, { name: '', email: '' }, false);
};

// CREATE
exports.create = async (req, res, next) => {
  const data = readForm(req.body);
  const password = text(req.body?.password);
  const error = validate(data, password, false);
  if (error) return renderForm(res, data, false, error, 400);

  try {
    await User.create({
      name: data.name,
      email: data.email,
      password,
      role: 'user'
    });
    return res.redirect(303, '/admin/users?status=created');
  } catch (err) {
    const message = formError(err);
    if (message) return renderForm(res, data, false, message, 400);
    return next(err);
  }
};

exports.editForm = (req, res) => {
  return renderForm(res, req.targetUser, true);
};

// UPDATE
exports.update = async (req, res, next) => {
  const target = req.targetUser;
  const data = { ...readForm(req.body), _id: target._id };
  const password = text(req.body?.password);
  const error = validate(data, password, true);
  if (error) return renderForm(res, data, true, error, 400);

  try {
    target.name = data.name;
    target.email = data.email;
    if (password !== '') updatePassword(target, password);
    await target.save();
    return res.redirect(303, '/admin/users?status=updated');
  } catch (err) {
    const message = formError(err);
    if (message) return renderForm(res, data, true, message, 400);
    return next(err);
  }
};

exports.deleteForm = (req, res) => {
  return res.render('admin/user-delete', {
    title: 'Xác nhận xóa user', target: req.targetUser
  });
};

// DELETE
exports.remove = async (req, res) => {
  const result = await User.deleteOne({
    _id: req.targetUser._id, role: 'user'
  });
  if (result.deletedCount === 0) {
    return res.status(404).send('User không còn hoặc không được phép xóa.');
  }
  return res.redirect(303, '/admin/users?status=deleted');
};

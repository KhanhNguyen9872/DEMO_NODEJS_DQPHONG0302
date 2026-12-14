const text = (value) => typeof value === 'string' ? value : '';

function readForm(body = {}) {
  return {
    name: text(body.name).trim(),
    email: text(body.email).trim().toLowerCase()
  };
}

function validate(data, password, isEdit) {
  if (!data.name || data.name.length > 80) {
    return 'Họ tên bắt buộc và tối đa 80 ký tự.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    return 'Email không hợp lệ.';
  }
  if ((!isEdit || password !== '') &&
      (password.length < 8 ||
       Buffer.byteLength(password, 'utf8') > 72)) {
    return 'Mật khẩu từ 8 ký tự và tối đa 72 byte UTF-8.';
  }
  return null;
}

function updatePassword(user, password) {
  user.password = password;
  user.resetOtpHash = undefined;
  user.resetOtpExpires = undefined;
  user.resetOtpAttempts = 0;
}

module.exports = { text, readForm, validate, updatePassword };

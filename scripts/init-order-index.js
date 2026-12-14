require('dotenv').config();
const mongoose = require('mongoose');
const Order = require('../models/order');
(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    await Order.init();
    console.log('Đã tạo index user + requestId cho orders.');
  } finally { await mongoose.disconnect(); }
})().catch(() => {
  console.error('Chưa tạo được index. Kiểm tra kết nối MongoDB.');
  process.exitCode = 1;
});

const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
    // MỤC 2: required = bắt buộc; trim = bỏ khoảng trắng hai đầu;
    // maxlength = số ký tự tối đa được lưu cho từng ô.
    title: { type: String, required: true, trim: true, maxlength: 200 },
    author: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, maxlength: 100 },
    edition: { type: String, maxlength: 100 },
    description: { type: String, maxlength: 5000 },
    price: {
        type: Number,
        default: null,
        min: 0,
        validate: {
            validator: value => value === null || Number.isSafeInteger(value),
            message: 'Giá phải là số nguyên VND không âm.'
        }
    },
    url: { type: String, maxlength: 2048 },
    // MỤC 2: MongoDB chỉ lưu đường dẫn và mã ảnh, không lưu dữ liệu file ảnh.
    // image dùng cho thẻ img; không chọn ảnh thì dùng avatar1.png trong public.
    image: { type: String, default: '/images/avatar1.png' },
    // imagePublicId dùng để xóa ảnh trên Cloudinary; ảnh mặc định không có mã.
    imagePublicId: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now }
});

//collection name: books
module.exports = mongoose.model('Book', bookSchema);


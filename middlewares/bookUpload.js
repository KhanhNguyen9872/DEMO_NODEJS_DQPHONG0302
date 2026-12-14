// MỤC 4: Bắt lỗi nhận file và hiển thị lại form thêm sách.
const multer = require('multer');
const upload = require('./upload');

// 'cover' phải giống name của ô chọn ảnh trong views/addbook.pug.
const receiveCover = upload.single('cover');

module.exports = (req, res, next) => {
    // Lỗi nhận file xảy ra trước controller, nên cần bắt ở callback này.
    receiveCover(req, res, (err) => {
        // Đọc form thành công: chuyển sang controller.
        if (!err) return next();

        let message;
        let status = 400; // 400: dữ liệu gửi lên không hợp lệ.

        if (err instanceof multer.MulterError) {
            // MulterError là lỗi giới hạn file, số lượng file hoặc tên ô file.
            message = err.code === 'LIMIT_FILE_SIZE'
                ? 'Ảnh vượt quá 2 MB.'
                : 'Upload không hợp lệ. Chỉ gửi một ảnh bìa.';
            if (err.code === 'LIMIT_FILE_SIZE') status = 413; // 413: file quá lớn.
        } else if (err.code === 'INVALID_IMAGE_TYPE') {
            message = err.message;
        } else {
            // Lỗi khác được chuyển đến middleware lỗi chung trong app.js.
            return next(err);
        }

        // Hiện lại các ô chữ đã đọc được. Người dùng cần chọn lại file ảnh.
        // return kết thúc xử lý tại đây để không chạy tiếp controller.
        return res.status(status).render('addbook', {
            title: 'Thêm sách',
            book: req.body || {},
            error: message
        });
    });
};

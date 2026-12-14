const express = require('express');
const router = express.Router();
const bookController = require('../controller/bookController');
// MỤC 8: Nạp middleware nhận ảnh và xử lý lỗi của form thêm sách.
const bookUpload = require('../middlewares/bookUpload');

//api -> dữ liệu json
// lay tat ca sach localhost:3000/book/getAll
router.get('/getAll', bookController.getAllBooks);
// lay sach theo id localhost:3000/book/getById/1
router.get('/getById/:id', bookController.getBookById);

// website html
// trang localhost:3000/book
router.get('/', bookController.getBookPage);
// trang them sach (phải đặt trước '/:id' để không bị nhận nhầm là id)
router.get('/add', bookController.AddBookPage);
// MỤC 8: app.js gắn router tại /book nên route này là POST /book/add.
// Chạy từ trái sang phải: bookUpload đọc req.body, req.file rồi gọi next().
// Sau đó AddBook upload ảnh lên Cloudinary và lưu thông tin vào MongoDB.
router.post('/add', bookUpload, bookController.AddBook);
// trang thong tin chi tiet của 1 page
router.get('/:id', bookController.getBookDetailPage);


module.exports = router;

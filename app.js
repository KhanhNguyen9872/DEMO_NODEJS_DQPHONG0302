// Load .env before importing modules that read environment variables.
const dotenv = require('dotenv');
dotenv.config();

const express = require('express')
const app = express()
const path = require('path');
const books = require('./data/books.json');
const morgan = require('morgan');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const openapi = require('./openapi');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const User = require('./models/mongoUser');
const { loadUser } = require('./middlewares/auth');
const { attachChat } = require('./realtime/chat');


const mongoose = require('mongoose');

const multer = require('multer');
// Cấu hình multer / configuration for multer
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(__dirname, '/uploads'))
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + '-' + file.originalname)
    }
});
const upload = multer({ storage: storage });
// Middleware để phân tích dữ liệu từ form
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
// Middleware cho static files (CSS, JS, hình ảnh)
app.use(express.static(path.join(__dirname, 'public')));

app.get('/openapi.json', (req, res) => res.json(openapi));

const swaggerOptions = {
  customSiteTitle: openapi.info.title,
  swaggerOptions: { url: '/openapi.json', validatorUrl: null }
};
app.use('/docs', helmet({
  contentSecurityPolicy: { directives: {
    styleSrc: ["'self'", "'unsafe-inline'"],
    connectSrc: ["'self'"],
    upgradeInsecureRequests: null
  } }
}), swaggerUi.serveFiles(null, swaggerOptions), swaggerUi.setup(null, swaggerOptions));

// API routing
app.use('/api/v1', express.json(), require('./routes/api'));
// Loi API tra JSON.

app.use('/api/v1', (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  const message = err.type === 'entity.parse.failed' ? 'JSON không hợp lệ.'
    : status === 413 ? 'Body vượt quá giới hạn kích thước.'
    : err.status === 400 && !err.type ? err.message
    : 'Không thể xử lý yêu cầu.';
  return res.status(status).json({ message });
});

app.use('/api/v1', (req, res) => {
  res.status(404).json({ message: 'Khong co API nay' });
});

// parse cái cookies ra 
app.use(cookieParser());
// kiểm tra xem có token trong cookies hay không
app.use(loadUser);


// Cấu hình view engine là Pug
app.set('view engine' , 'pug');
app.set('views' , path.join(__dirname, 'views'));

app.use(morgan('combined'));
app.use(helmet({
  // Preserve Origin on HTML form submissions for requireSameOrigin.
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: {
    directives: {
      scriptSrc: [
        "'self'",
        "https://cdn.jsdelivr.net"
      ],
      styleSrc: [
        "'self'",
        "https://cdn.jsdelivr.net"
      ],
      imgSrc: [
        "'self'",
        "data:",
        "https:"
      ]
    }
  }
}));

app.use(bodyParser.urlencoded({extended:true}));

app.get('/chat', (_req, res) => {
    res.render('chat', { title: 'Chat nhóm' });
});

app.use('/cart', require('./routes/cart.routes'));
app.use('/orders', require('./routes/order.routes'));

const userRoute = require('./routes/userRoute');
app.use('/user', userRoute);

const bookRoute = require('./routes/bookRoute');
app.use('/book', bookRoute);
app.use('/admin/orders', require('./routes/adminOrders.routes'));
app.use('/admin/users', require('./routes/adminUser.routes'));

// login ; register ; /check admin, .....
const auth = require('./routes/auth.routes')
app.use('/', auth);

app.get('/', (req, res) => {
    res.render('index', { title: 'Trang chủ' });
});

app.use((req,res) => {
    res.status(404).render('error', { status: 404, title: 'Không tìm thấy trang' });
});

app.use((err, req, res, next) => {
    console.error(err.message);
    res.status(err.status || 500).render('error', {
        status: err.status || 500,
        title: 'Không thể xử lý yêu cầu',
        message: 'Vui lòng thử lại sau.'
    });
})

// Chỉ khởi động server khi chạy trực tiếp; test có thể import app riêng.
if (require.main === module) {
    mongoose.connect(process.env.MONGO_URI).then(() => {
        console.log('Connected to MongoDB');
        const server = app.listen(3000, () => {
          console.log('Server is running on port 3000');
        });
        attachChat(server);

        const telegramToken = process.env.TELEGRAM_BOT_TOKEN
          || process.env.TELEGRAM_KEY_TOKEN;
        if (telegramToken) {
          const { startTelegramBot } = require('./realtime/telegram-bot');
          startTelegramBot(telegramToken).catch(err => {
            console.error('Telegram:', err.response?.status || err.code || err.name);
          });
        }

    }).catch(err => {
        console.error('Không thể kết nối MongoDB:', err.name);
        process.exitCode = 1;
    });
}

module.exports = app;

# MSHV thực hành Node.js

Ứng dụng Express 5, Pug và MongoDB có đăng ký đăng nhập, trang quản trị CRUD tài khoản và gửi OTP quên mật khẩu bằng Nodemailer. Phần quản lý hồ sơ MySQL và sách giữ các route hiện có.

## Chạy ứng dụng

1. Cài thư viện bằng `npm install` nếu máy chưa có `node_modules`.
2. Sao chép `.env.example` thành `.env` nếu chưa có; điền MongoDB, JWT secret ngẫu nhiên từ 32 ký tự, SMTP và các dịch vụ dùng trong bài. Không ghi đè `.env` đang có.
3. Giữ `APP_ORIGIN=http://localhost:3000`, rồi chạy `npm start` hoặc `node app.js`.
4. Mở `http://localhost:3000`. Ứng dụng chỉ lắng nghe sau khi kết nối MongoDB thành công.

## Swagger và REST API

Mở **http://localhost:3000/docs/** để gửi request bằng **Try it out**. Tải đặc tả OpenAPI 3.0.3 tại **http://localhost:3000/openapi.json**. Chạy `npm run validate:api` để kiểm tra cấu trúc và tham chiếu.

Tất cả đường dẫn trong Swagger dùng tiền tố `/api/v1`. Khi tạo sách, lấy ID từ `data._id` của phản hồi `201` hoặc dùng header `Location`.

| Nhóm | API | Quyền |
| --- | --- | --- |
| Auth | `POST /login` | Công khai |
| Products | `GET /products?sort=price_asc`, `GET /products/{id}` | Công khai, chỉ gồm sách có giá bán hợp lệ |
| Books | `GET /books?q=node`, `GET /books/{id}`, `GET /books/count` | Công khai |
| Books | `POST /books`, `PUT /books/{id}`, `DELETE /books/{id}` | Admin |
| Orders | `POST /orders`, `GET /orders`, `GET /orders/{id}` | Đăng nhập, mỗi người chỉ xem đơn của mình |
| Orders | `GET /admin/orders`, `PATCH /admin/orders/{id}/status` | Admin |
| Users | `GET /users`, `GET /users/{id}`, `POST /users`, `PUT /users/{id}`, `DELETE /users/{id}` | Admin, tài khoản admin chỉ được xem |

1. Gửi `POST /login` với email và mật khẩu của tài khoản thử nghiệm. Sao chép `AccessToken` rồi dán riêng chuỗi JWT vào **Authorize**.
2. Gửi `GET /products` rồi sao chép `_id` thật vào `items[0].productId` của `POST /orders`. Đơn API nhận trực tiếp danh sách sản phẩm và tính tổng từ giá trong MongoDB.
3. Gửi cùng body hai lần để kiểm tra `201`, sau đó `200` với `replayed: true` và cùng ID đơn. Đổi số lượng nhưng giữ nguyên `requestId` để kiểm tra `409`.

## Lab Axios và 9Router

Chạy Bookstore bằng `npm start`. Entry point `app.js` gắn router ở `/api/v1`, `routes/api/index.js` gắn `/integrations`, và `routes/api/integrations.api.js` gọi các hàm Axios từ `services/integrations.service.js`. Thử bằng Postman hoặc curl trên cùng ứng dụng Bookstore ở cổng 3000.

| Route dưới `/api/v1/integrations` | Dữ liệu |
| --- | --- |
| `GET /provinces` | Danh mục tỉnh thành Việt Nam sau sáp nhập |
| `GET /provinces/79/wards` | Danh sách phường, xã, đặc khu của TP.HCM |
| `GET /weather?city=hcm` | Thời tiết hiện tại |
| `GET /forecast?city=hcm` | Dự báo ba ngày |
| `GET /models` | Alias 9Router hiện có trong bài, cần JWT Bookstore |
| `POST /brief` | Bản tin chế độ `mock` hoặc `real`, cần JWT Bookstore |

Trong Postman, chọn **Import** và mở [collection MSHV Axios và 9Router](docs/postman/MSHV-Axios-9Router.postman_collection.json). Biến `baseUrl` mặc định là `http://localhost:3000`. Chọn từng request và bấm **Send** để xem JSON và tab **Test Results**.

Đặt `ROUTER_API_KEY` trong `.env` và khởi động lại ứng dụng. Điền `bookstoreEmail` và `bookstorePassword` trong **Variables** bằng tài khoản thử nghiệm, rồi gửi request **Đăng nhập Bookstore**. Script của collection tự lưu `AccessToken` vào `accessToken`. Sau đó gửi **Danh sách model 9Router**, **Bản tin mô phỏng** và **Bản tin 9Router**. Biến `routerModel` dùng `gpt-luna` mặc định và có thể đổi sang `deepseek-flash` hoặc `free`.

### Thử nhanh bằng curl

```sh
BASE=http://localhost:3000/api/v1/integrations
curl -sS -i "$BASE/provinces/79/wards"
curl -sS -G "$BASE/weather" --data-urlencode "city=hcm"
curl -sS -i "$BASE/models" -H "Authorization: Bearer $BOOKSTORE_JWT"
```

`-i` in mã HTTP và header phản hồi. `-G` đưa dữ liệu của `--data-urlencode` vào query string. `-H` gửi header. Đặt `BOOKSTORE_JWT` bằng `AccessToken` từ bước đăng nhập. Phần curl của hướng dẫn Word có ví dụ đầy đủ cho đăng nhập và gửi JSON.

Lệnh `node scripts/axios-lab.js --help` hiển thị cách chạy nhanh trực tiếp qua Axios để đối chiếu với phản hồi của Bookstore. Xem [hướng dẫn thực hành tích hợp 180 phút](docs/Bo-6-buoi-NodeJS-180-phut/03-Axios-9Router-Viet-Nam-Thuc-hanh-180-phut.docx).

## Trang admin

Đăng ký tại `/register`. Trong MongoDB Compass, tìm đúng email trong collection `users` của database thực hành và đổi `role` thành `admin`. Đăng xuất rồi đăng nhập lại, mở `/admin` và chọn **Quản lý user**.

`/admin/users` cho xem tất cả tài khoản, thêm, sửa và xác nhận xóa tài khoản vai trò `user`. Tài khoản admin chỉ được xem. Server kiểm tra quyền cho cả GET và POST, xác thực ObjectId, chặn email trùng và giới hạn mật khẩu từ 8 ký tự đến 72 byte UTF-8. Khi sửa, để trống mật khẩu để giữ mật khẩu cũ; khi đổi mật khẩu từ admin, mã OTP còn hiệu lực của tài khoản được xóa.

### Quản lý đơn hàng

Mở `/admin/orders` để xem tối đa 50 đơn gần nhất và chọn bước tiếp theo. Đơn mới ở `pending` (Chờ xác nhận), rồi lần lượt chuyển sang `confirmed`, `shipping` và `completed`. Admin có thể chuyển sang `cancelled` từ `pending` hoặc `confirmed`. Đơn đã hoàn tất hoặc đã hủy kết thúc quy trình. Khách xem trạng thái mới tại `/orders` và `/orders/:id`.

Trong Postman, đăng nhập bằng admin qua `POST /api/v1/login`. Dùng Bearer token để lấy danh sách qua `GET /api/v1/admin/orders`, rồi gửi `PATCH /api/v1/admin/orders/{id}/status` với JSON `{"from":"pending","to":"confirmed"}`. Phản hồi `200` chứa trạng thái mới. Nếu nhận `409`, tải lại đơn trước khi chọn bước tiếp theo. Cập nhật trạng thái chỉ thay đổi quy trình xử lý đơn.

Form POST phải có nguồn khớp `APP_ORIGIN`. Khi chưa đăng nhập mà vào một trang quản trị, đăng nhập xong sẽ quay lại đường dẫn quản trị đã yêu cầu.

## Nodemailer và OTP

Khai báo `MAIL_USER`, `MAIL_PASS` và `MAIL_FROM` trong `.env`. Với Gmail, dùng App Password của tài khoản bật Xác minh 2 bước. Chạy `npm run check:mail` để kiểm tra SMTP mà không gửi email. Lỗi `EAUTH` yêu cầu kiểm tra lại tài khoản và App Password; sửa `.env` xong phải khởi động lại server.

Tại `/login`, chọn **Quên mật khẩu?**, nhập email tài khoản do mình kiểm soát, rồi nhập OTP và mật khẩu mới tại `/reset-password`.

- Mã gồm 6 chữ số, lưu SHA-256 và hết hạn sau 5 phút.
- Gửi lại cách nhau ít nhất 60 giây; mỗi mã tối đa 5 lần thử, kể cả các request đồng thời.
- Đổi mật khẩu chạy hook bcrypt, xóa mã đã dùng và xóa cookie trên trình duyệt đang khôi phục. JWT trên thiết bị khác chưa có cơ chế thu hồi riêng.
- Khi SMTP lỗi hoặc từ chối người nhận, trang báo lỗi và hủy mã chưa gửi; không in OTP hoặc App Password ra log.
- Email không tồn tại và yêu cầu đang chờ gửi lại đều chuyển tới form nhập mã với thông báo chung. SMTP lỗi trả 503 nên hành vi lỗi vận hành vẫn có thể khác.

## Kiểm thử

```sh
npm test
npm run check:mail
```

Integration test cần `MONGO_URI` kết nối được và tài khoản MongoDB có quyền tạo/xóa database thử nghiệm. Test luôn dùng database tạm riêng, tự xóa sau khi xong và không sửa database ứng dụng. Thư được giả lập, không gửi email thật. Các ca kiểm tra bao gồm CRUD, quyền admin, nguồn form, mật khẩu băm, OTP sai/hết hạn/giới hạn lượt, gửi lại, request đồng thời và SMTP lỗi.

Tài liệu có sẵn trong thư mục `docs`: hướng dẫn Admin Pug CRUD User và lab Nodemailer OTP quên mật khẩu.

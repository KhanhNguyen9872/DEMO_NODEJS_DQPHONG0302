const { statuses, transitions } = require('./utils/order-status');

const ref = name => ({ $ref: '#/components/schemas/' + name });
const object = (properties, required = []) => ({
  type: 'object', properties, ...(required.length && { required })
});
const array = items => ({ type: 'array', items });
const text = (maxLength, example) => ({ type: 'string', maxLength, example });
const json = (schema, example) => ({
  'application/json': { schema, ...(example !== undefined && { example }) }
});
const response = (description, schema) => ({ description, content: json(schema) });
const error = description => response(description, ref('Error'));
const body = (name, example) => ({ required: true, content: json(ref(name), example) });
const data = schema => object({ data: schema }, ['data']);
const success = schema => object({
  success: { type: 'boolean', enum: [true] }, data: schema
}, ['success', 'data']);
const created = (description, schema) => ({
  ...response(description, schema),
  headers: { Location: { description: 'Đường dẫn tài nguyên vừa tạo', schema: { type: 'string' } } }
});

const id = { type: 'string', pattern: '^[a-fA-F0-9]{24}$', example: '507f1f77bcf86cd799439011' };
const idParameter = { name: 'id', in: 'path', required: true, schema: id };
const dateTime = { type: 'string', format: 'date-time' };
const price = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER, example: 120000 };
const qty = { type: 'integer', minimum: 1, maximum: 10, example: 2 };
const role = { type: 'string', enum: ['user', 'admin'] };
const orderStatus = { type: 'string', enum: statuses };
const name = { ...text(80, 'Nguyễn Văn An'), minLength: 1 };
const email = { type: 'string', format: 'email', example: 'an@example.com' };
const password = { type: 'string', format: 'password', example: 'MatKhauViDu123!' };
const bearer = [{ bearerAuth: [] }];
const authError = error('Bearer token thiếu, sai, hết hạn hoặc tài khoản đã bị xóa.');
const adminError = error('Cần quyền admin.');
const serverError = error('Lỗi xử lý hoặc kết nối cơ sở dữ liệu.');
const bodyTooLarge = error('Body vượt quá giới hạn kích thước.');
const writeErrors = { 400: error('Dữ liệu không hợp lệ.'), 401: authError, 403: adminError, 413: bodyTooLarge, 500: serverError };
const bookMissing = error('Không tìm thấy sách.');
const userMissing = error('Không tìm thấy user.');
const userConflict = error('Email đã được sử dụng hoặc tài khoản vừa thay đổi.');
const readErrors = { 401: authError, 403: adminError, 500: serverError };

const bookFields = {
  title: { ...text(200, 'Lập trình Node.js'), minLength: 1 },
  author: { ...text(200, 'Nguyễn Văn An'), minLength: 1 },
  category: text(100, 'Lập trình'),
  edition: text(100, 'Lần 1'),
  description: text(5000, 'Giáo trình thực hành Express.'),
  url: text(2048, 'https://example.com/nodejs'),
  price: { ...price, nullable: true, description: 'Giá VND. null nếu chưa có giá bán.' }
};

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'API Nhà sách MSHV',
    version: '1.0.0',
    description: 'Đăng nhập để lấy AccessToken rồi dán JWT vào Authorize. Giá sản phẩm tính bằng VND.'
  },
  servers: [{ url: '/api/v1', description: 'Cùng máy chủ với Swagger UI' }],
  tags: ['Auth', 'Products', 'Orders', 'Books', 'Users'].map(name => ({ name })),
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
    },
    schemas: {
      Error: object({
        message: { type: 'string', example: 'Dữ liệu không hợp lệ.' },
        success: { type: 'boolean', enum: [false] }
      }, ['message']),
      LoginInput: object({ email, password }, ['email', 'password']),
      LoginResult: object({ AccessToken: { type: 'string', description: 'JWT có hạn 1 ngày.' }, role }, ['AccessToken', 'role']),
      BookInput: object(bookFields, ['title', 'author']),
      Book: object({
        _id: id, ...bookFields,
        image: { type: 'string' },
        imagePublicId: { type: 'string' },
        createdAt: dateTime,
        __v: { type: 'integer' }
      }, ['_id', 'title', 'author']),
      Product: object({ _id: id, title: bookFields.title, price }, ['_id', 'title', 'price']),
      OrderItemInput: object({ productId: id, qty }, ['productId', 'qty']),
      OrderInput: object({
        requestId: {
          type: 'string', minLength: 16, maxLength: 80, pattern: '^[A-Za-z0-9_-]{16,80}$',
          description: 'Dùng lại cùng mã khi gửi lại cùng yêu cầu.'
        },
        address: { ...text(300, '123 Nguyễn Văn Cừ, TP.HCM'), minLength: 5 },
        items: {
          ...array(ref('OrderItemInput')), minItems: 1, maxItems: 20,
          description: 'Mỗi productId xuất hiện đúng một lần. Server lấy giá từ danh mục.'
        }
      }, ['requestId', 'address', 'items']),
      OrderItem: object({
        productId: id, title: bookFields.title, unitPrice: price, qty
      }, ['productId', 'title', 'unitPrice', 'qty']),
      Order: object({
        _id: id, owner: id, requestId: { type: 'string' }, address: { type: 'string' },
        items: array(ref('OrderItem')), total: price, status: orderStatus,
        createdAt: dateTime, updatedAt: dateTime
      }, ['_id', 'owner', 'requestId', 'address', 'items', 'total', 'status']),
      OrderResult: object({ data: ref('Order'), replayed: { type: 'boolean' } }, ['data', 'replayed']),
      AdminOrder: object({ _id: id, total: price, status: orderStatus, createdAt: dateTime, updatedAt: dateTime },
        ['_id', 'total', 'status', 'createdAt', 'updatedAt']),
      OrderStatusInput: object({ from: orderStatus, to: orderStatus }, ['from', 'to']),
      User: object({ _id: id, name, email, role, createdAt: dateTime, updatedAt: dateTime }, ['_id', 'name', 'email', 'role']),
      UserCreate: object({
        name, email, password: { ...password, minLength: 8, description: 'Tối đa 72 byte UTF-8.' }
      }, ['name', 'email', 'password']),
      UserReplace: object({
        name, email, password: { ...password, description: 'Bỏ qua hoặc để trống để giữ mật khẩu. Mật khẩu mới từ 8 ký tự và tối đa 72 byte UTF-8.' }
      }, ['name', 'email'])
    }
  },
  paths: {
    '/login': {
      post: {
        tags: ['Auth'], summary: 'Đăng nhập và lấy JWT', requestBody: body('LoginInput'),
        responses: {
          200: response('Đăng nhập thành công', ref('LoginResult')),
          400: error('Thiếu email hoặc mật khẩu.'),
          401: error('Sai email hoặc mật khẩu.'), 413: bodyTooLarge, 500: serverError
        }
      }
    },
    '/products': {
      get: {
        tags: ['Products'], summary: 'Danh mục sách có giá bán',
        parameters: [{
          name: 'sort', in: 'query',
          description: 'price_asc sắp xếp giá tăng dần, price_desc sắp xếp giá giảm dần. Bỏ qua để sắp xếp theo ID.',
          schema: { type: 'string', enum: ['price_asc', 'price_desc'] },
          example: 'price_asc'
        }],
        responses: {
          200: response('Danh sách sản phẩm', data(array(ref('Product')))),
          400: error('Giá trị sort không hợp lệ.'), 500: serverError
        }
      }
    },
    '/products/{id}': {
      parameters: [idParameter],
      get: {
        tags: ['Products'], summary: 'Xem chi tiết sản phẩm',
        responses: {
          200: response('Sản phẩm có giá bán', data(ref('Product'))),
          400: error('ID sản phẩm không hợp lệ.'),
          404: error('Không tìm thấy sản phẩm có giá bán.'), 500: serverError
        }
      }
    },
    '/orders': {
      get: {
        tags: ['Orders'], summary: 'Lấy tối đa 20 đơn gần nhất của mình', security: bearer,
        responses: { 200: response('Danh sách đơn', data(array(ref('Order')))), 401: authError, 500: serverError }
      },
      post: {
        tags: ['Orders'], summary: 'Tạo đơn hàng', security: bearer,
        description: 'Lấy productId thật từ GET /products. Thử gửi lại cùng body để thấy cùng ID đơn và replayed=true.',
        requestBody: body('OrderInput', {
          requestId: 'checkout-swagger-0001',
          address: '123 Nguyễn Văn Cừ, TP.HCM',
          items: [{ productId: id.example, qty: 2 }]
        }),
        responses: {
          200: response('Đơn đã tạo trước đó, replayed=true', ref('OrderResult')),
          201: created('Đã tạo đơn mới, replayed=false', ref('OrderResult')),
          400: error('Body, số lượng hoặc sản phẩm không hợp lệ.'), 401: authError,
          409: error('requestId đã dùng cho nội dung khác.'), 413: bodyTooLarge, 500: serverError
        }
      }
    },
    '/orders/{id}': {
      parameters: [idParameter],
      get: {
        tags: ['Orders'], summary: 'Xem chi tiết đơn của mình', security: bearer,
        responses: {
          200: response('Chi tiết đơn', data(ref('Order'))), 400: error('ID đơn không hợp lệ.'),
          401: authError, 404: error('Không tìm thấy đơn hoặc đơn thuộc tài khoản khác.'), 500: serverError
        }
      }
    },
    '/admin/orders': {
      get: {
        tags: ['Orders'], summary: 'Lấy tối đa 50 đơn gần nhất (admin)', security: bearer,
        responses: { 200: response('Danh sách đơn', data(array(ref('AdminOrder')))), ...readErrors }
      }
    },
    '/admin/orders/{id}/status': {
      parameters: [idParameter],
      patch: {
        tags: ['Orders'], summary: 'Cập nhật trạng thái đơn (admin)', security: bearer,
        description: Object.entries(transitions).filter(([, next]) => next.length)
          .map(([from, next]) => `${from} → ${next.join(' hoặc ')}`).join('. ') + '.',
        requestBody: body('OrderStatusInput', { from: 'pending', to: 'confirmed' }),
        responses: {
          ...writeErrors,
          200: response('Đã cập nhật đơn', data(ref('AdminOrder'))),
          400: error('Mã đơn hoặc trạng thái không hợp lệ.'),
          404: error('Không tìm thấy đơn hàng.'),
          409: error('Bước chuyển không hợp lệ hoặc trạng thái hiện tại đã thay đổi.')
        }
      }
    },
    '/books': {
      get: {
        tags: ['Books'], summary: 'Liệt kê hoặc tìm sách theo tên',
        parameters: [{
          name: 'q', in: 'query',
          description: 'Tìm theo một phần tên sách, không phân biệt hoa thường. Bỏ qua hoặc để trống để lấy toàn bộ sách.',
          schema: { type: 'string' }, example: 'node'
        }],
        responses: {
          200: response('Danh sách sách', success(array(ref('Book')))),
          400: error('q phải là một chuỗi.'), 500: serverError
        }
      },
      post: {
        tags: ['Books'], summary: 'Thêm sách (admin)', security: bearer,
        requestBody: body('BookInput'),
        responses: { 201: created('Đã tạo sách', success(ref('Book'))), ...writeErrors }
      }
    },
    '/books/count': {
      get: {
        tags: ['Books'], summary: 'Đếm tổng số sách',
        responses: {
          200: response('Tổng số sách trong MongoDB', object({
            total: { type: 'integer', minimum: 0, example: 12 }
          }, ['total'])),
          500: serverError
        }
      }
    },
    '/books/{id}': {
      parameters: [idParameter],
      get: {
        tags: ['Books'], summary: 'Xem chi tiết sách',
        responses: {
          200: response('Chi tiết sách', success(ref('Book'))), 400: error('ID sách không hợp lệ.'),
          404: bookMissing, 500: serverError
        }
      },
      put: {
        tags: ['Books'], summary: 'Thay thông tin sách (admin)', security: bearer,
        description: 'Trường mô tả tùy chọn bị bỏ qua nhận chuỗi rỗng, giá bị bỏ qua nhận null. Ảnh bìa và ngày tạo giữ nguyên.',
        requestBody: body('BookInput'),
        responses: { 200: response('Đã cập nhật sách', success(ref('Book'))), ...writeErrors, 404: bookMissing }
      },
      delete: {
        tags: ['Books'], summary: 'Xóa sách (admin)', security: bearer,
        responses: { 204: { description: 'Đã xóa sách' }, ...readErrors, 400: error('ID sách không hợp lệ.'), 404: bookMissing }
      }
    },
    '/users': {
      get: {
        tags: ['Users'], summary: 'Liệt kê tài khoản (admin)', security: bearer,
        responses: { 200: response('Danh sách tài khoản', success(array(ref('User')))), ...readErrors }
      },
      post: {
        tags: ['Users'], summary: 'Tạo tài khoản vai trò user (admin)', security: bearer,
        requestBody: body('UserCreate'),
        responses: { 201: created('Đã tạo tài khoản', success(ref('User'))), ...writeErrors, 409: userConflict }
      }
    },
    '/users/{id}': {
      parameters: [idParameter],
      get: {
        tags: ['Users'], summary: 'Xem chi tiết tài khoản (admin)', security: bearer,
        responses: {
          200: response('Tài khoản', success(ref('User'))), ...readErrors,
          400: error('ID user không hợp lệ.'), 404: userMissing
        }
      },
      put: {
        tags: ['Users'], summary: 'Cập nhật tài khoản vai trò user (admin)', security: bearer,
        requestBody: body('UserReplace'),
        responses: {
          200: response('Đã cập nhật tài khoản', success(ref('User'))), ...writeErrors,
          403: error('Cần quyền admin. Chỉ được sửa tài khoản vai trò user.'),
          404: userMissing, 409: userConflict
        }
      },
      delete: {
        tags: ['Users'], summary: 'Xóa tài khoản vai trò user (admin)', security: bearer,
        responses: {
          204: { description: 'Đã xóa tài khoản' }, ...readErrors,
          400: error('ID user không hợp lệ.'),
          403: error('Cần quyền admin. Chỉ được xóa tài khoản vai trò user.'), 404: userMissing
        }
      }
    }
  }
};

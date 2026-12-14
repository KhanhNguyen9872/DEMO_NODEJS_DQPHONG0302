// Lưu tệp này vào scripts/ của dự án MSHV.
// Cấu hình MONGO_URI trong .env cho database thực hành.
// Tại thư mục gốc, chạy: node scripts/seed-books-pagination.js
// Trong Compass, lọc nhóm sách mẫu bằng { "title": { "$regex": "^LAB-PAGE " } }.
const { createHash } = require('node:crypto');
const { resolve } = require('node:path');
require('dotenv').config({ path: resolve(__dirname, '../.env'), quiet: true });

const mongoose = require('mongoose');
const Book = require('../models/book');

const topics = [
  { category: 'Lập trình', name: 'JavaScript' },
  { category: 'Lập trình', name: 'Node.js' },
  { category: 'Cơ sở dữ liệu', name: 'MongoDB' },
  { category: 'Cơ sở dữ liệu', name: 'MySQL' },
  { category: 'Thiết kế web', name: 'HTML và CSS' },
  { category: 'Thiết kế web', name: 'Thiết kế giao diện' },
  { category: 'Dữ liệu', name: 'Phân tích dữ liệu' },
  { category: 'Dữ liệu', name: 'Trực quan hóa dữ liệu' },
  { category: 'Kỹ năng', name: 'Làm việc nhóm' },
  { category: 'Kỹ năng', name: 'Quản lý thời gian' }
];

const series = [
  'Nhập môn', 'Kiến thức nền tảng', 'Hướng dẫn thực hành',
  'Bài tập có lời giải', 'Tình huống thực tế', 'Dự án cuối kỳ',
  'Kỹ thuật ứng dụng', 'Sổ tay tra cứu', 'Chuyên đề nâng cao', 'Ôn tập tổng hợp'
];

const authors = [
  'Nguyễn An', 'Trần Bình', 'Lê Chi', 'Phạm Duy',
  'Hoàng Hà', 'Võ Linh', 'Đặng Minh', 'Bùi Thanh'
];

function makeBooks() {
  return topics.flatMap(({ category, name }, topicIndex) => {
    return series.map((subtitle, seriesIndex) => {
      const index = topicIndex * series.length + seriesIndex;
      const number = String(index + 1).padStart(3, '0');
      const year = 2022 + index % 5;

      // Mỗi mã sách có một ObjectId cố định để chạy lại không sinh bản trùng.
      const hex = createHash('sha256')
        .update('mshv:books-pagination:v1:' + number)
        .digest('hex').slice(0, 24);

      return {
        _id: new mongoose.Types.ObjectId(hex),
        title: `LAB-PAGE ${number} — ${name}: ${subtitle}`,
        author: authors[(topicIndex + seriesIndex) % authors.length],
        category,
        edition: String(year),
        description: `Sách mẫu ${number} để thực hành tìm kiếm, sắp xếp và phân trang.`,
        price: 45000 + ((topicIndex * 7 + seriesIndex * 3) % 28) * 5000,
        createdAt: new Date(Date.UTC(year, topicIndex, seriesIndex + 1))
      };
    });
  });
}

async function main() {
  if (!process.env.MONGO_URI) {
    throw new Error('Thiếu MONGO_URI trong .env.');
  }

  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  const books = makeBooks();
  const result = await Book.bulkWrite(books.map(({ _id, ...fields }) => ({
    updateOne: { filter: { _id }, update: { $setOnInsert: fields }, upsert: true }
  })));

  console.log(`Database: ${mongoose.connection.name}, collection: ${Book.collection.name}`);
  console.log(`Đã thêm ${result.upsertedCount} sách, ${result.matchedCount} sách mẫu đã có.`);
}

main()
  .catch(err => {
    console.error('Tạo sách mẫu thất bại:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

require('dotenv').config();
const mongoose = require('mongoose');
const Book = require('../models/book');
const rows = [
  ['01 NodeJS co ban', 'An', 'IT', '2024'],
  ['02 Express REST API', 'An', 'IT', '2025'],
  ['03 MongoDB thuc hanh', 'Binh', 'IT', '2025'],
  ['04 NodeJS nang cao', 'Binh', 'IT', '2026'],
  ['05 JavaScript ung dung', 'Chi', 'IT', '2026'],
  ['06 Ky nang hoc tap', 'Chi', 'Ky nang', '2024'],
  ['07 Lam viec nhom', 'Dung', 'Ky nang', '2025'],
  ['08 Thuyet trinh', 'Dung', 'Ky nang', '2026'],
  ['09 Truyen ngan', 'An', 'Van hoc', '2024'],
  ['10 Doc sach moi ngay', 'Binh', 'Van hoc', '2025'],
  ['11 Tan van', 'Chi', 'Van hoc', '2026'],
  ['12 NodeJS va MongoDB', 'An', 'IT', '2026']
];

async function main() {
  if (!process.env.MONGO_URI) {
    throw new Error('Thieu MONGO_URI trong .env');
  }
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Database:', mongoose.connection.name);
  for (const [name, author, category, edition] of rows) {
    const title = 'LAB11-SEED ' + name;
    const exists = await Book.exists({ title });
    if (exists) continue;
    await Book.create({
      title, author, category, edition,
      description: 'Du lieu mau buoi 11',
      url: '',
      createdAt: new Date(edition + '-01-15T00:00:00Z')
    });
  }
  const total = await Book.countDocuments({
    title: /^LAB11-SEED /
  });
  console.log('So sach mau:', total);
}
main()
  .catch(err => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

  

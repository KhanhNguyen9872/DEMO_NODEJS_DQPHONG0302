const path = require('node:path');
const axios = require('axios');
const {
  cities, models, listProvinces, listWards, getWeather, getForecast, listModels, createBrief
} = require('../services/integrations.service');

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

const help = `Cách dùng từ thư mục MSHV
  node scripts/axios-lab.js provinces
  node scripts/axios-lab.js wards [provinceCode]
  node scripts/axios-lab.js weather [city]
  node scripts/axios-lab.js forecast [city]
  node scripts/axios-lab.js models
  node scripts/axios-lab.js brief [city] [mode] [model]

provinceCode: mã tỉnh thành v2 (mặc định 79)
city: ${Object.keys(cities).join(', ')} (mặc định hcm)
mode: mock, real (mặc định mock)
model: ${models.join(', ')} (mặc định deepseek-flash)
Lệnh models và mode real cần ROUTER_API_KEY.`;

function checkCity(city) {
  if (!Object.hasOwn(cities, city)) {
    throw new Error('Thành phố không hợp lệ. Chọn hcm, hanoi hoặc danang.');
  }
}

async function run([command, ...args]) {
  switch (command) {
    case 'provinces':
      if (args.length === 0) return listProvinces();
      break;
    case 'wards': {
      if (args.length > 1) break;
      const [code = '79'] = args;
      const provinceCode = Number(code);
      if (!/^\d{1,2}$/.test(code) || provinceCode < 1) {
        throw new Error('Mã tỉnh thành phải là số từ 1 đến 99.');
      }
      return listWards(provinceCode);
    }
    case 'weather':
    case 'forecast': {
      if (args.length > 1) break;
      const [city = 'hcm'] = args;
      checkCity(city);
      return command === 'weather' ? getWeather(city) : getForecast(city);
    }
    case 'models':
      if (args.length === 0) return listModels();
      break;
    case 'brief': {
      if (args.length > 3) break;
      const [city = 'hcm', mode = 'mock', model = 'deepseek-flash'] = args;
      checkCity(city);
      if (mode !== 'mock' && mode !== 'real') throw new Error('Chế độ phải là mock hoặc real.');
      if (!models.includes(model)) throw new Error('Model không thuộc danh sách của bài thực hành.');
      return createBrief(city, mode, model);
    }
  }
  throw new Error('Lệnh hoặc số tham số không hợp lệ. Dùng --help để xem cách dùng.');
}

async function main(args) {
  if (args.length === 0 || (args.length === 1 && args[0] === '--help')) {
    console.log(help);
    return;
  }

  const result = await run(args);
  console.log(JSON.stringify(result, null, 2));
}

main(process.argv.slice(2)).catch(error => {
  if (axios.isAxiosError(error)) {
    console.error(JSON.stringify({
      status: error.response?.status,
      code: error.code,
      retryAfter: error.response?.headers?.['retry-after']
    }));
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
});

const axios = require('axios');
const client = axios.create({
  baseURL: 'https://provinces.open-api.vn/api/v2',
  timeout: 8000
});

client.get('/', { params: { depth: 1 } })
  .then(({ status, data }) => console.log('HTTP', status, 'Tỉnh/thành:', data.length))
  .catch(error => { console.error(error.message); process.exitCode = 1; });

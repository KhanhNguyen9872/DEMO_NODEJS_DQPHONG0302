const axios = require('axios');
const router = require('express').Router();
const { requireBearer } = require('../../middlewares/auth');
const { ok, fail } = require('../../utils/response');
const {
  IntegrationError, cities, models, listProvinces, listWards,
  getWeather, getForecast, listModels, createBrief
} = require('../../services/integrations.service');

const invalidCity = 'city phải là hcm, hanoi hoặc danang.';

function isCity(city) {
  return typeof city === 'string' && Object.hasOwn(cities, city);
}

function weatherRoute(loadWeather) {
  return async (req, res) => {
    const { city = 'hcm' } = req.query;
    if (!isCity(city)) return fail(res, 400, invalidCity);
    return ok(res, await loadWeather(city));
  };
}

router.get('/provinces', async (req, res) => ok(res, await listProvinces()));

router.get('/provinces/:code/wards', async (req, res, next) => {
  const { code } = req.params;
  const provinceCode = Number(code);
  if (!/^\d{1,2}$/.test(code) || provinceCode < 1) {
    return fail(res, 400, 'Mã tỉnh thành phải là số từ 1 đến 99.');
  }
  try {
    return ok(res, await listWards(provinceCode));
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      return fail(res, 404, 'Không tìm thấy tỉnh thành.');
    }
    return next(error);
  }
});

router.get('/weather', weatherRoute(getWeather));
router.get('/forecast', weatherRoute(getForecast));

router.get('/models', requireBearer, async (req, res) => ok(res, await listModels()));

router.post('/brief', requireBearer, async (req, res) => {
  if (!req.is('application/json') || !req.body || Array.isArray(req.body)) {
    return fail(res, 400, 'Body phải là một đối tượng JSON.');
  }
  const { city = 'hcm', mode = 'mock', model = 'deepseek-flash' } = req.body;
  if (!isCity(city)) return fail(res, 400, invalidCity);
  if (mode !== 'mock' && mode !== 'real') return fail(res, 400, 'mode phải là mock hoặc real.');
  if (!models.includes(model)) return fail(res, 400, 'Model không thuộc danh sách của bài thực hành.');
  return ok(res, await createBrief(city, mode, model));
});

router.use((error, req, res, next) => {
  if (error instanceof IntegrationError) {
    return fail(res, error.status, error.message);
  }
  if (!axios.isAxiosError(error)) return next(error);

  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return fail(res, 504, 'Dịch vụ ngoài phản hồi quá chậm.');
  }
  if (error.response?.status === 429) {
    const retryAfter = error.response.headers?.['retry-after'];
    if (retryAfter) res.set('Retry-After', retryAfter);
    return fail(res, 503, 'Dịch vụ ngoài đang giới hạn lượt gọi.');
  }
  return fail(res, 502, 'Không nhận được phản hồi hợp lệ từ dịch vụ ngoài.');
});

module.exports = router;

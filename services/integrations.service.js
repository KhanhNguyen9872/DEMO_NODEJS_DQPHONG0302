const axios = require('axios');

const cities = {
  hcm: { provinceCode: 79, latitude: 10.7769, longitude: 106.7009 },
  hanoi: { provinceCode: 1, latitude: 21.0285, longitude: 105.8542 },
  danang: { provinceCode: 48, latitude: 16.0544, longitude: 108.2022 }
};
const models = ['deepseek-flash', 'gpt-luna'];
const limits = { maxRedirects: 0, maxContentLength: 1024 * 1024 };
const provinces = axios.create({
  ...limits, baseURL: 'https://provinces.open-api.vn/api/v2', timeout: 8000
});
const weather = axios.create({
  ...limits, baseURL: 'https://api.open-meteo.com/v1', timeout: 8000
});

class IntegrationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function listProvinces() {
  const { data } = await provinces.get('/', { params: { depth: 1 } });
  if (!Array.isArray(data) || data.some(item =>
    !Number.isInteger(item?.code) || typeof item.name !== 'string'
  )) {
    throw new IntegrationError(502, 'Danh mục tỉnh thành không hợp lệ.');
  }
  return data.map(({ code, name }) => ({ code, name }));
}

async function getProvince(provinceCode, depth) {
  const { data } = await provinces.get('/p/' + provinceCode, { params: { depth } });
  if (typeof data?.name !== 'string' || data.code !== provinceCode) {
    throw new IntegrationError(502, 'Dữ liệu tỉnh thành không hợp lệ.');
  }
  return data;
}

async function listWards(provinceCode) {
  const { code, name, wards } = await getProvince(provinceCode, 2);
  if (!Array.isArray(wards) || wards.some(item =>
    !Number.isInteger(item?.code) || typeof item.name !== 'string' ||
    typeof item.division_type !== 'string'
  )) {
    throw new IntegrationError(502, 'Dữ liệu phường, xã không hợp lệ.');
  }
  return {
    province: { code, name },
    wardCount: wards.length,
    wards: wards.map(ward => ({ code: ward.code, name: ward.name, type: ward.division_type }))
  };
}

async function getWeather(city) {
  const { latitude, longitude } = cities[city];
  const { data } = await weather.get('/forecast', {
    params: {
      latitude, longitude,
      current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
      timezone: 'Asia/Ho_Chi_Minh'
    }
  });
  const { current, timezone } = data ?? {};
  if (typeof current?.time !== 'string' || typeof timezone !== 'string' ||
      ![current.temperature_2m, current.relative_humidity_2m, current.wind_speed_10m,
        current.weather_code].every(Number.isFinite)) {
    throw new IntegrationError(502, 'Dữ liệu thời tiết không hợp lệ.');
  }
  return {
    city, time: current.time, timezone,
    temperatureC: current.temperature_2m,
    humidityPercent: current.relative_humidity_2m,
    windKmh: current.wind_speed_10m,
    weatherCode: current.weather_code
  };
}

async function getForecast(city) {
  const { latitude, longitude } = cities[city];
  const { data } = await weather.get('/forecast', {
    params: {
      latitude, longitude, timezone: 'Asia/Ho_Chi_Minh', forecast_days: 3,
      daily: 'temperature_2m_min,temperature_2m_max,precipitation_probability_max,weather_code'
    }
  });
  const { daily, timezone } = data ?? {};
  if (!Array.isArray(daily?.time) || daily.time.length !== 3 || typeof timezone !== 'string') {
    throw new IntegrationError(502, 'Dữ liệu dự báo không hợp lệ.');
  }
  const days = daily.time.map((date, index) => ({
    date,
    minC: daily.temperature_2m_min?.[index],
    maxC: daily.temperature_2m_max?.[index],
    maxPrecipitationProbabilityPercent: daily.precipitation_probability_max?.[index],
    weatherCode: daily.weather_code?.[index]
  }));
  if (days.some(day => typeof day.date !== 'string' ||
      ![day.minC, day.maxC, day.maxPrecipitationProbabilityPercent, day.weatherCode].every(Number.isFinite))) {
    throw new IntegrationError(502, 'Dữ liệu dự báo không hợp lệ.');
  }
  return { city, timezone, days };
}

function routerClient() {
  const key = process.env.ROUTER_API_KEY?.trim();
  if (!key) throw new IntegrationError(503, 'Thiếu ROUTER_API_KEY để gọi 9Router.');
  return axios.create({
    ...limits, baseURL: 'https://9router.phongdang.io.vn/v1', timeout: 30000,
    headers: { Authorization: 'Bearer ' + key }
  });
}

async function listModels() {
  const { data } = await routerClient().get('/models');
  if (!Array.isArray(data?.data)) throw new IntegrationError(502, 'Danh sách model không hợp lệ.');
  const available = new Set(data.data.map(item => item?.id));
  return models.filter(id => available.has(id)).map(id => ({ id }));
}

async function createBrief(city, mode, model) {
  const client = mode === 'real' ? routerClient() : null;
  const { provinceCode } = cities[city];
  const [province, forecast] = await Promise.all([
    getProvince(provinceCode, 1),
    getWeather(city)
  ]);
  const facts = { province: province.name, provinceCode, ...forecast };
  const result = { mode, sources: ['Province Open API v2', 'Open-Meteo'], facts };
  if (!client) {
    const { province, time, temperatureC, humidityPercent } = facts;
    return { ...result, text: `${province} lúc ${time}, ${temperatureC} °C, độ ẩm ${humidityPercent}%.` };
  }

  const { data } = await client.post('/chat/completions', {
    model,
    messages: [
      { role: 'system', content: 'Viết tối đa hai câu tiếng Việt về thời tiết. Chỉ dùng số liệu từ JSON và giữ nguyên số liệu.' },
      { role: 'user', content: JSON.stringify(facts) }
    ],
    stream: false,
    max_tokens: 768
  });
  const choice = data?.choices?.[0];
  const text = choice?.message?.content;
  if (typeof text !== 'string' || !text.trim()) {
    if (choice?.finish_reason === 'length') {
      throw new IntegrationError(502, '9Router hết giới hạn token trước khi trả nội dung hiển thị.');
    }
    throw new IntegrationError(502, '9Router không trả nội dung hiển thị.');
  }

  return {
    ...result, requestedModel: model, model: data.model ?? null,
    finishReason: choice.finish_reason ?? null, text: text.trim()
  };
}

module.exports = {
  IntegrationError, cities, models, listProvinces, listWards, getWeather, getForecast, listModels, createBrief
};

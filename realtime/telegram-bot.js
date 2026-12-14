const axios = require('axios');
const { setTimeout: delay } = require('node:timers/promises');

async function startTelegramBot(token) {
  const telegram = axios.create({
    baseURL: 'https://api.telegram.org/bot' + token + '/',
    timeout: 35000,
    maxRedirects: 0
  });

  async function request(method, body) {
    let backoff = 1000;
    while (true) {
      try {
        return await telegram.post(method, body);
      } catch (err) {
        const status = err.response?.status;
        if (!err.request || (status && status !== 429 && status < 500)) throw err;
        const retryAfter = Number(err.response?.data?.parameters?.retry_after) || 0;
        const wait = Math.max(backoff, retryAfter * 1000);
        console.warn('[Telegram]', method, status || err.code, '· thử lại sau', wait / 1000, 'giây');
        await delay(wait);
        backoff = Math.min(backoff * 2, 30000);
      }
    }
  }

  const { data: me } = await request('getMe');
  console.log('[Telegram] @' + me.result.username);

  let offset = 0;
  while (true) {
    const { data } = await request('getUpdates', {
      offset, timeout: 25, allowed_updates: ['message']
    });

    for (const update of data.result) {
      const message = update.message;
      if (message?.chat.type === 'private' && message.text) {
        const text = message.text.trim();
        const answer = text === '/start'
          ? 'Chào bạn! Hãy gửi một tin nhắn.'
          : 'Bạn vừa gửi: ' + Array.from(text).slice(0, 1500).join('');

        try {
          await request('sendMessage', { chat_id: message.chat.id, text: answer });
        } catch (err) {
          if (![400, 403].includes(err.response?.status)) throw err;
          console.warn('[Telegram] Không gửi được phản hồi', err.response.status);
        }
      }
      offset = update.update_id + 1;
    }
  }
}

module.exports = { startTelegramBot };

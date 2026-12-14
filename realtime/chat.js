const { Server } = require('socket.io');

const ROOM = 'group-chat';

function attachChat(server) {
  const io = new Server(server, { maxHttpBufferSize: 16 * 1024 });

  function publishCount() {
    const count = io.sockets.adapter.rooms.get(ROOM)?.size ?? 0;
    io.to(ROOM).emit('room:count', count);
  }

  io.on('connection', socket => {
    function publishTyping(active) {
      socket.to(ROOM).emit('chat:typing', {
        id: socket.id,
        name: socket.data.name,
        active
      });
    }

    socket.on('join', async (rawName, reply) => {
      if (typeof reply !== 'function') return;
      const name = typeof rawName === 'string' ? rawName.trim() : '';
      if (!name || name.length > 24) {
        return reply('Tên hiển thị phải có từ 1 đến 24 ký tự.');
      }
      if (socket.data.name) return reply('Bạn đã vào phòng.');
      socket.data.name = name;
      await socket.join(ROOM);
      reply(null);
      publishCount();
    });

    socket.on('leave', async reply => {
      if (typeof reply !== 'function') return;
      if (socket.rooms.has(ROOM)) {
        publishTyping(false);
        await socket.leave(ROOM);
        delete socket.data.name;
        publishCount();
      }
      reply(null);
    });

    socket.on('chat:typing', active => {
      if (socket.rooms.has(ROOM) && typeof active === 'boolean') {
        publishTyping(active);
      }
    });

    socket.on('chat:send', (rawText, reply) => {
      if (typeof reply !== 'function') return;
      if (!socket.rooms.has(ROOM)) return reply('Hãy vào phòng trước.');
      const text = typeof rawText === 'string' ? rawText.trim() : '';
      if (!text || text.length > 500) {
        return reply('Tin nhắn phải có từ 1 đến 500 ký tự.');
      }
      publishTyping(false);
      io.to(ROOM).emit('chat:message', {
        name: socket.data.name,
        text,
        sentAt: new Date().toISOString()
      });
      reply(null);
    });

    socket.on('disconnect', () => {
      if (!socket.data.name) return;
      publishTyping(false);
      publishCount();
    });
  });
}

module.exports = { attachChat };

const $ = id => document.getElementById(id);
const socket = io();
const joinForm = $('join-form');
const joinButton = $('join-button');
const leaveButton = $('leave-button');
const sendButton = $('send-button');
const chatPanel = $('chat-panel');
const chatInput = $('chat-text');
const messages = $('messages');
const stream = $('chat-stream');
const typingStatus = $('typing-status');
const typingUsers = new Map();
const clock = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

function updateCount() {
  $('chat-count').textContent = `${chatInput.value.length}/${chatInput.maxLength} ký tự`;
}

function renderTyping() {
  const names = Array.from(typingUsers.values(), user => user.name);
  const text = names.length ? `${names.join(', ')} đang nhập…` : '';
  if (typingStatus.textContent !== text) typingStatus.textContent = text;
}

function showJoin(message) {
  joinForm.hidden = false;
  joinButton.disabled = !socket.connected;
  chatPanel.hidden = true;
  leaveButton.disabled = true;
  sendButton.disabled = true;
  chatInput.value = '';
  updateCount();
  messages.replaceChildren();
  for (const user of typingUsers.values()) clearTimeout(user.timeout);
  typingUsers.clear();
  renderTyping();
  $('join-status').textContent = message;
}

socket.on('connect', () => {
  joinButton.disabled = false;
  $('join-status').textContent = 'Nhập tên để vào phòng.';
});

socket.on('disconnect', () => {
  showJoin('Mất kết nối. Đang thử kết nối lại…');
});

joinForm.addEventListener('submit', event => {
  event.preventDefault();
  if (joinButton.disabled || !socket.connected) return;
  joinButton.disabled = true;
  socket.timeout(4000).emit('join', $('username').value, (timeout, error) => {
    if (!socket.connected) return;
    if (timeout || error) {
      joinButton.disabled = !socket.connected;
      $('join-status').textContent = error || 'Chưa vào được. Hãy thử lại.';
      return;
    }
    joinForm.hidden = true;
    chatPanel.hidden = false;
    leaveButton.disabled = false;
    sendButton.disabled = false;
    $('room-status').textContent = 'Đang cập nhật số người…';
    $('chat-status').textContent = '';
    chatInput.focus();
  });
});

leaveButton.addEventListener('click', () => {
  if (leaveButton.disabled || !socket.connected) return;
  leaveButton.disabled = true;
  sendButton.disabled = true;
  socket.timeout(4000).emit('leave', (timeout, error) => {
    if (chatPanel.hidden || !socket.connected) return;
    if (timeout || error) {
      leaveButton.disabled = false;
      sendButton.disabled = false;
      $('chat-status').textContent = error || 'Chưa rời phòng được. Hãy thử lại.';
      return;
    }
    showJoin('Bạn đã rời phòng.');
    $('username').select();
  });
});

chatInput.addEventListener('input', () => {
  updateCount();
  if (socket.connected && !chatPanel.hidden && !leaveButton.disabled) {
    socket.emit('chat:typing', Boolean(chatInput.value.trim()));
  }
});

socket.on('chat:typing', ({ id, name, active }) => {
  if (chatPanel.hidden) return;
  clearTimeout(typingUsers.get(id)?.timeout);
  if (active) {
    const timeout = setTimeout(() => {
      typingUsers.delete(id);
      renderTyping();
    }, 2000);
    typingUsers.set(id, { name, timeout });
  } else {
    typingUsers.delete(id);
  }
  renderTyping();
});

socket.on('room:count', count => {
  $('room-status').textContent = count === 1
    ? 'Bạn đang chờ người khác vào phòng.'
    : count + ' người đang trong phòng.';
});

$('chat-form').addEventListener('submit', event => {
  event.preventDefault();
  if (sendButton.disabled || !socket.connected) return;
  sendButton.disabled = true;
  const draft = chatInput.value;
  socket.timeout(4000).emit('chat:send', draft, (timeout, error) => {
    if (chatPanel.hidden || !socket.connected) return;
    sendButton.disabled = leaveButton.disabled;
    $('chat-status').textContent = error || (timeout ? 'Gửi tin thất bại.' : '');
    if (!timeout && !error && chatInput.value === draft) {
      chatInput.value = '';
      updateCount();
    }
  });
});

socket.on('chat:message', ({ name, text, sentAt }) => {
  const nearBottom = stream.scrollHeight - stream.scrollTop - stream.clientHeight < 48;
  const item = document.createElement('li');
  item.className = 'chat-message';

  const avatar = document.createElement('span');
  avatar.className = 'chat-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = Array.from(name)[0].toLocaleUpperCase('vi');

  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble';

  const author = document.createElement('strong');
  author.className = 'chat-author';
  author.textContent = name;

  const meta = document.createElement('div');
  meta.className = 'chat-message-meta';
  const time = document.createElement('time');
  time.className = 'chat-time';
  time.dateTime = sentAt;
  time.textContent = clock.format(new Date(sentAt));
  meta.append(time, author);

  const body = document.createElement('p');
  body.className = 'chat-message-text';
  body.textContent = text;

  bubble.append(meta, body);
  item.append(avatar, bubble);
  messages.append(item);
  if (nearBottom) stream.scrollTop = stream.scrollHeight;
});

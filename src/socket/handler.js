const db = require('../models/db');

function setupSocket(io) {
  io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join_group', ({ groupId, userId }) => {
      socket.join(`group:${groupId}`);
      socket.join(`user:${userId}`);
      console.log(`${userId} joined group:${groupId}`);
    });

    socket.on('leave_group', ({ groupId }) => {
      socket.leave(`group:${groupId}`);
    });

    socket.on('typing', ({ groupId, userId, userName }) => {
      socket.to(`group:${groupId}`).emit('user_typing', { userId, userName });
    });

    socket.on('stop_typing', ({ groupId, userId }) => {
      socket.to(`group:${groupId}`).emit('user_stop_typing', { userId });
    });

    socket.on('disconnect', () => {
      console.log('User disconnected:', socket.id);
    });
  });
}

module.exports = setupSocket;

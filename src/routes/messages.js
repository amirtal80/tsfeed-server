const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../models/db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.get('/:groupId', authMiddleware, (req, res) => {
  const isMember = db.prepare('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?')
    .get(req.params.groupId, req.userId);
  if (!isMember) return res.status(403).json({ error: 'Not a member' });

  const messages = db.prepare(`
    SELECT m.*, u.display_name as user_name, u.avatar as user_avatar
    FROM messages m
    JOIN users u ON u.id = m.user_id
    WHERE m.group_id = ?
    ORDER BY m.created_at ASC
    LIMIT 100
  `).all(req.params.groupId);

  res.json(messages);
});

router.post('/:groupId', authMiddleware, (req, res) => {
  const isMember = db.prepare('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?')
    .get(req.params.groupId, req.userId);
  if (!isMember) return res.status(403).json({ error: 'Not a member' });

  const { content, imageUrl, videoUrl } = req.body;
  const id = uuidv4();

  const message = db.prepare(
    'INSERT INTO messages (id, group_id, user_id, content, image_url, video_url) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, req.params.groupId, req.userId, content || '', imageUrl || null, videoUrl || null);

  const feedId = uuidv4();
  db.prepare(
    'INSERT INTO feed_posts (id, user_id, group_id, message_id, content, image_url, video_url) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(feedId, req.userId, req.params.groupId, id, content || '', imageUrl || null, videoUrl || null);

  const fullMessage = db.prepare(`
    SELECT m.*, u.display_name as user_name, u.avatar as user_avatar
    FROM messages m
    JOIN users u ON u.id = m.user_id
    WHERE m.id = ?
  `).get(id);

  const io = req.app.get('io');
  if (io) {
    io.to(`group:${req.params.groupId}`).emit('new_message', fullMessage);
    io.emit('new_feed_post', {
      ...fullMessage,
      feed_id: feedId,
      group_name: db.prepare('SELECT name FROM groups_table WHERE id = ?').get(req.params.groupId)?.name
    });
  }

  res.json(fullMessage);
});

module.exports = router;

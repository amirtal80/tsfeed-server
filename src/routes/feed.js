const express = require('express');
const db = require('../models/db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.get('/', authMiddleware, (req, res) => {
  const { category, groupId } = req.query;

  let query = `
    SELECT fp.*, u.display_name as user_name, u.avatar as user_avatar,
           g.name as group_name, g.category as group_category
    FROM feed_posts fp
    JOIN users u ON u.id = fp.user_id
    JOIN groups_table g ON g.id = fp.group_id
    JOIN group_members gm ON gm.group_id = fp.group_id AND gm.user_id = ?
  `;

  const params = [req.userId];
  const conditions = [];

  if (category && category !== 'all') {
    conditions.push('g.category = ?');
    params.push(category);
  }

  if (groupId) {
    conditions.push('fp.group_id = ?');
    params.push(groupId);
  }

  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ');
  }

  query += ' ORDER BY fp.created_at DESC LIMIT 100';

  const posts = db.prepare(query).all(...params);
  res.json(posts);
});

router.get('/groups/:category', authMiddleware, (req, res) => {
  const groups = db.prepare(`
    SELECT g.*,
      (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) as member_count,
      (SELECT content FROM messages WHERE group_id = g.id ORDER BY created_at DESC LIMIT 1) as last_message,
      (SELECT display_name FROM users WHERE id = (SELECT user_id FROM messages WHERE group_id = g.id ORDER BY created_at DESC LIMIT 1)) as last_message_user,
      (SELECT created_at FROM messages WHERE group_id = g.id ORDER BY created_at DESC LIMIT 1) as last_message_time
    FROM groups_table g
    JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = ?
    WHERE g.category = ?
    ORDER BY last_message_time DESC
  `).all(req.userId, req.params.category);
  res.json(groups);
});

module.exports = router;

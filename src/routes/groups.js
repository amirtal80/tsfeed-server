const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../models/db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.get('/', authMiddleware, (req, res) => {
  const groups = db.prepare(`
    SELECT g.*, gm.role as my_role,
      (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) as member_count
    FROM groups_table g
    JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = ?
    ORDER BY g.created_at DESC
  `).all(req.userId);
  res.json(groups);
});

router.post('/', authMiddleware, (req, res) => {
  const { name, description, category, memberIds } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const id = uuidv4();
  db.prepare('INSERT INTO groups_table (id, name, description, category, created_by) VALUES (?, ?, ?, ?, ?)')
    .run(id, name, description || '', category || 'general', req.userId);
  db.prepare('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)').run(id, req.userId, 'admin');

  if (Array.isArray(memberIds)) {
    const addMember = db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)');
    for (const uid of memberIds) {
      if (uid !== req.userId) addMember.run(id, uid);
    }
  }

  const group = db.prepare('SELECT * FROM groups_table WHERE id = ?').get(id);
  res.json(group);
});

router.get('/:id', authMiddleware, (req, res) => {
  const group = db.prepare(`
    SELECT g.*, gm.role as my_role,
      (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) as member_count
    FROM groups_table g
    JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = ?
    WHERE g.id = ?
  `).get(req.userId, req.params.id);

  if (!group) return res.status(404).json({ error: 'Group not found' });

  const members = db.prepare(`
    SELECT u.id, u.display_name, u.avatar, gm.role, gm.joined_at
    FROM group_members gm
    JOIN users u ON u.id = gm.user_id
    WHERE gm.group_id = ?
  `).all(req.params.id);

  res.json({ ...group, members });
});

router.post('/:id/members', authMiddleware, (req, res) => {
  const isAdmin = db.prepare('SELECT * FROM group_members WHERE group_id = ? AND user_id = ? AND role = ?')
    .get(req.params.id, req.userId, 'admin');
  if (!isAdmin) return res.status(403).json({ error: 'Only admin can add members' });

  const { memberIds } = req.body;
  if (!Array.isArray(memberIds)) return res.status(400).json({ error: 'memberIds array required' });

  const addMember = db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)');
  let added = 0;
  for (const uid of memberIds) {
    if (uid !== req.userId) {
      const info = addMember.run(req.params.id, uid);
      if (info.changes > 0) added++;
    }
  }
  res.json({ success: true, added });
});

router.post('/:id/join', authMiddleware, (req, res) => {
  const existing = db.prepare('SELECT * FROM group_members WHERE group_id = ? AND user_id = ?')
    .get(req.params.id, req.userId);
  if (existing) return res.status(400).json({ error: 'Already a member' });

  db.prepare('INSERT INTO group_members (group_id, user_id) VALUES (?, ?)').run(req.params.id, req.userId);
  res.json({ success: true });
});

router.get('/available/other', authMiddleware, (req, res) => {
  const groups = db.prepare(`
    SELECT g.*,
      (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) as member_count
    FROM groups_table g
    WHERE g.id NOT IN (SELECT group_id FROM group_members WHERE user_id = ?)
    ORDER BY g.created_at DESC
  `).all(req.userId);
  res.json(groups);
});

module.exports = router;

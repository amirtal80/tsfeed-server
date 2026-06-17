const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../models/db');
const { authMiddleware, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

router.post('/register', (req, res) => {
  const { phone, displayName } = req.body;
  if (!phone) return res.status(400).json({ error: 'Phone is required' });

  const existing = db.prepare('SELECT id FROM users WHERE phone = ?').get(phone);
  if (existing) {
    return res.status(400).json({ error: 'Phone already registered' });
  }

  const id = uuidv4();
  db.prepare('INSERT INTO users (id, phone, display_name) VALUES (?, ?, ?)').run(id, phone, displayName || phone);

  const token = jwt.sign({ userId: id }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id, phone, displayName: displayName || phone } });
});

router.post('/login', (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: 'Phone is required' });

  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (!user) {
    return res.status(400).json({ error: 'User not found. Please register.' });
  }

  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id: user.id, phone: user.phone, displayName: user.display_name, avatar: user.avatar, bio: user.bio } });
});

router.get('/me', authMiddleware, (req, res) => {
  const user = db.prepare('SELECT id, phone, display_name, avatar, bio, created_at FROM users WHERE id = ?').get(req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

router.put('/me', authMiddleware, (req, res) => {
  const { displayName, avatar, bio } = req.body;
  db.prepare('UPDATE users SET display_name = COALESCE(?, display_name), avatar = COALESCE(?, avatar), bio = COALESCE(?, bio) WHERE id = ?')
    .run(displayName, avatar, bio, req.userId);
  res.json({ success: true });
});

router.get('/users', authMiddleware, (req, res) => {
  const users = db.prepare('SELECT id, phone, display_name, avatar FROM users WHERE id != ? ORDER BY display_name ASC').all(req.userId);
  res.json(users);
});

router.post('/check-contacts', authMiddleware, (req, res) => {
  const { phones } = req.body;
  if (!phones || !Array.isArray(phones)) return res.status(400).json({ error: 'Phones array required' });

  const registered = db.prepare(
    `SELECT id, phone, display_name, avatar FROM users WHERE phone IN (${phones.map(() => '?').join(',')})`
  ).all(...phones);

  const registeredPhones = new Set(registered.map(u => u.phone));
  const unregistered = phones.filter(p => !registeredPhones.has(p));

  res.json({ registered, unregistered });
});

module.exports = router;

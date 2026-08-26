const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db, uid } = require('../db');

const router = express.Router();

function issueToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '30d' });
}

function publicUser(u) {
  return { id: u.id, role: u.role, name: u.name, email: u.email, restaurantId: u.restaurant_id, vehicle: u.vehicle };
}

// Customers sign themselves up. Restaurant and delivery partner accounts are
// created by you (see README) so only approved partners can log in.
router.post('/signup', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Enter a name, email, and a password of at least 6 characters.' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (existing) return res.status(409).json({ error: 'An account with that email already exists.' });

  const id = uid('u');
  const hash = bcrypt.hashSync(password, 10);
  db.prepare(`INSERT INTO users (id, role, name, email, password_hash, restaurant_id, vehicle, created_at)
    VALUES (?, 'customer', ?, ?, ?, NULL, NULL, ?)`).run(id, name, email.toLowerCase(), hash, Date.now());

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  const token = issueToken({ id: user.id, role: user.role, name: user.name, restaurantId: null });
  res.json({ token, user: publicUser(user) });
});

router.post('/login', (req, res) => {
  const { role, email, password } = req.body || {};
  if (!role || !email || !password) return res.status(400).json({ error: 'Enter your email and password.' });

  const user = db.prepare('SELECT * FROM users WHERE email = ? AND role = ?').get(email.toLowerCase(), role);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'That email and password don\u2019t match.' });
  }

  const token = issueToken({ id: user.id, role: user.role, name: user.name, restaurantId: user.restaurant_id });
  res.json({ token, user: publicUser(user) });
});

router.post('/change-password', require('../middleware/auth').requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'Enter your current password and a new password of at least 6 characters.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }
  const newHash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);
  res.json({ ok: true });
});

module.exports = router;

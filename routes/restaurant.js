const express = require('express');
const { db } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { rowToOrder } = require('./orders');

const router = express.Router();

router.get('/stats', requireAuth, requireRole('restaurant'), (req, res) => {
  const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(req.user.restaurantId);
  if (!restaurant) return res.status(404).json({ error: 'Restaurant not found.' });

  const orders = db.prepare("SELECT items_total FROM orders WHERE restaurant_id = ? AND payment_status = 'paid'").all(restaurant.id);
  const revenue = orders.reduce((sum, o) => sum + o.items_total, 0);
  const daysLeft = Math.max(0, Math.ceil((restaurant.sub_until - Date.now()) / 86400000));

  res.json({
    name: restaurant.name,
    cuisine: restaurant.cuisine,
    totalOrders: orders.length,
    revenue,
    plan: restaurant.plan,
    subscriptionDaysLeft: daysLeft
  });
});

router.get('/orders', requireAuth, requireRole('restaurant'), (req, res) => {
  const rows = db.prepare("SELECT * FROM orders WHERE restaurant_id = ? AND payment_status = 'paid' ORDER BY created_at DESC")
    .all(req.user.restaurantId);
  res.json(rows.map(rowToOrder));
});

module.exports = router;

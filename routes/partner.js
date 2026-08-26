const express = require('express');
const { db } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { rowToOrder } = require('./orders');

const router = express.Router();

router.get('/stats', requireAuth, requireRole('partner'), (req, res) => {
  const delivered = db.prepare("SELECT delivery_fee FROM orders WHERE partner_id = ? AND status = 'delivered'").all(req.user.id);
  const active = db.prepare("SELECT COUNT(*) AS n FROM orders WHERE partner_id = ? AND status = 'out_for_delivery'").get(req.user.id);
  const revenue = delivered.reduce((sum, o) => sum + o.delivery_fee, 0);
  res.json({ deliveriesDone: delivered.length, revenue, activeRoutes: active.n });
});

router.get('/orders', requireAuth, requireRole('partner'), (req, res) => {
  const rows = db.prepare("SELECT * FROM orders WHERE partner_id = ? ORDER BY created_at DESC").all(req.user.id);
  res.json(rows.map(rowToOrder));
});

router.post('/orders/:id/deliver', requireAuth, requireRole('partner'), (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND partner_id = ?').get(req.params.id, req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.status !== 'out_for_delivery') return res.status(400).json({ error: 'This order is not out for delivery.' });

  db.prepare("UPDATE orders SET status = 'delivered' WHERE id = ?").run(order.id);
  res.json({ id: order.id, status: 'delivered' });
});

module.exports = router;

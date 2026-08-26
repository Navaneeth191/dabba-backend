const express = require('express');
const crypto = require('crypto');
const { db } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Called by the frontend after Razorpay's checkout widget reports success.
// We re-verify the signature server-side — never trust a "payment succeeded"
// message from the browser alone.
router.post('/verify', requireAuth, requireRole('customer'), (req, res) => {
  const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing payment details.' });
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND customer_id = ?').get(orderId, req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.razorpay_order_id !== razorpay_order_id) {
    return res.status(400).json({ error: 'Payment does not match this order.' });
  }

  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(razorpay_order_id + '|' + razorpay_payment_id)
    .digest('hex');

  if (expectedSignature !== razorpay_signature) {
    return res.status(400).json({ error: 'Payment could not be verified.' });
  }

  const partners = db.prepare("SELECT id, name FROM users WHERE role = 'partner'").all();
  if (partners.length === 0) {
    return res.status(500).json({ error: 'No delivery partners are set up yet.' });
  }
  const partner = partners[Math.floor(Math.random() * partners.length)];

  db.prepare(`UPDATE orders SET payment_status = 'paid', status = 'out_for_delivery',
      partner_id = ?, partner_name = ?, razorpay_payment_id = ? WHERE id = ?`)
    .run(partner.id, partner.name, razorpay_payment_id, orderId);

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  res.json({
    id: updated.id,
    grandTotal: updated.grand_total,
    partnerName: updated.partner_name,
    status: updated.status
  });
});

module.exports = router;

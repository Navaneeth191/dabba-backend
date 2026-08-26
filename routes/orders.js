const express = require('express');
const Razorpay = require('razorpay');
const { db, uid } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
const DELIVERY_FEE = 40;
const PLATFORM_FEE = 8;

function razorpayConfigured() {
  const id = process.env.RAZORPAY_KEY_ID || '';
  const secret = process.env.RAZORPAY_KEY_SECRET || '';
  return id && secret && id !== 'rzp_test_your_key_id' && secret !== 'your_key_secret';
}

const razorpay = razorpayConfigured() ? new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
}) : null;

function rowToOrder(o) {
  return {
    id: o.id,
    customerName: o.customer_name,
    restaurantId: o.restaurant_id,
    restaurantName: o.restaurant_name,
    items: JSON.parse(o.items_json),
    itemsTotal: o.items_total,
    deliveryFee: o.delivery_fee,
    platformFee: o.platform_fee,
    grandTotal: o.grand_total,
    partnerId: o.partner_id,
    partnerName: o.partner_name,
    status: o.status,
    paymentStatus: o.payment_status,
    createdAt: o.created_at
  };
}

// Create an order: validates the cart against the real menu prices (never
// trust prices sent from the browser), then opens a Razorpay order for the
// exact total so the checkout widget can collect payment.
router.post('/', requireAuth, requireRole('customer'), (req, res) => {
  const { restaurantId, items } = req.body || {};
  if (!restaurantId || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Your cart is empty.' });
  }

  const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(restaurantId);
  if (!restaurant) return res.status(404).json({ error: 'Restaurant not found.' });

  const menuItems = db.prepare('SELECT * FROM menu_items WHERE restaurant_id = ?').all(restaurantId);
  const menuById = Object.fromEntries(menuItems.map(m => [m.id, m]));

  let itemsTotal = 0;
  const orderItems = [];
  for (const line of items) {
    const menuItem = menuById[line.id];
    const qty = Number(line.qty);
    if (!menuItem || !Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ error: 'One of the items in your cart is no longer available.' });
    }
    itemsTotal += menuItem.price * qty;
    orderItems.push({ id: menuItem.id, name: menuItem.name, price: menuItem.price, qty });
  }

  const grandTotal = itemsTotal + DELIVERY_FEE + PLATFORM_FEE;
  const orderId = uid('ORD');

  // No real Razorpay keys configured yet — let the order go through in a
  // clearly-marked "mock paid" state so the rest of the app can be tested.
  // Remove this branch's effect automatically once real keys are set in .env.
  if (!razorpay) {
    const partners = db.prepare("SELECT id, name FROM users WHERE role = 'partner'").all();
    if (partners.length === 0) {
      return res.status(500).json({ error: 'No delivery partners are set up yet.' });
    }
    const partner = partners[Math.floor(Math.random() * partners.length)];

    db.prepare(`INSERT INTO orders
      (id, customer_id, customer_name, restaurant_id, restaurant_name, items_json, items_total, delivery_fee, platform_fee, grand_total, partner_id, partner_name, status, payment_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'out_for_delivery', 'paid', ?)`)
      .run(orderId, req.user.id, req.user.name, restaurant.id, restaurant.name, JSON.stringify(orderItems), itemsTotal, DELIVERY_FEE, PLATFORM_FEE, grandTotal, partner.id, partner.name, Date.now());

    return res.json({
      orderId,
      mock: true,
      grandTotal,
      restaurantName: restaurant.name,
      partnerName: partner.name
    });
  }

  razorpay.orders.create({
    amount: grandTotal * 100,
    currency: 'INR',
    receipt: orderId
  }).then(rzpOrder => {
    db.prepare(`INSERT INTO orders
      (id, customer_id, customer_name, restaurant_id, restaurant_name, items_json, items_total, delivery_fee, platform_fee, grand_total, status, payment_status, razorpay_order_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment', 'pending', ?, ?)`)
      .run(orderId, req.user.id, req.user.name, restaurant.id, restaurant.name, JSON.stringify(orderItems), itemsTotal, DELIVERY_FEE, PLATFORM_FEE, grandTotal, rzpOrder.id, Date.now());

    res.json({
      orderId,
      razorpayOrderId: rzpOrder.id,
      amount: grandTotal * 100,
      currency: 'INR',
      keyId: process.env.RAZORPAY_KEY_ID,
      restaurantName: restaurant.name,
      grandTotal
    });
  }).catch(err => {
    console.error('Razorpay order creation failed:', err);
    res.status(502).json({ error: 'Could not start payment. Check the Razorpay keys in your .env file.' });
  });
});

router.get('/mine', requireAuth, requireRole('customer'), (req, res) => {
  const rows = db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json(rows.map(rowToOrder));
});

module.exports = router;
module.exports.rowToOrder = rowToOrder;

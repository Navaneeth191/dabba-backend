const express = require('express');
const { db } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const restaurants = db.prepare('SELECT id, name, cuisine, color, plan FROM restaurants').all();
  const menuStmt = db.prepare('SELECT id, name, price, veg FROM menu_items WHERE restaurant_id = ?');
  const withMenus = restaurants.map(r => ({
    ...r,
    menu: menuStmt.all(r.id).map(m => ({ ...m, veg: !!m.veg }))
  }));
  res.json(withMenus);
});

module.exports = router;

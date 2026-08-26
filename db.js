const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
require('dotenv').config();

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'dabba.sqlite');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

function uid(prefix) {
  return prefix + '_' + crypto.randomBytes(9).toString('hex');
}

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN ('customer','restaurant','partner')),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  restaurant_id TEXT,
  vehicle TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#D8452B',
  plan TEXT NOT NULL DEFAULT 'Starter',
  sub_until INTEGER NOT NULL,
  owner_user_id TEXT
);

CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  veg INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY(restaurant_id) REFERENCES restaurants(id)
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  restaurant_id TEXT NOT NULL,
  restaurant_name TEXT NOT NULL,
  items_json TEXT NOT NULL,
  items_total INTEGER NOT NULL,
  delivery_fee INTEGER NOT NULL,
  platform_fee INTEGER NOT NULL,
  grand_total INTEGER NOT NULL,
  partner_id TEXT,
  partner_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending_payment',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  created_at INTEGER NOT NULL
);
`);

function seed() {
  const already = db.prepare('SELECT COUNT(*) AS n FROM restaurants').get();
  if (already.n > 0) {
    console.log('Database already has data — skipping seed. Delete dabba.sqlite to reseed from scratch.');
    return;
  }

  const seedPassword = process.env.SEED_PASSWORD || 'dabba123';
  const hash = bcrypt.hashSync(seedPassword, 10);
  const now = Date.now();

  const insertUser = db.prepare(`INSERT INTO users (id, role, name, email, password_hash, restaurant_id, vehicle, created_at)
    VALUES (@id, @role, @name, @email, @password_hash, @restaurant_id, @vehicle, @created_at)`);
  const insertRestaurant = db.prepare(`INSERT INTO restaurants (id, name, cuisine, color, plan, sub_until, owner_user_id)
    VALUES (@id, @name, @cuisine, @color, @plan, @sub_until, @owner_user_id)`);
  const insertMenuItem = db.prepare(`INSERT INTO menu_items (id, restaurant_id, name, price, veg)
    VALUES (@id, @restaurant_id, @name, @price, @veg)`);

  const restaurants = [
    { id: 'r1', name: 'Basil & Bone', cuisine: 'North Indian', color: '#D8452B', plan: 'Growth', subDays: 47, email: 'basilandbone@dabba.test',
      menu: [
        { name: 'Butter Chicken', price: 320, veg: 0 },
        { name: 'Paneer Tikka Masala', price: 280, veg: 1 },
        { name: 'Garlic Naan', price: 60, veg: 1 },
        { name: 'Dal Makhani', price: 220, veg: 1 },
        { name: 'Chicken Biryani', price: 340, veg: 0 }
      ] },
    { id: 'r2', name: 'Copper Wok', cuisine: 'Indo-Chinese', color: '#2F6D4F', plan: 'Starter', subDays: 12, email: 'copperwok@dabba.test',
      menu: [
        { name: 'Veg Manchurian', price: 220, veg: 1 },
        { name: 'Chilli Chicken', price: 280, veg: 0 },
        { name: 'Hakka Noodles', price: 210, veg: 1 },
        { name: 'Schezwan Fried Rice', price: 230, veg: 1 }
      ] },
    { id: 'r3', name: 'Sourdough & Co.', cuisine: 'Cafe / Bakery', color: '#FFB100', plan: 'Pro', subDays: 93, email: 'sourdough@dabba.test',
      menu: [
        { name: 'Avocado Toast', price: 260, veg: 1 },
        { name: 'Cold Brew', price: 150, veg: 1 },
        { name: 'Cheese Croissant', price: 120, veg: 1 },
        { name: 'Grilled Chicken Sandwich', price: 290, veg: 0 }
      ] },
    { id: 'r4', name: 'Tiffin House', cuisine: 'South Indian', color: '#8A5A00', plan: 'Growth', subDays: 30, email: 'tiffinhouse@dabba.test',
      menu: [
        { name: 'Masala Dosa', price: 150, veg: 1 },
        { name: 'Idli Sambar (4pc)', price: 110, veg: 1 },
        { name: 'Filter Coffee', price: 60, veg: 1 },
        { name: 'Curd Rice', price: 130, veg: 1 }
      ] }
  ];

  const insertAll = db.transaction(() => {
    restaurants.forEach(r => {
      const ownerId = uid('u');
      insertUser.run({ id: ownerId, role: 'restaurant', name: r.name, email: r.email, password_hash: hash, restaurant_id: r.id, vehicle: null, created_at: now });
      insertRestaurant.run({ id: r.id, name: r.name, cuisine: r.cuisine, color: r.color, plan: r.plan, sub_until: now + r.subDays * 86400000, owner_user_id: ownerId });
      r.menu.forEach(item => {
        insertMenuItem.run({ id: uid('i'), restaurant_id: r.id, name: item.name, price: item.price, veg: item.veg });
      });
    });

    const partners = [
      { name: 'Arjun Rao', vehicle: 'Bike', email: 'arjun@dabba.test' },
      { name: 'Divya Menon', vehicle: 'Scooter', email: 'divya@dabba.test' },
      { name: 'Farhan Sheikh', vehicle: 'Bike', email: 'farhan@dabba.test' },
      { name: 'Lakshmi Iyer', vehicle: 'Scooter', email: 'lakshmi@dabba.test' }
    ];
    partners.forEach(p => {
      insertUser.run({ id: uid('u'), role: 'partner', name: p.name, email: p.email, password_hash: hash, restaurant_id: null, vehicle: p.vehicle, created_at: now });
    });
  });

  insertAll();
  console.log('Seeded 4 restaurants and 4 delivery partners.');
  console.log('Every seeded restaurant/partner account password is: ' + seedPassword);
  console.log('Restaurant logins: basilandbone@dabba.test, copperwok@dabba.test, sourdough@dabba.test, tiffinhouse@dabba.test');
  console.log('Partner logins: arjun@dabba.test, divya@dabba.test, farhan@dabba.test, lakshmi@dabba.test');
}

if (require.main === module && process.argv.includes('--seed')) {
  seed();
}

module.exports = { db, uid, seed };

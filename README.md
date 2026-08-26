# Dabba — backend + frontend

A real backend for the Dabba food delivery app: customer / restaurant /
delivery-partner logins, an order flow backed by a SQLite database, and
Razorpay for payment.

## What's inside

- `server.js` — Express server. Serves the API under `/api/*` and the
  frontend (`public/index.html`) on every other route, so this one server
  is your whole deployment.
- `db.js` — SQLite database (file: `dabba.sqlite`, created automatically)
  and seed data (4 restaurants, 4 delivery partners).
- `routes/` — auth, restaurants, orders, payments, restaurant dashboard,
  partner dashboard.
- `public/index.html` — the customer/restaurant/partner frontend. Talks to
  the API with `fetch` and uses Razorpay's own Checkout widget for payment
  (so there's no custom card form to secure).

## 1. Get a Razorpay account (optional to start — see note below)

1. Sign up at https://razorpay.com and complete KYC (needed before you can
   accept real, live payments — test mode works immediately).
2. In the Razorpay dashboard, go to **Settings → API Keys** and generate a
   **Test** key pair first. You'll get a `Key Id` (starts `rzp_test_...`)
   and a `Key Secret`.
3. Keep the Key Secret private — it only ever goes in your server's `.env`
   file, never in the frontend.

> **Don't have Razorpay keys yet?** That's fine — leave `RAZORPAY_KEY_ID`
> and `RAZORPAY_KEY_SECRET` as the placeholder values in `.env.example`.
> The app detects this and automatically runs in **mock payment mode**:
> checkout skips the Razorpay widget and marks the order paid immediately,
> so you can test carts, orders, restaurant/partner dashboards, and the
> whole flow end to end. Once you add real keys to `.env` and restart the
> server, it switches to real Razorpay checkout automatically — no code
> changes needed.

## 2. Configure

```bash
cp .env.example .env
```

Edit `.env`:
- `JWT_SECRET` — generate one with:
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` — from step 1.
- `SEED_PASSWORD` — the password given to every seeded restaurant and
  delivery-partner account (default `dabba123`). Change it, and tell each
  restaurant/partner to change their password after logging in for the
  first time (see "Next steps" below — password-change isn't wired up yet).

## 3. Run it locally

```bash
npm install
npm start
```

Open http://localhost:4000. The database seeds itself on first run with:

**Restaurant logins** (password = your `SEED_PASSWORD`):
`basilandbone@dabba.test`, `copperwok@dabba.test`, `sourdough@dabba.test`, `tiffinhouse@dabba.test`

**Delivery partner logins** (same password):
`arjun@dabba.test`, `divya@dabba.test`, `farhan@dabba.test`, `lakshmi@dabba.test`

Customers sign themselves up from the app.

Test a full order with Razorpay's test card: `4111 1111 1111 1111`, any
future expiry, any CVV, and OTP `1234` if prompted.

## 4. Deploy it (recommended: Railway)

Railway is a good fit here — free tier to start, deploys straight from a
GitHub repo, and supports a persistent disk so your SQLite file survives
restarts.

1. Push this folder to a new GitHub repository.
2. Go to https://railway.app → **New Project → Deploy from GitHub repo** →
   pick the repo.
3. Railway auto-detects Node and runs `npm install && npm start`.
4. Under your service → **Variables**, add the same keys from your `.env`
   file (`JWT_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
   `SEED_PASSWORD`, and `CORS_ORIGIN=*`).
5. Under **Settings → Volumes**, attach a volume mounted at `/data`, then
   add a variable `DB_PATH=/data/dabba.sqlite` so your orders and
   restaurant data survive redeploys (without this, a redeploy wipes the
   database).
6. Railway gives you a public URL (`something.up.railway.app`) — that's the
   link you hand to customers, restaurants, and delivery partners.
7. Once you've tested a full order, switch your Razorpay dashboard from
   Test mode to Live mode, generate Live keys, and swap
   `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` in Railway's Variables.

Any other Node host (Render, Fly.io, a plain VPS) works the same way —
the requirements are just "runs `npm start`" and "has a persistent disk
or a real database for `dabba.sqlite`".

## Money flow (so you know where the numbers come from)

- **Restaurant revenue** = sum of `itemsTotal` (menu prices only, not
  delivery/platform fees) across that restaurant's paid orders.
- **Delivery partner revenue** = sum of the ₹40 delivery fee, counted
  only once an order is marked **delivered**.
- The ₹8 platform fee isn't attributed to anyone yet — that's your cut;
  wire it into a "platform revenue" stat whenever you're ready.

## Security notes already handled

- Passwords are hashed with bcrypt, never stored in plain text.
- Login sessions are JWTs signed with `JWT_SECRET` — treat that value like
  a password.
- Order totals are always recalculated server-side from the real menu
  prices — the browser can't submit a fake discounted total.
- Razorpay payment signatures are verified server-side (`routes/payments.js`)
  before an order is marked paid — a tampered "success" message from the
  browser alone can't mark an order as paid.

## Sensible next steps (not built yet)

- A way for a restaurant owner to edit their own menu and prices from the
  dashboard, instead of editing seed data in `db.js`.
- Password reset / change-password flow.
- Order status updates beyond "out for delivery → delivered" (e.g.
  "preparing", live rider location).
- Refunds (Razorpay's Refunds API) for cancelled orders.
- HTTPS is handled for you by Railway/Render automatically; if you self-host
  on a VPS, put it behind a reverse proxy (e.g. Caddy or nginx) for TLS.

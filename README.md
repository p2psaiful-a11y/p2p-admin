# P2P Admin

Centralized administration management system for **P2P Company** and its concerns:
requests and approvals across 16 admin categories, expenses (BDT ৳), petty cash, utility
bills, SIMs, purchases and inventory, vendors, transport (vehicles, fuel, maintenance),
reports with Excel/PDF/CSV export, notifications and a tamper-proof activity log.

- **Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS · Lucide icons · PostgreSQL · Prisma
- **Auth:** email + password (bcrypt), httpOnly session cookie (hashed in DB), login lockout, role-based access enforced on the server
- **Locale:** Asia/Dhaka time, BDT with lakh grouping, English UI with a translation layer ready for Bangla (`src/lib/i18n.ts`)
- **Portable:** no vendor lock-in. Runs on any Node 20+ server or with Docker, with a standard PostgreSQL database and a plain folder for uploads.

---

## 1. Features at a glance

| Area | What it does |
|---|---|
| Dashboard | Live summary cards, monthly spend chart, status/category/concern charts, one-click **concern filter**, long-pending warning, recent requests & expenses |
| Requests | Tracking IDs `P2P-ADM-2026-0001`, dynamic form per category, attachments, comments, full status workflow (Submitted → Under Review → Approved/Rejected/More Info/On Hold → Processing → Completed/Cancelled), timeline of who did what and when |
| Approvals | Manager approval limits, mandatory notes on reject / more-info, approval records kept forever |
| Expenses | Central ledger: manual entries, request completion, purchases, fuel, maintenance, paid bills, petty cash. Utility bills with due alerts, SIM register |
| Petty cash | Running balance, top-ups, low-balance alert |
| Inventory & purchases | Items, stock in/out, low-stock alerts, purchase orders that create expenses and stock |
| Transport | Vehicles, trips, fuel (km/L), maintenance |
| Vendors | Vendor directory with spend history |
| Reports | 10 reports with filters, export to Excel / PDF / CSV, print view |
| Accountability | Request history, approvals and activity log are **append-only** at database level (a trigger blocks edits/deletes) |
| Users | Admin / Manager / Executive, per-executive extra permissions, deactivate, reset password, concerns & departments |
| Alerts | Overdue and long-pending requests, bills due, low stock, low petty cash → in-app notifications |

### Roles

| Role | Can do |
|---|---|
| **Admin** | Everything, including users, concerns, departments, categories and settings |
| **Manager** | Review/approve/process all requests (up to their approval limit, if set), manage expenses, inventory, vendors, transport, reports |
| **Executive** | Create and track their own requests, upload attachments. Admin can grant extra permissions (e.g. view their concern's requests, record fuel) |

---

## 2. Requirements

- Node.js **20.9+** (22 LTS recommended) and npm
- PostgreSQL **14+** (16 recommended)
- `pg_dump` / `pg_restore` (package `postgresql-client`) for backups

## 3. Local installation

```bash
npm install
cp .env.example .env          # then edit .env (see section 4)
createdb p2p_admin            # or create the DB in your hosting panel
npm run db:migrate            # create tables
npm run db:seed               # 16 categories, default settings, first admin user
npm run dev                   # http://localhost:3000
```

Sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`, then change the password under **Profile**.

### Demo data (demo environments only)

```bash
# in .env: DEMO_MODE="true"
npm run db:seed:demo
```

This loads 6 sample concerns, users, vendors, vehicles, inventory and ~110 requests. It refuses
to run unless `DEMO_MODE=true`, and the login page shows a "Demo environment" notice.
Demo users (password `Demo@1234`): `admin@p2p.local`, `manager@p2p.local`, `executive@p2p.local`.
**Never enable DEMO_MODE on your live server.**

## 4. Environment variables

All secrets live in `.env` on the server only. Nothing secret is sent to the browser.

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `SESSION_SECRET` | yes | Long random string (48+ bytes) used to hash session tokens |
| `APP_URL` | yes | Public URL, e.g. `https://admin.yourdomain.com` |
| `UPLOAD_DIR` | yes | Folder for uploaded files. Use an absolute path in production |
| `MAX_UPLOAD_MB` | no | Max upload size, default 10 |
| `COOKIE_SECURE` | no | `true` (default in production). Set `false` only for plain-HTTP testing |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | first run | First admin created by `npm run db:seed` |
| `CRON_SECRET` | recommended | Protects `POST /api/cron/alerts` |
| `DEMO_MODE` | no | `true` only on a demo server |
| `BACKUP_DIR`, `BACKUP_KEEP_DAYS` | no | Backup location and retention (default `./backups`, 30 days) |

Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## 5. Production deployment (VPS: Ubuntu + Nginx + PM2)

```bash
# 1. Server packages
sudo apt install -y postgresql postgresql-client nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs
sudo npm i -g pm2

# 2. Database
sudo -u postgres psql -c "CREATE USER p2p_user WITH PASSWORD 'strong-password';"
sudo -u postgres psql -c "CREATE DATABASE p2p_admin OWNER p2p_user;"

# 3. App
cd /var/www && <copy or git clone the project to p2p-admin> && cd p2p-admin
cp .env.example .env && nano .env      # DATABASE_URL, SESSION_SECRET, APP_URL, UPLOAD_DIR=/var/www/p2p-admin/storage/uploads
npm ci
npm run db:migrate
npm run db:seed
npm run build
pm2 start ecosystem.config.js && pm2 save && pm2 startup
```

**Nginx** (`/etc/nginx/sites-available/p2p-admin`):

```nginx
server {
  server_name admin.yourdomain.com;
  client_max_body_size 12m;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Enable it and add HTTPS: `sudo ln -s /etc/nginx/sites-available/p2p-admin /etc/nginx/sites-enabled/ && sudo certbot --nginx -d admin.yourdomain.com`

**Scheduled jobs** (`crontab -e`):

```cron
# alerts every hour (they also run automatically while people use the app)
0 * * * *  curl -s -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" http://127.0.0.1:3000/api/cron/alerts
# daily backup at 2 AM
0 2 * * *  cd /var/www/p2p-admin && npm run backup >> backups/backup.log 2>&1
```

### Updating to a new version

```bash
npm run backup
<replace the code>
npm ci && npm run db:migrate && npm run build && pm2 restart p2p-admin
```

### Docker alternative

Edit the values in `docker-compose.yml`, then `docker compose up -d`. It runs PostgreSQL and the app,
applies migrations, creates the first admin and stores uploads in a named volume.
Put Nginx/HTTPS in front as above.

### Free trial hosting (Render + Neon)

1. Create a free PostgreSQL database at neon.tech (region Singapore). Copy the **direct** connection string (not the `-pooler` one).
2. At render.com: New > Blueprint > choose this GitHub repo. `render.yaml` sets everything up.
3. Fill in `DATABASE_URL`, `APP_URL` (your `https://….onrender.com` address), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, then deploy.

Free-tier limits: the app sleeps after 15 minutes without visitors (first load then takes ~1 minute), and
uploaded attachments are lost whenever the app redeploys or restarts, because the free plan has no disk.
Use a paid plan with a disk, or your own server, for real attachments.

### Shared hosting / Node hosting panels (cPanel "Setup Node.js App", etc.)

Any host that runs Node 20+ and gives you a PostgreSQL database works: set the env vars in the
panel, run `npm ci && npm run db:migrate && npm run db:seed && npm run build`, and set the start
command to `npm start`.

## 6. Backup and restore

A backup contains **both** the database and all uploaded files.

```bash
npm run backup                                   # → backups/p2p-admin_YYYY-MM-DD_HHMM.tar.gz
npm run restore -- backups/p2p-admin_2026-12-14_0200.tar.gz   # asks you to type RESTORE
```

- Old backups are deleted after `BACKUP_KEEP_DAYS` (default 30).
- Copy backups off the server (e.g. `rclone` to Google Drive / S3) so a server failure can't take them.
- Test a restore on a spare database every few months.

### Moving to a new server or domain

1. On the old server: `npm run backup`
2. Install the app on the new server (section 5) and run `npm run db:migrate` once.
3. Copy the backup file over and run `npm run restore -- <file>`.
4. Set `APP_URL` to the new domain, `npm run build`, restart, and point DNS to the new server.

Everything (data, attachments, history, users) moves with it. No part of the app depends on the
place it was originally built.

## 7. Project structure

```
prisma/
  schema.prisma            database models
  migrations/              SQL migrations (incl. append-only trigger for history tables)
  seed.ts / seed-demo.ts   base setup / demo data
scripts/
  backup.sh, restore.sh    database + uploads backup
  smoke-test.mjs           end-to-end API test: BASE_URL=http://localhost:3000 node scripts/smoke-test.mjs
src/
  app/(app)/…              pages (dashboard, requests, expenses, inventory, transport, vendors, reports, users, settings…)
  app/api/…                REST API (all writes go through here, permission-checked)
  components/              UI kit, app shell, charts, module components
  lib/                     auth, permissions, formatting, categories, status workflow, storage
  lib/services/            business logic: requests, ledger, dashboard, reports, export, alerts, search
```

### Adding or changing categories
The 16 categories and their form fields are defined in `src/lib/categories.ts`. Admins can rename,
reorder, set SLA days or disable categories under **Settings**. After editing the file, run
`npm run db:seed` to sync.

### Bangla translation
UI strings go through `t()` in `src/lib/i18n.ts`. Add a `bn` dictionary there and switch the
default locale to enable Bangla.

## 8. Security notes

- Passwords hashed with bcrypt (cost 12); 5 failed logins lock the account for 15 minutes
- Session tokens are random, stored only as HMAC hashes; sessions are revoked when a user's role or password changes or they are deactivated
- Every API route checks permissions on the server; executives only see their own requests unless granted more
- Uploads: type allow-list, extension + content (magic byte) checks, size limit, stored outside `public/`, served only after an access check
- Same-origin check on all write requests, security headers via middleware
- Request history, approvals and the activity log cannot be edited or deleted, even directly in the database

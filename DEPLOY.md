# Dhanora (ધનોરા) — Production Deployment, Backup & Rollback Runbook

## 1. Primary Production Hosting: Cloudflare Pages + D1

### Build Configuration
- **Framework preset:** Vite
- **Build command:** `npm run build` (`tsc -b && vite build`)
- **Build output directory:** `dist`
- **Node.js version:** `22` (or `20+`)
- **Functions directory:** `functions/` (auto-detected by Cloudflare Pages; routes `/api/*` via `functions/api/[[path]].js`)

### Required Cloudflare Pages Bindings & Secrets
1. **D1 Database Binding:**
   - Bind your Cloudflare D1 database as variable name **`DB`** in **Pages -> Settings -> Bindings**.
   - On first API request, `ensureD1Schema(env.DB)` runs idempotent numbered migrations tracked in `schema_migrations`:
     - `1`: `001_initial_schema` (11 core tables + default household)
     - `2`: `002_oauth_and_billing_columns` (`auth_provider`, `google_sub`)
     - `3`: `003_sync_indexes` (household, session, OAuth, and billing indexes)
     - `4`: `004_advisor_grants_and_support_cases` (`advisor_grants`, `support_cases`, `support_audit_log`)
2. **Core Environment Variables:**
   - `APP_BASE_URL=https://hearthledger-7ar.pages.dev` (or your custom domain)
   - `REQUIRE_AUTH_FOR_SYNC=true`
   - `ALLOW_TEST_BILLING=false` (set to `false` once live Razorpay/Stripe keys are configured)
   - `ALLOW_LIVE_CHARGES=false` (safety gate: set to `true` ONLY after explicit founder approval of retail pricing & merchant keys)
   - `OPERATOR_API_KEY=<strong-random-secret>` (protects `/api/operator/cases*` support triage endpoints)
   - `SESSION_HMAC_SECRET=<64-char random hex>`
3. **Google OAuth 2.0 Credentials:**
   - In Google Cloud Console (**APIs & Services -> Credentials -> OAuth 2.0 Client ID**):
     - **Authorised JavaScript origins:** `https://hearthledger-7ar.pages.dev`
     - **Authorised redirect URIs:** `https://hearthledger-7ar.pages.dev/api/auth/google/callback`
   - Set Cloudflare Pages secrets:
     - `GOOGLE_CLIENT_ID`
     - `GOOGLE_CLIENT_SECRET`
4. **Payment Gateways (INR / USD) & Transactional Email:**
   - **Razorpay (INR / UPI):** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
     - Webhook URL: `https://hearthledger-7ar.pages.dev/api/webhooks/razorpay` (events: `payment.captured`, `order.paid`)
   - **Stripe (USD):** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
     - Webhook URL: `https://hearthledger-7ar.pages.dev/api/webhooks/stripe` (events: `checkout.session.completed`, `customer.subscription.deleted`)
   - **Resend (Optional Email):** `RESEND_API_KEY`, `EMAIL_FROM`

---

## 2. Pre-Deployment Verification Checklist
Run all checks locally before promoting a release to production:

```powershell
npm run lint    # Must exit 0 with 0 errors and 0 warnings
npm run build   # Must exit 0 with self-hosted @fontsource .woff2 bundles
npm test        # All unit, UI, RBAC, D1, and migration tests must pass
```

### Staging Smoke Checks
1. Verify `GET /api/health` returns `200 { ok: true, status: "healthy", schemaVersion: 4, storage: "d1", authRequired: true }`.
2. Open `/`, `/pricing`, `/calculators`, `/signin`, `/signup`, `/nonexistent-test` (404 recovery) in EN and ગુજરાતી.
3. Verify **Explore a sample month** -> `/app/overview` -> `/app/review` -> category drill-down -> `/app/transactions` -> Browser Back.
4. Verify **Sign in with Google** completes `/api/auth/google/callback` and sets `HttpOnly; Secure; SameSite=Lax` cookie.
5. Verify **Settings -> Export JSON Backup** -> wipe local storage -> **Import JSON Backup** restores exact transaction count and receipts.

---

## 3. Database Backup & Recovery
- **Cloudflare D1 Backup (before any schema change or major release):**
  ```sh
  wrangler d1 export <YOUR_D1_DB_NAME> --remote --output=./d1-backup-$(date +%Y%m%d).sql
  ```
- **Node SQLite Hosting Backup (Docker / VPS / Render / Fly.io):**
  ```sh
  node scripts/backup-sqlite.mjs
  ```
- **User-Side Portability:** Every admin user can export/restore their complete household ledger (including receipt metadata) as portable JSON directly from **Settings -> Backup & Restore** or from the ErrorBoundary / Sync Conflict recovery banners.

---

## 4. Instant Rollback Procedure
If any issue appears after a Cloudflare Pages deployment:
1. **Dashboard Instant Rollback (< 10 seconds):**
   - Open **Cloudflare Dashboard -> Workers & Pages -> `hearthledger` -> Deployments**.
   - Locate the previous healthy production deployment, click **`...` -> Rollback to this deployment**.
2. **CLI Rollback:**
   ```sh
   wrangler pages deployment list --project-name=hearthledger
   wrangler pages deployment rollback <PREVIOUS_DEPLOYMENT_ID> --project-name=hearthledger
   ```
3. **Database Compatibility:** All numbered migrations in `schema_migrations` are strictly additive (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN`, `CREATE INDEX IF NOT EXISTS`), so rolling back application code never requires destructive down-migrations.

---

## 5. Alternative Self-Hosted Node + SQLite Deployment
- **Docker / VPS:** `docker-compose up -d --build` (Node 22 on port `4174` with persistent `/data/hearthledger.db`).
- **Render:** Blueprint via `render.yaml` (includes 5 GB persistent `/data` disk).
- **Fly.io:** `fly volumes create hearthledger_data --region bom --size 5` -> `fly deploy`.
- **Google Search Console:** Submit `https://<your-domain>/sitemap.xml` under **Indexing -> Sitemaps**.

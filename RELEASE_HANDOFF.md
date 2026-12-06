# Dhanora (ધનોરા) — Enterprise Release Candidate Handoff (`preview/enterprise-rc`)

This release candidate prepares **Dhanora (ધનોરા)** as a bilingual (English / ગુજરાતી) household financial book and advisory workspace on branch `preview/enterprise-rc`, leaving `main` untouched at `23d73ff` and keeping real live charges gated off until explicit founder sign-off.

---

## 1. Visual Asset Provenance (`public/images/`)
All homepage and receipt-preview visuals use real, non-AI photographs sourced from Pexels (Pexels Free License), self-hosted as optimized WebP + PNG fallbacks in `public/images/`:
- `public/images/family-gujarat-review-wide.{webp,png}` (`960×600`) & `public/images/family-gujarat-review-card.{webp,png}` (`720×540`): Photo by **Ketut Subiyanto** (`https://www.pexels.com/photo/cheerful-couple-counting-with-calculator-and-writing-notes-4308046/`)
- `public/images/grocery-receipt-still-life.{webp,png}` (`720×480`): Photo by **Yaroslav Shuraev** (`https://www.pexels.com/photo/vegetables-on-a-table-5084515/`)

---

## 2. E01–E10 Verification & Evidence Matrix

| Check | Requirement | Automated / Browser Evidence | Status |
| :--- | :--- | :--- | :--- |
| **E01** | First-time Gujarati reload persistence, unified `₹450` Amul bill Hero ↔ Demo 1 ↔ Dashboard sync | `phase1FirstFiveMinutes.test.tsx`, `enterpriseReleaseE2E.test.tsx`, headless Chrome `320×568` & `1366×768` (`rc-home-gu-320.png`, `rc-450-1..3`) | **Verified (Chromium / Vitest)** |
| **E02** | `0%` interest-free EMI planner math & bilingual inline validation alerts | `phase1FirstFiveMinutes.test.tsx`, `src/utils/planners.ts`, `CalculatorsFireView.tsx` | **Verified (Vitest)** |
| **E03** | Integer paise arithmetic, remainder-safe equal split, `'refund'` transaction accounting, CSV row validation & Gujarati Unicode deduplication | `enterpriseReleaseE2E.test.tsx`, `financialIntegrityAndRbac.test.ts`, `src/utils/calculations.ts`, `src/utils/csv.ts` | **Verified (Vitest)** |
| **E04** | OWASP PBKDF2-SHA256 (`210,000` iterations, WebCrypto ↔ Node `pbkdf2Sync` byte parity) + transparent legacy SHA-256 upgrade on login | `enterpriseBackendParityE2E.test.ts` (SQLite + D1), `server/edge/passwordCore.mjs`, `server/db.mjs`, `server/edge/d1Store.mjs` | **Verified (SQLite + D1 + Node CLI)** |
| **E05** | Multi-client advisor invite accept, switch, owner instant revoke (`403 GRANT_REVOKED`) & UI role permission preview | `enterpriseBackendParityE2E.test.ts` (SQLite + D1), `Layout.tsx`, `FamilyView.tsx` | **Verified (SQLite + D1 + Lint/TSC)** |
| **E06** | Support cases generate opaque `SUP-XXXXXX` ref, redact PII/account/IFSC/PAN/Aadhaar/nominee tokens, and require `X-Operator-Key` on operator queue | `enterpriseBackendParityE2E.test.ts`, `planBTrustOps.test.tsx`, `server/edge/supportCore.mjs`, `FeedbackModal.tsx` | **Verified (SQLite + Vitest)** |
| **E07** | Unified billing catalog, honest derived savings (`0%` flat INR intro, `50%` USD Plus, `18%` USD Advisor), `ALLOW_LIVE_CHARGES=false` gate, test outcomes (`pending`/`failed`/`cancelled`/`captured`), idempotent webhooks, 7-day refund downgrade retaining data & exports | `enterpriseBackendParityE2E.test.ts`, `enterpriseReleaseE2E.test.tsx`, `cloudflareD1Api.test.ts`, `tenantAndBilling.test.ts`, `src/utils/billingCatalog.ts`, `PricingView.tsx` | **Verified (Sandbox / Mock Gateway + SQLite + D1)** |
| **E08** | Static bilingual HTML fallback in `index.html`, canonical tag, dynamic `noindex, nofollow` inside `/app/*`, enriched `/api/health` (`schemaVersion: 4`, `status: 'healthy'`) | `enterpriseReleaseE2E.test.tsx`, `enterpriseBackendParityE2E.test.ts`, headless Chrome `/app/overview` DOM check (`robots = "noindex, nofollow"`) | **Verified (Vitest + Chromium)** |
| **E09** | 10,000-transaction / 24-month capacity benchmark with zero paise drift | `scripts/benchmark_capacity.mjs` (`write10kMs`, `avgReadMs`, `agg10kMs`, `exportJsonMs`, `paiseParityExact: true`) | **Verified (SQLite Benchmark)** |
| **E10** | Narrow mobile (`320×568`, `390×844`), desktop (`1366×768`, `1920×1080`), reduced motion, Escape focus return, dark mode, dependent server isolation | Headless Chrome CDP across all 4 viewports + screenshot inspection via `read_file`; `financialIntegrityAndRbac.test.ts` | **Verified (Chromium; NOT tested on Safari/WebKit or physical iOS/Android hardware)** |

### Explicitly Unverified on This Windows Host
- **Safari / WebKit** rendering & cookie behavior on macOS/iOS.
- **Physical Android / iOS hardware** PWA install prompts and VoiceOver / TalkBack screen-reader passes.
- **Live real-money charges** against production Razorpay / Stripe merchant credentials (intentionally gated off via `ALLOW_LIVE_CHARGES=false`).

---

## 3. Plan Tier Go-Live Readiness Matrix

| Tier | Current Catalog Price (INR / USD) | Live Status in RC | Notes Before Live Monetization |
| :--- | :--- | :--- | :--- |
| **Free Plan** | `₹0` / `$0` forever | **Ready** | Unlimited entries & budgets, up to 4 family members & 3 goals, EN/ગુજ UI, Tax/FIRE calculators, full JSON & CSV export anytime. |
| **Family Plus** | `₹1` intro INR / `$2.50/mo` or `$15/yr` USD | **Ready in Test Mode (`ALLOW_LIVE_CHARGES=false`)** | Derived annual savings (`50%` USD; flat `₹1` INR omits bogus discount badge), manual renewal, 7-day refund keeps all data/exports intact. Confirm final retail INR pricing before enabling live charges. |
| **Advisor Practice** | `₹2` intro INR / `$8/mo` or `$79/yr` USD | **Ready in Test Mode (`ALLOW_LIVE_CHARGES=false`)** | Derived annual savings (`18%` USD), multi-client invite accept & household switcher, strict read-only ledger enforcement, owner instant grant revocation (`GRANT_REVOKED`). Confirm final retail CA/advisor pricing before enabling live charges. |

---

## 4. Five-Minute Client Demo Script (EN & ગુજરાતી)
1. **0:00 – 0:45 (Home & Gujarati Persistence):** Open `/` -> switch header toggle to **ગુજ**, refresh browser to demonstrate persistent Gujarati preference (`lang="gu"`) without layout shift, then inspect Hero Patel Household summary.
2. **0:45 – 1:45 (Live ₹450 Amul Entry):** Scroll to Demo 1 (`#demos`), click **Add ₹450 Amul Milk Bill**, watch Groceries jump `₹9,250 → ₹9,700`, Money Out `₹85,000 → ₹85,450`, Remaining `+₹70,000 → +₹69,550`, and entries `3 → 4`, then open **View sample receipt** and close with `Esc` to show accessible keyboard navigation.
3. **1:45 – 2:45 (Role Isolation Preview):** Click Demo 2 **Partner / Dependent / Advisor** pills to explain what a child sees (allowance only) vs a CA/advisor (read-only, zero private emergency notes or bank passwords).
4. **2:45 – 3:45 (Explore Sample Household):** Click **Explore a sample month**, inspect **Category Receipts & Details**, switch into **Monthly Review** and **Transactions**, and show **Calculators & FIRE** (`0%` EMI support + Old vs New Indian Tax Regime).
5. **3:45 – 5:00 (Pricing, Sync & Export Safety):** Open **Pricing & Plan**, toggle **INR / USD** (note `Save 50%` derived USD bundle vs transparent flat intro INR), then show **Settings → Backup JSON** so clients know they always keep 100% portable ownership of their data.

---

## 5. Founder Operator & Backup / Restore Runbook

### Support Case Triage (`X-Operator-Key`)
- User submissions via **Feedback & Support** return an opaque `SUP-XXXXXX` ticket ID and automatically redact account numbers, PAN, IFSC, Aadhaar, UPI/email handles, phone numbers, and nominee secrets into `support_cases`.
- Configure `OPERATOR_API_KEY` as a strong secret in server / Cloudflare Pages environment variables.
- **List open cases:**
  ```sh
  curl -H "X-Operator-Key: <OPERATOR_API_KEY>" "https://<domain>/api/operator/cases?status=open"
  ```
- **Update status & internal note:**
  ```sh
  curl -X PATCH -H "Content-Type: application/json" -H "X-Operator-Key: <OPERATOR_API_KEY>" \
    -d '{"status":"resolved","operatorNote":"Clarified 7-day refund steps"}' \
    "https://<domain>/api/operator/cases/<CASE_ID>"
  ```

### Database Backup & Restore
- **Cloudflare D1 Export:** `wrangler d1 export <D1_DB_NAME> --remote --output=./d1-backup-$(date +%Y%m%d).sql`
- **Node SQLite Backup:** `node scripts/backup-sqlite.mjs`
- **Restore verification:** Test restored SQLite/D1 dump against `GET /api/health` and verify `schemaVersion === 4` and exact household snapshot revision.

---

## 6. Five-Household Gujarati Pilot Plan
1. **Cohort (Week 1–2):** Invite 5 Gujarati-speaking households (mix of salaried, small business, and 1 practicing CA advisor) onto preview environment with `ALLOW_LIVE_CHARGES=false`.
2. **Onboarding Tasks:** Set household language to ગુજરાતી, enter 1 week of real grocery/utility expenses + 1 store refund, import 1 bank CSV statement, and attach 1 advisor invite to verify instant owner grant revocation.
3. **Success Gate Before Paid Go-Live:** Zero data-loss or rounding reports, average feedback sentiment confirms plain Gujarati labels make sense without technical help, and zero unhandled 5xx responses in `/api/health` / operator logs.

---

## 7. Owner-Only Go-Live Approval Checklist (Do Not Execute Without Explicit Approval)
1. Approve final retail INR & USD subscription prices in `server/edge/billingCore.mjs` and `src/utils/billingCatalog.ts` (currently launch-test `₹1` / `₹2` INR and `$15` / `$79` USD).
2. Confirm live merchant keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `OPERATOR_API_KEY`) in production secrets.
3. Explicitly flip `ALLOW_LIVE_CHARGES=true` and `ALLOW_TEST_BILLING=false` in production environment variables.
4. Approve merging `preview/enterprise-rc` -> `main` and publishing production deployment.

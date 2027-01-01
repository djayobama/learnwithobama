# LET'S LEARN payment backend — staged test integration

## Current safety state
- This branch is development-only. It does not deploy or change Cloudflare settings.
- Paystack live mode is deliberately excluded. Only a test secret beginning with `sk_test_` will be accepted by the planned integration.
- No Firebase rules or Firebase data are changed.
- The browser must never grant itself a paid entitlement.
- Checkout remains unavailable until the Worker routes, D1 database binding and private test secret are configured and tested.

## Planned architecture
1. Firebase ID token authenticates the student to the existing Cloudflare Worker.
2. Worker determines the fixed plan price (Plus: GHS 20 / 2,000 pesewas; Premium: GHS 40 / 4,000 pesewas).
3. Worker creates a pending payment row, then initializes Paystack checkout using a server-held test secret.
4. Browser returns only a payment reference. Worker independently verifies the transaction with Paystack.
5. A valid signed Paystack webhook is independently verified against Paystack before any entitlement is written.
6. D1 stores payment records, idempotency markers and time-limited entitlements.

## D1 migration
Apply `migrations/0001_payment_ledger.sql` only after the owner explicitly authorizes Cloudflare D1 creation/configuration. Bind the database to the Worker as `LL_DB`.

## Private Cloudflare secrets (not repository files)
- `PAYSTACK_SECRET_KEY`: Paystack test secret only (starts with `sk_test_`); never paste it into GitHub or ChatGPT.
- `PAYSTACK_WEBHOOK_SECRET`: Paystack test webhook signing secret (starts with `whsec_`); keep it private. The handler verifies the timestamped `Paystack-Signature` header (300-second tolerance) and retains legacy `X-Paystack-Signature` support until the modern header is confirmed.
- Existing Firebase read-only service-account secret remains unchanged.

## Important outstanding engineering checks
- Exercise initialize, verify and entitlement-status routes against a disposable D1 database before enabling checkout.
- Automated signature tests cover valid timestamped signatures, stale timestamps, modified raw bodies, malformed headers, legacy signatures and rejection of modern-to-legacy downgrade attempts. The GitHub Actions run must pass before merging.
- Confirm Paystack webhook delivery and duplicate-event behavior in the actual Cloudflare Workers runtime.
- The entitlement-status endpoint returns Free when a membership is expired. Each paid API feature must still enforce its own entitlement check server-side before launch; UI hiding alone is not security.
- Renewal logic stacks a new 30-day period after an active period and preserves Premium during an active period. Add operational reconciliation/monitoring before launch.
- Test successful, failed, cancelled, duplicate and mismatched transactions.
- Keep checkout disabled until all checks pass. No live payments.

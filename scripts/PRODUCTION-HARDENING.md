# Production hardening and rollback (26 Dec 2026)

## Done in this batch
- Security headers: HSTS, CSP, X-Frame-Options, nosniff, Referrer-Policy and
  Permissions-Policy already live; added Cross-Origin-Opener-Policy
  (same-origin-allow-popups, keeps PayPal/Cashfree popups working) and
  X-Permitted-Cross-Domain-Policies: none in `_headers`.
- XSS fix: learner display name is HTML-escaped before insertion in
  `assets/auth.js` welcome banner (was raw user_metadata into innerHTML).
- Brochure download: 20s client timeout (AbortController) and explicit
  HTTP 429 handling in `assets/brochure-download.js`.
- Lesson search already debounced (140ms, `assets/site-search.js`).
- Integration probes: `scripts/production_hardening_check.py` (read-only:
  headers, sign-in, verified-email gate code, brochure 401, certificate,
  pricing intact, P95 latency). No payment, no sign-in, no writes.

## Verified already present (audit, no change)
- Payment webhook idempotency: Cashfree and PayPal webhooks record grants
  idempotently (`already_recorded` outcome, unique transaction handling);
  referral credit grant is idempotent on source_use_id (23505 treated as
  already granted).
- API timeouts: AbortController timeouts in cashfree-create-order,
  cashfree-webhook, paypal-create-order, paypal-capture-order, paypal-webhook.
- Structured outcome logs in payment functions (console.log outcome=...).
- Supabase RLS: learner_progress, learner_results, learner_notes and referral
  tables have row level security with own-row policies (auth.uid()).
  Client queries use PostgREST parameterised filters; no raw SQL from client.
- Cookies: auth session is Supabase token in localStorage, no first-party
  cookies set by the site, so no cookie flags to fix. Moving auth to
  httpOnly cookies is a larger change, not done in this batch.
- Optimistic progress/notes: learner-sync writes localStorage first, then
  syncs to Supabase (optimistic by design).

## Not done / blocked
- Server-side rate limiting on brochure/checkout/certificate: no rate-limit
  code exists in Supabase functions; brochure Pages function source is not in
  this repo. Needs Cloudflare rate-limiting rules or a shared limiter table
  plus function redeploy (Supabase deploy access previously expired).
  Client now handles 429 cleanly.
- Page transitions / layout-shift CSS: pf-theme.css tail is guard-locked
  (26 rules); appending transition CSS would break the guard. Needs a
  guard-aware CSS batch with rendered checks in both modes.
- Certificate issuance end-to-end: certifier redeploy blocked earlier;
  probe covers page only.

## Paid media signed-out (staging design only, no production cutover)
Direction: free-only Option A on staging (pth-media-staging). Production
cutover, host deletion or any paid service needs explicit owner approval.
Design: paid MP4/MP3 served only via signed, short-lived URLs issued after
Supabase entitlement check (active purchase or admin); free 8 lessons stay
public; Range requests (206) must keep working for seek; denial returns
403 with no media bytes; transcripts gated the same way. Proof list before
any cutover: signed-out denial, free access, paid access, seek forward/back,
mobile Safari/Chrome, caption sync, rollback to current hosts.

## Rollback plan
1. Site: every deploy is one git commit on main. Roll back with
   `git revert <commit>` and push, or reset a fresh worktree to the last
   good commit and push that tree. Cloudflare Pages redeploys automatically.
   Verify live: home, pricing, free-lessons, one lesson, guard script PASS.
2. Headers/assets only in this batch: reverting this commit restores prior
   `_headers`, `auth.js` and `brochure-download.js` exactly. No data change.
3. Supabase functions: redeploy previous function versions from
   payments-training-hub-v2; never edit deployed code in dashboard.
4. Database: migrations are additive; restore from Supabase backup/PITR
   only with owner approval. Purchase rows are never deleted.
5. Media hosts: keep current audio/video hosts until signed-URL cutover is
   proven on staging and approved; rollback is pointing manifests back.

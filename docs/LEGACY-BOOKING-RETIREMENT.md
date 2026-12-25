# Legacy booking retirement: review and release

## Scope

Base: `security/cloudflare-hardening`. Do not merge this cleanup into `main`
by mistake. Verify the configured Vercel production branch separately from the
branch that supplied the current production deployment. This PR does not change
that setting, merge code, publish production, or downgrade the plan.

Trip content/listings remain in Supabase and on the public website. Existing
HTTPS SquadTrip URLs in each trip's `external_info_url` are used without changing
their paths/query strings. No SquadTrip URL or embed is hard-coded on this branch.
Verify each published trip has its intended SquadTrip URL before rollout. An
unconfigured trip shows a contact option instead of a guessed checkout link.
Other external partner links are retained. The trip-page build excludes affiliate
click-rewriting scripts so the booking handoff is not rewritten.

## Vercel function count

24 original API files - 11 retired APIs - 1 saved by combining two admin status
entry points = **12 expected Vercel Functions**. The original status handlers are
unchanged under `server/`, outside `api/`; their old URLs rewrite to a single
explicit dispatcher. Both keep their existing member/admin authorization checks.
No active API was removed just to reach the target. Confirm the generated preview
resources/count; source-file count is an expectation, not proof of a deployment.

VIP checkout, Host add-on checkout, customer portal, VIP gifts, supplier invitation,
admin record logging, secure member email changes, contact, inquiry, problem
reports and trivia remain. Historical invoices/supplier reports and client
history remain available to authorized admins without new quote/payment actions.
No customer records, memberships, subscriptions, secrets, or webhook registrations
are deleted. Stripe webhook verification and VIP/Host processing are unchanged.

General inquiry submission no longer collects cards, payment authorizations or
booking signatures. Optional authenticated sessions still link the inquiry to a
member; invalid supplied sessions are rejected. Public service-request forms and
contact remain available. Review abuse controls for public submissions.

## Supabase is a separate release boundary

**Merging/deploying this Vercel PR does not deploy Supabase Edge Functions, apply
SQL, stop cron jobs, cancel Stripe charges/sessions, or revoke database access.**
Six legacy-only Edge Function sources now return 410 (with CORS preflight support):
`create-checkout-session`, `create-group-deposit-checkout`, `group-invite`,
`join-group`, `charge-scheduled-payments`, `send-payment-reminders`.
The shared email source retires new legacy quote/payment invitations and uses an
inquiry-only receipt. Historical payment receipts/refund handling are retained.

Before any Supabase production action, an owner must:

1. Reconcile outstanding TRV bookings, Stripe Checkout sessions/payment links,
   scheduled installments, pending refunds and existing customer obligations.
   Source retirement does not cancel any previously created Stripe object.
2. Export and inspect live Edge Functions, database policies/RPC grants, triggers,
   job definitions, and Stripe webhook destinations. The old UI referenced
   `create-group-member-payment-checkout`, whose implementation is **not present
   in this branch**; find and retire it if it exists live. Do not infer that
   deleting the old UI makes a deployed backend inaccessible.
3. At the approved cutover, disable only the legacy cron jobs identified in the
   repository migrations: `trv-daily-automatic-installments` and
   `trv-payment-reminders-daily`. Review for other live legacy jobs, including
   similarly named ones. Leave VIP/Host, marketing and unrelated jobs alone.
4. Deploy the six 410 handlers and the revised shared email function to the
   intended Supabase project. Verify retired handlers no longer create bookings,
   send invitations or charge cards. Validate contact/inquiry email delivery.
5. Audit and retire direct client writes/policies that can still approve quotes
   or create legacy bookings. Do not remove historical data or shared helper
   functions used by supplier, VIP, Host, audit, or webhook reconciliation flows.
   No blanket table/RPC revocation or destructive SQL migration is included here.
6. Keep shared Stripe webhooks alive for membership billing and reconciliation
   of already-created transactions. Do not delete the TRV Stripe account or keys.

Without these separate actions, live Supabase jobs and legacy backend access
remain an explicit retirement risk. This PR must not be presented as having
stopped live automatic charges.

## Security review

See `CLOUDFLARE-SETUP.md` for recommendations and compatibility checks. No live
Cloudflare DNS/proxy/WAF/bot/rate-limit/caching setting is changed. The repository
is not evidence of what the Cloudflare account currently enforces. Obtain a
sanitized zone/rules export for a complete review; never put credentials in it.

The Vercel build now runs the existing `build-nav-safe.js`, which publishes
browser modules into the configured `public/` output. The previous empty build
command did not publish `/js` imports. Global security headers remain; only a
duplicate per-page frame header is removed. Current private-page and API responses
are marked no-store. No CSP or external host restriction is imposed.

## Release gates and unresolved issues

- Review the exact PR diff and preview before merging or deploying production.
- Verify contact/inquiries, Supabase auth, VIP/Host billing, customer portal,
  supplier/admin flows, images, mobile layout and actual SquadTrip URLs. Do not
  submit real bookings or charge customers as a smoke test.
- Stored CMS navigation/content can override repository copy. Old local links
  are remapped at runtime, but review any stored claims about TRV quote approvals
  or payments and any external payment links before launch.
- Pre-existing on this base: `public/host-center.html` contains malformed inline
  JavaScript (duplicate/truncated content). It fails JavaScript syntax checking
  even before this PR. Host checkout API/admin are retained byte-for-byte; the
  unrelated Host Center repair requires a separate authorized change.
- Factual booking/payment wording is updated on Terms/Privacy pages; have the
  owner/legal reviewer confirm it matches outstanding obligations. Existing
  cancellation/refund terms are not replaced.
- Twelve functions satisfy only the numerical cap. Vercel's Hobby license is for
  personal or non-commercial use; a commercial travel website is not made
  Hobby-eligible by processing bookings on another platform. See
  https://vercel.com/legal/terms (section 4).

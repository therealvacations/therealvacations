# Cloudflare / Vercel security review for SquadTrip retirement

This is a deployment review guide, **not an export of live Cloudflare settings**.
Changing this file does not change DNS, WAF, bot protection, caching, or SSL settings.
Export and review the live zone configuration before applying recommendations.

## Keep the protections that remain useful

- Keep TLS validation with **Full (Strict)** if Cloudflare remains the proxy.
- Keep the existing HSTS, `nosniff`, frame-denial, referrer and permissions headers.
  HSTS includes subdomains and preload; confirm HTTPS on every subdomain before
  any future change. Do not casually remove HSTS or submit a new preload request.
- Keep Vercel's system protections and existing effective WAF/bot rules. Do not
  disable security or add a blanket `/api/*` bypass to solve an integration problem.
- Keep admin/member authorization in the application. Firewall rules are not a
  substitute for Supabase authentication and database row-level security.

## Replace unsafe recommendations in the previous guide

1. **No blanket API Managed Challenge.** The previous "auth POST" expression
   actually matched every `/api/` POST: contact, inquiry, supplier invitation,
   VIP/Host checkout, billing portal, and issue reporting. Those are fetch/JSON
   endpoints; an HTML challenge can break them. Inspect the live rules for this
   expression. Replace it with endpoint-specific abuse controls after testing,
   not an unrestricted allow rule. Consider Turnstile with server verification
   or pre-clearance as a separately reviewed implementation.
2. **No broad checkout/payment path challenges.** Retired TRV pages redirect to
   trip listings. The old `contains "/checkout"` expression also matches active
   VIP/Host checkout APIs. Remove obsolete path conditions only after confirming
   they are present and replacing any useful remaining coverage. Do not challenge
   webhook deliveries or JSON endpoints with interstitial HTML.
3. **Rate-limit the actual operation, not the login HTML.** TRV auth uses Supabase
   directly. Limiting GET `/login` does not limit Supabase password attempts.
   Review Supabase auth rate limits separately. For remaining same-origin POST
   forms/APIs, select per-endpoint limits using traffic evidence and test for
   shared-IP false positives; return an API-appropriate rejection, not a challenge
   page. Do not copy arbitrary thresholds from the old guide.
4. **No unreviewed country blocks.** Blanket geographic exclusions can block
   travelers while abroad, suppliers, or shared networks. Retain any justified
   restriction until its purpose and observed matches have been reviewed.
5. **Bot controls require compatibility testing.** Review bot events and test
   normal visitors and integration callbacks before changing Bot Fight Mode or
   other bot rules. User-agent substring blocks alone are not reliable bot
   protection. No bot settings are changed by this PR.
6. **Avoid automatic script transformations on critical flows.** Do not apply
   Rocket Loader or similar script rewriting to auth, forms, membership billing,
   supplier or admin flows without testing. The old blanket Auto Minify instruction
   is removed; there is no requirement to transform this application's scripts.

Cloudflare documents that challenge pages break fetch/XHR requests expecting
non-HTML responses:
https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/

## Committed proxy artifact removed

`public/login.html` contained an injected Cloudflare email-decoding script at
`/cdn-cgi/.../email-decode.min.js`, but no encoded email nodes exist in the source.
The unused script reference is removed; it has no local asset and fails on direct
Vercel previews. This does not disable a live Cloudflare protection.

## Headers and caches

`vercel.json` keeps all global security headers. It removes only a duplicate
`X-Frame-Options` entry and uses the private-page rule for current account, auth,
VIP, Host, supplier and inquiry routes, including `.html` aliases. APIs receive
`Cache-Control: no-store`. Keep cookies, authorization, POSTs, account pages and
API responses out of shared caches. Inspect Cloudflare cache/transform rules for
"cache everything" or overrides of origin `no-store` directives before release.

`X-Frame-Options: DENY` stops other sites framing TRV; it does not block TRV from
embedding SquadTrip. No new Content-Security-Policy is imposed: an incomplete
`frame-src`, `connect-src`, `script-src` or `img-src` allowlist could break
SquadTrip, Stripe, Supabase, fonts, analytics or images. A CSP rollout needs a
separate report-only inventory first. Do not remove these protections to make
embeds work without identifying the actual blocked resource.

## DNS and proxy decisions (separate approval required)

Vercel recommends direct traffic to its CDN, with Cloudflare DNS-only when an
extra proxy is not required:
https://vercel.com/docs/security/reverse-proxy

Do **not** flip an existing domain to DNS-only merely as cleanup. First verify
Vercel's hostname/certificate coverage and origin records, decide which provider
will enforce each useful protection, and test normal access. If proxying remains,
keep the correct origin Host/SNI, respect origin cache controls, and allow Vercel
certificate validation and `/.well-known/vercel/*` without caching/challenge.
Cloudflare proxy addresses and public DNS do not expose the underlying origin
record or the configured SSL mode. No DNS, proxy, SSL or certificate changes are
included here. Do not remove Cloudflare-generated IPv6 records based on one
failed diagnostic alone; recheck connectivity and certificate validation first.

## Release checks

- Home, trip listings/details, images and resource links load signed out and on mobile.
- A known trip's exact HTTPS SquadTrip link opens with its path/query intact;
  any existing embed must load its scripts/frames. This branch has no static
  SquadTrip embed or hard-coded booking URL; booking URLs use each trip's existing
  `external_info_url`. Populate missing URLs; do not invent a generic checkout URL.
- Inquiry and contact forms return the expected response, never a challenge page.
- VIP signup, Host add-on, customer portal and VIP gift details still work.
- Supabase login/session recovery, profile, supplier portal and admin controls work.
- Stripe webhook signature checks remain enabled. Do not delete shared Stripe
  secrets, webhook registrations or subscriptions: VIP/Host still depend on them.
- Retired URLs redirect; no TRV trip-payment action remains in the rendered UI.

All changes to live security controls require the actual configuration and a
separate, reviewed rollout. Source-level changes and a preview do not prove live
Cloudflare compatibility.

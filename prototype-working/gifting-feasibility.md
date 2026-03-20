# Feasibility Assessment: Ghost Gifting Features

## Context
Assessing three content gifting/discounting ideas for Ghost publishers: per-article gifting, gift subscriptions, and first-month discounting up to 100%.

---

## 1. Per-Article Gifting

**Concept:** Publishers (or paid subscribers) generate shareable links that grant temporary access to specific paid posts — similar to NYT gift articles.

### What already exists
- **Content gating** (`ghost/core/core/server/services/members/content-gating.js`): checks `post.visibility` against `member.status` and products via NQL
- **Post visibility model**: `public`, `members`, `paid`, `tiers` — stored in `posts.visibility` column
- **Single-use token infrastructure** (`single-use-token-provider.js`): generates one-time codes with expiry
- **Access cookies**: `ghost-access` / `ghost-access-hmac` with 1-hour TTL, set in `members/middleware.js`
- **Post-gating serializer** (`post-gating.js`): strips content from API responses when access is denied

### What would need to be built
| Component | Complexity | Notes |
|-----------|-----------|-------|
| New DB table (`post_gift_links`) | Low | post_id, token, created_by, expires_at, max_uses, use_count |
| API endpoint to create gift links | Low | Admin/Members API, generates token, returns URL |
| API endpoint / middleware to redeem | Medium | Validate token, grant temporary cookie-based access |
| Content-gating bypass for gift tokens | Medium | Modify `checkPostAccess()` or the middleware layer to check for valid gift token in cookie/query param |
| Publisher UI to generate links | Medium | Button on post editor or post settings panel |
| Usage limits & analytics | Low-Medium | Track redemptions, cap per post or per member |

### Feasibility verdict
**Moderate complexity.** The gating infrastructure and token system exist. The main work is:
1. A new lightweight data model for gift links
2. A redemption path that bypasses normal member-based gating for a specific post
3. UI in the admin to create/manage links

No Stripe integration needed — this is purely an access-control feature. Could be built incrementally (backend first, then UI).

---

## 2. Gift Subscriptions

**Concept:** A person purchases a paid subscription on behalf of someone else (recipient gets an email to claim it).

### What already exists
- **Complimentary (comped) subscriptions**: `member.status = 'comped'`, `members_products.expiry_at` for time-limited access
- **Expiry cleanup job** (`clean-expired-comped.js`): automatically downgrades expired comped members to free
- **Stripe checkout session creation**: `stripe-api.js` → `createCheckoutSession()` with metadata support
- **Portal checkout flow**: `api.checkoutPlan()` sends `priceId`, `offerId`, `identity`, `customerEmail`, `metadata`
- **CSV import**: already supports `complimentary_plan` column for bulk gifting
- **Member creation APIs**: full CRUD for members with product/tier assignment

### What would need to be built
| Component | Complexity | Notes |
|-----------|-----------|-------|
| Gift checkout session type | Medium | New metadata field (`checkoutType: 'gift'`) + recipient email in session |
| Stripe checkout with gift metadata | Medium | Pay now, but subscription linked to recipient, not purchaser |
| Gift claim/redemption flow | High | Email to recipient → claim link → creates member (or upgrades existing) with the paid subscription |
| Handling existing recipients | Medium | What if recipient already has a free/paid account? Needs merge/upgrade logic |
| Portal gift UI | Medium-High | New "Gift this" flow: enter recipient email/name, optional message |
| Gift notification emails | Medium | New email templates for purchaser confirmation + recipient invitation |
| Admin visibility | Low | Show gift origin in member details |

### Key architectural decision
Two approaches for the Stripe side:

**Option A — Stripe pays, Ghost comps recipient:**
- Purchaser pays via normal Stripe checkout
- Ghost creates a comped subscription for recipient with `expiry_at` matching the paid period
- Simpler but decouples payment from recipient's subscription lifecycle (renewals are tricky)

**Option B — Stripe subscription on recipient:**
- Create Stripe customer for recipient, attach purchaser's payment method or use a one-time payment
- More complex but enables auto-renewal if purchaser wants recurring gifts
- Stripe supports this via `subscription_data.transfer_data` or separate customer

### Feasibility verdict
**High complexity.** The comped subscription infrastructure handles the "give someone access" part well, but the full flow — purchase-for-another, email notification, claim/redemption, edge cases (existing members, renewals, refunds) — is a substantial feature. This is a multi-sprint effort.

The simplest MVP: admin-only gifting (admin creates comped member with expiry), which **already works today** via the admin UI or API. The gap is the self-service purchase flow.

---

## 3. Discounting Up to 100% on First Month

**Concept:** Publishers offer up to 100% off the first month to attract new subscribers.

### What already exists
- **Offers system** (`ghost/core/core/server/services/offers/`): full DDD implementation with types, durations, redemption tracking
- **Offer types**: `percent` (0-100%), `fixed` (amount in cents), `trial` (days)
- **Offer durations**: `once` (first period only), `repeating` (N months), `forever`, `trial`
- **Portal offer page** (`apps/portal/src/components/pages/offer-page.js`): displays discounted prices with strikethrough
- **`isFreeMonthsOffer()`** helper already detects 100% off patterns
- **Stripe coupon integration**: offers map directly to Stripe coupons
- **Offer code redirects**: `/{code}` → Portal offer page

### What would need to be built
**Nothing.** This is already fully supported.

To create a "first month free" offer:
- Type: `percent`
- Amount: `100`
- Duration: `once`
- Cadence: `month`
- Redemption type: `signup`

This creates a Stripe coupon for 100% off the first billing period. After the first month, regular billing begins automatically.

### Feasibility verdict
**Already implemented.** Publishers can create this offer today through Ghost Admin → Offers. No development work required.

---

## Summary

| Feature | Feasibility | Effort | Stripe Changes | New UI |
|---------|------------|--------|---------------|--------|
| Per-article gifting | Moderate | Medium | None | Admin post settings |
| Gift subscriptions | High complexity | Large | Checkout flow changes | Portal + Admin |
| 100% first month discount | **Already possible** | None | None | None |

# Feasibility Assessment: Per-Article Gift Links

## Recommendation

**Size: S (Small).** Add a `gift_uuid` column to the `posts` table. A middleware checks for `?gift=TOKEN` on the canonical post URL and injects a synthetic paid member into the request — the existing content gating, theme rendering, and caching all work unmodified. Publishers get a "Copy gift link" and "Reset gift link" button in the editor for published posts. No new routes, no gating bypass, no background jobs. 8 components, ~7-10 files, all Low complexity.

If query param stripping proves problematic (some platforms strip `?gift=`), a dedicated `/g/:gift_uuid/` route is a well-understood fallback — same data model, slightly more implementation work due to content gating bypass.

Six approaches were evaluated. Two are viable for v1, one is a future upgrade path, three were ruled out:

| Approach | Verdict | Why |
|----------|---------|-----|
| **C: Canonical URL + `?gift=`** | **Recommended** | Simplest — no new route, no gating bypass, themes work by default |
| **A: New `/g/` route** | Fallback | Clean URL, but requires content gating bypass at multiple layers |
| **E: Extend member system** | Future (v2+) | Architecturally correct, but M-L effort for a v1 feature |
| B: Token table | Deferred | More infrastructure than needed when one link per post suffices |
| D: Email delivery | Ruled out | No persistent access — wrong paradigm for link sharing |
| F: Standalone reader view | Ruled out | Disconnected experience, separate maintenance surface |

## Context
Assessing how to let Ghost publishers share ungated access to individual published paid posts. The initial exploration started from the draft preview link system (`/p/:uuid/`) as the inspiration, but expanded to consider approaches across Ghost's full content delivery architecture.

### Scope
Two use cases for initial iterations:
1. **Publishers sharing links with non-staff collaborators** — e.g., sharing a published paid post with an external editor, freelancer, or reviewer who doesn't have a Ghost staff account or membership
2. **Publishers sharing links with readers as one-off gifts** — e.g., giving a specific reader ungated access to a paid article

**Out of scope:**
- NYT-style member-to-member gifting (where paid subscribers can gift articles to friends). All link generation is publisher/staff-initiated only.
- Gift links for draft/unpublished posts. Draft sharing is already handled by existing preview links (`/p/:uuid/`). Gift links are exclusively for published posts where the content is behind a membership paywall.

### Access control model (v1)
No time-based expiry. Gift links are persistent until manually invalidated. The safety valve is a **"Reset URL"** button in the editor that regenerates the token, instantly breaking all previously shared links for that post. This mirrors how draft preview links work today (persistent, UUID-based) but adds the ability to rotate the token if a link goes viral in a way that harms the publication.

---

## How Draft Preview Links Work Today

Before assessing the adaptation, here's the current system:

- **Route:** `/p/:uuid/` — unauthenticated, anyone with the UUID can view
- **Controller:** `ghost/core/core/frontend/services/routing/controllers/previews.js`
- **Behavior for published posts:** Redirects 301 to the live URL (i.e., preview links are draft-only)
- **Behavior for sent (email-only) posts:** Redirects to `/email/:uuid/`
- **UI:** "Copy preview link" button in the editor preview modal (`ghost/admin/app/components/editor/modals/preview.js`)
- **Security model:** The UUID *is* the token — no expiry, no usage limits, no revocation

**Key constraint:** Published posts cannot be viewed via `/p/:uuid/` — the controller explicitly redirects them. This is intentional to avoid leaking members-only content through a URL that was only meant for draft review.

**Key observation for use case #1:** Draft preview links (`/p/:uuid/`) already solve the collaborator sharing problem for unpublished posts. The gap is that once a post is published, the preview link stops working (301 redirect) and the live URL is gated behind membership. Gift links fill this gap specifically for published posts — drafts are already covered.

**Key observation for access control:** The preview link model (persistent UUID, no expiry) has been live for years without major abuse problems. Gift links with the same model plus a reset button is a pragmatic starting point — publishers only need the kill switch for the rare case where a link spreads beyond its intended audience.

---

## Option A: Extend the Preview Route Directly

**Concept:** Add a second UUID-style field to posts (e.g., `gift_uuid`) and a parallel route (e.g., `/g/:gift_uuid/`) that works like `/p/:uuid/` but doesn't redirect published posts. Publisher can reset the `gift_uuid` to invalidate shared links.

### What already exists
- The `/p/:uuid/` route, controller, and `PreviewRouter` — the exact pattern to replicate
- The post UUID field and `previewUrl` computed property in the Ember model
- The preview modal "Copy link" button UX
- The `member_status` query param for simulating access levels

### What would need to be built
| Component | Complexity | Notes |
|-----------|-----------|-------|
| `gift_uuid` column on `posts` table | Low | New column, migration, default generated on post creation (like `uuid`) |
| `GiftRouter` + controller (modeled on `PreviewRouter`) | Low | Same pattern as preview route but: (a) only renders published posts (rejects drafts/scheduled), (b) bypasses content gating |
| Content gating bypass | Medium | Mark request as gift access so `post-gating.js` renders full content. Needs to work at both API serializer and theme helper level. |
| "Copy gift link" button in editor | Low | Same UX as existing "Copy preview link" but uses `gift_uuid` |
| "Reset gift link" button in editor | Low | Calls API to regenerate `gift_uuid` → old links instantly 404. Confirmation dialog ("This will break all existing gift links for this post"). |
| Admin API: `POST /posts/:id/reset-gift-link/` | Low | Generates new `gift_uuid`, saves post |

### How it maps to the two use cases
- **Collaborator sharing:** Publisher copies gift link from editor after publishing, sends to collaborator. Link only works for published posts (draft sharing is handled by existing preview links). If the publisher wants to cut access, they reset the link.
- **Reader gifting:** Same flow. Link persists indefinitely — if the reader bookmarks it, it keeps working. Publisher only resets if the link spreads beyond intent.

### Access control assessment
- **Normal case:** Link works forever, no management needed. This is the right default — most gift links will be shared with 1-5 people and never go viral.
- **Abuse case:** Publisher notices unexpected traffic, clicks "Reset gift link" in editor. Old URL immediately returns 404. Publisher can generate and share a new link if needed.
- **No expiry logic needed:** No background jobs, no token validation, no cleanup. The `gift_uuid` is just a column on the post — rotating it is a simple UPDATE.
- **No separate token table needed:** The UUID lives on the post itself, just like the preview UUID. This avoids an entire table, foreign keys, and token lifecycle management.

### Risks
- **One link per post:** Unlike a token table approach, there's only one gift link per post at a time. If a publisher wants to give different links to different people (to track who leaked it), this doesn't support that. Acceptable for v1.
- **No usage tracking:** No way to see how many times the link was accessed. Could be added later via analytics middleware without schema changes.

### Verdict: S (Small)

This is the simplest possible approach that's also production-ready. The `gift_uuid` column mirrors the existing `uuid` column. The route mirrors `PreviewRouter`. The UI mirrors the existing "Copy preview link" button. The reset button is a single API call that overwrites the UUID. No token tables, no expiry logic, no background jobs. The only meaningful new work is the content gating bypass for the gift route.

---

## Option B: Token Table with Reset-by-Regeneration

**Concept:** Use a dedicated `post_gift_links` table to store gift tokens. Each post gets one active token at a time. "Reset" deletes the old token and creates a new one. This is more extensible than a column on `posts` but more infrastructure.

### What already exists
- **Single-use token provider** (`ghost/core/core/server/services/members/single-use-token-provider.js`): token generation and validation patterns
- **Preview controller pattern:** Route + controller for UUID-based post rendering
- **Editor UI:** Link-copying infrastructure in preview modal and post settings

### What would need to be built
| Component | Complexity | Notes |
|-----------|-----------|-------|
| `post_gift_links` table | Low | `id`, `post_id`, `token`, `created_by`, `created_at`. No `expires_at` needed for v1. |
| Admin API: `POST /posts/:id/gift-link/` | Low | Creates token (or returns existing). `DELETE` or `POST .../reset` to rotate. |
| Gift route + controller | Low-Medium | Same as Option A |
| Content gating bypass | Medium | Same as Option A |
| "Copy gift link" + "Reset" buttons | Low | Same as Option A |

### How it differs from Option A
- **Extensibility:** A separate table makes it easy to add multiple links per post, usage tracking (`use_count`), expiry (`expires_at`), labels, and per-link analytics in v2. The column-on-posts approach would need to be migrated to a table later.
- **More moving parts:** Foreign key, new model, new API resource vs. a single column + one endpoint.
- **Reset behavior is the same:** Delete old row, insert new row. Old URL 404s immediately.

### Verdict: S-M (Small to Medium)

Marginally more work than Option A but builds a better foundation for v2 features (multiple links, tracking, expiry). The question is whether that future extensibility is worth the extra table and API resource now, or whether migrating from a column to a table later is acceptable.

---

## Alternative Approaches

Options A and B both followed the same framing: "build a new route that mirrors the preview system." Stepping back from that framing reveals several alternatives that solve the problem differently.

---

## Option C: Query Parameter on the Canonical URL

**Concept:** Instead of a separate `/g/` route, the gift token is a query parameter on the post's normal URL: `example.com/my-paid-post/?gift=TOKEN`. A middleware validates the token and injects a synthetic paid member into `res.locals.member` before the normal entry controller runs. The existing rendering pipeline sees a "paid member" and permits access — no gating bypass needed.

### What already exists
- **Entry controller** (`ghost/core/core/frontend/services/routing/controllers/entry.js`): fetches and renders published posts by slug
- **Member auth middleware** (`ghost/core/core/server/services/auth/members/index.js`): sets `req.member` / `res.locals.member` early in the request lifecycle
- **Content gating** (`content-gating.js`): checks `post.visibility` against `member` — if member looks "paid," access is granted
- **Theme rendering**: theme templates read `@member` and `{{#has}}` from `res.locals.member` — a synthetic member satisfies these checks too
- **`ghost-access` cookie**: already sets tier-based access cookies for CDN caching

### What would need to be built
| Component | Complexity | Notes |
|-----------|-----------|-------|
| `gift_uuid` column on `posts` table | Low | Same as Option A |
| Gift token validation middleware | Low | Runs before entry controller. Checks `?gift=` param → looks up post by `gift_uuid` → if match, injects synthetic paid member into `res.locals.member`. |
| "Copy gift link" button in editor | Low | Generates URL: `{post.url}?gift={gift_uuid}` |
| "Reset gift link" button in editor | Low | Same as Option A — regenerates `gift_uuid` |
| Admin API: reset gift link endpoint | Low | Same as Option A |
| Labs flag | Low | Same as Option A |

### What does NOT need to be built
- **No new router or controller.** The existing entry controller handles everything.
- **No content gating bypass.** The middleware satisfies gating by providing a synthetic member — gating logic is untouched.
- **No theme compatibility concerns.** Themes see a "paid member" via `@member` and `{{#has}}`, so paywall logic in templates works correctly.

### How it maps to the two use cases
- **Collaborator sharing:** Publisher copies gift link (canonical URL + query param), sends to collaborator. The collaborator sees the real post URL — looks professional, works with bookmarks and social sharing.
- **Reader gifting:** Same flow. The reader sees the actual article URL, not a `/g/` path. If they later subscribe, the URL they bookmarked is already the canonical URL.

### Access control assessment
- **Reset:** Same as Option A — regenerate `gift_uuid`, old `?gift=` params instantly fail validation.
- **Caching:** The `?gift=` query param naturally creates a distinct cache key. CDNs typically treat query params as separate cache entries, so a cached gated version won't be served to gift link visitors.
- **Canonical URL preservation:** Search engines and social platforms see the canonical URL (they typically strip unknown query params), so gift links don't create SEO issues.

### Risks
- **Query param stripping:** Some sharing platforms, email clients, or URL shorteners strip query parameters. A gift link shared through these channels would lose the `?gift=` param and show the paywall. This is the main risk.
- **One link per post:** Same limitation as Option A.
- **Synthetic member leakage:** The injected member context exists for the entire request. If the theme renders member-specific UI (e.g., "Welcome back, [name]"), it could show confusing information. The synthetic member should be minimal (no name, no email — just paid status).

### Verdict: S (Small) — potentially simpler than Option A

Fewer moving parts than Option A: no new router, no new controller, no content gating bypass. The middleware is ~20 lines of code. The main risk (query param stripping) is a UX concern, not a technical blocker. The benefit is significant: the reader sees the canonical URL, themes work unmodified, and caching works by default.

---

## Option D: Email Delivery

**Concept:** Instead of sharing a URL, the publisher emails the full article content directly to a recipient. Ghost already renders full article HTML for its email delivery pipeline. A "Send to..." button in the editor sends the article content to an email address the publisher enters.

### What already exists
- **Email renderer** (`ghost/core/core/server/services/email-service/email-renderer.js`): renders complete HTML content for newsletter emails
- **Send test email** (`ghost/core/core/server/api/endpoints/email-previews.js`): `sendTestEmail()` sends a rendered email to a specified address
- **Email templates**: fully styled email rendering for post content

### What would need to be built
| Component | Complexity | Notes |
|-----------|-----------|-------|
| Admin API: `POST /posts/:id/send-gift-email/` | Low-Medium | Accepts recipient email, renders post content, sends via email service |
| Email template for gift articles | Medium | Different from newsletter email — no unsubscribe link, different header/footer, "Shared by [publisher]" framing |
| "Send article" UI in editor | Medium | Modal with email input field, optional personal message, send button |

### How it maps to the two use cases
- **Collaborator sharing:** Publisher enters collaborator's email, article arrives in their inbox. Good for review workflows.
- **Reader gifting:** Publisher sends article to a reader's email. Personal and direct.

### Risks
- **No persistent access.** The reader gets a one-time email — no bookmarking, no re-reading unless they find the email. For the collaborator use case (repeated reference during review), this is a poor fit.
- **Email deliverability.** Ghost's sending reputation is shared across all emails. Gift emails could be flagged as spam if misused.
- **Different mental model.** Publishers think of gift links as URLs, not emails. This doesn't match the interaction pattern they expect from "sharing a link."

### Verdict: S (Small) — but wrong paradigm for the stated use cases

Technically simple, but doesn't serve the use cases well. Collaborators need persistent access (email is one-shot), and the "share a link" mental model is what publishers expect. Email delivery could be a complementary feature later but shouldn't be the primary mechanism.

---

## Option E: Extend the Member System with Per-Post Grants

**Concept:** Add a `members_posts` junction table that grants individual members access to specific posts. The gift link creates a temporary/anonymous member with a per-post grant. `checkPostAccess()` is extended to check both tier-level *and* post-level access.

### What already exists
- **Content gating** (`content-gating.js`): the single function that determines post access — the right place to add per-post checks
- **Member creation**: only requires an email, trivial to create temporary members
- **Comped members with expiry**: `members_products.expiry_at` + cleanup job already handle time-limited access
- **`members_products` / `posts_products`**: existing junction tables that link members to tiers and posts to tiers

### What would need to be built
| Component | Complexity | Notes |
|-----------|-----------|-------|
| `members_posts` table | Low | `member_id`, `post_id`, `created_at`, `created_by` |
| Extend `checkPostAccess()` | Medium | After tier check fails, check `members_posts` for a direct grant. Must not break existing gating logic. |
| Gift link → member creation flow | High | Gift link creates anonymous member (or looks up existing) → adds row to `members_posts` → sets session cookie → redirects to post. Multiple steps, error handling for existing members. |
| Session management for anonymous gift members | High | These members don't sign in normally. Need a session mechanism (magic link? auto-login cookie?) that works without email verification. |
| Admin API + editor UI | Low-Medium | Same as other options |

### Risks
- **Architectural intrusion.** Modifying `checkPostAccess()` affects every content access decision in Ghost. A bug here is a security vulnerability (content leak) or a paywall regression (blocking paying members).
- **Member pollution.** Every gift link click could create a new member record. Publishers' member lists would fill with anonymous gift recipients.
- **Complexity.** The gift link → member creation → session → redirect flow has many failure modes (existing member with same email, session cookie conflicts, email verification expectations).

### Verdict: M-L (Medium to Large) — architecturally correct but over-engineered for v1

This is the "right" long-term solution if Ghost ever wants per-post access control as a first-class concept. But for v1 (one link per post, reset as the only control), it's significantly more complex than necessary. The member creation flow alone introduces more edge cases than the entire Option A or C implementation.

---

## Option F: Standalone Reader View via Content API

**Concept:** Instead of rendering through the theme, serve gift link content in a standalone reader page — similar to how `/email/:uuid/` renders email-only posts. The gift link hits a dedicated endpoint that returns the full post content in a clean, theme-independent reader view.

### What already exists
- **Content API** (`ghost/core/core/server/api/endpoints/posts-public.js`): returns post data, gated at the serializer layer
- **Email post route** (`/email/:uuid/`): already renders posts in a standalone template outside the theme
- **Post HTML rendering**: full rendered HTML available on the post object

### What would need to be built
| Component | Complexity | Notes |
|-----------|-----------|-------|
| Gift route + standalone template | Medium | New route that renders post HTML in a minimal, theme-independent template. Needs to look polished (styling, responsive layout). |
| Gift token validation | Low | Same as other options |
| Admin API + editor UI | Low | Same as other options |

### Risks
- **Inconsistent experience.** The gift link page looks different from the site. Readers who later subscribe see a different design. Publishers may want their brand and theme on gift pages.
- **Feature gaps.** Themes add comments, related posts, author bios, social sharing — a standalone view would need to replicate or omit these.
- **Maintenance.** A standalone template is another surface to maintain independently of the theme.

### Verdict: S-M (Small to Medium) — avoids theme issues but creates new ones

Sidesteps theme compatibility entirely, which is appealing. But the tradeoff is a disconnected reader experience and a maintenance surface. Best suited as a fallback if theme rendering proves too problematic, not as the primary approach.

---

## Recommended Approach

Options A through F span a wide range of tradeoffs. Here's how they compare under the current scope (published posts only, persistent links, reset as sole control, staff-initiated):

| Factor | A: New `/g/` route | B: Token table | C: Canonical URL + `?gift=` | D: Email delivery | E: Member system | F: Standalone view |
|--------|-------------------|----------------|----------------------------|-------------------|-----------------|-------------------|
| Size | **S** | S-M | **S** | S | M-L | S-M |
| New router/controller | Yes | Yes | **No** | No | Yes | Yes |
| Content gating bypass | **Required** (Medium) | Required (Medium) | **Not needed** | Not needed | Modify core gating | Not needed |
| Theme compatibility | Risk | Risk | **Works by default** | N/A | Works by default | N/A (standalone) |
| Caching | Needs distinct key | Needs distinct key | **Query param = distinct key** | N/A | Works by default | Needs distinct key |
| Reader sees canonical URL | No (`/g/` path) | No | **Yes** | N/A (email) | Yes (after redirect) | No |
| Query param stripping risk | None | None | **Yes** | None | None | None |
| Schema change | 1 column | 1 table | 1 column | None | 1 table + modify core | 1 column |
| Reset mechanism | Regenerate UUID | Delete + insert | Regenerate UUID | N/A | Delete member grant | Regenerate UUID |

**Option C (canonical URL + query param) is the strongest choice for v1.** It's the same size as Option A but eliminates the two hardest problems: content gating bypass (Medium complexity in A, not needed in C) and theme compatibility (risk in A, works by default in C). The reader sees the real URL. Caching works automatically.

The main risk — query param stripping by some platforms — is real but manageable. Most direct sharing (email, Slack, DMs) preserves query params. Social platforms vary, but gift links are typically shared privately, not posted publicly.

**Option A (new `/g/` route) is the fallback** if query param stripping proves too problematic in practice. It's still Small and well-understood, just with more moving parts.

---

## What needs to be built (Option C, detailed)

| # | Component | Complexity | Files touched |
|---|-----------|-----------|---------------|
| 1 | DB migration: add `gift_uuid` to `posts` | Low | New migration file, `schema.js` |
| 2 | Post model: default `gift_uuid` generation | Low | `ghost/core/core/server/models/post.js` |
| 3 | Gift token validation middleware | Low | New middleware in `ghost/core/core/frontend/services/routing/` or `ghost/core/core/server/services/auth/`. Checks `?gift=` param → looks up post by `gift_uuid` → injects synthetic paid member into `res.locals.member`. ~20 lines of logic. |
| 4 | Admin API: reset gift link endpoint | Low | New endpoint or extend `posts` API |
| 5 | Ember model: `giftUrl` computed property | Low | `ghost/admin/app/models/post.js` — returns `{post.url}?gift={gift_uuid}` |
| 6 | "Copy gift link" button in editor | Low | Post settings menu or preview modal. Only shown for published posts. |
| 7 | "Reset gift link" button + confirmation | Low | Same location as copy button |
| 8 | Labs flag | Low | Register flag, gate UI behind it |

**Total: 8 components, ~7-10 files, all Low complexity. No Medium items.**

Compared to Option A: one fewer component (no GiftRouter/controller), and the hardest item (content gating bypass) is eliminated entirely.

---

## Summary

| Approach | Size | Content gating | Reader URL | Key tradeoff |
|----------|------|---------------|------------|-------------|
| A: New `/g/` route | **S** | Bypass required (Medium) | `/g/:uuid/` | Separate route avoids param stripping; gating bypass is the hard part |
| B: Token table | S-M | Bypass required (Medium) | `/g/:token/` | More extensible but more infrastructure |
| **C: Canonical URL + `?gift=`** | **S** | **Not needed** | **Canonical URL** | Query param stripping is a risk; everything else is simpler |
| D: Email delivery | S | Not needed | N/A (email) | No persistent access — wrong paradigm for these use cases |
| E: Member system extension | M-L | Modify core | Canonical URL | Architecturally correct but over-engineered for v1 |
| F: Standalone reader view | S-M | Not needed | Standalone page | Avoids theme issues but disconnected experience |

## Four Big Risks

### Value Risk: Low
Both use cases reflect real, observed publisher behavior. Publishers already share draft preview links with collaborators — but once a post is published, the preview link stops working and the live URL is behind a paywall. Publishers regularly ask for a way to share paid content with specific people without giving them a full subscription. The feature fills clear existing demand rather than creating new behavior.

Limiting to published posts only actually sharpens the value proposition: draft sharing is already solved by preview links, and gift links solve the distinct problem of "this is live and paywalled, but I want to let someone read it." The two mechanisms complement each other cleanly.

The one uncertainty: will the "reset link" model feel sufficient, or will publishers expect per-recipient links and usage tracking from day one? Starting with the simpler model and watching feedback is the right way to validate.

### Usability Risk: Low
The interaction model is a direct copy of existing UX that Ghost publishers already use: "Copy preview link" in the editor. Adding "Copy gift link" and "Reset gift link" buttons in the same location means zero new concepts to learn. Showing the buttons only for published posts avoids confusion — publishers won't wonder why a gift link doesn't work for a draft (they just won't see it; the preview link handles that case).

The only UX question is where exactly the buttons live (post settings sidebar vs. preview modal vs. publish-success screen) — but all three locations have precedent and the choice is a design detail, not a risk.

One area to watch: the "Reset" action is destructive (breaks all existing gift links for the post). The confirmation dialog needs to clearly communicate this, especially for publishers who may have shared the link in multiple places.

### Feasibility Risk: Low
With the recommended Option C (canonical URL + query param middleware), the technical approach is straightforward: one new column, one middleware (~20 lines), and editor UI buttons. No new router, no new controller, no content gating bypass.

The middleware approach works *with* the existing gating system rather than around it — by injecting a synthetic paid member, all layers (API serializer, rendering pipeline, theme helpers) see a "paid member" and behave correctly. This eliminates the content gating bypass problem that was the hardest part of the new-route approach (Option A).

Restricting to published posts simplifies things further — no draft lifecycle questions, no email-only post policy decisions, no multi-status branching logic.

The main technical risk is **query param stripping** — some platforms, email clients, or URL shorteners remove query parameters. If this proves problematic in practice, Option A (dedicated `/g/` route) is a clean fallback with the same data model. The fallback path is well-understood, not a dead end.

Secondary feasibility considerations:
- **Caching:** The `?gift=` query param naturally creates a distinct cache key in most CDN configurations. No special handling needed.
- **Synthetic member scope:** The injected member context should be minimal (paid status only, no name/email) to avoid confusing member-specific theme UI.

### Viability Risk: Low-Medium
Gift links intentionally bypass the paywall that drives subscription revenue. For most publishers sharing links with a handful of collaborators or readers, this is fine. But the feature creates a surface area for abuse — a single gift link posted to social media could give unlimited free access to paid content.

The "Reset URL" button mitigates this, but it's reactive (publisher has to notice the abuse and take action). For Ghost's business model — which depends on publishers successfully monetizing content — the risk is that gift links undermine the value proposition of memberships if widely abused.

Mitigations already in scope:
- The feature is staff-only (publishers control generation, not members)
- The reset button provides a kill switch
- Gift links are per-post, not site-wide — abuse is contained to one article at a time

Mitigations to consider for v2:
- Usage analytics (show publishers how many times a gift link was accessed)
- Optional usage caps
- Site-level setting to disable gift links entirely

No legal concerns — publishers are sharing their own content. No ecosystem/platform concerns — the feature is self-contained with no external integrations.

---

## Decisions Log

Decisions made during the course of developing this analysis, with reasoning captured for future reference.

| # | Decision | Options considered | Chosen | Reasoning |
|---|----------|-------------------|--------|-----------|
| 1 | **Who can generate gift links?** | (a) Staff/publishers only (b) Staff + paid members (NYT-style) | Staff only | Keeps v1 simple — no member-facing UI, no per-member quota system, no Portal changes. Member-generated gifting is a much larger feature that can be layered on later. |
| 2 | **Which post statuses support gift links?** | (a) All statuses (draft + published + scheduled + sent) (b) Published only | Published only | Draft sharing is already solved by preview links (`/p/:uuid/`). Limiting to published posts gives gift links a clear, distinct purpose (bypass paywalls on live content), simplifies the implementation, and eliminates edge cases around draft lifecycle and email-only posts. |
| 3 | **Access control model** | (a) Time-based expiry (b) Usage caps (c) Persistent link + manual reset | Persistent + reset | No expiry logic, no background cleanup jobs, no token validation complexity. The reset button is the kill switch for the rare abuse case. This mirrors the proven preview link model (persistent UUID, no expiry) which has been live for years without major issues. Time-based expiry and usage caps are deferred to v2. |
| 4 | **Data model for gift links** | (a) `gift_uuid` column on `posts` table (b) Separate `post_gift_links` token table | Column on posts | With one link per post and no expiry/tracking, a column is the minimal viable approach — no new table, no foreign keys, no token lifecycle. The token table becomes the right choice if v2 needs multiple concurrent links per post or per-link analytics, but that migration is straightforward. |
| 5 | **Delivery mechanism** | (a) New `/g/` route mirroring preview system (b) Query param on canonical URL (c) Email delivery (d) Extend member system with per-post grants (e) Standalone reader view via Content API | Canonical URL + `?gift=` param (b), with `/g/` route (a) as fallback | Explored after recognizing the initial analysis was anchored on the preview route pattern. Option C avoids the content gating bypass problem entirely (the hardest part of Option A) by injecting a synthetic member — the gating system is satisfied, not bypassed. Reader sees the canonical URL. Caching works by default. Email delivery (c) doesn't provide persistent access. Member system extension (d) is over-engineered for v1. Standalone view (e) creates a disconnected experience. The `/g/` route (a) remains a viable fallback if query param stripping proves too problematic. |

### Decisions still open

| # | Decision | Context | When to resolve |
|---|----------|---------|-----------------|
| 1 | **Where does the UI live?** | Post settings sidebar vs. preview modal vs. publish-success screen — all three have precedent | Design phase |
| 2 | **Gift links for public posts?** | Should the button appear for posts with `visibility: 'public'`? These aren't behind a paywall so the feature is unnecessary, but hiding it could confuse publishers who expect it on all posts. | Design phase |
| 3 | **Should `gift_uuid` be generated eagerly or lazily?** | Eager: generated on post creation (like `uuid`), always available. Lazy: generated on first "Copy gift link" click, saves a DB column for posts that never use it. | Implementation phase — eager is simpler, lazy saves storage but adds a write on first copy |
| 4 | **Query param vs. dedicated route?** | Option C (canonical URL + `?gift=`) is recommended, with Option A (`/g/` route) as fallback. The choice may depend on real-world query param stripping behavior. | Prototype phase — test with common sharing channels (email clients, Slack, social DMs) to see if `?gift=` survives |

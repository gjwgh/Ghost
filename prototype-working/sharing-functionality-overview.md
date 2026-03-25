# Ghost Sharing Functionality Overview

A map of all sharing functionality across both the Publisher admin surface and the Reader-facing website.

---

## Publisher Admin Surface

### 1. Post Publication Share Modal
After publishing, a modal offers sharing to **Twitter/X, Threads, Facebook, LinkedIn** plus a **copy link** button. Lives in both:
- Ember: `ghost/admin/app/components/modal-post-success.hbs`
- React (Shade): `apps/shade/src/components/features/post-share-modal/post-share-modal.tsx` (used in post analytics)

### 2. Social Preview & Meta Editing
The editor's preview modal lets publishers customize per-post:
- **Open Graph**: `og:title`, `og:description`, `og:image`
- **Twitter Card**: `twitter:title`, `twitter:description`, `twitter:image`
- **SEO**: `meta_title`, `meta_description`

Located in `ghost/admin/app/components/editor/modals/preview/social.js`

### 3. Gift Links (Prototype — this branch)
Publishers can generate a `?gft={uuid}` link for any non-public published post via right-click context menu. The link grants free access to gated content without a subscription. Supports generate, copy, and reset (rotate token).
- Admin UI: `ghost/admin/app/components/posts-list/modals/manage-gift-link.js`
- API: `POST/PUT /posts/:id/gift-link`

### 4. Recommendations
Publishers manage a list of other publications they recommend (and see who recommends them back).
- Settings UI: `apps/admin-x-settings/src/components/settings/growth/recommendations.tsx`
- API: `ghost/core/core/server/api/endpoints/recommendations.js`

### 5. Onboarding Share Modal
New site owners get a share modal to promote their publication on social media during onboarding.
- `ghost/admin/app/components/dashboard/onboarding/share-modal.js`

---

## Reader-Facing Website

### 1. Open Graph & Twitter Card Meta Tags
Automatically injected in `{{ghost_head}}` for every page/post — enables rich previews when readers share URLs on social platforms.
- Generation: `ghost/core/core/frontend/meta/structured-data.js`
- OG image logic: `ghost/core/core/frontend/meta/og-image.js`
- Twitter image logic: `ghost/core/core/frontend/meta/twitter-image.js`

### 2. JSON-LD Structured Data
Schema.org markup for posts, pages, and authors — consumed by search engines and social platforms.
- `ghost/core/core/frontend/meta/schema.js`

### 3. Gift Link Access (Prototype — this branch)
Readers visiting a `?gft=` URL get a synthetic member injected, bypassing content gating without signup.
- Middleware: `ghost/core/core/frontend/web/middleware/gift-link.js`

### 4. Recommendations (Portal)
Members see recommended publications after signup/in Portal with one-click subscribe and click tracking.
- Portal page: `apps/portal/src/components/pages/recommendations-page.js`
- Theme helper: `ghost/core/core/frontend/helpers/recommendations.js`

### 5. RSS Feed
Standard RSS feed with full content, feature images (`media:content`), and author info — enables syndication and feed reader discovery.
- `ghost/core/core/frontend/services/rss/generate-feed.js`

### 6. Member Attribution & Referral Tracking
Parses `ref=`, `source=`, and UTM parameters from inbound links to track where signups originate. Recommendations add `?ref=` to outbound links.
- `ghost/core/core/frontend/src/utils/url-attribution.js`

### 7. Webmentions
Indie web integration — Ghost exposes a webmention endpoint via `<link rel="webmention">` in the head, enabling cross-site conversation tracking.
- `ghost/core/core/server/services/mentions/`

### 8. Social URL Helpers
Theme helpers for rendering social profile links: `{{social_url}}`, `{{twitter_url}}`, `{{facebook_url}}`.

---

## Notable Gap

Ghost doesn't provide built-in share buttons on the reader-facing site — that's left to themes. The platform provides the meta tags and structured data so that when URLs *are* shared, they render rich previews.

# Feasibility Assessment: Share Modal on Posts Page & Reader-Facing Posts

## Recommendation

Both changes are feasible but have different complexity profiles. The admin share button is **S/M** — straightforward but requires bridging Ember and React. The reader-facing share widget is **M/L** — well-supported by existing infrastructure but requires a new public app.

| Approach | Verdict | Why |
|----------|---------|-----|
| **Admin: Ember share action → React PostShareModal via AdminX bridge** | **Recommended** | Reuses the existing Shade component with minimal new code |
| Admin: Pure Ember share modal (no React) | Fallback | Duplicates the PostShareModal design in Ember, harder to keep in sync |
| **Reader: New public UMD app (like Portal/Comments)** | **Recommended** | Follows proven injection pattern, fully configurable, works across all themes |
| Reader: Handlebars helper + template | Ruled out | Too limited for a modal with social sharing and clipboard functionality |
| Reader: Theme-level implementation | Ruled out | Not built-in, requires every theme to implement separately |

## Context

We're assessing two changes: (1) adding a "Share" button to the `/posts` list page in Ghost Admin so publishers can quickly share any published post, and (2) adding a share modal/button to reader-facing post pages so visitors can share content. Both would ideally reuse or adapt the existing `PostShareModal` component from Shade.

---

## Change 1: Share Button on /posts Admin Page

**Concept:** Add a share action to the posts list so publishers can share any published post directly from the list, without navigating to post analytics first.

### What already exists

- **PostShareModal** in Shade (`apps/shade/src/components/features/post-share-modal/post-share-modal.tsx`) — standalone React component with social sharing (X, Threads, Facebook, LinkedIn) and copy-link functionality. No hard dependencies on analytics context.
- **Posts list context menu** (`ghost/admin/app/components/posts-list/context-menu.js`) — Ember component with action/modal infrastructure. Already has `manageGiftLink` as a pattern for single-post actions on published posts.
- **AdminXComponent pattern** — existing bridge for embedding React apps inside Ember admin (used by admin-x-settings, posts analytics, stats).
- **Post model** (`ghost/admin/app/models/post.js`) — already has all required fields: `url`, `title`, `featureImage`, `customExcerpt`, `authors`, `primaryAuthor`.
- **Post publication success modal** (`ghost/admin/app/components/modal-post-success.hbs`) — Ember modal with social sharing buttons (Twitter, Threads, Facebook, LinkedIn, copy link). Same feature set as PostShareModal but implemented in Ember.

### What would need to be built

| Component | Complexity | Notes |
|-----------|------------|-------|
| Context menu action + visibility getter | Low | Follow `manageGiftLink` pattern — show for published, non-email-only posts |
| Share modal component | Low–Medium | **Two options below** |

**Option A — Reuse React PostShareModal via AdminX bridge:**
- Create a thin Ember wrapper that renders the React PostShareModal via the AdminXComponent pattern
- Pass post data as props from the Ember context menu
- Keeps a single source of truth for the share modal design

**Option B — Ember-native share modal:**
- Adapt `modal-post-success.hbs` into a standalone share modal
- This template already has all the social sharing buttons and copy-link functionality
- Faster to build but creates a second implementation to maintain

### Verdict: S (Small) to M (Medium)

The infrastructure is fully in place on both sides. The context menu system makes adding the action trivial. The main complexity driver is whether to bridge React into this Ember context (M) or duplicate the modal in Ember (S). Given that `modal-post-success` already implements nearly identical functionality in Ember, an Ember-native approach is viable and avoids the bridging overhead. The React bridge is worthwhile if the team wants a single component to maintain long-term.

---

## Change 2: Share Modal on Reader-Facing Posts

**Concept:** Add a share button/widget to reader-facing post pages that opens a modal with social sharing options and copy-link functionality, following the same pattern as Portal and Comments UI.

### What already exists

- **Public app injection pattern** — Portal, Comments UI, and Sodo-Search are all injected as UMD bundles via `ghost_head` helper or custom Handlebars helpers. Well-established pattern with CDN delivery.
- **`ghost_head.js`** (`ghost/core/core/frontend/helpers/ghost_head.js`) — central injection point for all public-facing scripts. Supports conditional loading and `exclude` parameter.
- **`frontend-apps.js`** (`ghost/core/core/frontend/utils/frontend-apps.js`) — utility for registering and retrieving public app configs (URL, version, styles).
- **`defaults.json`** (`ghost/core/core/shared/config/defaults.json`) — config registry for portal, sodoSearch, comments URLs and versions.
- **Comments helper pattern** (`ghost/core/core/frontend/helpers/comments.js`) — template helper that injects a `<script>` tag with data attributes. This is the closest analogue for a post-level share widget.
- **Post data at render time** — full post object available in templates: `id`, `uuid`, `title`, `slug`, `url`, `excerpt`, `feature_image`, `published_at`, etc.
- **Member context** — Portal already handles member detection; a share widget could communicate with Portal or use the same Members API patterns.
- **Open Graph / Twitter Card meta tags** — already generated, so shared links will render rich previews.

### What would need to be built

| Component | Complexity | Notes |
|-----------|------------|-------|
| New React app (`apps/share-widget/` or similar) | Medium | UMD bundle, TailwindCSS v3, self-contained. Design adapted from PostShareModal but rebuilt as a public app (cannot directly reuse Shade component due to different CSS pipeline). |
| Vite build config for UMD output | Low | Copy from `apps/comments-ui/vite.config.mts` |
| `ghost_head` or new helper injection | Low | Follow Portal/Comments pattern — inject `<script>` with data attributes |
| `frontend-apps.js` + `defaults.json` registration | Low | Add app config entry |
| Settings toggle (enable/disable) | Low | New setting or labs flag, checked in `ghost_head` before injection |
| Theme integration (optional helper like `{{share}}`) | Low | Similar to `{{comments}}` helper for explicit placement |
| Social sharing logic | Low | URL-encoded intent links — same as PostShareModal |
| Copy-to-clipboard | Low | Native Clipboard API, same pattern |
| Styling / modal UI | Medium | Must be self-contained (Shadow DOM or scoped CSS) to avoid theme conflicts |
| i18n support | Low | Add namespace to `ghost/i18n`, follow existing pattern |

### Verdict: M (Medium) to L (Large)

The injection infrastructure is excellent — Ghost has a mature, proven pattern for public apps. The complexity comes from: (1) building a new standalone app with its own CSS pipeline (public apps use TW v3, not the admin's v4), (2) designing the UI to work across all themes without style conflicts (likely needs Shadow DOM or heavy scoping), and (3) deciding on the trigger mechanism (floating button? inline element? theme helper placement?). The actual sharing logic is trivial — it's the packaging and cross-theme compatibility that drives complexity.

---

## Summary

| Change | Size | Key Factor |
|--------|------|------------|
| Share button on /posts admin page | **S–M** | Ember-native (S) vs React bridge (M). Infrastructure fully exists. |
| Share modal on reader-facing posts | **M–L** | New public UMD app needed. Proven pattern but new CSS pipeline, cross-theme compatibility, and trigger UX decisions. |

---

## Four Big Risks

### Value Risk: Low
Social sharing of posts is a well-understood, widely-requested feature. Substack, Beehiiv, and Buttondown all offer built-in share buttons. The admin-side share button fills an obvious gap — publishers currently must navigate to post analytics to share. The reader-facing widget addresses a gap that themes currently solve inconsistently.

### Usability Risk: Low (Admin) / Medium (Reader)
The admin share button follows established patterns (context menu action → modal). No discovery issues. The reader-facing widget has moderate usability risk: placement, visibility, and interaction with existing theme layouts need careful design. A floating button risks clashing with theme designs; a helper-based approach requires theme adoption.

### Feasibility Risk: Low
Both changes are well-supported by existing infrastructure. The PostShareModal is already built and proven. Public app injection is a mature pattern with three existing examples. No new backend services, data models, or external integrations are required for basic social sharing.

### Viability Risk: Low
Social sharing is core publishing functionality and aligns with Ghost's mission. No legal, monetization, or ecosystem concerns. The reader-facing widget could increase content distribution, benefiting publishers.

---

## Decisions Log

Decisions made during the course of developing this analysis, with reasoning captured for future reference.

| # | Decision | Options considered | Chosen | Reasoning |
|---|----------|-------------------|--------|-----------|
| 1 | **Admin modal implementation approach** | (a) React PostShareModal via AdminX bridge (b) Ember-native modal adapting modal-post-success | Either viable | Depends on team preference: (a) maintains single component, (b) is faster and avoids bridging overhead. Both are low-effort. |
| 2 | **Reader widget architecture** | (a) New UMD public app (b) Handlebars helper + template (c) Theme-level only | (a) New UMD public app | Handlebars can't support modals or clipboard API. Theme-level means inconsistent adoption. UMD app follows proven Ghost pattern. |
| 3 | **Reader widget CSS isolation** | (a) Shadow DOM (b) Scoped CSS with prefix (c) Inline styles | Not resolved | Comments UI uses Shadow DOM for isolation — likely the right pattern here too. |

### Decisions still open

| # | Decision | Context | When to resolve |
|---|----------|---------|-----------------|
| 1 | **Reader widget trigger mechanism** | Options: floating button (always visible), inline element via `{{share}}` helper (theme-controlled), or both. Floating is more discoverable but can clash with themes. Helper gives themes control but requires adoption. | Design phase |
| 2 | **Admin: Ember-native vs React bridge** | If the posts list is being migrated to React soon, the bridge approach is wasted effort. If Ember will persist, the native approach avoids complexity. | Check migration timeline |
| 3 | **Scope of reader share modal** | Just social sharing + copy link? Or also include gift link generation for paid posts? Gift links would require authenticated API calls, significantly increasing complexity. | Design phase |
| 4 | **Settings/toggle for reader widget** | Should this be a labs flag, a site-level setting, or always-on? Affects injection logic in ghost_head. | Implementation phase |

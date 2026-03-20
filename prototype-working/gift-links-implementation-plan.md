# Gift Links Implementation Plan (Option C: `?gft=` Query Parameter)

## Context

Publishers need to share paid/gated posts with collaborators and readers without requiring a subscription. The gift link appends `?gft={gift_uuid}` to a post's canonical URL. A middleware validates the token and injects a synthetic paid member so existing content gating, theme rendering, and caching all work unmodified. No new routes, no gating bypass.

Scope: published posts only, staff-initiated, persistent until manually reset.

**This is a prototype build — not going to production.** See "Prototype Cuts" below for what was deferred.

---

## Prototype Cuts

The following items from the full plan were dropped for the prototype. They would need to be reinstated before any production release.

| Cut | What it does | Why it's safe to skip | Production requirement |
|-----|-------------|----------------------|----------------------|
| **Labs flag** (was Step 1) | Gates feature behind `giftLink` private experiment toggle | Prototype won't be shipped to users; no need to hide the feature | Must be gated before merge to main |
| **Content API stripping** (was Step 3a) | Removes `gift_uuid` from public Content API responses | No real readers hitting the Content API; token exposure is irrelevant | Security requirement — tokens must not leak publicly |
| **URL path validation in middleware** (was Step 4a, point 5) | Verifies the `?gft=` token matches the post at the current URL | Prevents using one post's token to unlock another; low risk in a prototype with no real traffic | Required to prevent token reuse across posts |
| **Synthetic member analytics guard** (was Step 4c) | Skips `MemberPageViewEvent` for fake members via `_synthetic` flag | No real analytics pipeline; phantom page views don't matter | Prevents polluting member engagement metrics |
| **Automated tests** (was Step 6) | Unit, integration, and E2E test coverage | Prototype is manually verified | Full test suite required before production |

---

## Step 1: Database Schema

### 1a. Schema definition

**`ghost/core/core/server/data/schema/schema.js`** — add to `posts` table (before `@@INDEXES@@`):

```javascript
gift_uuid: {type: 'string', maxlength: 36, nullable: true, validations: {isUUID: true}},
```

### 1b. Migration

**New file: `ghost/core/core/server/data/migrations/versions/6.7/YYYY-MM-DD-HH-mm-ss-add-gift-uuid-to-posts.js`**

```javascript
const {createAddColumnMigration} = require('../../utils');

module.exports = createAddColumnMigration('posts', 'gift_uuid', {
    type: 'string',
    maxlength: 36,
    nullable: true,
    validations: {isUUID: true}
});
```

No backfill needed — `gift_uuid` is generated lazily on first use.

---

## Step 2: Admin API

### 2a. API endpoints

**`ghost/core/core/server/api/endpoints/posts.js`** — add two new actions after `copy` (line 310):

- **`generateGiftLink`**: `POST /posts/:id/gift-link` — if post has no `gift_uuid`, generate one via `crypto.randomUUID()` and save. If it already has one, return existing. Returns updated post.
- **`resetGiftLink`**: `PUT /posts/:id/gift-link` — always generates a new `crypto.randomUUID()`, overwriting any existing value. Returns updated post.

Both use `permissions: { method: 'edit' }` (same as the `copy` action pattern).

### 2b. Routes

**`ghost/core/core/server/web/api/endpoints/admin/routes.js`** — add after line 42 (`/posts/:id/copy`):

```javascript
router.post('/posts/:id/gift-link', mw.authAdminApi, http(api.posts.generateGiftLink));
router.put('/posts/:id/gift-link', mw.authAdminApi, http(api.posts.resetGiftLink));
```

---

## Step 3: Frontend Gift Link Middleware

### 3a. Middleware

**New file: `ghost/core/core/frontend/web/middleware/gift-link.js`**

Logic:
1. Check `req.query.gft` exists. If not, `next()` immediately.
2. Look up post: `models.Post.findOne({gift_uuid: token, status: 'published'}, {withRelated: ['tiers']})`.
3. If no post found, `next()`.
4. Construct synthetic member based on post visibility:
   - `'members'` → `{status: 'free'}`
   - `'paid'` → `{status: 'paid'}`
   - `'tiers'` → `{status: 'paid', products: [{slug: tier.slug}, ...]}`
   - Always include: `uuid: null, email: null, name: null, subscriptions: []`
5. Set `req.member = syntheticMember` and `res.locals.member = syntheticMember`.

### 3b. Register middleware

**`ghost/core/core/frontend/web/site.js`** — insert between `loadMemberSession` (line 109) and `themeMiddleware` (line 113):

```javascript
siteApp.use(require('./middleware/gift-link'));
```

---

## Step 4: Admin UI (Ember)

### Design principles applied

Per Ghost's product design principles:

- **"Don't make me think"**: Singular title "Gift link" (not plural — there's only one). No unnecessary "Manage" framing. URL always visible, even during reset confirmation, so publishers see what they're invalidating.
- **"Details matter"**: Copy button shows inline "Copied!" feedback (not just a toast). URL displayed in monospace, read-only style (not an editable input). Long URLs truncated from the middle preserving domain + `?gft=` visibility. Hover states on all interactive elements. Works in dark mode.
- **Common traps**: No modals on top of modals (opens from context menu). Human-readable error messages on API failure ("Something went wrong creating your gift link. Please try again.").

### 4a. Post model

**`ghost/admin/app/models/post.js`** — add attribute (near line 115):

```javascript
giftUuid: attr('string'),
```

Add computed property (near line 230, alongside `previewUrl`):

```javascript
giftUrl: computed('url', 'giftUuid', function () {
    if (!this.url || !this.giftUuid) { return ''; }
    return `${this.url}?gft=${this.giftUuid}`;
}),
```

### 4b. Gift icon

**`ghost/admin/public/assets/icons/gift.svg`** — replaced existing unused filled-style icon with an outline-stroke icon matching the context menu style:

- 24x24 viewBox, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.5"`, `stroke-linecap="round"`, `stroke-linejoin="round"`
- Gift box with lid, center ribbon, and bow — already committed to the repo

Referenced in the template as `{{svg-jar "gift"}}`.

### 4c. Context menu — action and gating

**`ghost/admin/app/components/posts-list/context-menu.js`**:

- Import `ManageGiftLinkModal`
- Add getter:
  ```javascript
  get canManageGiftLink() {
      return this.selectionList.isSingle
          && this.selectionList.first?.status === 'published'
          && this.selectionList.first?.visibility !== 'public';
  }
  ```
- Add action `manageGiftLink()` that calls `this.menu.openModal(ManageGiftLinkModal, { post: this.selectionList.first })`

### 4d. Context menu — template

**`ghost/admin/app/components/posts-list/context-menu.hbs`** — insert inside the `{{#if this.canUnpublishSelection}}` block, after the "Copy link to post" `<li>` (after line 9):

```handlebars
{{#if this.canManageGiftLink}}
    <li>
        <button class="mr2" type="button" {{on "click" this.manageGiftLink}} data-test-button="manage-gift-link">
            <span>{{svg-jar "gift"}}Manage gift link</span>
        </button>
    </li>
{{/if}}
```

### 4e. Modal component

**New files:**
- `ghost/admin/app/components/posts-list/modals/manage-gift-link.js`
- `ghost/admin/app/components/posts-list/modals/manage-gift-link.hbs`

Three states:

1. **Default**: Title "Gift link". Description: "Share this link to give anyone free access to this post." Gift URL shown in monospace read-only display (truncated if long). **Copy** button and **Reset** button. On `{{did-insert}}`, calls `POST /posts/:id/gift-link` to ensure UUID exists.
2. **Reset confirmation**: URL remains visible. Warning text below: "Once reset, old links will no longer grant free access." **Confirm** and **Cancel** buttons replace Copy/Reset.
3. **After confirm**: Calls `PUT /posts/:id/gift-link`, updates URL display with new token, returns to default state with success toast "Gift link reset".

---

## Step 5: Verification

### Manual testing
1. Create a paid post, publish it
2. Right-click → "Manage gift link" → Copy the URL
3. Open incognito/logged-out browser → paste URL → should see full paid content
4. Reset the link → old URL should show paywall → new URL should work
5. Verify: public posts don't show "Manage gift link" in context menu
6. Verify: draft/scheduled posts don't show "Manage gift link"

---

## File Summary

| File | Action |
|------|--------|
| `ghost/core/core/server/data/schema/schema.js` | Edit: add `gift_uuid` to posts table |
| `ghost/core/core/server/data/migrations/versions/6.7/...add-gift-uuid-to-posts.js` | New: column migration |
| `ghost/core/core/server/api/endpoints/posts.js` | Edit: add `generateGiftLink` and `resetGiftLink` actions |
| `ghost/core/core/server/web/api/endpoints/admin/routes.js` | Edit: add gift-link routes |
| `ghost/core/core/frontend/web/middleware/gift-link.js` | New: gift link validation middleware |
| `ghost/core/core/frontend/web/site.js` | Edit: register middleware |
| `ghost/admin/app/models/post.js` | Edit: add `giftUuid` attr and `giftUrl` computed |
| `ghost/admin/public/assets/icons/gift.svg` | Replaced: outline-stroke gift box icon matching context menu style |
| `ghost/admin/app/components/posts-list/context-menu.js` | Edit: add action, visibility gate, modal trigger |
| `ghost/admin/app/components/posts-list/context-menu.hbs` | Edit: add menu item with `{{svg-jar "gift"}}` |
| `ghost/admin/app/components/posts-list/modals/manage-gift-link.js` | New: modal component |
| `ghost/admin/app/components/posts-list/modals/manage-gift-link.hbs` | New: modal template |

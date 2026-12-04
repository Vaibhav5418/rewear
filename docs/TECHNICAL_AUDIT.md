# ReWear — Phase 0: Full Technical Audit

**Repository:** `Vaibhav5418/rewear`  
**Audit Date:** 2026-12-03  
**Scope:** Complete read-only audit of `Rewear-backend`, `Rewear-frontend`, root documentation, tests, schemas, and deployment configuration. No source files were modified during this audit.

---

## 1. Executive Summary

ReWear has evolved from a basic point-swap prototype into a feature-rich MERN fashion resale marketplace featuring OTP authentication and password recovery, curated listing moderation, multi-filter paginated catalog search, wishlist, shopping bag, atomic item-locking checkout with Wallet + Razorpay + webhook support, seller storefronts with reviews, clothing exchanges, buyer–seller messaging, real-time SSE notifications, sustainability metrics, Swagger OpenAPI docs, and an initial automated test suite (`20` backend unit/mocked integration tests, `3` frontend Jest suites).

**Overall Production Readiness:** **Pre-Production / Hardening Required**.  
While core happy paths and several critical concurrency guards (unique item locking, idempotent webhook event recording, hashed OTPs, `passwordChangedAt` JWT revocation) are already implemented, **key financial, security, data-integrity, and operational gaps prevent safe production launch** without targeted remediation:

- **Critical / High Financial & Concurrency Gaps:**
  - Multi-document order finalization (`Order` → `Item` → `User` seller credits) runs without MongoDB transactions (`ClientSession`), risking partial credit loss on transient failure.
  - Stale 15-minute checkout reservations are only released lazily inside `createCheckoutOrder`, and a late Razorpay `payment.captured` webhook on an expired/cancelled order is silently ignored without initiating a refund or alert.
  - Direct instant wallet purchases (`handleSwapOrRedeem` in `itemController.js`) do not create an `Order` document, bypassing `/orders`, fulfillment tracking, and sustainability buyer counts.
  - Multi-seller orders allow any seller of one line item to transition the entire order's status (`updateOrderStatus`), including backwards transitions (`delivered` → `confirmed`).
- **Critical / High Security & Auth Gaps:**
  - `getOtpSigningSecret()` falls back to a hardcoded string `"rewear-dev-otp-secret"` whenever `NODE_ENV !== "production"` and `JWT_SECRET` is unset.
  - `streamNotifications` passes the raw JWT in a URL query string (`?token=...`) and omits the `passwordChangedAt` revocation check.
  - `updateItem` accepts arbitrary `existingImages` URLs without ownership/origin verification and allows sellers to edit already-approved listings without re-moderation.
  - `getItemById` exposes unapproved/rejected items publicly by ID and increments `viewsCount`.
  - Unset `FRONTEND_URL`/`FRONTEND_URLS` silently opens CORS (`credentials: true`) to all origins.
- **Database, Caching & Testing Gaps:**
  - `deleteCacheByPrefix` in `utils/cache.js` only clears in-memory keys and never invalidates Redis keys when `REDIS_URL` is configured; `sendRedisCommand` opens a new TCP/TLS socket per command.
  - Existing backend tests (`20/20`) and frontend tests (`3/3`) rely heavily on mocked Mongoose methods and mocked Axios; zero real MongoDB / `mongodb-memory-server` integration tests or multi-step UI tests exist.

---

## 2. Current Architecture

### 2.1 Repository Structure
- **Root (`Rewear/`):** `README.md`, `Rewear-backend/`, `Rewear-frontend/`.
- **Backend (`Rewear-backend/`):**
  - **Runtime & Frameworks:** Node.js (tested on v24.18.0), Express `5.1.0`, Mongoose `8.24.12`, JWT (`jsonwebtoken` `9.0.2`), `bcryptjs` `3.0.2`, `multer` `2.0.2`, `cloudinary` `2.11.0`, `nodemailer` `10.6.3`, `cors` `2.8.5`, `dotenv` `17.2.0`.
  - **Entrypoint:** [Rewear-backend/index.js](file:///c:/Users/vaibhav.s/Downloads/Rewear/Rewear-backend/index.js) (exports `app` for tests; connects MongoDB and binds HTTP server with `SIGINT`/`SIGTERM` shutdown only when `require.main === module`).
  - **Layers:** `config/` (`cloudinary.js`), `models/` (11 Mongoose models), `middleware/` (`authMiddleware.js`, `optionalAuthMiddleware.js`, `adminMiddleware.js`, `rateLimitMiddleware.js`, `errorHandler.js`), `services/` (`razorpayService.js`, `notificationService.js`), `utils/` (`mailer.js`, `cache.js`), `controllers/` (10 controllers), `routes/` (10 route modules), `docs/` (`openapi.js`, `swaggerHtml.js`), `scripts/` (`seedItems.js`), `tests/` (5 `node --test` files).
- **Frontend (`Rewear-frontend/`):**
  - **Runtime & Frameworks:** Create React App (`react-scripts` `5.0.1`), React `19.1.0`, React DOM `19.1.0`, React Router DOM `7.6.3`, Axios `1.10.0`, Tailwind CSS `3.4.17`.
  - **Layers:** `src/api/client.js` (Axios instance + token interceptor + `rewear:unauthorized` event), `src/context/` (`AuthContext`, `ToastContext`, `NotificationContext`, `WishlistContext`, `CartContext`), `src/components/` (`Layout`, `Navbar`, `Footer`, `ProductCard`, `ProtectedRoute`, `ItemForm`), `src/pages/` (16 pages, 12 lazy-loaded via `React.lazy` in `App.js`), `src/utils/` (`image.js`, `password.js`, `recentlyViewed.js`).

### 2.2 Request & Data Flow Summary
1. **Authentication:** Bearer JWT stored in `localStorage` (`token`), attached via Axios request interceptor. `authMiddleware` validates signature, `isSuspended`, and `passwordChangedAt`. SSE notifications pass JWT via `?token=...` query parameter to `/api/notifications/stream`.
2. **Media:** `multer` streams `image`/`images` fields directly to `cloudinary.uploader.upload_stream` via custom storage in `routes/itemRoutes.js`.
3. **Commerce:**
   - **Cart Checkout:** `POST /api/orders/checkout` locks items (`available` → `reserved`), optionally deducts wallet, creates Razorpay order if `amountDue > 0`, and finalizes via `POST /api/orders/verify-payment` or `POST /api/orders/webhook` (mounted with `express.raw` before `express.json()`).
   - **Direct Wallet Buy:** `POST /api/items/swap/:id` (`type: "redeem"`) deducts buyer wallet, marks item `redeemed`, credits seller, and emails seller directly without creating an `Order`.

---

## 3. Existing Implemented Features (Verified)

| Domain | Implemented Capabilities | Primary Files |
|---|---|---|
| **Auth & Security** | Registration with hashed 6-digit OTP + 60s cooldown, login with 5-attempt 15m lockout, 3-step forgot-password OTP flow with scoped 10m `resetToken`, `changePassword` API, `passwordChangedAt` session revocation, `isSuspended` enforcement, rate limiting | `authController.js`, `authRoutes.js`, `OtpToken.js`, `User.js`, `authMiddleware.js`, `ForgotPassword.js`, `Login.js`, `Register.js` |
| **Catalog & Discovery** | Multi-image upload (up to 5), server-side search, multi-filter (`category`, `size`, `condition`, `gender`, `minPrice`, `maxPrice`), sorting, pagination, trending, recommendations, related items, recently viewed (`localStorage`), filter metadata caching | `itemController.js`, `itemRoutes.js`, `Item.js`, `Shop.js`, `Home.js`, `ItemDetail.js`, `recentlyViewed.js` |
| **Wishlist & Bag** | Toggle/remove wishlist items synced with `Item.wishlistCount`; shopping bag add/remove/clear with own-item & availability validation | `wishlistController.js`, `cartController.js`, `WishlistContext.js`, `CartContext.js`, `Wishlist.js`, `Cart.js` |
| **Checkout & Orders** | Atomic item reservation, wallet + Razorpay hybrid checkout, HMAC payment & webhook verification, `WebhookEvent` idempotency, buyer purchases & seller sales views, order status updates | `orderController.js`, `razorpayService.js`, `Order.js`, `WebhookEvent.js`, `Checkout.js`, `Orders.js` |
| **Seller Marketplace** | Public seller storefronts (omitting email), profile editing (`name`, `bio`, `location`), listing edit/pause/delete, buyer-to-seller star ratings & reviews | `userController.js`, `reviewController.js`, `SellerProfile.js`, `EditItem.js`, `Dashboard.js`, `ItemForm.js` |
| **Clothing Exchange** | Propose 1-to-1 item swap, incoming/outgoing tabs, accept (atomic dual-item lock + auto-decline competing swaps + cart pull), decline, cancel | `swapController.js`, `SwapRequest.js`, `Exchanges.js`, `ItemDetail.js` |
| **Messaging & Live Alerts** | Thread-based buyer-seller chat, unread counts, persisted notifications + SSE live stream + Navbar notification bell | `messageController.js`, `notificationController.js`, `notificationService.js`, `Messages.js`, `NotificationContext.js` |
| **Sustainability** | CO₂e (`8.2 kg`/garment) and water (`2,700 L`/garment) impact aggregation in user dashboard | `sustainabilityController.js`, `Dashboard.js` |
| **Admin Console** | Overview KPIs (users, pending/approved/rejected/sold, GMV), moderation filter tabs + rejection notes + seller email alerts, user suspension/restoration, orders view | `adminController.js`, `adminRoutes.js`, `AdminPanel.js` |
| **Docs & Ops** | OpenAPI 3.0 spec + Swagger UI (`/api/docs`, `/api/docs.json`), `/api/health`, graceful shutdown, SPA hosting rewrites, `.env.example` templates | `openapi.js`, `swaggerHtml.js`, `index.js`, `vercel.json`, `_redirects`, `README.md` |

---

## 4. Critical Bugs and Security Issues

### 4.1 Hardcoded Fallback Secret for OTP & Password Reset Tokens
- **Severity:** **Critical**
- **File & Function:** `Rewear-backend/controllers/authController.js` → `getOtpSigningSecret()` (lines 38–44)
- **Evidence:** When `process.env.JWT_SECRET` is undefined and `NODE_ENV !== "production"`, `getOtpSigningSecret()` returns `"rewear-dev-otp-secret"`.
- **Why it matters:** If a staging or misconfigured production instance launches without `NODE_ENV=production` and without `JWT_SECRET`, an attacker can forge valid `password_reset` JWTs (`resetToken`) for any user email and reset arbitrary accounts.
- **Recommended Solution:** Fail closed whenever `process.env.JWT_SECRET` is missing outside explicit `NODE_ENV === "test"`, and use a dedicated `OTP_SECRET` (or required `JWT_SECRET`) at boot time.
- **Dependencies & Migration Risks:** None; requires `JWT_SECRET` to be present in `.env` during local development (already standard).
- **Test Cases Needed:** Assert `getOtpSigningSecret()` throws when `JWT_SECRET` is unset under `NODE_ENV=development` and `NODE_ENV=undefined`.

### 4.2 SSE Notification Stream Accepts JWT in Query String & Skips `passwordChangedAt` Check
- **Severity:** **High**
- **File & Function:** `Rewear-backend/controllers/notificationController.js` → `streamNotifications` (lines 33–45); `Rewear-frontend/src/context/NotificationContext.js` (line 47)
- **Evidence:** Client connects to `/api/notifications/stream?token=${encodeURIComponent(token)}`. Server verifies `jwt.verify(token, ...)` and checks `user.isSuspended`, but never checks `user.passwordChangedAt` against `decoded.iat`.
- **Why it matters:** URL query parameters are routinely stored in load balancer/proxy logs, CDN logs, and browser history. Additionally, a compromised JWT remains accepted on the SSE stream even after the victim resets their password.
- **Recommended Solution:** Issue a short-lived (e.g. 30–60s) opaque single-use stream ticket via `POST /api/notifications/stream-ticket` (authenticated by Bearer header and `authMiddleware`) or use `HttpOnly` `SameSite=Lax` auth cookies; also enforce `passwordChangedAt` validation inside `streamNotifications`.
- **Dependencies & Migration Risks:** Requires updating `NotificationContext.js` to exchange or connect with short-lived tickets (or cookies); zero DB schema migration needed if ticket is cached via `utils/cache.js`.
- **Test Cases Needed:** Verify `?token=` with pre-`passwordChangedAt` JWT is rejected with `401`; verify single-use stream ticket cannot be replayed twice.

### 4.3 `updateItem` Permits Arbitrary Image URL Injection & Bypasses Re-Moderation
- **Severity:** **High**
- **File & Function:** `Rewear-backend/controllers/itemController.js` → `updateItem` (lines 558–588)
- **Evidence:** `existingImages` from `req.body` is parsed and merged directly into `item.images` (`[...new Set([...base, ...newUploads])]`) without validating URLs against `item.images` or `res.cloudinary.com`. Furthermore, `item.isApproved` remains `true` regardless of edits to `title`, `description`, `points`, or `images`.
- **Why it matters:** A seller can get an innocuous garment approved, then edit the listing to point `imageUrl` at malicious/tracking third-party URLs or prohibited content while remaining live on the storefront without moderator review.
- **Recommended Solution:** Restrict `keptImages` to the intersection with the item's existing `item.images` array (or trusted Cloudinary account URLs), and reset `isApproved: false, moderationStatus: "pending"` (plus notify admins) whenever non-status content fields (`title`, `description`, `points`, `images`) change on an approved item.
- **Dependencies & Migration Risks:** Product decision needed on whether price-only edits trigger re-moderation; document the re-approval notice in `EditItem.js`.
- **Test Cases Needed:** Test `PUT /api/items/:id` rejecting external `existingImages` URLs not previously on the item; test content edit resetting `isApproved: false` for non-admin sellers.

### 4.4 `getItemById` Exposes Unapproved/Rejected Items Publicly
- **Severity:** **Medium**
- **File & Function:** `Rewear-backend/controllers/itemController.js` → `getItemById` (lines 388–413); `Rewear-backend/routes/itemRoutes.js` (line 148)
- **Evidence:** `router.get("/:id", getItemById)` does not use `optionalAuthMiddleware` and runs `Item.findByIdAndUpdate(id, { $inc: { viewsCount: 1 } })` without checking `item.isApproved`.
- **Why it matters:** Any unauthenticated user who guesses or obtains an ObjectId can view unapproved or rejected items (including `rejectionReason`) and artificially inflate `viewsCount`.
- **Recommended Solution:** Attach `optionalAuthMiddleware` to `GET /api/items/:id`. If `!item.isApproved` or `item.moderationStatus === "rejected"`, return `404` unless `req.user` is the `uploader` or an `admin`. Only increment `viewsCount` when `item.isApproved && item.status === "available"` and viewer is not the uploader.
- **Dependencies & Migration Risks:** Ensure `EditItem.js` sends the Bearer token (already automatic via `src/api/client.js`).
- **Test Cases Needed:** Guest `GET /api/items/:id` on pending/rejected item returns `404`; owner and admin receive `200`.

### 4.5 CORS Allows All Origins When `FRONTEND_URL` / `FRONTEND_URLS` Are Unset
- **Severity:** **High**
- **File & Function:** `Rewear-backend/index.js` → `isOriginAllowed` (lines 32–50)
- **Evidence:** `if (ALLOWED_ORIGINS.length === 0) return true;` combined with `credentials: true` in `corsOptions`. Also `escapeRegex(pattern).replace('\\*', '.*')` only replaces the first `*`.
- **Why it matters:** If environment variables are omitted during deployment, any third-party origin can make credentialed cross-origin requests.
- **Recommended Solution:** Only allow empty `ALLOWED_ORIGINS` when `NODE_ENV !== "production"`; in production fail closed (or require `FRONTEND_URLS`) and use `.replaceAll("\\*", ".*")`.
- **Dependencies & Migration Risks:** Production deployments must set `FRONTEND_URL` or `FRONTEND_URLS`.
- **Test Cases Needed:** Assert `isOriginAllowed("https://evil.example")` returns `false` in `NODE_ENV=production` when `ALLOWED_ORIGINS` is empty.

### 4.6 Unvalidated Multipart MIME Type & Raw `err.message` Exposure
- **Severity:** **Medium**
- **File & Function:** `Rewear-backend/routes/itemRoutes.js` → `upload.fileFilter` (lines 71–87); `Rewear-backend/middleware/errorHandler.js` → `errorHandler` (lines 14–19)
- **Evidence:** `fileFilter` trusts client-supplied `file.mimetype` and checks `file.size` (which is `undefined` prior to streaming). In `errorHandler.js`, `res.status(statusCode).json({ message: err.message || "Internal server error" })` sends internal error messages on 500 responses even in production.
- **Why it matters:** Spoofed `Content-Type: image/png` headers bypass `fileFilter` until Cloudinary rejects or processes them; 500 error strings can leak internal database or third-party details in production.
- **Recommended Solution:** Keep `limits.fileSize` enforcement and validate image signatures/formats via Cloudinary `allowed_formats` + optional magic-byte check; in `errorHandler.js`, return a generic `"Internal server error"` message for `statusCode >= 500` when `NODE_ENV === "production"`.
- **Dependencies & Migration Risks:** Minimal.
- **Test Cases Needed:** Verify `errorHandler` masks `err.message` on `500` when `NODE_ENV=production`.

### 4.7 `authRateLimiter` + `otpRateLimiter` Share Coarse `baseUrl` Keying & In-Memory State
- **Severity:** **Medium**
- **File & Function:** `Rewear-backend/middleware/rateLimitMiddleware.js` → `createRateLimiter` (lines 13–29); `Rewear-backend/routes/authRoutes.js` (lines 15–33)
- **Evidence:** Key is `${ip}:${req.baseUrl || ""}`. Because `register`, `send-otp`, `forgot-password/send-otp`, `forgot-password/verify-otp`, and `forgot-password/reset` all mount under `/api/auth` (`req.baseUrl === "/api/auth"`), they all share the same 10-request bucket in `otpRateLimiter`. Also, limits are stored in a per-process `Map`.
- **Why it matters:** Legitimate users completing registration + forgot-password flows across different endpoints share one tight counter, while multi-instance deployments do not share rate limits across workers.
- **Recommended Solution:** Key limiters by `${ip}:${req.baseUrl}${req.route?.path || req.path}` and support an optional Redis increment store when `REDIS_URL` is configured.
- **Dependencies & Migration Risks:** Requires persistent Redis client pooling (see Section 6).
- **Test Cases Needed:** Verify `/send-otp` exhaustion does not falsely block `/forgot-password/reset` from the same IP when separate buckets are intended, and verify 429 on repeated calls to the same route.

### 4.8 Minor Logic / Privacy Bugs Across Controllers
- **Severity:** **Low / Medium**
- **Evidence:**
  1. `Rewear-backend/controllers/itemController.js` → `sendPurchaseEmailToSeller` (line 833): Includes `(${buyerEmail})` in the email sent to the seller, exposing the buyer's personal email address (whereas `orderController.js` `notifySellersForOrder` omits `buyer.email`).
  2. `Rewear-backend/controllers/messageController.js` → `sendMessage` (lines 97–100): Checks `User.findById(recipientId).select("name")` without checking `recipient.isSuspended`, allowing messages to suspended accounts.
  3. `Rewear-backend/controllers/adminController.js` → `updateUserStatus` (lines 130–137): Suspending a user leaves their active `Item` listings visible on the storefront until manually deleted/rejected.

---

## 5. Financial and Concurrency Risks

### 5.1 Multi-Document Order Finalization & Wallet Transfers Lack MongoDB Transactions
- **Severity:** **Critical**
- **File & Function:** `Rewear-backend/controllers/orderController.js` → `finalizePaidOrder` (lines 103–160), `createCheckoutOrder` (lines 243–345); `Rewear-backend/controllers/itemController.js` → `handleSwapOrRedeem` (lines 754–790)
- **Evidence:** `finalizePaidOrder` executes `Order.findOneAndUpdate`, then `Item.updateMany`, then `User.updateOne` (seller credits) as separate un-transacted queries. Similarly, `createCheckoutOrder` deducts `buyer.points` before `Order.create` and `createRazorpayOrder`.
- **Why it matters:** A network blip or process crash after `Order` becomes `paid` and before seller `User.updateOne` completes results in a permanently paid order where sellers never receive their funds (or items remain `reserved` instead of `sold`).
- **Recommended Solution:** Wrap multi-document financial state transitions (`Order` update, `Item` status transition, buyer/seller `points` adjustments, `Cart` cleanup) in a Mongoose `ClientSession` (`session.withTransaction(...)`) on a MongoDB replica set (Atlas already runs replica sets), keeping external Razorpay HTTP calls outside the DB transaction.
- **Dependencies & Migration Risks:** Local dev MongoDB instances must be single-node replica sets if transactions are enabled unconditionally; add fallback or document `rs.initiate()` in local setup.
- **Test Cases Needed:** Simulate failure during seller credit step inside `finalizePaidOrder` and assert `Order` and `Item` updates roll back atomically.

### 5.2 Late Razorpay Capture Webhook on Expired/Cancelled Order Causes Unrefunded Payment
- **Severity:** **Critical**
- **File & Function:** `Rewear-backend/controllers/orderController.js` → `releaseStaleReservations` (lines 36–64), `handleRazorpayWebhook` (lines 474–483)
- **Evidence:** If a Razorpay order exceeds `RESERVATION_TTL_MS` (15 minutes) and `releaseStaleReservations` marks it `paymentStatus: "failed", orderStatus: "cancelled"` (releasing items back to `available` and refunding `walletApplied`), a subsequent `payment.captured` webhook hits `if (order && order.paymentStatus === "pending")` (line 479), evaluates to `false`, and returns `200 { status: "ok" }` without triggering a Razorpay refund or alerting admins/buyer.
- **Why it matters:** A customer's card/UPI is debited by Razorpay while the items may already be sold to someone else and the order shows `cancelled`.
- **Recommended Solution:** When `payment.captured` / `order.paid` arrives for an order whose `paymentStatus === "failed"` (expired/cancelled), attempt atomic re-reservation if all items are still `available` (and re-apply wallet if needed), OR automatically trigger the Razorpay Refunds API (`POST /v1/payments/{id}/refund`), mark `paymentStatus: "refunded"`, and notify the buyer + admins.
- **Dependencies & Migration Risks:** Requires adding `createRazorpayRefund` to `services/razorpayService.js`.
- **Test Cases Needed:** Integration test sending `payment.captured` webhook for an expired `failed` order and verifying either automatic refund API call + `paymentStatus: "refunded"` or safe atomic recovery.

### 5.3 Stale Reservations Only Released Lazily Inside `createCheckoutOrder`
- **Severity:** **High**
- **File & Function:** `Rewear-backend/controllers/orderController.js` → `releaseStaleReservations` (lines 36–64, called only at line 171)
- **Evidence:** Abandoned Razorpay checkouts (e.g., browser tab closed without `modal.ondismiss`) leave items in `status: "reserved"` invisible to the storefront (`getAllItems` queries `status: "available"`) until another unrelated user happens to call `POST /api/orders/checkout`.
- **Why it matters:** Inventory can remain ghost-locked indefinitely during low traffic, blocking legitimate sales.
- **Recommended Solution:** Run `releaseStaleReservations()` on a lightweight background interval (e.g., every 60 seconds when server is running, with `.unref()` and an in-flight mutex/leader guard) and/or trigger on `getCart` for items in the user's bag.
- **Dependencies & Migration Risks:** In multi-instance deployments, use an atomic `Order.findOneAndUpdate({ paymentStatus: "pending", reservationExpiresAt: { $lte: now } }, ...)` loop (already atomic per order!) so multiple workers do not double-refund `walletApplied`.
- **Test Cases Needed:** Verify two concurrent `releaseStaleReservations()` calls only refund `walletApplied` once per expired order.

### 5.4 Direct Wallet Purchase (`handleSwapOrRedeem`) Bypasses `Order` Ledger
- **Severity:** **High**
- **File & Function:** `Rewear-backend/controllers/itemController.js` → `handleSwapOrRedeem` (lines 717–817); `Rewear-frontend/src/pages/ItemDetail.js` (lines 30–50)
- **Evidence:** Clicking `Wallet Buy` on `ItemDetail.js` posts to `/api/items/swap/:id` (`type: "redeem"`), which sets `item.status = "redeemed"`, transfers `points`, and returns JSON—creating **zero `Order` record**, capturing no shipping address, and omitting the transaction from `/orders`, `/admin/orders`, and `sustainabilityController.js` (`itemsPurchased`).
- **Why it matters:** Creates two divergent purchase ledgers (`status: "sold"` with `Order` vs `status: "redeemed"` without `Order`), breaks buyer order history and seller shipping workflows, and misreports GMV and CO₂e metrics.
- **Recommended Solution:** Route instant wallet purchases through a unified order-creation flow (or have `ItemDetail.js` send the user to `/checkout` / collect shipping address and call `/api/orders/checkout` with `useWallet: true`), while keeping `/api/items/swap/:id` only as a backward-compatible wrapper if needed.
- **Dependencies & Migration Risks:** Existing `status: "redeemed"` items in MongoDB should remain recognized in `Dashboard.js`, `adminController.js`, and `sustainabilityController.js` (already handled).
- **Test Cases Needed:** Assert wallet purchases create a `paid` `Order` with shipping address, mark item `sold`, credit seller, and appear in `/api/orders/my` and `/api/orders/sales`.

### 5.5 Multi-Seller Fulfillment Authorization & Status Transition Flaws
- **Severity:** **High**
- **File & Function:** `Rewear-backend/controllers/orderController.js` → `updateOrderStatus` (lines 538–585)
- **Evidence:** `order.orderStatus` is a single order-level string, `allowedStatuses` allows transitioning from `delivered` back to `confirmed`, and `const isSeller = order.items.some(...)` permits Seller A of one line item to mark Seller B's items in the same cart order as `shipped` or `delivered`.
- **Why it matters:** Inaccurate fulfillment state for multi-seller bags and irreversible audit history corruption if `delivered` orders are reverted.
- **Recommended Solution:** Track `itemStatus` (`confirmed | shipped | delivered`) per `orderItemSchema` line item (authorizing each seller only for their own line items), enforce strict forward state transitions (`confirmed` → `shipped` → `delivered`), and derive overall `orderStatus` cleanly.
- **Dependencies & Migration Risks:** Backfill default `itemStatus: "confirmed"` on existing `Order` lines in frontend/backend reads.
- **Test Cases Needed:** Verify Seller A cannot mark Seller B's item shipped; verify `delivered` → `confirmed` returns `400`.

### 5.6 No Post-Payment Refund or Buyer Cancellation Flow
- **Severity:** **Medium**
- **File & Function:** `Rewear-backend/models/Order.js` (line 60); `Rewear-backend/controllers/orderController.js`
- **Evidence:** `paymentStatus` enum includes `"refunded"`, and `orderStatus` includes `"cancelled"`, but no endpoint implements refunds for `paid` orders (either Razorpay API refund or wallet reversal + item restock).
- **Why it matters:** Admin/customer support has no programmatic path to refund a damaged/unshipped order or handle Razorpay `refund.processed` webhooks.
- **Recommended Solution:** Implement `POST /api/orders/:id/refund` (admin-only) calling Razorpay Refunds API when `razorpayPaymentId` exists, refunding `walletApplied`, reversing/reconciling seller wallet if unshipped, and handling `refund.processed` webhook events.
- **Dependencies & Migration Risks:** Requires policy decision on seller wallet clawback vs escrow hold until `delivered`.
- **Test Cases Needed:** Mock Razorpay refund API and verify `paymentStatus: "refunded"`, wallet credit restoration, and idempotency.

### 5.7 Clothing Exchange (`SwapRequest`) Concurrency & Edge Cases
- **Severity:** **Medium**
- **File & Function:** `Rewear-backend/controllers/swapController.js` → `createSwapRequest` (lines 46–56), `respondToSwap` (lines 153–209); `Rewear-backend/models/SwapRequest.js`
- **Evidence:**
  1. `SwapRequest` has no unique partial index on `{ requester, requestedItem, offeredItem }` (`status: "pending"`), so concurrent `POST /api/swaps` calls can create duplicate pending proposals.
  2. `createSwapRequest` does not check for reverse pending swaps (`offeredItem` ↔ `requestedItem` already proposed in reverse) or whether `requestedItem.uploader` is `isSuspended`.
  3. `respondToSwap` does not update `Item` swaps inside a transaction (uses sequential locks with compensating rollback) and does not check if `requester` was suspended after proposing.
- **Why it matters:** Race conditions on `POST /api/swaps` can spam notifications/proposals; suspended accounts could complete swaps.
- **Recommended Solution:** Add a partial unique index `{ requester: 1, requestedItem: 1, offeredItem: 1 }` (`partialFilterExpression: { status: "pending" }`), verify neither party is suspended on `create` and `accept`, and wrap `accept` in a MongoDB session transaction where supported.
- **Dependencies & Migration Risks:** Existing duplicate pending documents in DB (if any) must be deduplicated before creating the unique partial index.
- **Test Cases Needed:** Verify duplicate pending swap returns `409` under unique constraint; verify suspended requester's swap cannot be accepted (`403`/`400`).

---

## 6. Database and Performance Concerns

### 6.1 `utils/cache.js` Does Not Invalidate Redis & Opens Socket Per Command
- **Severity:** **High**
- **File & Function:** `Rewear-backend/utils/cache.js` → `sendRedisCommand` (lines 22–89), `deleteCacheByPrefix` (lines 127–133)
- **Evidence:** `deleteCacheByPrefix` only iterates `memoryStore.keys()` and never issues `DEL`/`SCAN` to Redis. `sendRedisCommand` calls `net.createConnection` / `tls.connect` on every single `GET` and `SET`.
- **Why it matters:** When `REDIS_URL` is configured in production, `getTrendingItems` and `getFilterMetadata` return stale cached items (including already-sold items!) for up to 120 seconds after mutations, and every cache read incurs a full TCP/TLS + `AUTH` handshake.
- **Recommended Solution:** Either adopt the official `ioredis`/`redis` client with a persistent connection pool and explicit cache keys (`catalog:filters`, `catalog:trending:4`, `catalog:trending:8` deleted via `DEL`) or track active cache keys in a Redis `SET` for `O(k)` invalidation.
- **Dependencies & Migration Risks:** Adding `redis` or `ioredis` package requires `npm install` when online.
- **Test Cases Needed:** Verify `deleteCacheByPrefix("catalog:")` invalidates mocked Redis keys as well as `memoryStore`.

### 6.2 Unbounded Regex Catalog Queries & `Item.distinct` Full Scans
- **Severity:** **Medium**
- **File & Function:** `Rewear-backend/controllers/itemController.js` → `buildCatalogQuery` (lines 56–87), `getFilterMetadata` (lines 352–366)
- **Evidence:** `buildCatalogQuery` uses unanchored case-insensitive `RegExp` across 6 fields (`$or: [{ title: regex }, { description: regex }, ...]`) and `new RegExp('^...$', 'i')` on `category`, `size`, `condition`, and `gender`. Unanchored `/term/i` regexes cannot use B-tree indexes, even though `Item.js` defines a text index (`{ title: "text", ... }`).
- **Why it matters:** At scale (tens of thousands of listings), `$or` regex scans cause full collection scans and high CPU usage on MongoDB.
- **Recommended Solution:** Normalize `category`, `condition`, and `gender` values (or store lowercase normalized fields) for exact indexed equality queries, and use MongoDB `$text` search (or Atlas Search) for keyword search when `search.length >= 2`.
- **Dependencies & Migration Risks:** `$text` cannot mix arbitrarily with custom regex sorting without score projection; test pagination counts carefully.
- **Test Cases Needed:** Explain-plan check (`explain("executionStats")`) verifying `IXSCAN` on category/price filter queries.

### 6.3 Unbounded Queries in Messaging, Admin Users/Orders, and User Lists
- **Severity:** **Medium**
- **File & Function:**
  - `Rewear-backend/controllers/messageController.js` → `getThreads` (lines 16–46)
  - `Rewear-backend/controllers/adminController.js` → `getAdminUsers` (lines 96–106), `getAdminOrders` (lines 144–156)
  - `Rewear-backend/controllers/itemController.js` → `getUserItems` (line 464)
  - `Rewear-backend/controllers/orderController.js` → `getMyOrders` (line 513), `getMySales` (line 525)
- **Evidence:** `getThreads` loads every `Message` document for the user and runs `messages.filter(...)` inside a `for (const msg of messages)` loop (`O(N²)` in JS). `getAdminUsers` has no pagination; `getAdminOrders` caps at `.limit(100)` with no `page` parameter.
- **Why it matters:** Memory spikes and slow endpoints as users accumulate messages, listings, and orders.
- **Recommended Solution:** Replace `getThreads` JS loop with a MongoDB aggregation pipeline (`$match` → `$sort` → `$group` by `threadKey` with conditional `$sum` for unread count + `$skip`/`$limit`), and add `page`/`limit` pagination to `getAdminUsers`, `getAdminOrders`, `getUserItems`, `getMyOrders`, and `getMySales`.
- **Dependencies & Migration Risks:** Requires updating `AdminPanel.js`, `Dashboard.js`, and `Orders.js` if response envelope changes (keep backward compatibility or add `?page=` support like `getAllItems`).
- **Test Cases Needed:** Verify `getThreads` aggregation returns correct unread count and pagination with 50+ messages.

### 6.4 Non-Atomic Wishlist Toggle & Potential `wishlistCount` Drift
- **Severity:** **Low**
- **File & Function:** `Rewear-backend/controllers/wishlistController.js` → `toggleWishlistItem` (lines 37–68)
- **Evidence:** Uses `findOne` → JS `.some` / `.filter` → `wishlist.save()` followed by separate `Item.updateOne({ $inc: { wishlistCount } })`.
- **Why it matters:** Rapid double-taps on the heart icon can race and drift `Item.wishlistCount` out of sync with actual `Wishlist` references.
- **Recommended Solution:** Use atomic `Wishlist.findOneAndUpdate` with `$addToSet` / `$pull` (checking `modifiedCount` or prior membership via `findOneAndUpdate` result) before adjusting `wishlistCount`.
- **Dependencies & Migration Risks:** None.
- **Test Cases Needed:** Concurrent toggle requests leave `Wishlist.items` deduplicated and `wishlistCount` accurate.

### 6.5 Missing MongoDB Indexes on Secondary Collections & Schema Redundancy
- **Severity:** **Low**
- **Evidence:**
  - `Item.js`: Keeps both `imageUrl` and `images: [String]`, and `points` represents INR price (`Rs.`) rather than a distinct `price` field. (Retained for API compatibility; clearly document or alias in future schema v2.)
  - `Order.js`: `items.item` has no index (useful for checking whether an item appears in historical orders before hard deletion).
  - `Wishlist.js`: `items` array has no multikey index (`wishlistSchema.index({ items: 1 })`) for fast cleanup on item deletion (`Wishlist.updateMany({}, { $pull: { items: item._id } })` in `itemController.js` line 621).

---

## 7. Frontend UX and Accessibility Findings

### 7.1 Missing `<label htmlFor>` / `id` Associations in Checkout & Dashboard Profile Forms
- **Severity:** **Medium**
- **File & Function:** `Rewear-frontend/src/pages/Checkout.js` (lines 178–267); `Rewear-frontend/src/pages/Dashboard.js` (lines 207–244)
- **Evidence:** Form `<label>` elements in `Checkout.js` (Full Name, Phone, Address Line 1/2, City, State, PIN Code) and `Dashboard.js` (Display Name, City/Location, Seller Bio) lack `htmlFor` attributes paired with input `id` attributes.
- **Why it matters:** Screen readers cannot programmatically announce field labels for shipping or profile inputs, and clicking the label does not focus the input.
- **Recommended Solution:** Pair every `<label htmlFor="...">` with matching `id="..."` on all inputs/textareas.
- **Dependencies & Migration Risks:** Zero breaking changes; enables `getByLabelText(...)` RTL accessibility tests.
- **Test Cases Needed:** RTL test querying every Checkout field via `screen.getByLabelText(...)`.

### 7.2 Dropdown Menus Close Only on `onMouseLeave` Without Keyboard / Outside-Click Support
- **Severity:** **Medium**
- **File & Function:** `Rewear-frontend/src/components/Navbar.js` (lines 175–270)
- **Evidence:** Notification popover and profile menu rely on `onMouseLeave` to close and lack `Escape` key handling, outside-click dismissal, `aria-haspopup="true"`, and `aria-controls`. Additionally, the mobile navigation drawer (lines 285–338) omits links to `/wishlist`, `/orders`, `/messages`, `/exchanges`, and `/dashboard`.
- **Why it matters:** Keyboard-only and touch/mobile users cannot easily dismiss dropdowns or navigate directly to Orders, Messages, Exchanges, or Wishlist from the mobile drawer.
- **Recommended Solution:** Add a reusable outside-click + `Escape` hook for both popovers, add `aria-haspopup`/`aria-expanded`, and include authenticated account links (`Dashboard`, `Orders`, `Messages`, `Exchanges`, `Wishlist`) inside the mobile drawer.
- **Dependencies & Migration Risks:** None.
- **Test Cases Needed:** Verify pressing `Escape` closes open menus; verify mobile menu renders account routes when authenticated.

### 7.3 Destructive Listing Deletion Triggers Immediately Without Confirmation
- **Severity:** **Medium**
- **File & Function:** `Rewear-frontend/src/pages/Dashboard.js` → `handleDeleteItem` (lines 83–93, 444–451)
- **Evidence:** Clicking `"Delete"` on a wardrobe card immediately calls `DELETE /items/${item._id}` without a confirmation dialog.
- **Why it matters:** An accidental tap on mobile permanently deletes a listing and its Cloudinary metadata.
- **Recommended Solution:** Add an accessible confirmation modal (or inline two-step `"Confirm Delete?"` toggle) before invoking `DELETE /items/:id`.
- **Dependencies & Migration Risks:** None.
- **Test Cases Needed:** Verify clicking Delete prompts confirmation and only calls `api.delete` after confirmation.

### 7.4 `EditItem.js` Does Not Guard Non-Owner Access Client-Side & `Messages.js` Lacks Live Thread Refresh
- **Severity:** **Low**
- **File & Function:** `Rewear-frontend/src/pages/EditItem.js` (lines 15–34); `Rewear-frontend/src/pages/Messages.js` (lines 47–65, 81–103)
- **Evidence:** `EditItem.js` renders the edit form even if `item.uploader._id !== user._id` until save fails with `403`. In `Messages.js`, `GET /messages/thread/...` silently ignores errors (`.catch(() => {})`), `loadThreads()` does not refresh open thread messages when a new SSE `message` notification arrives, and starting a new compose thread triggers a redundant `useEffect` fetch after `setActiveThreadKey(newKey)`.
- **Why it matters:** Suboptimal UX when deep-linking or chatting live between two open browser sessions.
- **Recommended Solution:** Check ownership in `EditItem.js` on load and redirect non-owners; surface thread fetch errors via `toast.error` and refresh active thread messages when a `type === "message"` notification arrives in `NotificationContext`.
- **Dependencies & Migration Risks:** None.
- **Test Cases Needed:** Verify `EditItem` redirects non-owner; verify `Messages` updates when a message notification arrives.

### 7.5 Unverified Risk — External Placeholder / Unsplash Image Availability
- **Severity:** **Low (Unverified Runtime Risk)**
- **File & Function:** `Rewear-frontend/src/pages/Home.js` (line 20); `Rewear-backend/scripts/seedItems.js`
- **Evidence:** Storefront hero and seeded items reference external `images.unsplash.com` URLs; `Home.js` hero `<img>` has no `onError` fallback (unlike `ProductCard.js`).
- **Why it matters:** If an external CDN URL is rate-limited or blocked in restricted networks, the hero image breaks cleanly only if an `onError` fallback is present.
- **Recommended Solution:** Add `onError` fallback to `Home.js` hero `<img>` and optionally host hero/seed assets on the project's own Cloudinary account.

---

## 8. Missing Automated Tests

Current test inventory (verified via execution in prior session; unchanged):
- **Backend (`Rewear-backend/tests/`, 20 tests):** All tests mock Mongoose models (`Item.find`, `User.findOne`, `Order.find`, `SwapRequest.findById`) and dispatch synthetically into `app(req, res)`.
- **Frontend (`Rewear-frontend/src/`, 3 test suites / 3 tests):** `App.test.js`, `ProductCard.test.js`, `ForgotPassword.test.js` (all mock `api/client`).

### Critical Missing Test Coverage
1. **Real Database Integration Tests (`mongodb-memory-server`):** Zero tests run actual Mongoose queries, schema validations, unique indexes (`OtpToken`, `Wishlist`, `Review`, `WebhookEvent`), TTL expiration, or text/compound index filters against a real MongoDB engine.
2. **Real HTTP End-to-End API Tests (`supertest`):** `multer` multipart file upload (`POST /api/items`, `PUT /api/items/:id`), `express.raw` webhook body parsing (`POST /api/orders/webhook` with real HTTP request headers), and SSE stream headers/heartbeats (`GET /api/notifications/stream`) are untested over actual HTTP requests.
3. **Critical Business Flow Coverage Gaps:**
   - **Cart & Checkout:** `cartController.js` (`addToCart` own-item/unavailable/duplicate), full-wallet `createCheckoutOrder` (`amountDue === 0`), hybrid wallet+Razorpay rollback when `createRazorpayOrder` fails, `verifyRazorpayPayment` signature mismatch & buyer authorization, `cancelPendingOrder`, and `releaseStaleReservations` concurrent idempotency.
   - **Seller & Admin:** `reviewController.js` rating aggregation, `adminController.js` overview GMV aggregation & moderation status transitions, `userController.js` profile update validation.
   - **Messaging & Exchanges:** `messageController.js` thread unread counts and participant access control (`getThreadMessages` ensuring 3rd-party users cannot read another pair's `threadKey`).
4. **Frontend User-Interaction Tests:** No interactive tests for `Shop` filter/pagination URL syncing, `Cart` → `Checkout` form submission, `ForgotPassword` multi-step transitions (Step 1 → Step 2 → Step 3), `Login` / `Register` submission flows, `ProtectedRoute` redirects, or `AdminPanel` moderation decisions.

---

## 9. Deployment and Operational Risks

### 9.1 Local `.env` Hygiene & Environment Validation at Startup
- **Severity:** **High**
- **File & Function:** `Rewear-backend/index.js`; `Rewear-backend/.env` (untracked in `.gitignore`, verified)
- **Evidence:** `Rewear-backend/index.js` starts even if `JWT_SECRET`, `MONGO_URI`, `CLOUDINARY_*`, or `EMAIL_*` are missing, failing only later at request time (`authController.js`, `cloudinary.js`, `mailer.js`). Also `config/cloudinary.js` and `utils/mailer.js` redundantly call `dotenv.config()`, producing multiple dotenv log lines on startup.
- **Why it matters:** Silent partial misconfigurations reach production traffic; additionally, because local `.env` files previously held active development credentials on the workstation, **all production secrets (`MONGO_URI`, `JWT_SECRET`, `CLOUDINARY_API_SECRET`, `EMAIL_PASS`, `RAZORPAY_*`) must be rotated before production deployment**.
- **Recommended Solution:** Add a `config/env.js` boot validator (fail fast in production if `MONGO_URI` or `JWT_SECRET` is missing, warn clearly for optional `RAZORPAY_*` / `REDIS_URL`), and remove redundant `dotenv.config()` calls from `cloudinary.js` and `mailer.js`.

### 9.2 Unused & Legacy Artifacts
- **Severity:** **Low**
- **Evidence:**
  - `Rewear-backend/package.json` (line 23) still lists unused `"multer-storage-cloudinary": "^2.2.1"` (incompatible with `cloudinary@^2.11.0` and `multer@^2.0.2`).
  - `Rewear-backend/index.js` (line 89) still mounts `app.use("/uploads", express.static("uploads"))` even though uploads stream to Cloudinary.
  - `Rewear-frontend/package.json` had `nodemailer`/`dotenv` removed in Phase 9, while `package-lock.json` remains unregenerated until `npm install` runs online.
  - `Rewear-backend/docs/swaggerHtml.js` loads Swagger UI assets from `unpkg.com` (external CDN dependency; if an air-gapped network or strict CSP blocks `unpkg.com`, `/api/docs` UI won't render).

### 9.3 Observability, Logging & Background Jobs
- **Severity:** **Medium**
- **Evidence:** Logging uses unstructured `console.log`/`console.error` with no request IDs (`X-Request-Id`), HTTP access logging, or error tracking (e.g. Sentry). SSE clients (`clientsByUser` in `notificationService.js`) and `createRateLimiter` buckets are single-instance in-memory maps.
- **Recommended Solution:** Add structured request logging (`pino` or `morgan` + correlation ID), monitor `/api/health` (`dbState === 1`), and note that horizontal scaling (`>1` backend instance) requires Redis Pub/Sub for SSE notifications and Redis-backed rate limiting.

---

## 10. Prioritized Implementation Roadmap & Acceptance Criteria

> **Classification Key:** All items below address **Verified Issues** unless marked **[Unverified Risk]** or **[Optional Enhancement]**.

### Milestone 1 — Security & Auth Hardening (Priority: P0)
**Scope:**
1. Remove hardcoded `"rewear-dev-otp-secret"` fallback in `authController.js` (`getOtpSigningSecret`).
2. Enforce `passwordChangedAt` and eliminate query-string `?token=` on `/api/notifications/stream` (via short-lived single-use stream ticket or cookie).
3. Enforce ownership/Cloudinary validation on `existingImages` and re-moderation on content edits in `updateItem`.
4. Gate unapproved/rejected items in `getItemById` using `optionalAuthMiddleware`.
5. Fail closed on unset `FRONTEND_URL`/`FRONTEND_URLS` in `NODE_ENV=production`, fix wildcard `.replaceAll`, and mask `500` error details in `errorHandler.js` in production.
6. Split `rateLimitMiddleware` keys by route path (`${ip}:${req.baseUrl}${req.route?.path || req.path}`).

**Acceptance Criteria:**
- Unset `JWT_SECRET` throws on OTP/token operations; old JWTs fail on SSE stream.
- External URL injection in `PUT /api/items/:id` returns `400`; content edits set `isApproved: false`.
- Guest `GET /api/items/:pendingId` returns `404`.
- Production mode rejects unknown CORS origins and masks internal 500 stack/messages.

### Milestone 2 — Financial Integrity & Concurrency (Priority: P0)
**Scope:**
1. Wrap `finalizePaidOrder`, `createCheckoutOrder` (post-Razorpay DB writes), `handleSwapOrRedeem` (or unify into `Order` creation), and `respondToSwap` accept flow inside Mongoose `ClientSession` transactions.
2. Add Razorpay auto-refund (or safe atomic re-claim) in `handleRazorpayWebhook` when `payment.captured` arrives on an expired/cancelled order, plus admin refund endpoint (`POST /api/orders/:id/refund`).
3. Schedule periodic `releaseStaleReservations()` background sweep (`60s` interval, `.unref()`).
4. Fix `updateOrderStatus` to enforce per-seller line-item `itemStatus` and forward-only transitions (`confirmed` → `shipped` → `delivered`).
5. Route `ItemDetail` wallet purchases through `Order` creation so every purchase has shipping details and order history.
6. Add `SwapRequest` partial unique index for pending proposals and verify neither party is `isSuspended`.

**Acceptance Criteria:**
- Simulated DB write error inside `finalizePaidOrder` leaves `Order`, `Item`, and `User.points` unchanged.
- Late webhook on expired order triggers `refunded` status / Razorpay refund call and never silently drops captured funds.
- Seller A cannot mutate Seller B's line item in a multi-seller order; backward transitions return `400`.
- All wallet purchases create an `Order` visible in `/orders` and counted in `/api/sustainability/me`.

### Milestone 3 — Database, Caching & Performance (Priority: P1)
**Scope:**
1. Upgrade `utils/cache.js` to pool Redis connections (or use `redis`/`ioredis`) and properly invalidate Redis keys in `deleteCacheByPrefix`.
2. Convert `messageController.getThreads` to a MongoDB aggregation pipeline with pagination; add pagination to `getAdminUsers`, `getAdminOrders`, `getUserItems`, `getMyOrders`, `getMySales`.
3. Make `wishlistController.toggleWishlistItem` atomic (`$addToSet` / `$pull`) and add multikey index `{ items: 1 }` on `Wishlist.js` + `{ "items.item": 1 }` on `Order.js`.
4. Hide suspended users' active listings on suspension (`updateUserStatus`) and reject messages to suspended recipients.

**Acceptance Criteria:**
- Redis cache keys invalidate immediately upon item approval/sale/edit when `REDIS_URL` is set.
- `getThreads` executes in `O(1)` DB aggregation without `O(N²)` JS filtering.

### Milestone 4 — Frontend UX, Accessibility & Cleanup (Priority: P1)
**Scope:**
1. Add explicit `htmlFor`/`id` pairs to all inputs in `Checkout.js` and `Dashboard.js`.
2. Add `Escape` + outside-click dismissal, ARIA attributes, and mobile drawer account links (`Wishlist`, `Orders`, `Messages`, `Exchanges`, `Dashboard`) in `Navbar.js`.
3. Add delete confirmation dialog in `Dashboard.js` and client-side ownership guard in `EditItem.js`.
4. Wire live SSE message refresh and error toasts in `Messages.js`; add `onError` hero fallback in `Home.js`; add `Change Password` card in `Dashboard.js` wired to `POST /api/auth/change-password`.

**Acceptance Criteria:**
- All form fields pass RTL `getByLabelText` checks; keyboard-only navigation operates all menus and modals cleanly.
- Mobile drawer provides single-tap access to every authenticated route.

### Milestone 5 — Real-DB & E2E Testing + Operational Hygiene (Priority: P1/P2)
**Scope:**
1. Add `mongodb-memory-server` + `supertest` integration tests covering auth/OTP, multipart uploads, cart/checkout concurrency, late webhook recovery, swaps, and messaging ACLs.
2. Add interactive frontend RTL tests for `Shop`, `Cart`/`Checkout`, `ForgotPassword` multi-step flow, `ProtectedRoute`, and `AdminPanel`.
3. Add startup env validator (`config/env.js`), remove duplicate `dotenv.config()` calls, remove unused `multer-storage-cloudinary` from `Rewear-backend/package.json`, remove legacy `/uploads` static mount, and add structured request logging **[Optional Enhancement]**.
4. Rotate all credentials before production launch and configure Razorpay live webhook & monitoring.

**Acceptance Criteria:**
- Backend test suite passes against real in-memory MongoDB (`mongodb-memory-server`) and HTTP (`supertest`) with >80% critical path coverage.
- Frontend test suite validates all critical customer/seller/admin flows and `npm run build` completes with zero errors/warnings.

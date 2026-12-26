# Store API reference

This folder is the contract between `StoreBackend/` and `Store-frontend/`. The frontend builds against what is written here: the models in `Store-frontend/src/app/core/models`, the services in `core/services/api`, and the error handling in `core/utils/api-error.ts`.

Everything here was traced from the code: controller → request DTO → validator → domain service → repository → response formatter. When the code and this folder disagree, one of them has a bug. **Change the backend and its page here in the same PR.**

- Interactive reference (generated, always current, but without business rules or error semantics): `GET /scalar`. The raw OpenAPI document is at `GET /openapi/v1.json`. **Both exist only when the API runs in Development or Staging**; in Production, and under any other environment name, they are 404, and the `docs/api/*.md` pages are the public reference. The UI keeps the bearer token between visits only in Development. A staging deployment must set `ASPNETCORE_ENVIRONMENT=Staging`, which also gives it the HTTPS redirect and keeps sensitive-data logging off.
- Each module's quirks are listed under **Known quirks** at the end of its page. Those are the places where the backend does something surprising, or something that looks unintended. The frontend should code against the behaviour written there until the backend changes.

## Modules

| Page | What it covers |
|---|---|
| [auth.md](auth.md) | Login, refresh, logout; JWT payload and lifetimes |
| [users.md](users.md) | User accounts (admin) |
| [health.md](health.md) | Liveness and token check (plain text) |
| [categories.md](categories.md) | Catalog categories |
| [products.md](products.md) | Products, with embedded variants and images |
| [product-variants.md](product-variants.md) | SKUs, prices, barcodes |
| [product-images.md](product-images.md) | Image uploads (multipart, Cloudinary) |
| [inventories.md](inventories.md) | Stock and reserved quantities |
| [carts.md](carts.md) | The shopper's cart |
| [coupons.md](coupons.md) | Discount codes and preview |
| [wishlist.md](wishlist.md) | Saved products |
| [orders.md](orders.md) | Checkout, order history, status state machine |
| [payments.md](payments.md) | Payment attempts and status state machine |
| [shipments.md](shipments.md) | Shipments, tracking and status state machine |
| [reviews.md](reviews.md) | Product reviews and moderation |

### Every endpoint

Access labels are defined under [Authentication](#authentication).

| Method | Path | Access | Summary |
|---|---|---|---|
| **Auth** | | | [auth.md](auth.md) |
| POST | `/api/Auth/login` | Public (rate-limited) | Username + password → access and refresh tokens |
| POST | `/api/Auth/refresh` | Public (rate-limited) | Refresh token → new token pair |
| POST | `/api/Auth/logout` | Public (rate-limited) | Revoke the refresh token; always 204 |
| **Users** | | | [users.md](users.md) |
| GET | `/api/Users` | Admin only | List users |
| POST | `/api/Users` | Admin only | Create a user |
| GET | `/api/Users/{id}` | Owner or Admin | One user |
| PATCH | `/api/Users/{userId}` | Admin only | Change username, password, role |
| DELETE | `/api/Users/{userId}` | Admin only | Soft-delete a user (not yourself) |
| **Health** | | | [health.md](health.md) |
| GET | `/api/Health` | Public | Always `Healthy` |
| GET | `/api/AuthTest/test-auth` | Any signed-in user | `Auth works` if the token is valid |
| **Categories** | | | [categories.md](categories.md) |
| GET | `/api/Categories` | Public | List categories |
| GET | `/api/Categories/{id}` | Public | One category |
| POST | `/api/Categories` | Admin only | Create |
| PATCH | `/api/Categories/{categoryId}` | Admin only | Change name / description |
| DELETE | `/api/Categories/{categoryId}` | Admin only | Soft-delete |
| **Products** | | | [products.md](products.md) |
| GET | `/api/Products` | Public | List with categories, variants, images |
| GET | `/api/Products/{id}` | Public | One product with categories, variants, images |
| POST | `/api/Products` | Admin only | Create |
| PATCH | `/api/Products/{productId}` | Admin only | Partial update incl. category set |
| **Product variants** | | | [product-variants.md](product-variants.md) |
| GET | `/api/ProductVariants` | Admin only | List |
| GET | `/api/ProductVariants/{id}` | Admin only | One variant |
| POST | `/api/ProductVariants` | Admin only | Create for a product |
| PATCH | `/api/ProductVariants/{productVariantId}` | Admin only | SKU, price, barcode, active |
| DELETE | `/api/ProductVariants/{productVariantId}` | Admin only | Soft-delete (refused while a stock row exists) |
| **Product images** | | | [product-images.md](product-images.md) |
| GET | `/api/ProductImages` | Admin only | List |
| GET | `/api/ProductImages/{id}` | Admin only | One image |
| POST | `/api/ProductImages` | Admin only | Upload (multipart) |
| PATCH | `/api/ProductImages/{productImageId}` | Admin only | Replace file / primary / order (multipart) |
| **Inventories** | | | [inventories.md](inventories.md) |
| GET | `/api/Inventories` | Admin only | List stock rows |
| GET | `/api/Inventories/{id}` | Admin only | One stock row |
| GET | `/api/Inventories/product-variant/{productVariantId}` | Admin only | Stock row of a variant |
| POST | `/api/Inventories` | Admin only | Create a variant's stock row |
| PATCH | `/api/Inventories/{inventoryId}` | Admin only | Quantity / reserved quantity |
| DELETE | `/api/Inventories/{inventoryId}` | Admin only | Soft-delete |
| **Carts** | | | [carts.md](carts.md) |
| GET | `/api/Carts` | Admin only | List every cart |
| GET | `/api/Carts/me` | User or Admin | Caller's cart (created on first use) |
| POST | `/api/Carts/me/items` | User or Admin | Add a variant (merges lines) |
| PATCH | `/api/Carts/me/items/{cartItemId}` | User or Admin | Set a line's quantity |
| DELETE | `/api/Carts/me/items/{cartItemId}` | User or Admin | Remove a line |
| DELETE | `/api/Carts/me/items` | User or Admin | Clear the cart |
| GET | `/api/Carts/{id}` | Owner or Admin | One cart |
| **Coupons** | | | [coupons.md](coupons.md) |
| GET | `/api/Coupons` | Admin only | List |
| POST | `/api/Coupons` | Admin only | Create |
| GET | `/api/Coupons/{id}` | Admin only | One coupon |
| GET | `/api/Coupons/code/{code}` | Admin only | One coupon by code |
| PATCH | `/api/Coupons/{id}` | Admin only | Change terms / activate |
| POST | `/api/Coupons/preview` | User or Admin (rate-limited) | Quote a code against the caller's cart |
| **Wishlist** | | | [wishlist.md](wishlist.md) |
| GET | `/api/Wishlist` | Admin only | Every entry, all users |
| GET | `/api/Wishlist/me` | User or Admin | Caller's entries |
| GET | `/api/Wishlist/me/products/{productId}` | User or Admin | Is this product saved? (entry or 404) |
| POST | `/api/Wishlist` | User or Admin | Add a product (idempotent) |
| DELETE | `/api/Wishlist/{id}` | User or Admin (own entries only) | Remove by entry id |
| DELETE | `/api/Wishlist/products/{productId}` | User or Admin | Remove by product id |
| DELETE | `/api/Wishlist/me` | User or Admin | Clear the list |
| GET | `/api/Wishlist/{id}` | Owner or Admin | One entry |
| **Orders** | | | [orders.md](orders.md) |
| GET | `/api/Orders` | Admin only | Search every order |
| GET | `/api/Orders/me` | User or Admin | Caller's order history |
| GET | `/api/Orders/{id}` | Owner or Admin | One order with lines, address, payments, shipment |
| POST | `/api/Orders/checkout` | User or Admin | Cart → order, then empty the cart |
| POST | `/api/Orders/{id}/cancel` | Owner only | Cancel before it ships |
| PATCH | `/api/Orders/{id}/status` | Admin only | Move to a new status |
| **Payments** | | | [payments.md](payments.md) |
| GET | `/api/Payments` | Admin only | Search every payment |
| GET | `/api/Payments/me` | User or Admin | Payments on caller's orders |
| GET | `/api/Payments/order/{orderId}` | Owner or Admin | All attempts for an order (not paged) |
| GET | `/api/Payments/{id}` | Owner or Admin | One payment |
| POST | `/api/Payments` | Owner or Admin | New attempt (fails any pending one) |
| PATCH | `/api/Payments/{id}/status` | Admin only | Mark paid / failed / refunded |
| **Shipments** | | | [shipments.md](shipments.md) |
| GET | `/api/Shipments` | Admin only | Search every shipment |
| GET | `/api/Shipments/me` | User or Admin | Caller's shipments |
| GET | `/api/Shipments/order/{orderId}` | Owner or Admin | Shipment of an order |
| GET | `/api/Shipments/{id}` | Owner or Admin | One shipment |
| POST | `/api/Shipments` | Admin only | Open a shipment for an order |
| PATCH | `/api/Shipments/{id}` | Admin only | Carrier / tracking number |
| PATCH | `/api/Shipments/{id}/status` | Admin only | Move to a new status |
| **Reviews** | | | [reviews.md](reviews.md) |
| GET | `/api/Reviews` | Admin only | Moderation queue (all reviews) |
| GET | `/api/Reviews/product/{productId}` | User or Admin | Approved reviews of a product |
| GET | `/api/Reviews/me` | User or Admin | Caller's reviews |
| GET | `/api/Reviews/{id}` | User or Admin / Owner or Admin if unapproved | One review |
| POST | `/api/Reviews` | User or Admin | Review a purchased product |
| PATCH | `/api/Reviews/{id}` | Owner only | Edit own review (back to moderation) |
| PATCH | `/api/Reviews/{id}/approval` | Admin only | Approve / unapprove |

### Contract gaps the frontend will hit

These come from the **Known quirks** sections and change what a screen can do today:

- **Shoppers can't see stock, or list variants and images directly.** Those GET endpoints are Admin only. The storefront only sees the variants and images embedded in product responses.
- **Anonymous visitors can't read reviews.** `GET /api/Reviews/product/{productId}` needs a token, and there is no average-rating endpoint.
- **There is no online payment flow on `main`.** `POST /api/Payments` only records a `Pending` attempt: no redirect URL, no callback. An admin settles it by hand. See [payments.md](payments.md).
- **Refresh rejects usernames that aren't emails.** See [auth.md#known-quirks](auth.md#known-quirks).

---

## Conventions

These rules hold for every endpoint. The module pages link here instead of repeating them.

### Base URL and routing

| Environment | Backend | Frontend calls |
|---|---|---|
| Dev (`dotnet run`) | `http://localhost:5127`, `https://localhost:7130` | `/api/...`, which `Store-frontend/proxy.conf.json` forwards to the backend |
| Production | behind the same origin | `/api/...` (`environment.production.ts`) |

- Every route is `/api/{Controller}/...`. `{Controller}` is the class name without `Controller`, so it's `/api/Wishlist` (singular) and `/api/ProductVariants`.
- Routes are **case-insensitive**. `/api/carts/me` and `/api/Carts/me` are the same route.
- CORS allows only `http://localhost:5127` and `https://localhost:7130`. The browser app must go through the proxy (or share an origin with the API) and never call the API cross-origin.

### JSON

- Request and response bodies are `application/json` (image uploads are the exception: `multipart/form-data`, see [product-images.md](product-images.md)).
- Property names are **camelCase** in both directions. Request binding is case-insensitive, but send camelCase.
- **Enums are asymmetric: names out, numbers in.** Each module page lists every name with its number.
  - **Responses** send the **name as a string**. The formatters call `.ToString()`, so an order's status arrives as `"Shipped"`, not `3`. This covers `order.status`, `payment.paymentMethod`, `payment.paymentStatus`, `shipment.status` and `coupon.discountType`. No response field carries an enum number.
  - **Request bodies** must send the **number**. No `JsonStringEnumConverter` is registered, so `{ "status": "Shipped" }` fails model binding with a 400 ProblemDetails (error shape 2).
  - **Query strings** accept either: `?status=Pending` and `?status=0` both work.
  - In the frontend, map the names to a TypeScript string union for reading. Keep a name→number table for the requests that send an enum.
- Ids are GUIDs. Some response models type them as `string` and some as `uuid`. Either way they arrive as the same lowercase hyphenated text.
- Money fields are C# `decimal` and arrive as JSON numbers, e.g. `12.5`, not `"12.50"`. Format them for display on the client.

### Dates and times

All timestamps are **UTC**, stored as PostgreSQL `timestamp without time zone`. They arrive in **two forms**, sometimes in the same response:

```json
"createdAt": "2026-09-24T10:15:00.123456",     // read back from the database, no designator
"updatedAt": "2026-09-24T10:20:31.1234567Z"    // set during this request (POST/PATCH), has a Z
```

`new Date("2026-09-24T10:15:00")` and Angular's `DatePipe` read the first form as **local** time, so it ends up off by the user's UTC offset. Normalise every timestamp in one place: if the string has no `Z` or `±hh:mm` offset, append `Z`, then parse.

Which form you get on a write depends on the module. Users, Categories, Products, ProductVariants, ProductImages and Inventories return the object they just saved, so their new values carry a `Z`. Carts, Coupons, Orders, Payments, Shipments and Reviews re-read the row from the database after a write, so they never carry a `Z`. The one exception is the `createdAt` of a cart that `GET /api/Carts/me` has just created. Don't rely on either form. Dates sent **to** the API (e.g. coupon validity) should be ISO-8601 in UTC.

### Paging, sorting, filtering

Every list endpoint takes a filter class that inherits these query parameters:

| Query param | Type | Default | Notes |
|---|---|---|---|
| `page` | number | `1` | **1-based.** `0` or below is treated as `1`. |
| `pageSize` | number | `10` | `0` or below is treated as `10`. Values from `201` up to `2147483647` are served as `200`, with no error. A value that is not a valid integer (e.g. `abc` or `3000000000`) gets the usual 400 for a malformed query value (shape 2 in [Errors](#errors)). |
| `orderByDirection` | `Asc` \| `Desc` (or `0` \| `1`) | `Desc` | |

A `page` past the last row, however large the number, returns an empty `data` with the real `totalCount`.

Module-specific filters and sort keys are listed per endpoint. Every list endpoint returns:

```json
{ "totalCount": 42, "data": [ /* items for this page */ ] }
```

`totalCount` counts every row matching the filters across all pages. Compute the page count as `Math.ceil(totalCount / Math.min(pageSize, 200))`, dividing by the size actually served (use `10` if you sent `0` or less, or nothing).

### Authentication

Obtain tokens from [`POST /api/Auth/login`](auth.md) and send them as:

```
Authorization: Bearer <accessToken>
```

The token lifetime and refresh flow are in [auth.md](auth.md).

**How access is decided.** Roles are `User` and `Admin`. Many controllers declare a role at the class level *and* on individual actions. ASP.NET Core requires **both** to pass, so an action marked `User,Admin` inside a controller marked `Admin` is effectively **Admin only**. `[AllowAnonymous]` removes every requirement. The **Access** column on each module page shows this *effective* access, not the attribute text.

| Access label | Meaning |
|---|---|
| Public | No token needed |
| Any signed-in user | Any valid token, whatever the role |
| User or Admin | Token with role `User` or `Admin` |
| Admin only | Token with role `Admin` |
| Owner or Admin | `User` or `Admin` role, and a `User` may only reach their own rows (checked in the action or the service) |

### Errors

A failed request uses one of the body shapes below, depending on which layer refused it. The frontend's error handling (`core/utils/api-error.ts`) should decide by **status code first**, then look for `message`, a top-level array, or a ProblemDetails `errors` map, in that order. Missing and empty bodies are both normal.

Validation text can come from two places. An empty or whitespace value that passed binding reaches the validator, which may add FluentValidation's default message (e.g. `'Name' must not be empty.`) next to the custom one.

| # | Produced by | Status | Body |
|---|---|---|---|
| 1 | Request validators (`[UseBodyValidator]`, `[UseFormValidator]`) | 400 | **Bare JSON array** of messages, no field names: `["Sku is required.", "Price must be greater than 0."]` |
| 2 | Model binding, which runs **before** the validator: malformed JSON; a `required` field missing or `null` ("The Name field is required."); a value that can't convert (e.g. `abc` for a GUID on a route **without** a `:guid` constraint, `?page=x`). A missing body or wrong `Content-Type` gives **415** | 400 / 415 | ASP.NET `ProblemDetails`: `{ "type", "title", "status", "errors": { "<field>": ["..."] }, "traceId" }` |
| 3 | Business rules and unexpected failures (`GlobalExceptionHandler`) | 400 / 401 / 404 / 409 / 502 / 500 | `{ "message": "..." }`. It also carries `"errors": { "<Field>": ["..."] }` **only** when a FluentValidation `ValidationException` was thrown from a service |
| 4 | `return NotFound()` in a controller. `[ApiController]` turns it into ProblemDetails | 404 | `{ "type", "title": "Not Found", "status": 404, "traceId" }` with **no `message`** |
| 4b | `Forbid()` in a controller; a route whose `:guid` constraint doesn't match; an unknown route or method (405); a 415 on a multipart endpoint | 403 / 404 / 405 / 415 | **Empty body** |
| 5 | Auth middleware (no/expired/invalid token → 401; wrong role → 403) | 401 / 403 | **Empty body** (401 also carries a `WWW-Authenticate: Bearer ...` header) |
| 6 | Rate limits, see [Rate limiting](#rate-limiting) | 429 | `{ "message": "Too many requests. Please try again later." }` + `Retry-After` header |

How shape 3 picks its status (`RestApi/ErrorHandling/DomainExceptionStatusMap.cs`):

| Exception | Status | `message` |
|---|---|---|
| `ResourceNotFoundException` | 404 | Written by the rule, shown verbatim on each module page |
| Conflict with current state: `ResourceAlreadyExists`, `CouponCodeAlreadyExists`, `CouponNotActive`, `CouponUsageLimitReached`, `InsufficientStock`, `InvalidOrderStatusTransition`, `InvalidPaymentStatusTransition`, `InvalidShipmentStatusTransition`, `OrderAlreadyPaid`, `OrderNotPayable`, `ProductAlreadyReviewed`, `ProductVariantNotPurchasable`, `ProductVariantStillStocked`, `ShipmentAlreadyExists`, `TransactionAlreadyRecorded` | 409 | Written by the rule |
| Any other domain rule | 400 | Written by the rule |
| `UnauthorizedAccessException` (bad credentials) | 401 | Always `"Invalid username or password."` |
| `DbUpdateConcurrencyException` (the record changed between being read and saved) | 409 | `"This record was changed by someone else. Reload it and try again."` |
| PostgreSQL unique (`23505`) or check (`23514`) violation | 409 | `"The request conflicts with the current state of the store. Please try again."` |
| PostgreSQL serialization failure (`40001`) or deadlock (`40P01`) | 409 | `"The store was busy with a conflicting request. Please try again."` |
| `ImageStorageException` (Cloudinary failed) | 502 | `"The image could not be stored. Please try again."` |
| Anything else | 500 | `"An unexpected error occurred."` plus an `X-Trace-Id` response header that points at the server log line |

The database 409s can come from any endpoint that writes, and carry no `X-Trace-Id`. Let the user decide whether to try again; don't retry in a loop. Any other database error is a 500.

Domain messages are written for end users, so the frontend can show `message` as-is. It must not show the ProblemDetails `title` or anything else from shape 2 verbatim.

### Rate limiting

Counters are held in the API process, use fixed windows and queue nothing. A restart clears them.

| Limit | Endpoints | Counted by | Allowance |
|---|---|---|---|
| `AuthLimiter` | `POST /api/Auth/login` | Client IP | 10 per minute |
| `RefreshLimiter` | `POST /api/Auth/refresh` | Client IP | 30 per minute |
| Per username | `POST /api/Auth/login` only | Username, ignoring case and surrounding spaces, whether or not the account exists | 5 per 15 minutes |
| `LogoutLimiter` | `POST /api/Auth/logout` | Client IP | 5 per minute |
| `CouponPreviewLimiter` | `POST /api/Coupons/preview` | Signed-in user id | 20 per minute |

A login must pass both of its limits. Every attempt counts, successful or not; a request refused by validation counts against the IP only. An exceeded limit gets **429** with `{ "message": "Too many requests. Please try again later." }` and a `Retry-After` header in seconds. `Retry-After` is the length of the window (60 or 900), so it is the longest the wait can be, not the time remaining.

#### Deployment: naming the reverse proxy

Behind a proxy every request arrives from the proxy's address, so all clients share one per-IP budget until the API is told to trust it:

```
ForwardedHeaders__KnownProxies__0=<the proxy's IP address>
```

(`ForwardedHeaders:KnownProxies` in configuration; add `__1`, `__2` for more addresses.) Only from a listed address are `X-Forwarded-For` and `X-Forwarded-Proto` read, and only their last entry, the one that proxy added. With nothing listed both headers are ignored. IPv4 addresses must be written in the usual four-part decimal form. `::ffff:a.b.c.d` means the IPv4 address `a.b.c.d`. An entry that is not such an address (host names, CIDR ranges, and octal, hex or shortened IPv4 included) stops the start-up with an error naming the key.

The proxy needs a fixed address, and clients should not be able to reach the API port except through it. The deployment files do not set either yet, so STORE-P0-007-05 stays an open launch gate until the deployment sets `ForwardedHeaders__KnownProxies__0` and closes port 8080.

### Keeping this folder true

- A new endpoint, field, filter, validator message or domain exception means updating the module page in the same PR.
- Every module page follows the same template: summary table → Models/Enums (→ State machine) → Endpoints → Known quirks. Keep that order.
- When a Known quirk gets fixed in the backend, delete it from the page and update the endpoint's description.

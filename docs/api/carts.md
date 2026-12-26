# Carts

Each customer has one shopping cart: the product variants they have picked but not ordered yet. Customers work only on their own cart through the `me` routes. Staff can list every cart and read any one of them. Checkout (see [orders.md](orders.md)) turns the cart into an order and empties it. The cart itself is kept and reused.

**Base path:** `/api/Carts`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Carts` | Admin only | List every cart (paged, filterable) |
| GET | `/api/Carts/me` | User or Admin | The caller's cart, created empty on first use |
| POST | `/api/Carts/me/items` | User or Admin | Add a variant to the caller's cart (merges into an existing line) |
| PATCH | `/api/Carts/me/items/{cartItemId}` | User or Admin | Set the quantity of one of the caller's lines |
| DELETE | `/api/Carts/me/items/{cartItemId}` | User or Admin | Remove one line from the caller's cart |
| DELETE | `/api/Carts/me/items` | User or Admin | Remove every line from the caller's cart |
| GET | `/api/Carts/{id}` | Owner or Admin | One cart by id |

Every `me` route acts on the cart that belongs to the user id in the token. No route lets a caller address someone else's cart lines. Every write returns the **whole cart as it now stands** (`CartResponse`), so the client can replace its local state with the response.

## Models

### CartResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | |
| `userId` | string (uuid) | no | The owner |
| `items` | `CartItemResponse[]` | no | Live lines only (removed lines are never returned), oldest first (`createdAt` ascending). `[]` when empty |
| `itemCount` | number | no | Number of **lines**, not units. Two lines with quantity 3 each give `2` |
| `totalAmount` | number (decimal) | no | Sum of every line's `subtotal`. Computed from the stored `unitPrice` of each line (see [Price computation](#price-computation)) |
| `createdAt` | string (date-time, UTC) | no | Writes answer with the cart re-read from the database, so these timestamps usually have no `Z`. The exception is the `GET /me` call that creates the cart: its `createdAt` has one. Parse both forms, see [Dates and times](README.md#dates-and-times) |
| `updatedAt` | string (date-time, UTC) | yes | Moves on every add, quantity change, removal and non-empty clear. `null` until the first change |
| `createdById` | string | no | User id (text) of whoever created the cart. Always the owner, because carts are only created through `me` routes |
| `updatedById` | string | yes | User id of whoever last changed the cart |

### CartItemResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | The line id, used in `PATCH`/`DELETE /me/items/{cartItemId}` |
| `cartId` | string (uuid) | no | |
| `productVariantId` | string (uuid) | no | |
| `productId` | string (uuid) | yes | Read live from the variant (not a snapshot). Only `null` if the variant row is gone, which can't happen in practice because a hard delete of a variant cascades to its cart lines |
| `productName` | string | yes | Live product name (a rename shows up here right away). Same nullability as `productId` |
| `sku` | string | yes | Live variant SKU. Same nullability as `productId` |
| `quantity` | number | no | Always ≥ 1 |
| `unitPrice` | number (decimal) | no | Price of one unit, **copied onto the line when it was last written** (added, topped up or re-quantified). It is not refreshed on read |
| `subtotal` | number (decimal) | no | `quantity * unitPrice` |
| `createdAt` | string (date-time, UTC) | no | |
| `updatedAt` | string (date-time, UTC) | yes | Set when the line is topped up or its quantity is changed |

### CartListResponse

`{ totalCount: number, data: CartResponse[] }`, see [Paging](README.md#paging-sorting-filtering).

### Enums

**CartOrderBy** (query string only, so the name or the number works)

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Sort by when the cart was created (default) |
| `UpdatedAt` | 2 | Sort by when the cart was last changed |

### Price computation

- A line's unit price is resolved from the catalogue each time the line is **written**:
  1. The variant must exist and not be soft-deleted, otherwise 404 `Product variant with ID {id} not found`.
  2. The variant must be active (`isActive`), otherwise 409 `Product variant {id} is not active.`
  3. If the variant has its own `price`, that is the unit price.
  4. Otherwise the product's `price` is used. If the product has no price either: 409 `Product variant {id} has no price.` (If the product row is missing: 404 `Product with ID {productId} not found`.)
- `unitPrice` is then stored on the line. Reading the cart (`GET /me`, `GET /{id}`, list) **never reprices**: a catalogue price change shows up on a line only after that line is written again (added to again or PATCHed).
- `subtotal = quantity * unitPrice`, `totalAmount = sum(subtotal)`. There is no tax, shipping or discount in the cart. Coupons are quoted separately by [`POST /api/Coupons/preview`](coupons.md#post-apicouponspreview) (User or Admin, rate-limited to 20 per minute per user), shipping is added at checkout.
- Checkout charges the line's stored `unitPrice`, not the current catalogue price (see [orders.md](orders.md)).

### Stock and purchasability

- **Stock is not checked by any cart endpoint.** A customer can put any quantity of an active, priced variant in the cart. Stock is checked (and reserved) only at checkout, which fails there if the stock isn't available.
- Being purchasable means only "variant exists, isn't soft-deleted, is active, and a price can be resolved" (see above). Nothing checks product-level state.
- Those checks run on `POST /me/items` and `PATCH /me/items/{id}` only. Existing lines are not re-checked on read, so a line whose variant was later deactivated or soft-deleted stays in the cart with its old price. See [Known quirks](#known-quirks).

## Endpoints

### GET /api/Carts

Lists every cart that isn't soft-deleted, with its live lines (each line includes its variant and product for `productId`/`productName`/`sku`).

**Access:** Admin only (class requires `User,Admin`, action requires `Admin`).

**Query params:**

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `cartId` | string (uuid) | no | | Exact match on cart id |
| `userId` | string (uuid) | no | | Exact match on owner |
| `isEmpty` | boolean | no | | `true` keeps only carts with no live lines. `false` keeps only carts with at least one live line |
| `orderBy` | `CartOrderBy` | no | `CreatedAt` | `CreatedAt`/`1`, `UpdatedAt`/`2` |
| `orderByDirection` | `Asc`\|`Desc` (0\|1) | no | `Desc` | |
| `page` | number | no | 1 | See [Paging](README.md#paging-sorting-filtering) |
| `pageSize` | number | no | 10 | Maximum 200; larger values are clamped |

Filters are combined with AND.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always, for an admin | `CartListResponse` |
| 400 | Unbindable query value (e.g. `cartId=abc`, `isEmpty=maybe`) | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without the `Admin` role | empty |

```json
{
  "totalCount": 1,
  "data": [
    {
      "id": "8d6f4a52-6f1e-4d0f-9d8e-2b7c7c1f0a11",
      "userId": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
      "items": [],
      "itemCount": 0,
      "totalAmount": 0,
      "createdAt": "2026-09-20T08:00:00.000000",
      "updatedAt": null,
      "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
      "updatedById": null
    }
  ]
}
```

---

### GET /api/Carts/me

Returns the caller's cart. If the caller has no cart yet, an empty cart is **created and returned** (200, never 404 for a normal user). A user keeps exactly one cart (unique index on `userId` among non-deleted carts), and checkout empties it rather than replacing it. The cart `id` therefore stays the same for the life of the account.

**Access:** User or Admin (an admin gets their own cart).

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Cart found or just created | `CartResponse` |
| 401 | No or invalid token | empty |
| 403 | Token without `User` or `Admin` role | empty |
| 404 | No cart yet **and** the token's user id doesn't exist in the Users table (e.g. a deleted account with a still-valid token) | `{ "message": "User with ID {userId} not found" }` |
| 500 | Two first-time requests for the same user raced and both tried to create the cart (unique-index violation) | `{ "message": "An unexpected error occurred." }` |

```json
{
  "id": "8d6f4a52-6f1e-4d0f-9d8e-2b7c7c1f0a11",
  "userId": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
  "items": [
    {
      "id": "c1a7e0b4-2f3d-4c5e-8a9b-0c1d2e3f4a5b",
      "cartId": "8d6f4a52-6f1e-4d0f-9d8e-2b7c7c1f0a11",
      "productVariantId": "5e4d3c2b-1a09-4f8e-7d6c-5b4a39281706",
      "productId": "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
      "productName": "Cotton T-Shirt",
      "sku": "TSHIRT-BLK-M",
      "quantity": 2,
      "unitPrice": 15000,
      "subtotal": 30000,
      "createdAt": "2026-09-24T10:15:00.123456",
      "updatedAt": null
    }
  ],
  "itemCount": 1,
  "totalAmount": 30000,
  "createdAt": "2026-09-20T08:00:00.000000",
  "updatedAt": "2026-09-24T10:15:00.130000",
  "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
  "updatedById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c"
}
```

---

### POST /api/Carts/me/items

Adds a variant to the caller's cart. It creates the cart first if the caller doesn't have one.

- **Merge, not a new line:** if the cart already has a live line for the same `productVariantId`, the request **adds** `quantity` to that line (`existing + quantity`). It also **reprices the whole line** at the current catalogue price, because a line carries one unit price. The line keeps its `id` and `createdAt`, and its `updatedAt` is set.
- Otherwise a new line is created with the resolved unit price. A variant that was removed from the cart earlier gets a fresh line (new `id`).
- Purchasability rules are under [Price computation](#price-computation). Stock is **not** checked.
- This is **not idempotent**: retrying a successful call doubles the quantity added. Use `PATCH` to set an absolute quantity.

**Access:** User or Admin.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `productVariantId` | string (uuid) | yes | Must be present in the JSON (C# `required`) |
| `quantity` | number (int) | yes | Units to add. Must be present in the JSON |

```json
{ "productVariantId": "5e4d3c2b-1a09-4f8e-7d6c-5b4a39281706", "quantity": 2 }
```

**Validation** (`AddCartItemRequestValidator`, 400 bare array, all failing messages returned together):

| Field | Rule | Message |
|---|---|---|
| `productVariantId` | not the empty GUID | `ProductVariantId is required.` |
| `quantity` | > 0 | `Quantity must be greater than zero.` |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Line created or topped up | `CartResponse` (the whole cart, reloaded) |
| 400 | Validator failure | e.g. `["Quantity must be greater than zero."]` |
| 400 | Missing property (`productVariantId`/`quantity` absent), malformed JSON, non-GUID `productVariantId`, non-integer `quantity` | ProblemDetails |
| 401 / 403 | Auth | empty |
| 404 | Variant doesn't exist or is soft-deleted | `{ "message": "Product variant with ID {productVariantId} not found" }` |
| 404 | Variant has no price and its product row is missing (data corruption) | `{ "message": "Product with ID {productId} not found" }` |
| 404 | Caller has no cart and their user row doesn't exist | `{ "message": "User with ID {userId} not found" }` |
| 409 | Variant is inactive | `{ "message": "Product variant {productVariantId} is not active." }` |
| 409 | Neither the variant nor its product has a price | `{ "message": "Product variant {productVariantId} has no price." }` |
| 500 | Two concurrent adds of a variant that isn't in the cart yet (unique index on cart+variant), or a concurrent first-time cart creation | `{ "message": "An unexpected error occurred." }` |

The success body has the same shape as the `GET /me` example.

---

### PATCH /api/Carts/me/items/{cartItemId}

Sets a line's quantity to an **absolute** value (not an increment), so retrying is safe. The line is also **repriced** at the current catalogue price and re-checked for purchasability. Zero is rejected. Remove a line with `DELETE`.

**Access:** User or Admin. The line must be in the caller's own cart. A line in someone else's cart reads as not found.

**Path params:**

| Name | Type | Required | Notes |
|---|---|---|---|
| `cartItemId` | string (uuid) | yes | `:guid` constraint. A non-GUID gives 404 with an empty body |

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `quantity` | number (int) | yes | The new quantity. Must be present in the JSON |

```json
{ "quantity": 3 }
```

**Validation** (`UpdateCartItemRequestValidator`):

| Field | Rule | Message |
|---|---|---|
| `quantity` | > 0 | `Quantity must be greater than zero.` |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Quantity set | `CartResponse` |
| 400 | Validator failure | `["Quantity must be greater than zero."]` |
| 400 | `quantity` missing, malformed JSON | ProblemDetails |
| 401 / 403 | Auth | empty |
| 404 | Non-GUID `cartItemId` | empty |
| 404 | Caller has never had a cart (this route does **not** create one) | `{ "message": "Cart for user with ID {userId} not found" }` |
| 404 | Line doesn't exist, was already removed, or belongs to another cart | `{ "message": "Cart item with ID {cartItemId} not found" }` |
| 404 | The line's variant has since been soft-deleted | `{ "message": "Product variant with ID {productVariantId} not found" }` |
| 404 | (variant has no price, product row missing) | `{ "message": "Product with ID {productId} not found" }` |
| 409 | The line's variant has since been deactivated | `{ "message": "Product variant {productVariantId} is not active." }` |
| 409 | No price resolvable any more | `{ "message": "Product variant {productVariantId} has no price." }` |

---

### DELETE /api/Carts/me/items/{cartItemId}

Removes one line from the caller's cart (soft delete: the row stays in the database for audit, but it's gone from every cart response). Returns the remaining cart. No purchasability check, so this always works on lines whose variant was deactivated or deleted. Adding the same variant later creates a new line.

**Access:** User or Admin (own cart only).

**Path params:** `cartItemId`, string (uuid), required, `:guid` constraint.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Line removed | `CartResponse` (**not** 204) |
| 401 / 403 | Auth | empty |
| 404 | Non-GUID `cartItemId` | empty |
| 404 | Caller has never had a cart | `{ "message": "Cart for user with ID {userId} not found" }` |
| 404 | Line doesn't exist, was already removed, or isn't in the caller's cart | `{ "message": "Cart item with ID {cartItemId} not found" }` |

Removing the same line twice gives 404 the second time (not idempotent in status).

---

### DELETE /api/Carts/me/items

Removes every live line from the caller's cart in one write. The cart itself remains. If the cart is already empty, the cart comes back unchanged (and its `updatedAt` doesn't move).

**Access:** User or Admin.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Cleared (or was already empty) | `CartResponse` with `items: []`, `itemCount: 0`, `totalAmount: 0` |
| 401 / 403 | Auth | empty |
| 404 | Caller has never had a cart (this route does **not** create one) | `{ "message": "Cart for user with ID {userId} not found" }` |

---

### GET /api/Carts/{id}

One cart by its id. A `User` may read only their own cart. An `Admin` may read any cart.

**Access:** Owner or Admin (ownership is checked in the action via `UserOwnerOrAdminPolicy`).

**Path params:** `id`, string (uuid), required, `:guid` constraint.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found and allowed | `CartResponse` |
| 401 | No or invalid token | empty |
| 403 | Wrong role, **or** the cart belongs to another user (a `Forbid()`, so a non-owner can tell the id exists) | empty |
| 404 | Non-GUID id (route mismatch) | Empty |
| 404 | No such cart | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` ([Errors](README.md#errors) shape 4) |

## Known quirks

- **No stock check on the cart.** `POST /me/items` and `PATCH /me/items/{id}` accept any quantity. The customer finds out about insufficient stock only at checkout, and no endpoint exposes stock to shoppers (see [inventories.md](inventories.md#known-quirks)), so handle the checkout 409.
- **Stale lines stay in the cart.** The cart's includes don't filter soft-deleted variants, and reads don't re-check `isActive`. A line whose variant was later deactivated or soft-deleted keeps showing with its old `productName`, `sku` and `unitPrice`, and still counts in `totalAmount` (and so in coupon previews). Nothing in the response marks it. PATCHing such a line fails (409 `...is not active.` / 404 `Product variant with ID ... not found`), and only `DELETE` works on it. Checkout rejects it.
- **Prices aren't refreshed on read.** `unitPrice` is what the catalogue said when the line was last written, and checkout charges that stored price. The flip side: adding one more unit of an existing line (or PATCHing it) silently reprices the **whole** line, up or down.
- **`POST /me/items` creates the cart before validating the variant.** A request for a missing or inactive variant still leaves an empty cart behind for a user who had none. That's harmless, but it means a failed add is not side-effect free.
- **`PATCH`/`DELETE` on `me/items` and `DELETE /me/items` don't auto-create the cart,** unlike `GET /me` and `POST /me/items`. A brand-new user who calls them first gets 404 `Cart for user with ID {userId} not found`. Call `GET /me` first.
- **Concurrent writes can 500.** Two simultaneous first-time `GET /me`/`POST /me/items` calls for the same user, or two simultaneous adds of a variant not yet in the cart, hit a unique index and one of them fails with 500 `An unexpected error occurred.` instead of merging. Avoid firing parallel add requests, e.g. from double clicks.
- **`GET /{id}` answers 403 (not 404) to a non-owner,** so it reveals that the cart id exists. Compare the wishlist, which answers 404.
- **The service's quantity check can't be reached.** The domain `InvalidCartQuantityException` ("Quantity must be greater than zero.", which would be a 400 `{message}`) is shadowed by the request validator, which returns the same text as a bare array.
- **`orderBy=UpdatedAt` with `Desc`** puts never-updated carts (`updatedAt: null`) **first**, because PostgreSQL sorts NULLs first in descending order.

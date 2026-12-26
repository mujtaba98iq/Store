# Wishlist

A customer's list of products they want to keep an eye on without buying yet. Each entry points at a **product** (not a variant) and holds no quantity or price. There is no parent "wishlist" row: a customer's wishlist is simply their entries. Customers manage their own list, and staff can list every entry (e.g. to see how many people want a product).

**Base path:** `/api/Wishlist`. The path is **singular**, because the class is `WishlistController`.

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Wishlist` | Admin only | List every entry across all users (paged, filterable) |
| GET | `/api/Wishlist/me` | User or Admin | The caller's own entries (paged) |
| GET | `/api/Wishlist/me/products/{productId}` | User or Admin | Is this product on the caller's list? (entry or 404) |
| POST | `/api/Wishlist` | User or Admin | Add a product to the caller's list (idempotent) |
| DELETE | `/api/Wishlist/{id}` | User or Admin (own entries only, admins included) | Remove an entry by entry id |
| DELETE | `/api/Wishlist/products/{productId}` | User or Admin | Remove a product from the caller's list |
| DELETE | `/api/Wishlist/me` | User or Admin | Empty the caller's list |
| GET | `/api/Wishlist/{id}` | Owner or Admin | One entry by id (404 to non-owners) |

## Models

### WishlistItemResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | Entry id |
| `userId` | string (uuid) | no | Owner |
| `productId` | string (uuid) | no | The product. **No product details are included** (name, price, image), so fetch them from [products](products.md) |
| `createdAt` | string (date-time, UTC) | no | When the product was added. The only sort key. See [Dates and times](README.md#dates-and-times) for when a `Z` is present |
| `createdById` | string | no | User id of whoever added it (always the owner, because only the owner can add) |

Entries are never edited, so there's no `updatedAt`.

### WishlistItemListResponse

`{ totalCount: number, data: WishlistItemResponse[] }`, see [Paging](README.md#paging-sorting-filtering).

### WishlistClearedResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `removedCount` | number | no | Entries removed. `0` if the list was already empty |

### Enums

**WishlistItemOrderBy** (query string only)

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | When the product was added (default and only value). The repository always sorts by `createdAt` whatever is sent. Only `orderByDirection` has an effect |

### Rules

- **One entry per product per user** (unique index on `userId + productId` among non-deleted entries). Adding a product that's already on the list returns the existing entry unchanged.
- The product only has to **exist**. Stock, variant activity and price don't matter, since waiting for something to come back in stock is a normal wishlist use.
- Removal is a soft delete. A removed product can be added again, and gets a new entry with a new `id` and `createdAt`.
- Entries of other users read as **not found** (404) everywhere, never 403.

## Endpoints

### GET /api/Wishlist

Every non-deleted entry across all users. Filter by `productId` to count how many people want a product (`totalCount`).

**Access:** Admin only (class `User,Admin` + action `Admin`).

**Query params:**

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `wishlistItemId` | string (uuid) | no | | Exact entry id |
| `userId` | string (uuid) | no | | Exact owner |
| `productId` | string (uuid) | no | | Exact product |
| `createdFrom` | string (date-time) | no | | `createdAt ≥ createdFrom` (inclusive) |
| `createdTo` | string (date-time) | no | | `createdAt ≤ createdTo` (inclusive) |
| `orderBy` | `WishlistItemOrderBy` | no | `CreatedAt` | Only `CreatedAt`/`1`. Ignored in practice |
| `orderByDirection` | `Asc`\|`Desc` (0\|1) | no | `Desc` | Newest first by default |
| `page` | number | no | 1 | |
| `pageSize` | number | no | 10 | Maximum 200; larger values are clamped |

Filters are combined with AND.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | OK | `WishlistItemListResponse` |
| 400 | Unbindable query value | ProblemDetails |
| 401 / 403 | No token / not Admin | empty |

```json
{
  "totalCount": 2,
  "data": [
    {
      "id": "e1f2a3b4-c5d6-4e7f-8a9b-0c1d2e3f4a5b",
      "userId": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
      "productId": "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
      "createdAt": "2026-09-23T17:40:02.418200",
      "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c"
    },
    {
      "id": "a9b8c7d6-e5f4-4a3b-9c2d-1e0f9a8b7c6d",
      "userId": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
      "productId": "7f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2918",
      "createdAt": "2026-09-20T11:03:55.001000",
      "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c"
    }
  ]
}
```

---

### GET /api/Wishlist/me

The caller's own entries, newest first by default. Takes the same query params as `GET /api/Wishlist`, but **`userId` is always overwritten** with the caller's id, so a `userId` in the query is ignored. `productId`, `wishlistItemId`, `createdFrom`/`createdTo`, paging and direction still apply within the caller's list. An empty list returns `{ "totalCount": 0, "data": [] }`, never 404.

**Access:** User or Admin.

**Query params:** `wishlistItemId`, `productId`, `createdFrom`, `createdTo`, `orderBy`, `orderByDirection`, `page`, `pageSize`, all as in [GET /api/Wishlist](#get-apiwishlist). `userId` is accepted but ignored.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | OK | `WishlistItemListResponse` (same shape as above) |
| 400 | Unbindable query value | ProblemDetails |
| 401 / 403 | Auth | empty |

---

### GET /api/Wishlist/me/products/{productId}

Checks whether a product is on the caller's list, e.g. to decide whether a product page draws the heart filled. Returns the entry, or 404 if the product isn't on the list. The product itself isn't looked up, so an unknown product id is also just 404.

**Access:** User or Admin.

**Path params:** `productId`, string (uuid), required, `:guid` constraint.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | On the list | `WishlistItemResponse` |
| 401 / 403 | Auth | empty |
| 404 | Not on the list | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` ([Errors](README.md#errors) shape 4) |
| 404 | Non-GUID `productId` (route mismatch) | Empty |

Treat 404 here as "not wishlisted", not as an error.

```json
{
  "id": "e1f2a3b4-c5d6-4e7f-8a9b-0c1d2e3f4a5b",
  "userId": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
  "productId": "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  "createdAt": "2026-09-23T17:40:02.418200",
  "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c"
}
```

---

### POST /api/Wishlist

Adds a product to the caller's list. **Idempotent:** if the product is already on the list, the existing entry comes back unchanged, with its original `id` and `createdAt`. The status is **200 in both cases** (never 201), and nothing in the response says which case happened.

**Access:** User or Admin (always adds to the caller's own list).

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `productId` | string (uuid) | yes (must be present) | |

```json
{ "productId": "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d" }
```

**Validation** (`AddWishlistItemRequestValidator`):

| Field | Rule | Message |
|---|---|---|
| `productId` | not the empty GUID | `ProductId is required.` |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Added, or already there | `WishlistItemResponse` |
| 400 | Validator failure | `["ProductId is required."]` |
| 400 | `productId` missing, not a GUID, malformed JSON | ProblemDetails |
| 401 / 403 | Auth | empty |
| 404 | No product with that id | `{ "message": "Product with ID {productId} not found" }` |
| 500 | Two concurrent adds of the same product that isn't on the list yet (unique index) | `{ "message": "An unexpected error occurred." }` |

---

### DELETE /api/Wishlist/{id}

Removes an entry by its entry id. It must be on the **caller's own** list. Someone else's entry reads as not found, **for admins too** (this route has no admin override).

**Access:** User or Admin, own entries only.

**Path params:** `id`, string (uuid), required, `:guid` constraint.

**Responses:**

| Status | When | Body |
|---|---|---|
| 204 | Removed | empty |
| 401 / 403 | Auth | empty |
| 404 | Non-GUID id | empty |
| 404 | No such entry, already removed, or belongs to another user | `{ "message": "Wishlist item with ID {id} not found" }` |

---

### DELETE /api/Wishlist/products/{productId}

Removes a product from the caller's list without knowing the entry id (the product-page heart toggle).

**Access:** User or Admin.

**Path params:** `productId`, string (uuid), required, `:guid` constraint.

**Responses:**

| Status | When | Body |
|---|---|---|
| 204 | Removed | empty |
| 401 / 403 | Auth | empty |
| 404 | Non-GUID `productId` | empty |
| 404 | Product isn't on the caller's list | `{ "message": "Product with ID {productId} is not on this wishlist" }` (no trailing period) |

Removing twice gives 404 the second time. A toggle UI can treat that 404 as "already removed".

---

### DELETE /api/Wishlist/me

Empties the caller's list in one write.

**Access:** User or Admin.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Cleared (also when already empty) | `WishlistClearedResponse` |
| 401 / 403 | Auth | empty |

```json
{ "removedCount": 3 }
```

---

### GET /api/Wishlist/{id}

One entry by id. The owner and admins can read it. **Anyone else gets 404** (not 403), so entry ids can't be probed.

**Access:** Owner or Admin (checked in the action via `UserOwnerOrAdminPolicy`).

**Path params:** `id`, string (uuid), required, `:guid` constraint.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found and allowed | `WishlistItemResponse` |
| 401 / 403 | No token / role other than `User` or `Admin` | empty |
| 404 | No such entry, or not the caller's (and not Admin) | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` (shape 4). The two cases look identical |
| 404 | Non-GUID id (route mismatch) | Empty |

## Known quirks

- **POST always returns 200.** A first add and a repeated add can't be told apart by status. If that matters, compare the returned `createdAt` or check `GET /me/products/{productId}` first.
- **Admins can read any entry (`GET /{id}`) but can't delete another user's entry.** `DELETE /{id}` only matches the caller's own entries and answers 404 `Wishlist item with ID ... not found` otherwise.
- **The 404 shape differs between routes.** `GET /{id}` and `GET /me/products/{productId}` return ProblemDetails with no `message` (`return NotFound()`), while `DELETE /{id}` and `DELETE /products/{productId}` return 404 with a `{ "message" }` body.
- **The `orderBy` query param has no effect.** The repository always sorts by `createdAt`, and only `orderByDirection` matters.
- **Concurrent duplicate adds can 500.** Two simultaneous `POST`s for the same product (e.g. a double-clicked heart) can both pass the "already there?" check, and the second hits the unique index. Debounce the heart button.
- **Entries carry only `productId`.** A wishlist page needs a follow-up product fetch per entry (or a batch fetch) to show names, prices and images.

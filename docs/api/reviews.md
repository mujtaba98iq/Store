# Reviews

A review is a customer's 1–5 star rating of a product, with an optional comment. A customer can review only a product they bought, on an order of theirs that was not cancelled. There is one review per customer per product. Every new or edited review is hidden until an admin approves it. Product pages show only approved reviews.

**Base path:** `/api/Reviews`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Reviews` | Admin only | Search every review, approved or not (the moderation queue) |
| GET | `/api/Reviews/product/{productId}` | User or Admin | Approved reviews of one product (paged) |
| GET | `/api/Reviews/me` | User or Admin | Every review the caller wrote, approved or not (paged) |
| GET | `/api/Reviews/{id}` | User or Admin (approved) / Owner or Admin (unapproved) | One review |
| POST | `/api/Reviews` | User or Admin | Review a purchased product |
| PATCH | `/api/Reviews/{id}` | Owner only (Admins included, only for their own reviews) | Edit your own review (sends it back to moderation) |
| PATCH | `/api/Reviews/{id}/approval` | Admin only | Approve (publish) or unapprove a review |

The controller has `[Authorize(Roles = "User,Admin")]` at class level. `GetAll` and `SetApproval` also carry `[Authorize(Roles = "Admin")]`. **No endpoint is `[AllowAnonymous]`**, so every call, including the product-page list, needs a signed-in User or Admin. Shared rules for routing, JSON, dates, paging, auth and error shapes are in [README → Conventions](README.md#conventions).

## Models

### ReviewResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | |
| `userId` | string (uuid) | no | The author. |
| `productId` | string (uuid) | no | Reviews belong to the product, not a variant. All variants share one set of reviews. |
| `orderId` | string (uuid) | no | The purchase that allows the review. Every review has one, so every review is a verified purchase. |
| `rating` | number (integer) | no | 1–5 inclusive. |
| `comment` | string | yes | `null` when none was given. Stored trimmed. A whitespace-only comment is stored as `null`. |
| `isApproved` | boolean | no | `false` on every new review and after every edit. Only `PATCH …/approval` sets it to `true`. |
| `createdAt` | string (date-time, UTC) | no | Every write answers with the review re-read from the database, so in practice these timestamps have no `Z`. Parse both forms anyway, see [Dates and times](README.md#dates-and-times). |
| `updatedAt` | string (date-time, UTC) | yes | Set by an edit and by an approval change. |
| `createdById` | string (uuid) | no | Same as `userId` for reviews created through the API. |
| `updatedById` | string (uuid) | yes | The author after an edit, the admin after an approval change. |

The author's name and the product details are **not** included. The response contains only ids.

### ReviewListResponse

`{ "totalCount": number, "data": ReviewResponse[] }`. See [paging](README.md#paging-sorting-filtering).

### Enums

**ReviewOrderBy** (query `orderBy`, name or number):

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Default. |
| `UpdatedAt` | 2 | Nullable column: `null`s come first in `Desc` and last in `Asc` (PostgreSQL). |
| `Rating` | 3 | `Desc` puts the best first. |

### State machine

Moderation state is the `isApproved` flag.

| From | To | Triggered by | Endpoint |
|---|---|---|---|
| (none) | `isApproved=false` | Author creates the review | `POST /api/Reviews` |
| `false` | `true` | Admin approves | `PATCH /api/Reviews/{id}/approval` `{ "isApproved": true }` |
| `true` | `false` | Admin unapproves | `PATCH /api/Reviews/{id}/approval` `{ "isApproved": false }` |
| `true` or `false` | `false` | Author edits (any PATCH, even an empty one) | `PATCH /api/Reviews/{id}` |
| `true` or `false` | same value | Admin sets the value it already has. This is allowed and only updates `updatedAt` and `updatedById`. | `PATCH /api/Reviews/{id}/approval` |

### Business rules

- **Who can review:** the caller must have bought the product. The `orderId` sent must be an existing, not soft-deleted order **owned by the caller**, its status must not be `Cancelled` (6), and it must have a non-deleted line whose variant belongs to `productId`. Any other status is enough (Pending, Confirmed, Processing, Shipped, Delivered), so a customer can review before delivery. Variants or products retired since the order still count.
- **One review per product:** each user can have one live review per product, whatever the order. Buying again does not allow a second review. The customer edits the existing one instead. This is enforced by a check (409) and by a unique index on (`UserId`, `ProductId`) filtered to non-deleted rows.
- **Rating range:** integer 1–5 inclusive, checked by the validator and again in the service.
- **What shows before approval:** unapproved reviews appear only in `GET /api/Reviews` (admin), `GET /api/Reviews/me` (author), and `GET /api/Reviews/{id}` (author or admin). `GET /api/Reviews/product/{productId}` always forces `isApproved=true`. No endpoint returns an average rating or review count per product. Build any aggregate from the list, keeping in mind that it is paged.
- **Admins** follow the same rules when creating: the review is written under the admin's own user id, and the order must belong to the admin. Admins cannot edit other people's reviews. They can only approve or unapprove them.

## Endpoints

### GET /api/Reviews

Every review, approved or not. Use `isApproved=false` for the moderation queue. Soft-deleted reviews are never returned.

**Access:** Admin only.

**Query params:**

| Param | Type | Notes |
|---|---|---|
| `reviewId` | string (uuid) | Exact match. |
| `userId` | string (uuid) | Exact match on the author. |
| `productId` | string (uuid) | Exact match. |
| `orderId` | string (uuid) | Exact match. |
| `isApproved` | boolean | `true` = approved only, `false` = unapproved only, omitted = both. |
| `minRating` | number | `rating >= minRating`. Not validated. |
| `maxRating` | number | `rating <= maxRating`. Not validated. |
| `createdFrom` | string (date-time) | `createdAt >= createdFrom` (inclusive), UTC. |
| `createdTo` | string (date-time) | `createdAt <= createdTo` (inclusive). A date-only value means midnight at the start of that day. |
| `orderBy` | ReviewOrderBy | Default `CreatedAt`. |
| `orderByDirection` | `Asc`=0 / `Desc`=1 | Default `Desc`. |
| `page` | number | 1-based. `<= 0` becomes 1. |
| `pageSize` | number | Default 10. `<= 0` becomes 10. Maximum 200; larger values are clamped. |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always, for an admin | `ReviewListResponse` |
| 400 | Unbindable query value | ProblemDetails |
| 401 / 403 | No token / not Admin | empty |

```json
{
  "totalCount": 1,
  "data": [
    {
      "id": "9d0f7a4e-3b2c-4d1e-8f6a-5b4c3d2e1f00",
      "userId": "a1b2c3d4-0000-4000-8000-000000000001",
      "productId": "5e6f7a8b-9c0d-4e1f-a2b3-c4d5e6f7a8b9",
      "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
      "rating": 4,
      "comment": "Fits well, colour slightly darker than the photo.",
      "isApproved": false,
      "createdAt": "2026-09-22T12:30:00.000",
      "updatedAt": null,
      "createdById": "a1b2c3d4-0000-4000-8000-000000000001",
      "updatedById": null
    }
  ]
}
```

### GET /api/Reviews/product/{productId}

The approved reviews of one product, for the product page. `productId` from the path and `isApproved=true` always replace any query values. The other filters (`userId`, `orderId`, `reviewId`, `minRating`, `maxRating`, dates, sort, paging) are applied as sent. The product's existence is not checked: an unknown or deleted product returns `{ "totalCount": 0, "data": [] }`.

**Access:** User or Admin (signed in). **Anonymous visitors get 401.**

**Path params:** `productId`, string (uuid). `:guid` constraint. A non-uuid value gives 404 with an empty body.

**Query params:** Same as [GET /api/Reviews](#get-apireviews). `productId` and `isApproved` are ignored.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always | `ReviewListResponse` (approved only) |
| 400 | Unbindable query value | ProblemDetails |
| 401 | No or invalid token | empty |
| 404 | Non-uuid `productId` | empty |

### GET /api/Reviews/me

Every review the caller wrote, approved or not. This is the only list where authors can see their own reviews that are still waiting for approval. `userId` is always replaced with the caller's id.

**Access:** User or Admin.

**Query params:** Same as [GET /api/Reviews](#get-apireviews). `userId` is ignored. `isApproved` can be used to split published from pending.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always | `ReviewListResponse` |
| 400 | Unbindable query value | ProblemDetails |
| 401 | No or invalid token | empty |

### GET /api/Reviews/{id}

An approved review is returned to any signed-in user. An unapproved review is returned only to its author or an admin. Anyone else gets **404, not 403**, so strangers cannot tell whether a hidden review exists.

**Access:** User or Admin. Unapproved reviews: owner or Admin.

**Path params:** `id`, string (uuid). `:guid` constraint.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Approved review, or unapproved review requested by its author or an admin | `ReviewResponse` |
| 401 | No or invalid token | empty |
| 404 | No such review (or soft-deleted), or unapproved and not yours | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` ([Errors](README.md#errors) shape 4). The two cases look identical |
| 404 | Non-uuid `id` (route mismatch) | Empty |

### POST /api/Reviews

Creates a review by the caller. The new review is always `isApproved: false`.

**Access:** User or Admin. The author is always the caller.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `productId` | string (uuid) | yes | Must be present in the JSON. |
| `orderId` | string (uuid) | yes | Must be present. The caller's order that contained the product. The client has to supply it; the server does not work it out. |
| `rating` | number (integer) | yes | Must be present. 1–5. |
| `comment` | string \| null | no | Omitted, `null`, or whitespace-only are all stored as `null`. Otherwise trimmed. |

```json
{
  "productId": "5e6f7a8b-9c0d-4e1f-a2b3-c4d5e6f7a8b9",
  "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
  "rating": 4,
  "comment": "Fits well, colour slightly darker than the photo."
}
```

**Validation** (400, bare JSON array of messages):

- `productId` is the empty uuid: `"ProductId is required."`
- `orderId` is the empty uuid: `"OrderId is required."`
- `rating` is not between 1 and 5: `"Rating must be between 1 and 5."`
- `comment` is longer than 2000 characters (checked before trimming): `"Comment cannot exceed 2000 characters."`

**Service checks, in this order** (after validation passes):

1. The product exists. Soft-deleted products still count as existing. Otherwise 404 `"Product with ID {productId} not found"`.
2. The rating is 1–5. Otherwise 400 `"Rating must be between 1 and 5, but was {rating}."` The validator already catches this, so it is unreachable in practice.
3. The order exists and is not soft-deleted. Otherwise 404 `"Order with ID {orderId} not found"`.
4. The order belongs to the caller. Otherwise 404 `"Order with ID {orderId} not found"` (the same message, so the order's existence is not revealed).
5. The order is not cancelled. Otherwise 400 `"Order {orderNumber} was cancelled, so nothing on it can be reviewed."`
6. The order contains the product. Otherwise 400 `"Order {orderNumber} does not include the product being reviewed."`
7. The caller has not already reviewed this product. Otherwise 409 `"Product {productId} has already been reviewed by this customer. Edit review {existingReviewId} instead."`

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Created. The `Location` header points to `/api/Reviews/{id}` | `ReviewResponse` with `isApproved: false` |
| 400 | Validator failure | e.g. `["Rating must be between 1 and 5."]` |
| 400 | A required field is missing or `null`, wrong type, or malformed JSON | ProblemDetails |
| 400 | Order cancelled / order does not include the product | `{ "message": "..." }` (see above) |
| 401 | No or invalid token | empty |
| 404 | Product not found / order not found or not the caller's | `{ "message": "..." }` |
| 409 | Already reviewed | `{ "message": "Product {productId} has already been reviewed by this customer. Edit review {id} instead." }` |
| 500 | Two creates for the same user and product race past the check and hit the unique index | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` |

```json
{
  "id": "9d0f7a4e-3b2c-4d1e-8f6a-5b4c3d2e1f00",
  "userId": "a1b2c3d4-0000-4000-8000-000000000001",
  "productId": "5e6f7a8b-9c0d-4e1f-a2b3-c4d5e6f7a8b9",
  "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
  "rating": 4,
  "comment": "Fits well, colour slightly darker than the photo.",
  "isApproved": false,
  "createdAt": "2026-09-22T12:30:00.000",
  "updatedAt": null,
  "createdById": "a1b2c3d4-0000-4000-8000-000000000001",
  "updatedById": null
}
```

### PATCH /api/Reviews/{id}

The author edits their own rating and/or comment. **Every successful call sets `isApproved` back to `false`**, even if nothing changed. The product and order cannot be changed. Admins cannot edit reviews they did not write.

**Access:** The author only. An admin who is not the author gets 404.

**Path params:** `id`, string (uuid). `:guid` constraint.

**Request body** (both optional):

| Field | Type | Notes |
|---|---|---|
| `rating` | number \| null | Omitted or `null` keeps the current rating. Otherwise 1–5. |
| `comment` | string \| null | Omitted or `null` keeps the current comment. **A blank or whitespace-only string also keeps the current comment**; it does not clear it. Otherwise trimmed and stored. |

```json
{ "rating": 5 }
```

**Validation** (400, bare JSON array):

- `rating` is given and not between 1 and 5: `"Rating must be between 1 and 5."`
- `comment` is longer than 2000 characters: `"Comment cannot exceed 2000 characters."`

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated (now unapproved) | `ReviewResponse` with `isApproved: false` |
| 400 | Validator failure | bare array |
| 400 | Malformed JSON / wrong types | ProblemDetails |
| 400 | Rating out of range (service check). Unreachable via the validator | `{ "message": "Rating must be between 1 and 5, but was {rating}." }` |
| 401 | No or invalid token | empty |
| 404 | Non-uuid `id` | empty |
| 404 | Review not found, soft-deleted, **or not the caller's** | `{ "message": "Review with ID {id} not found" }` |

### PATCH /api/Reviews/{id}/approval

Publishes (`true`) or unpublishes (`false`) a review. It works in both directions, and setting the value it already has is allowed. The review's content is unchanged.

**Access:** Admin only.

**Path params:** `id`, string (uuid). `:guid` constraint.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `isApproved` | boolean | yes | Must be present and not `null`. |

```json
{ "isApproved": true }
```

**Validation:** This endpoint has no body validator. A missing, `null` or non-boolean `isApproved` fails model binding.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated | `ReviewResponse` |
| 400 | `isApproved` missing, `null`, wrong type, or malformed JSON | ProblemDetails |
| 401 / 403 | No token / not Admin | empty |
| 404 | Non-uuid `id` | empty |
| 404 | Review not found (or soft-deleted) | `{ "message": "Review with ID {id} not found" }` |

## Known quirks

- **Product reviews are not public.** `GET /api/Reviews/product/{productId}` and `GET /api/Reviews/{id}` require a signed-in User or Admin, because no action is `[AllowAnonymous]`. Anonymous visitors on a product page get 401.
- **Any author PATCH unpublishes the review**, including an empty `{}` or a body with the same values. The frontend should warn the author before saving, and send nothing when nothing changed.
- **A comment cannot be removed by editing.** In `PATCH /api/Reviews/{id}`, `null`, `""` and whitespace all mean "keep the current comment". Only a non-blank string replaces it.
- **Soft-deleted products can be reviewed.** The product check uses `ProductsRepository.FindById`, which does not filter `DeletedAt`, and `ContainsProduct` deliberately ignores retired variants. A customer can still review a product removed from the catalogue after they bought it.
- **Reviews are allowed before delivery.** Any order status except `Cancelled` qualifies, including `Pending`. A customer can review a product whose order is still unpaid, then cancel the order, and the review stays.
- **The product list honours the other filters.** Callers of `GET /api/Reviews/product/{productId}` can still filter approved reviews by `userId`, `orderId`, `reviewId` or rating.
- **Duplicate-review race.** Two simultaneous creates for the same user and product can both pass the check. The second then hits the unique index and returns 500 instead of 409.
- **`minRating` / `maxRating` are not validated.** `minRating > maxRating` simply returns an empty list.
- **No rating aggregate.** There is no average or count endpoint. A client that computes one from a paged list must page through everything, at most 200 reviews at a time.

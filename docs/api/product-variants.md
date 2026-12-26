# Product variants

A variant is the sellable unit of a product: one SKU (size, colour, pack) with an optional own price and barcode. Carts, orders and stock rows all point at a variant, not at a product. This controller is the admin back-office view. Shoppers see variants embedded in [product responses](products.md), because every endpoint here is admin only.

**Base path:** `/api/ProductVariants`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/ProductVariants` | Admin only | List variants (paged, filterable) |
| GET | `/api/ProductVariants/{id}` | Admin only | One variant |
| POST | `/api/ProductVariants` | Admin only | Create a variant for a product |
| PATCH | `/api/ProductVariants/{productVariantId}` | Admin only | Partial update (SKU, price, barcode, active flag) |
| DELETE | `/api/ProductVariants/{productVariantId}` | Admin only | Soft-delete a variant that has no stock row |

The two GET actions are marked `User,Admin`, but the controller is marked `Admin`, so both must pass and a `User` token gets **403** (see [Authentication](README.md#authentication)).

## Models

### ProductVariantResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | Typed as `string` in C# |
| `productId` | string (uuid) | no | |
| `productName` | string | yes | Name of the owning product, read live. Filled on every endpoint here and inside product responses; `null` only if the product row can't be loaded |
| `sku` | string | no | 3–50 characters. Unique among non-deleted variants (exact, **case-sensitive** comparison) |
| `price` | number (decimal) | yes | Own price. `null` = use the product's `price` (the cart falls back this way, see [carts.md](carts.md#price-computation)) |
| `barcode` | string | yes | 6–50 characters when validated. Not unique |
| `isActive` | boolean | no | Defaults to `true`. An inactive variant can't be added to a cart (409) |
| `createdAt` | string (date-time, UTC) | no | See [Dates and times](README.md#dates-and-times) for when a `Z` is present |
| `updatedAt` | string (date-time, UTC) | yes | |
| `createdById` | string | no | User id from the creator's token |
| `updatedById` | string | yes | User id of the last PATCH |

### ProductVariantListResponse

`{ totalCount: number, data: ProductVariantResponse[] }`, see [Paging](README.md#paging-sorting-filtering).

### Enums

**ProductVariantOrderBy** (query string only, so the name or the number works, case-insensitive)

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Sort by creation time (default) |
| `Sku` | 2 | Sort by SKU |
| `Price` | 3 | Sort by the variant's own `price` (not the product fallback) |

## Endpoints

### GET /api/ProductVariants

Lists non-deleted variants, each with `productName`.

**Access:** Admin only.

**Query params:**

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `productVariantId` | string (uuid) | no | | Exact match on `id` |
| `productId` | string (uuid) | no | | Exact match: the variants of one product |
| `sku` | string | no | | Case-insensitive **contains** match on `sku` |
| `barcode` | string | no | | Case-insensitive **contains** match on `barcode`. Variants without a barcode never match |
| `price` | number | no | | **Exact** equality on the variant's own `price` |
| `isActive` | boolean | no | | `true`/`false`: exact match |
| `orderBy` | `ProductVariantOrderBy` | no | `CreatedAt` | `CreatedAt`/`1`, `Sku`/`2`, `Price`/`3`. Other values → 400 ProblemDetails |
| `orderByDirection` | `Asc`\|`Desc` (0\|1) | no | `Desc` | |
| `page` | number | no | 1 | See [Paging](README.md#paging-sorting-filtering) |
| `pageSize` | number | no | 10 | Maximum 200; larger values are clamped |

Filters are combined with AND.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always, for an admin | `ProductVariantListResponse` |
| 400 | Unbindable query value (e.g. `productId=abc`, `isActive=maybe`) | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role (including `User`) | empty |

```json
{
  "totalCount": 1,
  "data": [
    {
      "id": "664f535e-60b6-49fe-9beb-96f87c63e794",
      "productId": "3b2f0001-0000-4000-8000-000000000001",
      "productName": "Moisture Repair Cream",
      "sku": "MRC-50ML",
      "price": 12.5,
      "barcode": "123456",
      "isActive": true,
      "createdAt": "2026-09-24T14:07:01.468104",
      "updatedAt": null,
      "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
      "updatedById": null
    }
  ]
}
```

---

### GET /api/ProductVariants/{id}

Returns one non-deleted variant with `productName`.

**Access:** Admin only.

**Path params:** `id` — string (uuid), required. No `:guid` constraint: non-GUID → 400 ProblemDetails (`errors.id`).

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found | `ProductVariantResponse` |
| 400 | `id` not a GUID | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | No such variant, or soft-deleted | ProblemDetails `{ "type", "title": "Not Found", "status": 404, "traceId" }`, no `message` ([Errors](README.md#errors) shape 4) |

---

### POST /api/ProductVariants

Creates a variant under an existing product. Checks run in this order: product exists → SKU is free → insert.

**Access:** Admin only.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `productId` | string (uuid) | yes | Must be present in the JSON (C# `required`). The all-zero GUID is rejected by the validator |
| `sku` | string | yes | Must be present and not `null` |
| `price` | number \| null | no | Own price; `null`/omitted = fall back to the product's price |
| `barcode` | string \| null | no | |
| `isActive` | boolean \| null | no | `null`/omitted = `true` |

```json
{ "productId": "3b2f0001-0000-4000-8000-000000000001", "sku": "MRC-50ML", "price": 12.5, "barcode": "123456" }
```

**Validation** (`CreateProductVariantRequestValidator`; every failing rule is reported, in this order):

| Field | Rule | Message |
|---|---|---|
| `productId` | not the empty GUID | `ProductId is required.` |
| `sku` | not empty | `'Sku' must not be empty.` (FluentValidation default text) |
| `sku` | not whitespace | `Sku cannot be empty or whitespace.` |
| `sku` | length ≥ 3 | `Sku must be at least 3 characters long.` |
| `sku` | length ≤ 50 | `Sku cannot exceed 50 characters.` |
| `price` | > 0 (when not null) | `Price must be greater than 0.` |
| `barcode` | length ≥ 6 (when not null/whitespace) | `Barcode must be at least 6 characters long.` |
| `barcode` | length ≤ 50 (when not null/whitespace) | `Barcode cannot exceed 50 characters.` |

Example: `{"productId":"…","sku":"ab","price":0,"barcode":"123"}` → `["Sku must be at least 3 characters long.","Price must be greater than 0.","Barcode must be at least 6 characters long."]`.

Checked before the validator (ProblemDetails): `productId` or `sku` missing from the JSON → `errors.$` "JSON deserialization for type 'RestApi.ProductVariants.CreateProductVariantRequest' was missing required properties including: 'productId'."; `"sku": null` → `errors: { "Sku": ["The Sku field is required."] }`.

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Created. `Location: /api/ProductVariants/{id}` (absolute URL) | `ProductVariantResponse` (with `productName`) |
| 400 | Validator failure | Bare array |
| 400 | Malformed JSON, required field missing, `sku: null`, non-GUID `productId` | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | Product doesn't exist | `{ "message": "Product with ID {productId} not found" }` |
| 409 | A non-deleted variant already has exactly this SKU | `{ "message": "Product variant with SKU {sku} already exists" }` |
| 415 | No body / wrong content type | ProblemDetails |
| 500 | The SKU belongs to a **soft-deleted** variant, or two creates with the same SKU raced (unique index violation) | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` header |

```json
{
  "id": "664f535e-60b6-49fe-9beb-96f87c63e794",
  "productId": "3b2f0001-0000-4000-8000-000000000001",
  "productName": "Moisture Repair Cream",
  "sku": "MRC-50ML",
  "price": 12.5,
  "barcode": "123456",
  "isActive": true,
  "createdAt": "2026-09-24T14:07:01.4681045Z",
  "updatedAt": null,
  "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
  "updatedById": null
}
```

---

### PATCH /api/ProductVariants/{productVariantId}

Partial update. The product a variant belongs to can't be changed. `updatedAt`/`updatedById` are always set, even for `{}`.

**Access:** Admin only.

**Path params:** `productVariantId` — string (uuid), required. Non-GUID → 400 ProblemDetails.

**Request body** (every field optional; `null` or omitted = leave unchanged):

| Field | Type | Notes |
|---|---|---|
| `sku` | string \| null | If it differs from the current SKU (exact comparison), it must be free among non-deleted variants |
| `price` | number \| null | **Cannot be cleared** back to "use product price": `null` means keep |
| `barcode` | string \| null | **Cannot be cleared**: `null` means keep, `""` fails the min-length rule |
| `isActive` | boolean \| null | `false` hides the variant from purchase (cart add → 409) but it still appears in product responses |

```json
{ "isActive": false }
```

**Validation** (`UpdateProductVariantRequestValidator`, rules run only when the field is not `null`):

| Field | Rule | Message |
|---|---|---|
| `sku` | not whitespace | `Sku cannot be empty or whitespace.` |
| `sku` | length ≥ 3 | `Sku must be at least 3 characters long.` |
| `sku` | length ≤ 50 | `Sku cannot exceed 50 characters.` |
| `price` | > 0 | `Price must be greater than 0.` |
| `barcode` | length ≥ 6 | `Barcode must be at least 6 characters long.` |
| `barcode` | length ≤ 50 | `Barcode cannot exceed 50 characters.` |

Example: `{"sku":"","barcode":""}` → `["Sku cannot be empty or whitespace.","Sku must be at least 3 characters long.","Barcode must be at least 6 characters long."]`.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated | `ProductVariantResponse` |
| 400 | Validator failure | Bare array |
| 400 | Malformed JSON, non-GUID id, `null` body | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | No such variant, or soft-deleted | `{ "message": "Product variant with ID {productVariantId} not found" }` |
| 409 | New SKU taken by another non-deleted variant | `{ "message": "Product variant with SKU {sku} already exists" }` |
| 415 | No body / wrong content type | ProblemDetails |
| 500 | New SKU belongs to a soft-deleted variant, or a race on the unique index | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` |

---

### DELETE /api/ProductVariants/{productVariantId}

Soft-deletes the variant. It then disappears from this controller and from product responses. Existing cart lines and order items that point at it are left alone. A variant with a live stock row can't be deleted: delete its row with [`DELETE /api/Inventories/{id}`](inventories.md) first.

**Access:** Admin only.

**Path params:** `productVariantId` — string (uuid), required. Non-GUID → 400 ProblemDetails.

**Responses:**

| Status | When | Body |
|---|---|---|
| 204 | Deleted | empty |
| 400 | Non-GUID id | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | No such variant, or already deleted | ProblemDetails `{ "type", "title": "Not Found", "status": 404, "traceId" }`, no `message` (shape 4) |
| 409 | The variant has a non-deleted stock row | `{ "message": "Product variant {sku} still has stock. Delete its stock row first." }` (the row blocks deletion even when its quantity is 0) |

## Known quirks

- **All reads are admin only.** The `User,Admin` on the GET actions is cancelled out by the class-level `Admin`. Shoppers can only see variants through `GET /api/Products` / `GET /api/Products/{id}`.
- **A deleted variant's SKU can't be reused.** The database unique index on `Sku` is **not** filtered by `DeletedAt`, but the service's availability check ignores deleted rows. Reusing such a SKU passes the check and then fails in the database with **500** `An unexpected error occurred.` instead of a 409.
- **SKU uniqueness is case-sensitive.** `abc-1` and `ABC-1` can coexist, while the `sku` search filter is case-insensitive.
- **`price` and `barcode` can't be cleared** once set (PATCH treats `null` as "keep"). On create, a whitespace-only `barcode` skips validation and is stored.
- **Two 404 shapes.** GET by id and DELETE answer ProblemDetails with no `message` (`return NotFound()`); POST and PATCH answer `{ "message" }` from the service. Decide on the status code.
- **A variant can be created under any product row**, because product existence doesn't check `DeletedAt` (products can't be deleted through the API anyway).
- **`orderBy=Price` with `Desc`** lists variants with a `null` price (those falling back to the product price) first. There's no secondary sort key.
- **Search wildcards aren't escaped** in `sku`/`barcode` (`%`, `_`).

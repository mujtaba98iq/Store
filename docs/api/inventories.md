# Inventories

A stock row holds how many units of one product variant the shop has (`quantity`), how many of those are held by placed orders (`reservedQuantity`), and what's left to sell (`availableQuantity`). There is at most one live row per variant. Admins manage rows here. Checkout reserves stock against these rows (see [orders.md](orders.md)). A variant with no row counts as having no stock.

**Base path:** `/api/Inventories`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Inventories` | Admin only | List stock rows (paged, filterable) |
| GET | `/api/Inventories/{id}` | Admin only | One stock row by id |
| GET | `/api/Inventories/product-variant/{productVariantId}` | Admin only | The stock row of one variant |
| POST | `/api/Inventories` | Admin only | Create the stock row for a variant |
| PATCH | `/api/Inventories/{inventoryId}` | Admin only | Change quantity and/or reserved quantity |
| DELETE | `/api/Inventories/{inventoryId}` | Admin only | Soft-delete a stock row |

The three GET actions are marked `User,Admin` inside an `Admin` controller, so a `User` token gets **403** (see [Authentication](README.md#authentication)). No endpoint exposes stock to shoppers.

## Models

### InventoryResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | Typed as `string` in C# |
| `productVariantId` | string (uuid) | no | |
| `sku` | string | yes | SKU of the variant, read live. Filled on every endpoint; `null` only if the variant row can't be loaded |
| `quantity` | number (int) | no | Units on hand, ≥ 0 |
| `reservedQuantity` | number (int) | no | Units held by orders, 0 ≤ `reservedQuantity` ≤ `quantity` |
| `availableQuantity` | number (int) | no | Computed: `quantity - reservedQuantity`. Not stored |
| `createdAt` | string (date-time, UTC) | no | See [Dates and times](README.md#dates-and-times) for when a `Z` is present |
| `updatedAt` | string (date-time, UTC) | yes | Changes on PATCH, and when checkout or order status changes move stock |
| `createdById` | string | no | User id from the creator's token |
| `updatedById` | string | yes | |

### InventoryListResponse

`{ totalCount: number, data: InventoryResponse[] }`, see [Paging](README.md#paging-sorting-filtering).

### Enums

**InventoryOrderBy** (query string only, so the name or the number works, case-insensitive)

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Sort by creation time (default) |
| `Quantity` | 2 | Sort by `quantity` |
| `ReservedQuantity` | 3 | Sort by `reservedQuantity` |
| `AvailableQuantity` | 4 | Sort by `quantity - reservedQuantity` |
| `UpdatedAt` | 5 | Sort by `updatedAt` (rows never updated have `null`) |
| `Sku` | 6 | Sort by the variant's SKU |

## Endpoints

### GET /api/Inventories

Lists non-deleted stock rows, each with the variant's `sku`.

**Access:** Admin only.

**Query params:**

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `inventoryId` | string (uuid) | no | | Exact match on `id` |
| `productVariantId` | string (uuid) | no | | Exact match |
| `sku` | string | no | | Case-insensitive **contains** match on the variant's SKU |
| `minQuantity` | number (int) | no | | `quantity >= minQuantity` (inclusive). Filters on `quantity`, not `availableQuantity` |
| `maxQuantity` | number (int) | no | | `quantity <= maxQuantity` (inclusive) |
| `isAvailable` | boolean | no | | `true` → `availableQuantity > 0`. `false` → `availableQuantity <= 0` (sold out, including fully reserved rows) |
| `orderBy` | `InventoryOrderBy` | no | `CreatedAt` | Values 1–6 above. Other values → 400 ProblemDetails |
| `orderByDirection` | `Asc`\|`Desc` (0\|1) | no | `Desc` | |
| `page` | number | no | 1 | See [Paging](README.md#paging-sorting-filtering) |
| `pageSize` | number | no | 10 | Maximum 200; larger values are clamped |

Filters are combined with AND. For a "low stock" view use `orderBy=AvailableQuantity&orderByDirection=Asc`.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always, for an admin | `InventoryListResponse` |
| 400 | Unbindable query value (e.g. `minQuantity=x`, `isAvailable=maybe`) | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role (including `User`) | empty |

```json
{
  "totalCount": 1,
  "data": [
    {
      "id": "7b00eb9a-8459-461f-a11b-210472146f67",
      "productVariantId": "664f535e-60b6-49fe-9beb-96f87c63e794",
      "sku": "MRC-50ML",
      "quantity": 10,
      "reservedQuantity": 2,
      "availableQuantity": 8,
      "createdAt": "2026-09-24T14:07:01.634796",
      "updatedAt": "2026-09-24T14:07:01.729659",
      "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
      "updatedById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c"
    }
  ]
}
```

---

### GET /api/Inventories/{id}

Returns one non-deleted stock row.

**Access:** Admin only.

**Path params:** `id` — string (uuid), required. No `:guid` constraint: non-GUID → 400 ProblemDetails (`errors.id`).

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found | `InventoryResponse` |
| 400 | `id` not a GUID | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | No such row, or soft-deleted | ProblemDetails `{ "type", "title": "Not Found", "status": 404, "traceId" }`, no `message` ([Errors](README.md#errors) shape 4) |

---

### GET /api/Inventories/product-variant/{productVariantId}

Returns the live stock row of a variant. A 404 here means "this variant has never been stocked, or its row was deleted", which checkout treats as zero stock.

**Access:** Admin only.

**Path params:** `productVariantId` — string (uuid), required. Non-GUID → 400 ProblemDetails (`errors.productVariantId`).

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found | `InventoryResponse` |
| 400 | Not a GUID | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | The variant has no live stock row (also when the variant doesn't exist) | ProblemDetails `{ "type", "title": "Not Found", "status": 404, "traceId" }`, no `message` (shape 4) |

---

### POST /api/Inventories

Creates the stock row for a variant. Checks run in this order: variant exists and isn't deleted → variant has no live row yet → quantities are consistent → insert.

**Access:** Admin only.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `productVariantId` | string (uuid) | yes | Must be present in the JSON (C# `required`). The all-zero GUID is rejected by the validator |
| `quantity` | number (int) \| null | no | Default `0` |
| `reservedQuantity` | number (int) \| null | no | Default `0`. Normally left out: reservations are made by checkout |

```json
{ "productVariantId": "664f535e-60b6-49fe-9beb-96f87c63e794", "quantity": 25 }
```

**Validation** (`CreateInventoryRequestValidator`; every failing rule is reported):

| Field | Rule | Message |
|---|---|---|
| `productVariantId` | not the empty GUID | `ProductVariantId is required.` |
| `quantity` | ≥ 0 (when sent) | `Quantity cannot be negative.` |
| `reservedQuantity` | ≥ 0 (when sent) | `ReservedQuantity cannot be negative.` |
| `reservedQuantity` | ≤ `quantity` (missing `quantity` counts as 0; checked when `reservedQuantity` is sent) | `ReservedQuantity cannot be greater than Quantity.` |

Example: `{"productVariantId":"…","reservedQuantity":1}` → `["ReservedQuantity cannot be greater than Quantity."]`.

Missing `productVariantId` in the JSON → ProblemDetails `errors.$` "JSON deserialization for type 'RestApi.Inventories.CreateInventoryRequest' was missing required properties including: 'productVariantId'."

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Created. `Location: /api/Inventories/{id}` (absolute URL) | `InventoryResponse` (with `sku`) |
| 400 | Validator failure | Bare array |
| 400 | Malformed JSON, `productVariantId` missing or not a GUID | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | Variant doesn't exist or is soft-deleted | `{ "message": "Product variant with ID {productVariantId} not found" }` |
| 409 | The variant already has a live stock row | `{ "message": "Inventory with SKU {sku} already exists" }`. Use PATCH on the existing row (find it with `GET /product-variant/{id}`) |
| 415 | No body / wrong content type | ProblemDetails |
| 500 | Two creates for the same variant raced (filtered unique index) | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` |

```json
{
  "id": "7b00eb9a-8459-461f-a11b-210472146f67",
  "productVariantId": "664f535e-60b6-49fe-9beb-96f87c63e794",
  "sku": "MRC-50ML",
  "quantity": 25,
  "reservedQuantity": 0,
  "availableQuantity": 25,
  "createdAt": "2026-09-24T14:07:01.6347968Z",
  "updatedAt": null,
  "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
  "updatedById": null
}
```

---

### PATCH /api/Inventories/{inventoryId}

Sets absolute values (these are not deltas). The invariant `0 ≤ reservedQuantity ≤ quantity` is checked against the **merged** row (sent values over stored values), so lowering only `quantity` below the stored `reservedQuantity` is refused. `updatedAt`/`updatedById` are always set, even for `{}`.

**Access:** Admin only.

**Path params:** `inventoryId` — string (uuid), required. Non-GUID → 400 ProblemDetails.

**Request body** (both optional; `null` or omitted = leave unchanged):

| Field | Type | Notes |
|---|---|---|
| `quantity` | number (int) \| null | New units on hand |
| `reservedQuantity` | number (int) \| null | Overwrites the reservation count kept by checkout. Change it only to correct data |

```json
{ "quantity": 40 }
```

**Validation** (`UpdateInventoryRequestValidator`):

| Field | Rule | Message |
|---|---|---|
| `quantity` | ≥ 0 (when sent) | `Quantity cannot be negative.` |
| `reservedQuantity` | ≥ 0 (when sent) | `ReservedQuantity cannot be negative.` |
| `reservedQuantity` | ≤ `quantity` (only when **both** are sent) | `ReservedQuantity cannot be greater than Quantity.` |

Then the service checks the merged values (400, `{ "message" }`):

| Condition | Message |
|---|---|
| merged `reservedQuantity` > merged `quantity` (e.g. only `quantity` sent, below the stored reservation) | `ReservedQuantity ({reserved}) cannot be greater than Quantity ({quantity}).` e.g. `ReservedQuantity (2) cannot be greater than Quantity (1).` |

(The service also has `Quantity cannot be negative.` / `ReservedQuantity cannot be negative.`, but the validator always catches those first, as a bare array.)

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated | `InventoryResponse` |
| 400 | Validator failure | Bare array |
| 400 | Merged values inconsistent | `{ "message": "ReservedQuantity (2) cannot be greater than Quantity (1)." }` |
| 400 | Malformed JSON, non-GUID id, `null` body | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | No such row, or soft-deleted | `{ "message": "Inventory with ID {inventoryId} not found" }` |
| 415 | No body / wrong content type | ProblemDetails |

```json
{
  "id": "7b00eb9a-8459-461f-a11b-210472146f67",
  "productVariantId": "664f535e-60b6-49fe-9beb-96f87c63e794",
  "sku": "MRC-50ML",
  "quantity": 40,
  "reservedQuantity": 2,
  "availableQuantity": 38,
  "createdAt": "2026-09-24T14:07:01.634796",
  "updatedAt": "2026-09-24T14:20:11.7296591Z",
  "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
  "updatedById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c"
}
```

---

### DELETE /api/Inventories/{inventoryId}

Soft-deletes the stock row. The variant then counts as unstocked and can be given a new row with POST (the unique index ignores deleted rows). Deleting the row is also the prerequisite for deleting its variant ([product-variants.md](product-variants.md)). Nothing checks outstanding `reservedQuantity`.

**Access:** Admin only.

**Path params:** `inventoryId` — string (uuid), required. Non-GUID → 400 ProblemDetails.

**Responses:**

| Status | When | Body |
|---|---|---|
| 204 | Deleted | empty |
| 400 | Non-GUID id | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | No such row, or already deleted | ProblemDetails `{ "type", "title": "Not Found", "status": 404, "traceId" }`, no `message` (shape 4) |

## Known quirks

- **Stock isn't visible to shoppers.** Every endpoint is admin only (the class-level `Admin` cancels the action-level `User,Admin`), and product/variant responses carry no stock field. The storefront can't show "in stock / sold out"; customers find out at checkout (409 from `InsufficientStockException`). Product `quantity` is unrelated (see [products.md](products.md)).
- **A row can be deleted while units are reserved.** DELETE doesn't check `reservedQuantity`, so orders holding reservations lose their stock row. When such an order is later settled or cancelled, `OrderService` finds no live row and silently skips the stock movement, and a replacement row created with POST starts without those reservations.
- **Two 404 shapes.** Both GETs and DELETE answer ProblemDetails with no `message` (`return NotFound()`); POST and PATCH answer `{ "message" }` from the service. Decide on the status code.
- **Two different 400 shapes for the same rule.** "Reserved more than quantity" is a bare array (`ReservedQuantity cannot be greater than Quantity.`) when both fields are in the request, but a `{ "message" }` with numbers when only one is sent. Handle both.
- **`orderBy=UpdatedAt` with `Desc`** lists never-updated rows (`updatedAt: null`) first (PostgreSQL sorts NULLs first descending). No sort key has a tie-breaker.
- **`minQuantity`/`maxQuantity` filter on `quantity`, not `availableQuantity`.** Use `isAvailable` or `orderBy=AvailableQuantity` for sellable stock.
- **Search wildcards aren't escaped** in `sku` (`%`, `_`).

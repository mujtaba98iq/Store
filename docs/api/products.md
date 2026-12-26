# Products

A product is the catalogue entry shoppers browse: name, description, a base price and a cover image path, plus its categories, its sellable variants (SKUs) and its uploaded gallery images. The storefront reads products anonymously; admins create and edit them. What a customer actually puts in the cart is a **variant** ([product-variants.md](product-variants.md)); stock lives on [inventories.md](inventories.md).

**Base path:** `/api/Products`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Products` | Public | List products with categories, variants and images (paged, filterable) |
| GET | `/api/Products/{id}` | Public | One product with categories, variants and images |
| POST | `/api/Products` | Admin only | Create a product |
| PATCH | `/api/Products/{productId}` | Admin only | Partial update, including replacing its category set |

There is **no DELETE** endpoint (`DELETE /api/Products/{id}` → 405, empty body).

## Models

### ProductResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | Typed as `string` in C# |
| `name` | string | no | 5–100 characters when set through the API |
| `description` | string | no | 5–1000 characters when set through the API |
| `price` | number (decimal) | yes | Base price. Required > 0 on create, so `null` only for rows written outside the API. Used as the fallback when a variant has no own `price` (the cart does this, see [carts.md](carts.md#price-computation)) |
| `quantity` | number (int) | yes | A free-standing number (≥ 0 on create). **Not stock**: nothing else in the backend reads it. Real stock is per variant in [inventories.md](inventories.md) |
| `imagePath` | string | no | Free text, max 500 characters, **not validated as a URL**. Seeded products use site-relative paths like `/product-images/product-cream.svg`. Unrelated to the uploaded `images` below |
| `createdAt` | string (date-time, UTC) | no | See [Dates and times](README.md#dates-and-times): on POST/PATCH the value set in the request has a `Z`, nested rows read from the database don't |
| `updatedAt` | string (date-time, UTC) | yes | |
| `createdById` | string | no | Always `"1"` for products created through the API (hard-coded, see quirks). `"seed"` for seeded products |
| `updatedById` | string | yes | Always `"1"` after a PATCH (hard-coded) |
| `categories` | `CategoryResponse[]` | no | Non-deleted categories only. Shape in [categories.md](categories.md#categoryresponse). Order not guaranteed. `[]` when none |
| `variants` | `ProductVariantResponse[]` | no | Non-deleted variants, **active and inactive** (check `isActive`). Shape in [product-variants.md](product-variants.md#productvariantresponse), including `productName`. Order not guaranteed |
| `images` | `ProductImageResponse[]` | no | Non-deleted gallery images. Shape in [product-images.md](product-images.md#productimageresponse). **Order not guaranteed**: sort by `displayOrder` (and pick `isPrimary`) on the client |

### ProductListResponse

`{ totalCount: number, data: ProductResponse[] }`, see [Paging](README.md#paging-sorting-filtering).

### Enums

**ProductOrderBy** (query string only, so the name or the number works, case-insensitive)

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Sort by creation time (default) |
| `Name` | 2 | Sort by name |
| `Price` | 3 | Sort by base `price` |

## Endpoints

### GET /api/Products

Lists products (every product row with no `DeletedAt`; the API itself never deletes products). Each item includes its categories, variants and images as described above.

**Access:** Public (`[AllowAnonymous]`).

**Query params:**

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `name` | string | no | | Case-insensitive **contains** match on `name`. Empty = no filter |
| `description` | string | no | | Case-insensitive **contains** match on `description` |
| `productId` | string (uuid) | no | | Exact match on `id` |
| `price` | number | no | | **Exact** equality on base `price` (no range filter exists) |
| `quantity` | number (int) | no | | **Exact** equality on `quantity` |
| `categoryId` | string (uuid) | no | | Products linked to this category. Does **not** check whether the category is soft-deleted |
| `orderBy` | `ProductOrderBy` | no | `CreatedAt` | `CreatedAt`/`1`, `Name`/`2`, `Price`/`3`. Other values → 400 ProblemDetails |
| `orderByDirection` | `Asc`\|`Desc` (0\|1) | no | `Desc` | |
| `page` | number | no | 1 | See [Paging](README.md#paging-sorting-filtering) |
| `pageSize` | number | no | 10 | Maximum 200; larger values are clamped |

Filters are combined with AND. Variant prices and SKUs are not searchable from here (use [`GET /api/ProductVariants`](product-variants.md), admin only).

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always | `ProductListResponse` |
| 400 | Unbindable query value (e.g. `categoryId=abc`, `price=x`, `orderBy=foo`) | ProblemDetails |

```json
{
  "totalCount": 1,
  "data": [
    {
      "id": "3b2f0001-0000-4000-8000-000000000001",
      "name": "Moisture Repair Cream",
      "description": "Rich barrier cream with squalane and oat lipids for overnight recovery.",
      "price": 67,
      "quantity": 24,
      "imagePath": "/product-images/product-cream.svg",
      "createdAt": "2026-09-01T09:00:00.000000",
      "updatedAt": null,
      "createdById": "seed",
      "updatedById": null,
      "categories": [
        {
          "id": "2a1f0004-0000-4000-8000-000000000004",
          "name": "Moisturisers",
          "description": "Barrier creams for day and night.",
          "createdAt": "2026-09-01T09:00:00.000000",
          "updatedAt": null,
          "createdById": "seed",
          "updatedById": null
        }
      ],
      "variants": [
        {
          "id": "664f535e-60b6-49fe-9beb-96f87c63e794",
          "productId": "3b2f0001-0000-4000-8000-000000000001",
          "productName": "Moisture Repair Cream",
          "sku": "MRC-50ML",
          "price": null,
          "barcode": "6291041500213",
          "isActive": true,
          "createdAt": "2026-09-10T11:00:00.000000",
          "updatedAt": null,
          "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
          "updatedById": null
        }
      ],
      "images": [
        {
          "id": "0f2f8868-e46c-4901-9336-3aa851574f34",
          "productId": "3b2f0001-0000-4000-8000-000000000001",
          "imageUrl": "https://res.cloudinary.com/<cloud>/image/upload/v1727186821/store/product-images/3b2f0001-0000-4000-8000-000000000001/9ea6ef0b01414c87bb58f78be6a66e16.jpg",
          "isPrimary": true,
          "displayOrder": 0,
          "createdAt": "2026-09-10T11:05:00.000000",
          "updatedAt": null,
          "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
          "updatedById": null
        }
      ]
    }
  ]
}
```

---

### GET /api/Products/{id}

Returns one product with its categories, variants and images.

**Access:** Public (`[AllowAnonymous]`).

**Path params:**

| Name | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | No `:guid` constraint: non-GUID → 400 ProblemDetails (`errors.id`) |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found | `ProductResponse` (same shape as a list item) |
| 400 | `id` is not a GUID | ProblemDetails |
| 404 | No such product | ProblemDetails `{ "type", "title": "Not Found", "status": 404, "traceId" }`, no `message` ([Errors](README.md#errors) shape 4) |

---

### POST /api/Products

Creates a product and links it to the given categories.

**Access:** Admin only.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | yes | Must be present and not `null` (C# `required`, non-nullable) |
| `description` | string | yes | Must be present and not `null` |
| `imagePath` | string | yes | Must be present and not `null`. Free text (a path or URL of the cover image) |
| `price` | number | yes (validator) | Nullable in the DTO; omitted/`null` → validator message |
| `quantity` | number (int) | yes (validator) | Nullable in the DTO; omitted/`null` → validator message |
| `categoryIds` | string (uuid)[] \| null | no | Categories to link. **Unknown or soft-deleted ids are silently ignored.** Omitted/`null`/`[]` = no categories |

```json
{
  "name": "Radiance Renewal Serum",
  "description": "A daily vitamin C concentrate that evens tone and lifts dullness.",
  "price": 84,
  "quantity": 18,
  "imagePath": "/product-images/product-serum.svg",
  "categoryIds": ["2a1f0003-0000-4000-8000-000000000003"]
}
```

**Validation** (`CreateProductRequestValidator`; every failing rule is reported, in this order):

| Field | Rule | Message |
|---|---|---|
| `name` | not empty | `'Name' must not be empty.` (FluentValidation default text) |
| `name` | not whitespace | `Name cannot be empty or whitespace.` |
| `name` | length ≥ 5 | `Name must be at least 5 characters long.` |
| `name` | length ≤ 100 | `Name cannot exceed 100 characters.` |
| `description` | not empty | `'Description' must not be empty.` |
| `description` | not whitespace | `Description cannot be empty or whitespace.` |
| `description` | length ≥ 5 | `Description must be at least 5 characters long.` |
| `description` | length ≤ 1000 | `Description cannot exceed 1000 characters.` |
| `price` | not null | `Price is required.` |
| `price` | > 0 | `Price must be greater than 0.` |
| `quantity` | not null | `Quantity is required.` |
| `quantity` | ≥ 0 | `Quantity cannot be negative.` |
| `imagePath` | not empty | `'Image Path' must not be empty.` (FluentValidation default text, with the space) |
| `imagePath` | not whitespace | `ImagePath cannot be empty.` |
| `imagePath` | length ≤ 500 | `ImagePath is too long.` |

Example: `{"name":"","description":"A phone","imagePath":"x.png","price":1,"quantity":1}` → `["'Name' must not be empty.","Name cannot be empty or whitespace.","Name must be at least 5 characters long."]`.

Checked before the validator (ProblemDetails): `name`/`description`/`imagePath` missing from the JSON → `errors.$` "JSON deserialization for type 'RestApi.Products.CreateProductRequest' was missing required properties including: '…'."; any of them `null` → `errors: { "Name": ["The Name field is required."] }` (etc.).

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Created. `Location: /api/Products/{id}` (absolute URL) | `ProductResponse` with `variants: []`, `images: []`, and the linked categories |
| 400 | Validator failure | Bare array of messages |
| 400 | Malformed JSON, required string missing/`null`, `null` body | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 415 | No body / wrong content type | ProblemDetails |

```json
{
  "id": "ed9560d5-728b-4690-a5b5-d132f6a5e95c",
  "name": "Radiance Renewal Serum",
  "description": "A daily vitamin C concentrate that evens tone and lifts dullness.",
  "price": 84,
  "quantity": 18,
  "imagePath": "/product-images/product-serum.svg",
  "createdAt": "2026-09-24T14:07:01.2032638Z",
  "updatedAt": null,
  "createdById": "1",
  "updatedById": null,
  "categories": [
    {
      "id": "2a1f0003-0000-4000-8000-000000000003",
      "name": "Serums",
      "description": "Targeted concentrates for tone and texture.",
      "createdAt": "2026-09-01T09:00:00.000000",
      "updatedAt": null,
      "createdById": "seed",
      "updatedById": null
    }
  ],
  "variants": [],
  "images": []
}
```

---

### PATCH /api/Products/{productId}

Partial update. `updatedAt` and `updatedById` (`"1"`) are always set, even for `{}`.

**Access:** Admin only.

**Path params:** `productId` — string (uuid), required. Non-GUID → 400 ProblemDetails (`errors.productId`).

**Request body** (every field optional; `null` or omitted = leave unchanged):

| Field | Type | Notes |
|---|---|---|
| `name` | string \| null | |
| `description` | string \| null | |
| `price` | number \| null | Cannot be cleared back to `null` |
| `quantity` | number (int) \| null | Cannot be cleared |
| `imagePath` | string \| null | `""` **is accepted** and stores an empty path (only the max-length rule applies) |
| `categoryIds` | string (uuid)[] \| null | `null`/omitted = keep the current categories. An array **replaces** the whole set: `[]` removes every category. Unknown or soft-deleted ids are silently dropped |

```json
{ "price": 79.5, "categoryIds": ["2a1f0003-0000-4000-8000-000000000003", "2a1f0004-0000-4000-8000-000000000004"] }
```

**Validation** (`UpdateProductRequestValidator`, each rule runs only when the field is not `null`):

| Field | Rule | Message |
|---|---|---|
| `name` | length ≥ 5 | `Name must be at least 5 characters long.` |
| `name` | length ≤ 100 | `Name cannot exceed 100 characters.` |
| `description` | length ≥ 5 | `Description must be at least 5 characters long.` |
| `description` | length ≤ 1000 | `Description cannot exceed 1000 characters.` |
| `price` | > 0 | `Price must be greater than 0.` |
| `quantity` | ≥ 0 | `Quantity cannot be negative.` |
| `imagePath` | length ≤ 500 | `ImagePath is too long.` |

No whitespace checks on update: a 5-space `name` passes.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated | `ProductResponse` (with categories, variants, images) |
| 400 | Validator failure | Bare array |
| 400 | Malformed JSON, non-GUID `productId`, `null` body | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | No such product | `{ "message": "Product with ID {productId} not found" }` |
| 415 | No body / wrong content type | ProblemDetails |

## Known quirks

- **`createdById`/`updatedById` are hard-coded to `"1"`.** `ProductService` overwrites the token's user id with the literal `"1"` on create and update, so the audit fields don't say who did it.
- **No DELETE endpoint**, and no way to hide a product from the storefront (there is no `isActive` on products). `GET /{id}` and PATCH don't check `DeletedAt` at all, while the list does.
- **Two 404 shapes.** GET by id answers ProblemDetails with no `message` (`return NotFound()`); PATCH answers `{ "message" }` from the service. Decide on the status code.
- **`quantity` is not stock.** It's validated and stored but nothing uses it. Checkout reserves stock from [inventories](inventories.md). Don't show it as "in stock".
- **Unknown `categoryIds` are dropped silently**, with no 400/404. Compare the returned `categories` with what was sent.
- **`imagePath` can be set to `""` via PATCH**, and it's never validated as a URL. Guard the `<img>` on the client.
- **Nested collections are unordered.** `categories`, `variants` and `images` come in database order. Sort images by `displayOrder` yourself.
- **Inactive variants are included** in `variants`. Filter on `isActive` before offering them for purchase (adding an inactive variant to the cart → 409).
- **`orderBy=Price` with `Desc`** puts products with a `null` price first (PostgreSQL sorts NULLs first descending). There is no secondary sort key, so paging through equal prices/names can repeat or skip rows.
- **Search wildcards aren't escaped** (`%`, `_` in `name`/`description` act as `LIKE` wildcards). `price` and `quantity` are exact-match only.
- **`categoryId` matches soft-deleted categories too**, so a deleted category id still returns its products (while their `categories` array hides it).

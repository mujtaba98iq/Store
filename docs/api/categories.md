# Categories

Categories group products for browsing (a product can be in several). The storefront reads them anonymously to build navigation and filters. Admins create, rename and soft-delete them. Products are attached to categories from the product side (`categoryIds` on [products.md](products.md)), not here.

**Base path:** `/api/Categories`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Categories` | Public | List categories (paged, filterable) |
| GET | `/api/Categories/{id}` | Public | One category by id |
| POST | `/api/Categories` | Admin only | Create a category |
| PATCH | `/api/Categories/{categoryId}` | Admin only | Change name and/or description |
| DELETE | `/api/Categories/{categoryId}` | Admin only | Soft-delete a category |

Soft-deleted categories disappear from every read on this controller (list, get, patch, delete all answer as if the row did not exist) and from the `categories` array of every product.

## Models

### CategoryResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | Typed as `string` in C# |
| `name` | string | no | 3–100 characters when set through the API. **Not unique**: two categories can share a name |
| `description` | string | yes | |
| `createdAt` | string (date-time, UTC) | no | See [Dates and times](README.md#dates-and-times): a `Z` is present only on values set during this request |
| `updatedAt` | string (date-time, UTC) | yes | `null` until the first PATCH |
| `createdById` | string | no | User id (GUID text) from the creator's token. Seeded categories have `"seed"` |
| `updatedById` | string | yes | User id of the last PATCH |

### CategoryListResponse

`{ totalCount: number, data: CategoryResponse[] }`, see [Paging](README.md#paging-sorting-filtering).

### Enums

**CategoryOrderBy** (query string only, so the name or the number works, case-insensitive)

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Sort by creation time (default) |
| `Name` | 2 | Sort by name (database collation; no secondary sort key) |

## Endpoints

### GET /api/Categories

Lists categories that are not soft-deleted.

**Access:** Public (`[AllowAnonymous]`).

**Query params:**

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `name` | string | no | | Case-insensitive **contains** match on `name` (`LIKE '%value%'` on lower-cased text). Empty string = no filter |
| `description` | string | no | | Case-insensitive **contains** match on `description`. Categories with a `null` description never match |
| `categoryId` | string (uuid) | no | | Exact match on `id` |
| `orderBy` | `CategoryOrderBy` | no | `CreatedAt` | `CreatedAt`/`1`, `Name`/`2`. Any other value → 400 ProblemDetails |
| `orderByDirection` | `Asc`\|`Desc` (0\|1) | no | `Desc` | |
| `page` | number | no | 1 | See [Paging](README.md#paging-sorting-filtering) |
| `pageSize` | number | no | 10 | Maximum 200; larger values are clamped. To load every category for a menu, pass `pageSize=200` and page further if `totalCount` is larger |

Filters are combined with AND.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always | `CategoryListResponse` |
| 400 | Unbindable query value (e.g. `categoryId=abc`, `orderBy=foo`, `page=x`) | ProblemDetails, e.g. `errors: { "CategoryId": ["The value 'abc' is not valid for CategoryId."] }` |

```json
{
  "totalCount": 1,
  "data": [
    {
      "id": "2a1f0004-0000-4000-8000-000000000004",
      "name": "Moisturisers",
      "description": "Barrier creams for day and night.",
      "createdAt": "2026-09-01T09:00:00.000000",
      "updatedAt": null,
      "createdById": "seed",
      "updatedById": null
    }
  ]
}
```

---

### GET /api/Categories/{id}

Returns one category that is not soft-deleted.

**Access:** Public (`[AllowAnonymous]`).

**Path params:**

| Name | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | No `:guid` route constraint, so a non-GUID value is a 400, not a 404 |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found | `CategoryResponse` |
| 400 | `id` is not a GUID | ProblemDetails, `errors: { "id": ["The value 'abc' is not valid."] }` |
| 404 | No such category, or it was soft-deleted | ProblemDetails `{ "type", "title": "Not Found", "status": 404, "traceId" }`, no `message` ([Errors](README.md#errors) shape 4) |

```json
{
  "id": "2a1f0004-0000-4000-8000-000000000004",
  "name": "Moisturisers",
  "description": "Barrier creams for day and night.",
  "createdAt": "2026-09-01T09:00:00.000000",
  "updatedAt": null,
  "createdById": "seed",
  "updatedById": null
}
```

---

### POST /api/Categories

Creates a category. `createdById` is taken from the token's user id.

**Access:** Admin only.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | yes | Must be present in the JSON (C# `required`) and not `null` |
| `description` | string \| null | no | Whitespace-only or empty is accepted as-is and stored (length rules are skipped) |

```json
{ "name": "Serums", "description": "Targeted concentrates for tone and texture." }
```

**Validation** (`CreateCategoryRequestValidator`; every failing rule is reported, in this order):

| Field | Rule | Message |
|---|---|---|
| `name` | not null / not empty | `'Name' must not be empty.` (FluentValidation default text; reported once for `""` or whitespace) |
| `name` | not whitespace | `Name cannot be empty or whitespace.` |
| `name` | length ≥ 3 | `Name must be at least 3 characters long.` |
| `name` | length ≤ 100 | `Name cannot exceed 100 characters.` |
| `description` | length ≥ 3 (only when not null/whitespace) | `Description must be at least 3 characters long.` |
| `description` | length ≤ 1000 (only when not null/whitespace) | `Description cannot exceed 1000 characters.` |

Examples: `{"name":""}` → `["'Name' must not be empty.","Name cannot be empty or whitespace.","Name must be at least 3 characters long."]`; `{"name":"   "}` → `["'Name' must not be empty.","Name cannot be empty or whitespace."]`.

Checked **before** the validator by model binding (shape 2, ProblemDetails):
- `name` missing from the JSON (or `{}`) → `errors: { "$": ["JSON deserialization for type 'RestApi.Categories.CreateCategoryRequest' was missing required properties including: 'name'."], "createCategoryRequest": ["The createCategoryRequest field is required."] }`
- `"name": null` → `errors: { "Name": ["The Name field is required."] }`

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Created. `Location: /api/Categories/{id}` (absolute URL) | `CategoryResponse` |
| 400 | Validator failure | Bare array of messages (see Validation) |
| 400 | Malformed JSON, `name` missing or `null`, JSON literal `null` body | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 415 | No body / no `Content-Type: application/json` | ProblemDetails `title: "Unsupported Media Type"` |

```json
{
  "id": "8e140527-4a8c-47a7-bd80-29d4eabde8f8",
  "name": "Serums",
  "description": "Targeted concentrates for tone and texture.",
  "createdAt": "2026-09-24T14:07:00.3106754Z",
  "updatedAt": null,
  "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
  "updatedById": null
}
```

---

### PATCH /api/Categories/{categoryId}

Partial update. `updatedAt`/`updatedById` are always set, even for an empty `{}` body.

**Access:** Admin only.

**Path params:**

| Name | Type | Required | Notes |
|---|---|---|---|
| `categoryId` | string (uuid) | yes | Non-GUID → 400 ProblemDetails (`errors.categoryId`) |

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string \| null | no | `null`/omitted = leave unchanged |
| `description` | string \| null | no | `null`/omitted = leave unchanged. **Cannot be cleared**: `null` means "keep", and `""` fails the length rule |

```json
{ "description": "Hydrating mists and essences." }
```

**Validation** (`UpdateCategoryRequestValidator`, rules run only when the field is not `null`):

| Field | Rule | Message |
|---|---|---|
| `name` | length ≥ 3 | `Name must be at least 3 characters long.` |
| `name` | length ≤ 100 | `Name cannot exceed 100 characters.` |
| `description` | length ≥ 3 | `Description must be at least 3 characters long.` |
| `description` | length ≤ 1000 | `Description cannot exceed 1000 characters.` |

There is no whitespace check on update: `"name": "   "` (3 spaces) is accepted.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated | `CategoryResponse` |
| 400 | Validator failure | Bare array, e.g. `["Name must be at least 3 characters long.","Description must be at least 3 characters long."]` |
| 400 | Malformed JSON, non-GUID `categoryId`, JSON literal `null` body (`errors: { "": ["A non-empty request body is required."], "request": ["The request field is required."] }`) | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | No such category, or soft-deleted | `{ "message": "Category with ID {categoryId} not found" }` |
| 415 | No body / wrong content type | ProblemDetails |

```json
{
  "id": "8e140527-4a8c-47a7-bd80-29d4eabde8f8",
  "name": "Serums",
  "description": "Hydrating mists and essences.",
  "createdAt": "2026-09-24T14:07:00.310675",
  "updatedAt": "2026-09-24T14:09:01.1472147Z",
  "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
  "updatedById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c"
}
```

---

### DELETE /api/Categories/{categoryId}

Soft-deletes the category (sets `DeletedAt`/`DeletedById`). The product ↔ category join rows are kept, but product responses hide deleted categories. There is no check for products still in the category, and no undelete endpoint.

**Access:** Admin only.

**Path params:** `categoryId` — string (uuid), required. Non-GUID → 400 ProblemDetails.

**Responses:**

| Status | When | Body |
|---|---|---|
| 204 | Deleted | empty |
| 400 | Non-GUID `categoryId` | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | No such category, or already deleted | ProblemDetails `{ "type", "title": "Not Found", "status": 404, "traceId" }`, no `message` (shape 4) |

## Known quirks

- **Two 404 shapes on one controller.** GET by id and DELETE answer with ProblemDetails and no `message` (`return NotFound()`), while PATCH answers `{ "message" }` from the service. Decide on the status code, not the body.
- **Search wildcards aren't escaped.** `name`/`description` filters are passed into `LIKE '%…%'`, so `%` and `_` in the search text act as wildcards.
- **No uniqueness on `name`**: the API happily creates duplicates.
- **`description` can never be cleared** once set (PATCH treats `null` as "keep", and `""` fails validation). On create, a whitespace-only description skips validation and is stored verbatim.
- **Filtering products by a deleted category still works.** `GET /api/Products?categoryId=` does not check whether the category is deleted (see [products.md](products.md)).

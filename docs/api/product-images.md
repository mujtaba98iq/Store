# Product images

The gallery images of a product. Admins upload each file as `multipart/form-data`. The backend checks it, stores it in Cloudinary and saves the resulting URL. At most one image per product is primary. Shoppers see the images embedded in [product responses](products.md) (`images`), because every endpoint here is admin only.

**Base path:** `/api/ProductImages`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/ProductImages` | Admin only | List images (paged, filterable) |
| GET | `/api/ProductImages/{id}` | Admin only | One image |
| POST | `/api/ProductImages` | Admin only | Upload an image for a product (multipart) |
| PATCH | `/api/ProductImages/{productImageId}` | Admin only | Replace the file and/or change primary flag / order (multipart) |

There is **no DELETE** endpoint. The GET actions are marked `User,Admin` inside an `Admin` controller, so a `User` token gets **403** (see [Authentication](README.md#authentication)).

## Models

### ProductImageResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | Typed as `string` in C# |
| `productId` | string (uuid) | no | |
| `imageUrl` | string | no | Absolute **HTTPS** Cloudinary delivery URL of the **untransformed original** (up to 5 MB). Shape: `https://res.cloudinary.com/{cloudName}/image/upload/v{version}/{rootFolder}/product-images/{productId}/{32-hex-guid}.{format}`. `rootFolder` is `Cloudinary:Folder` (`store`). The client never supplies this value. Resize it for display with the frontend's `imageDeliveryUrl` (`core/utils/image-delivery.ts`) |
| `isPrimary` | boolean | no | At most one primary image per product, maintained by POST/PATCH (see below). A product can also have none |
| `displayOrder` | number (int) | no | ≥ 0, default `0`. Not unique: several images can share a value |
| `createdAt` | string (date-time, UTC) | no | See [Dates and times](README.md#dates-and-times) for when a `Z` is present |
| `updatedAt` | string (date-time, UTC) | yes | Also set on an image that was **demoted** from primary by another request |
| `createdById` | string | no | User id from the uploader's token |
| `updatedById` | string | yes | |

The Cloudinary `PublicId` is stored but never returned.

### ProductImageListResponse

`{ totalCount: number, data: ProductImageResponse[] }`, see [Paging](README.md#paging-sorting-filtering).

### Enums

**ProductImageOrderBy** (query string only, so the name or the number works, case-insensitive)

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Sort by upload time |
| `DisplayOrder` | 2 | Sort by `displayOrder` (**default**) |

### Upload rules (both POST and PATCH)

Checked in `RestApi/ProductImages/Validators/ImageFileValidator.cs` and `RestApi/Extensions/FormFileExtensions.cs`:

| Rule | Limit |
|---|---|
| File size | > 0 bytes and ≤ **5 MB** (5 × 1024 × 1024 = 5,242,880 bytes) |
| Whole request size | ≤ **5.5 MB** (5,767,168 bytes, `[RequestSizeLimit]`, the 5 MB file plus 512 KB of multipart envelope). Enforced by the server before validation |
| Declared part `Content-Type` | One of `image/jpeg`, `image/jpg`, `image/png`, `image/webp`. Case-insensitive, parameters after `;` are ignored |
| Actual file content (magic bytes) | JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`) or WebP (`RIFF....WEBP`). It doesn't have to match the declared type, only be one of the three |
| File name / extension | **Ignored.** The stored name is a new GUID |

No dimension limits, and no GIF, SVG, AVIF or HEIC. The browser sets the part's `Content-Type` from the `File` object, so appending a `File`/`Blob` with the right `type` to `FormData` is enough.

## Endpoints

### GET /api/ProductImages

Lists non-deleted images.

**Access:** Admin only.

**Query params:**

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `productImageId` | string (uuid) | no | | Exact match on `id` |
| `productId` | string (uuid) | no | | Exact match: the images of one product |
| `imageUrl` | string | no | | Case-insensitive **contains** match on `imageUrl` |
| `isPrimary` | boolean | no | | Exact match |
| `displayOrder` | number (int) | no | | Exact match |
| `orderBy` | `ProductImageOrderBy` | no | `DisplayOrder` | `CreatedAt`/`1`, `DisplayOrder`/`2`. Other values → 400 ProblemDetails |
| `orderByDirection` | `Asc`\|`Desc` (0\|1) | no | `Desc` | Note the default: highest `displayOrder` first. Pass `Asc` for gallery order |
| `page` | number | no | 1 | See [Paging](README.md#paging-sorting-filtering) |
| `pageSize` | number | no | 10 | Maximum 200; larger values are clamped |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always, for an admin | `ProductImageListResponse` |
| 400 | Unbindable query value | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role (including `User`) | empty |

```json
{
  "totalCount": 1,
  "data": [
    {
      "id": "0f2f8868-e46c-4901-9336-3aa851574f34",
      "productId": "3b2f0001-0000-4000-8000-000000000001",
      "imageUrl": "https://res.cloudinary.com/<cloud>/image/upload/v1727186821/store/product-images/3b2f0001-0000-4000-8000-000000000001/9ea6ef0b01414c87bb58f78be6a66e16.jpg",
      "isPrimary": true,
      "displayOrder": 0,
      "createdAt": "2026-09-24T14:07:01.800284",
      "updatedAt": null,
      "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
      "updatedById": null
    }
  ]
}
```

---

### GET /api/ProductImages/{id}

Returns one non-deleted image.

**Access:** Admin only.

**Path params:** `id` — string (uuid), required. Non-GUID → 400 ProblemDetails (`errors.id`).

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found | `ProductImageResponse` |
| 400 | `id` not a GUID | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | Not found | ProblemDetails `{ "type", "title": "Not Found", "status": 404, "traceId" }`, no `message` ([Errors](README.md#errors) shape 4) |

---

### POST /api/ProductImages

Uploads an image for a product. The steps run in this order:

1. The product must exist (404 otherwise).
2. The file is uploaded to Cloudinary under `{root}/product-images/{productId}/{guid}`. If that fails the request answers 502 and **no row is written**.
3. If `isPrimary` is `true`, the product's current primary image (if any) is set to `isPrimary: false` and gets `updatedAt`/`updatedById`.
4. The row is saved. If saving fails, the uploaded asset is deleted again (best effort) and the error is returned.

**Access:** Admin only.

**Content type:** `multipart/form-data` (anything else → 415, empty body).

**Form fields** (names are case-insensitive, camelCase shown):

| Field | Type | Required | Notes |
|---|---|---|---|
| `productId` | string (uuid) | yes | Omitted or the all-zero GUID → validator message `ProductId is required.` Non-GUID text → ProblemDetails |
| `image` | file | yes | The image file, see [Upload rules](#upload-rules-both-post-and-patch). Omitted → ProblemDetails `errors: { "Image": ["The Image field is required."] }` |
| `isPrimary` | `true` \| `false` | no | Default `false` |
| `displayOrder` | number (int) | no | Default `0`. Must be ≥ 0 |

```ts
const form = new FormData();
form.append('productId', productId);
form.append('image', file);            // File from <input type="file">
form.append('isPrimary', 'true');
form.append('displayOrder', '0');
http.post<ProductImageResponse>('/api/ProductImages', form); // don't set Content-Type yourself
```

**Validation** (`CreateProductImageRequestValidator` + `ImageFileValidator`; every failing rule is reported, except that the two content checks stop at the first failure):

| Field | Rule | Message |
|---|---|---|
| `productId` | not the empty GUID | `ProductId is required.` |
| `image` | not null | `Image is required.` (in practice model binding answers first with ProblemDetails, see above) |
| `image` | length > 0 | `Image cannot be empty.` |
| `image` | length ≤ 5 MB | `Image cannot exceed 5 MB.` |
| `image` | declared content type allowed (only when length > 0) | `Image must be one of the following content types: image/jpeg, image/jpg, image/png, image/webp.` |
| `image` | magic bytes are JPEG/PNG/WebP (only when the type check passed) | `Image content does not match a supported image format.` |
| `displayOrder` | ≥ 0 (when sent) | `DisplayOrder cannot be negative.` |

Example: an empty file with `displayOrder=-1` → `["Image cannot be empty.","DisplayOrder cannot be negative."]`.

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Created. `Location: /api/ProductImages/{id}` (absolute URL) | `ProductImageResponse` |
| 400 | Validator failure | Bare array |
| 400 | `image` part missing; `productId`/`isPrimary`/`displayOrder` not convertible | ProblemDetails, e.g. `errors: { "ProductId": ["The value 'abc' is not valid for ProductId."] }` |
| 400 | Request larger than 5.5 MB | ProblemDetails `errors: { "": ["Failed to read the request form. Request body too large. The max request body size is 5767168 bytes."] }`. Some clients see a dropped connection instead, because the server may close it before the upload finishes |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | Product doesn't exist | `{ "message": "Product with ID {productId} not found" }` |
| 415 | Not `multipart/form-data` | empty |
| 502 | Cloudinary upload failed or Cloudinary isn't configured | `{ "message": "The image could not be stored. Please try again." }` |
| 500 | Database failure after upload (the asset is cleaned up) | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` |

```json
{
  "id": "0f2f8868-e46c-4901-9336-3aa851574f34",
  "productId": "3b2f0001-0000-4000-8000-000000000001",
  "imageUrl": "https://res.cloudinary.com/<cloud>/image/upload/v1727186821/store/product-images/3b2f0001-0000-4000-8000-000000000001/9ea6ef0b01414c87bb58f78be6a66e16.jpg",
  "isPrimary": true,
  "displayOrder": 0,
  "createdAt": "2026-09-24T14:07:01.800284Z",
  "updatedAt": null,
  "createdById": "3f2a9c1e-5b7d-4e8a-9c0f-1d2e3f4a5b6c",
  "updatedById": null
}
```

---

### PATCH /api/ProductImages/{productImageId}

Partial update, also `multipart/form-data`. Send only the fields to change. `updatedAt`/`updatedById` are always set, even with no fields (an empty multipart body or no body at all is accepted).

- **Replacing the file:** when `image` is sent, it's uploaded first (502 on failure, with nothing changed), then `imageUrl` changes to the new URL. After the row is saved, the **old Cloudinary asset is deleted** (best effort: a failed delete is only logged). The response's `imageUrl` is new, so drop any cached URL.
- **Primary flag:** `isPrimary=true` on an image that isn't primary demotes the product's current primary first. `isPrimary=false` simply clears it, leaving the product with **no** primary image. Nothing promotes another image.
- The image can't be moved to another product.

**Access:** Admin only.

**Path params:** `productImageId` — string (uuid), required. Non-GUID → 400 ProblemDetails.

**Form fields** (all optional; omitted = leave unchanged):

| Field | Type | Notes |
|---|---|---|
| `image` | file | Replacement file, same [Upload rules](#upload-rules-both-post-and-patch) |
| `isPrimary` | `true` \| `false` | |
| `displayOrder` | number (int) | ≥ 0 |

**Validation** (`UpdateProductImageRequestValidator`):

| Field | Rule | Message |
|---|---|---|
| `image` (when sent) | length > 0 | `Image cannot be empty.` |
| `image` (when sent) | length ≤ 5 MB | `Image cannot exceed 5 MB.` |
| `image` (when sent, length > 0) | declared type allowed | `Image must be one of the following content types: image/jpeg, image/jpg, image/png, image/webp.` |
| `image` (when sent, type OK) | magic bytes JPEG/PNG/WebP | `Image content does not match a supported image format.` |
| `displayOrder` (when sent) | ≥ 0 | `DisplayOrder cannot be negative.` |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated | `ProductImageResponse` |
| 400 | Validator failure | Bare array |
| 400 | Non-GUID id, unconvertible field, request > 5.5 MB | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token without `Admin` role | empty |
| 404 | No such image | `{ "message": "Product image with ID {productImageId} not found" }` |
| 415 | Sent with a non-multipart content type (e.g. JSON) | empty |
| 502 | Cloudinary upload of the replacement failed | `{ "message": "The image could not be stored. Please try again." }` |

## Known quirks

- **No DELETE endpoint.** An uploaded image can't be removed through the API, only demoted (`isPrimary=false`) or re-ordered. The entity supports soft delete but nothing sets it.
- **The primary demotion happens before the upload (PATCH) or before the insert (POST) and isn't transactional.** On PATCH, `isPrimary=true` demotes the old primary *before* uploading a replacement file. If that upload then fails (502), the old primary stays demoted and the target isn't promoted, so the product ends up with no primary. Re-send the request.
- **Two concurrent `isPrimary=true` requests can leave two primaries.** There is no unique constraint behind "one primary per product". The product page should tolerate more than one `isPrimary` (e.g. take the one with the lowest `displayOrder`).
- **Default list order is `displayOrder` descending.** Pass `orderByDirection=Asc` for gallery order. There's no secondary sort key, so images with equal `displayOrder` (the default is `0` for all) come in arbitrary order and can shift between pages.
- **All reads are admin only** (class-level `Admin` cancels the action-level `User,Admin`). The storefront must use `images` from the product responses, which are unordered.
- **Two 404 shapes.** `GET /{id}` answers ProblemDetails with no `message` (`return NotFound()`); POST and PATCH answer `{ "message" }` from the service. Decide on the status code.
- **`imageUrl` is the full-size original.** Cloudinary is asked for no transformation, so the URL serves the file as uploaded (up to 5 MB). Always route it through `imageDeliveryUrl` on the client.
- **The declared type and the real format may disagree.** A PNG uploaded with `Content-Type: image/jpeg` passes validation, and Cloudinary stores it under its real format, so the URL ends in `.png`.

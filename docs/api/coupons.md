# Coupons

Discount codes that staff set up as campaigns and customers quote at checkout. Staff create, list, look up and edit coupons. The `preview` route quotes what a code would take off the caller's current cart without spending a redemption. Redemptions are spent only by checkout (see [orders.md](orders.md)).

**Base path:** `/api/Coupons`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Coupons` | Admin only | List coupons (paged, filterable) |
| POST | `/api/Coupons` | Admin only | Create a coupon |
| GET | `/api/Coupons/{id}` | Admin only | One coupon by id |
| GET | `/api/Coupons/code/{code}` | Admin only | One coupon by code (case-insensitive) |
| PATCH | `/api/Coupons/{id}` | Admin only | Change a coupon's terms or switch it on or off |
| POST | `/api/Coupons/preview` | Admin only (see quirk) | Quote a code against the caller's cart |

There is no delete endpoint. A coupon is withdrawn by setting `isActive: false`.

> **Preview is Admin only today.** The controller is `[Authorize(Roles = "Admin")]` and the action adds `[Authorize(Roles = "User,Admin")]`. Both must pass, so a customer (`User`) gets **403**, even though the code comments call the route customer-facing. See [Known quirks](#known-quirks).

## Models

### CouponResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | |
| `code` | string | no | Stored **trimmed and upper-cased** (`save10` is stored as `SAVE10`) |
| `discountType` | string | no | **Enum name as a string**: `"Percentage"` or `"FixedAmount"`, like every response enum (see [JSON](README.md#json)). Requests send the number (see [DiscountType](#enums)) |
| `discountValue` | number (decimal) | no | A percentage (0 < v ≤ 100) or an amount of money, depending on `discountType` |
| `minimumOrderAmount` | number (decimal) | yes | Smallest cart subtotal (goods only, no shipping) that qualifies. `null` = no minimum |
| `maximumDiscountAmount` | number (decimal) | yes | Cap on the discount. `null` = no cap |
| `startDate` | string (date-time, UTC) | no | Window start, **inclusive** |
| `endDate` | string (date-time, UTC) | no | Window end, **inclusive, to the exact instant** |
| `usageLimit` | number (int) | yes | Total redemptions allowed **across all customers**. `null` = unlimited. There is no per-customer limit |
| `usedCount` | number (int) | no | Redemptions so far. Moves only at checkout, and is **not** given back when an order is cancelled |
| `isActive` | boolean | no | The staff on/off switch **only**. An expired coupon can still be `true` |
| `isRedeemable` | boolean | no | `isActive && startDate ≤ now ≤ endDate && (usageLimit == null \|\| usedCount < usageLimit)`, evaluated when the response is built. Use this for "Live/Expired" badges. It does **not** consider `minimumOrderAmount` |
| `createdAt` | string (date-time, UTC) | no | POST and PATCH answer with the coupon re-read from the database, so in practice every timestamp here has no `Z`. Parse both forms anyway, see [Dates and times](README.md#dates-and-times) |
| `updatedAt` | string (date-time, UTC) | yes | |
| `createdById` | string | no | Admin user id |
| `updatedById` | string | yes | |

### CouponPreviewResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `code` | string | no | The code **as stored** (upper-cased), not as typed |
| `discountType` | string | no | `"Percentage"` or `"FixedAmount"` (string, as in `CouponResponse`) |
| `discountValue` | number (decimal) | no | |
| `subtotal` | number (decimal) | no | The caller's cart `totalAmount` (sum of the stored line subtotals). Not taken from the request |
| `discountAmount` | number (decimal) | no | What would come off, already rounded, capped and clamped (see [Discount computation](#discount-computation)) |
| `total` | number (decimal) | no | `subtotal - discountAmount`. Shipping is added on top at checkout |

### CouponListResponse

`{ totalCount: number, data: CouponResponse[] }`, see [Paging](README.md#paging-sorting-filtering).

### Enums

**DiscountType.** Send the **number** in JSON bodies, and the name or the number in query strings. Responses carry the **name** as a string.

| Name | Value | Meaning |
|---|---|---|
| `Percentage` | 1 | `discountValue` percent of the cart subtotal, rounded to 2 decimals |
| `FixedAmount` | 2 | A flat `discountValue` off, whatever the subtotal |

**CouponOrderBy** (query string only)

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | When the coupon was created (default) |
| `UpdatedAt` | 2 | When it was last edited |
| `Code` | 3 | Alphabetical by stored (upper-case) code |
| `DiscountValue` | 4 | By the raw number. A 15 % and a 15-unit fixed coupon sort together, so combine with a `discountType` filter |
| `UsedCount` | 5 | By redemptions so far |
| `EndDate` | 6 | By window end |

### Discount computation

Given `subtotal` (the cart's `totalAmount`), `Coupon.CalculateDiscountFor` does:

1. **Base:** for `Percentage`, `round(subtotal × discountValue / 100, 2, midpoint away from zero)`. For `FixedAmount`, `discountValue`.
2. **Cap:** if `maximumDiscountAmount` is set, `min(base, maximumDiscountAmount)`. This applies to **both** types.
3. **Clamp:** `clamp(result, 0, subtotal)`, so the discount never exceeds the goods. A fixed 10 000 coupon on a 6 000 cart gives `discountAmount = 6000`, `total = 0`.

`total = subtotal − discountAmount`.

Example: `Percentage`, value `15`, cap `5000`, subtotal `42000` → base `6300.00` → capped to `5000` → total `37000`.

### Redeemability rules (in the order they are checked)

These are used by preview and by checkout. The first failing rule decides the error.

1. A coupon with the normalised code (trimmed, upper-cased) exists and isn't soft-deleted. Otherwise **404**.
2. `isActive` is true. Otherwise **409** `...is not active.`
3. `now ≥ startDate`. Otherwise **409** `...cannot be used before ...`
4. `now ≤ endDate`. Otherwise **409** `...expired on ...`
5. `usageLimit` is null or `usedCount < usageLimit`. Otherwise **409** `...which is its limit.`
6. `minimumOrderAmount` is null or `subtotal ≥ minimumOrderAmount`. Otherwise **400** `...requires an order of at least ...`

`now` is the server's `DateTime.UtcNow`. Both window ends are inclusive.

### Terms rules (create and update)

The service checks these on the coupon **as it will stand** (for PATCH: stored values merged with the sent ones). Each failure is a **400** `{ "message": ... }` (`InvalidCouponException`). The request validators repeat some of them earlier, with different wording (400 bare array).

| Rule | Service message (400 `{message}`) |
|---|---|
| `discountValue > 0` | `DiscountValue must be greater than zero.` |
| `Percentage` ⇒ `discountValue ≤ 100` | `A percentage coupon cannot exceed 100, but DiscountValue was {discountValue}.` |
| `minimumOrderAmount` null or ≥ 0 | `MinimumOrderAmount cannot be negative.` |
| `maximumDiscountAmount` null or > 0 | `MaximumDiscountAmount must be greater than zero when set.` |
| `FixedAmount` ⇒ `maximumDiscountAmount` null or ≥ `discountValue` | `MaximumDiscountAmount ({maximumDiscountAmount}) is below the fixed DiscountValue ({discountValue}), so the coupon could never pay out what it says.` |
| `endDate > startDate` | `EndDate ({endDate:u}) must be after StartDate ({startDate:u}).`, where dates format like `2026-10-31 23:59:59Z` |
| `usageLimit` null or > 0 | `UsageLimit must be greater than zero when set. Leave it empty for an unlimited coupon.` |

Decimals in messages are formatted with plain `ToString()`, so they follow the server's current culture. No culture is configured. With the usual en-US or invariant culture you get the stored scale with a `.` separator, e.g. `150` or `2500.50`. Show the message as-is. Don't parse numbers out of it.

## Endpoints

### GET /api/Coupons

Lists coupons that aren't soft-deleted.

**Access:** Admin only.

**Query params:**

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `couponId` | string (uuid) | no | | Exact id |
| `code` | string | no | | **Exact** match after trim and upper-case (not a substring search). Blank or whitespace is ignored |
| `discountType` | `DiscountType` | no | | `Percentage`/`1`, `FixedAmount`/`2` |
| `isActive` | boolean | no | | The switch only, ignores dates |
| `isRedeemable` | boolean | no | | `true`: `isActive && startDate ≤ now ≤ endDate && (usageLimit null \|\| usedCount < usageLimit)`. `false`: everything that fails any of those. Same rule as the `isRedeemable` field |
| `activeFrom` | string (date-time) | no | | Window **overlap**: keeps coupons with `endDate ≥ activeFrom` |
| `activeTo` | string (date-time) | no | | Window overlap: keeps coupons with `startDate ≤ activeTo` |
| `createdFrom` | string (date-time) | no | | `createdAt ≥ createdFrom` (inclusive) |
| `createdTo` | string (date-time) | no | | `createdAt ≤ createdTo` (inclusive). A date-only value means midnight at the start of that day |
| `orderBy` | `CouponOrderBy` | no | `CreatedAt` | See enum |
| `orderByDirection` | `Asc`\|`Desc` (0\|1) | no | `Desc` | |
| `page` | number | no | 1 | |
| `pageSize` | number | no | 10 | No upper limit |

All filters are combined with AND.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | OK | `CouponListResponse` |
| 400 | Unbindable query value | ProblemDetails |
| 401 / 403 | No token / not Admin | empty |

```json
{
  "totalCount": 1,
  "data": [
    {
      "id": "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
      "code": "SAVE15",
      "discountType": "Percentage",
      "discountValue": 15,
      "minimumOrderAmount": 20000,
      "maximumDiscountAmount": 5000,
      "startDate": "2026-09-01T00:00:00",
      "endDate": "2026-12-31T23:59:59",
      "usageLimit": 500,
      "usedCount": 42,
      "isActive": true,
      "isRedeemable": true,
      "createdAt": "2026-08-30T09:12:44.512300",
      "updatedAt": null,
      "createdById": "9a8b7c6d-5e4f-4a3b-2c1d-0e9f8a7b6c5d",
      "updatedById": null
    }
  ]
}
```

---

### POST /api/Coupons

Creates a coupon. The code is trimmed and upper-cased before it's stored and checked for uniqueness. `usedCount` always starts at 0.

**Access:** Admin only.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `code` | string | yes (must be present) | 3–40 chars, `^[A-Za-z0-9_-]+$`. Stored upper-case |
| `discountType` | `DiscountType` (number) | yes (must be present) | `1` Percentage, `2` FixedAmount |
| `discountValue` | number | yes (must be present) | > 0. ≤ 100 for Percentage |
| `minimumOrderAmount` | number \| null | no | ≥ 0. Omit or `null` for no minimum |
| `maximumDiscountAmount` | number \| null | no | > 0. For FixedAmount it must be ≥ `discountValue`. Omit or `null` for no cap |
| `startDate` | string (date-time, UTC) | yes (must be present) | Inclusive. Send UTC with a `Z` |
| `endDate` | string (date-time, UTC) | yes (must be present) | Inclusive and exact. For "valid through Dec 31" send `2026-12-31T23:59:59Z`, not `2026-12-31` |
| `usageLimit` | number \| null | no | > 0. Omit or `null` for unlimited |
| `isActive` | boolean | no | Default `true` |

```json
{
  "code": "save15",
  "discountType": 1,
  "discountValue": 15,
  "minimumOrderAmount": 20000,
  "maximumDiscountAmount": 5000,
  "startDate": "2026-09-01T00:00:00Z",
  "endDate": "2026-12-31T23:59:59Z",
  "usageLimit": 500,
  "isActive": true
}
```

**Validation** (`CreateCouponRequestValidator`, 400 bare array). Rules don't stop at the first failure, so one field can produce several messages (an empty `code` returns the first three `code` messages together).

| Field | Rule | Message |
|---|---|---|
| `code` | not empty or whitespace (missing or `null` fails binding first: ProblemDetails) | `Code is required.` |
| `code` | length ≥ 3 | `Code must be at least 3 characters.` |
| `code` | length ≤ 40 | `Code cannot exceed 40 characters.` |
| `code` | matches `^[A-Za-z0-9_-]+$` (so leading or trailing spaces fail too) | `Code may contain only letters, digits, dashes and underscores.` |
| `discountType` | defined enum value (1 or 2) | `DiscountType must be either Percentage or FixedAmount.` |
| `discountValue` | > 0 | `DiscountValue must be greater than zero.` |
| `discountValue` | ≤ 100 when `discountType` = 1 | `A percentage coupon cannot exceed 100.` |
| `minimumOrderAmount` | ≥ 0 when set | `MinimumOrderAmount cannot be negative.` |
| `maximumDiscountAmount` | > 0 when set | `MaximumDiscountAmount must be greater than zero.` |
| `endDate` | > `startDate` | `EndDate must be after StartDate.` |
| `usageLimit` | > 0 when set | `UsageLimit must be greater than zero. Leave it out for an unlimited coupon.` |

After the validator, the service applies the [terms rules](#terms-rules-create-and-update). On create, the only one the validator doesn't already catch is the FixedAmount cap rule.

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Created. `Location: /api/Coupons/{id}` | `CouponResponse` |
| 400 | Validator failure | bare array, e.g. `["Code may contain only letters, digits, dashes and underscores."]` |
| 400 | A required property is missing, malformed JSON, wrong JSON types (e.g. `"discountType": "Percentage"`, a string where a number is expected) | ProblemDetails |
| 400 | Terms rule (service), in practice the FixedAmount cap | `{ "message": "MaximumDiscountAmount (5000) is below the fixed DiscountValue (10000), so the coupon could never pay out what it says." }` |
| 401 / 403 | Auth | empty |
| 409 | The normalised code is already used by a non-deleted coupon | `{ "message": "Coupon code {CODE} is already in use by coupon {existingId}." }` |
| 500 | Two creates of the same code raced past the uniqueness check (unique index) | `{ "message": "An unexpected error occurred." }` |

The success body is a `CouponResponse` (see the list example).

---

### GET /api/Coupons/{id}

**Access:** Admin only.

**Path params:** `id`, string (uuid), required, `:guid` constraint.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found | `CouponResponse` |
| 401 / 403 | Auth | empty |
| 404 | Non-GUID id (route mismatch) | Empty |
| 404 | No such (non-deleted) coupon | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` ([Errors](README.md#errors) shape 4) |

---

### GET /api/Coupons/code/{code}

Looks a coupon up by code. The value is trimmed and upper-cased before an exact match, so `/code/save15` finds `SAVE15`. This says nothing about whether the coupon can be used (check `isRedeemable`). URL-encode the path segment.

**Access:** Admin only.

**Path params:** `code`, string, required.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found | `CouponResponse` |
| 401 / 403 | Auth | empty |
| 404 | No such coupon | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` (shape 4) |

---

### PATCH /api/Coupons/{id}

Partial update. **Every field is optional, and omitted means the same as `null`: "keep the stored value".** It follows that **nullable terms can't be cleared**: once a coupon has a `minimumOrderAmount`, `maximumDiscountAmount` or `usageLimit`, PATCH can't turn it back into "none" (see [Known quirks](#known-quirks)). The **code can't be changed**. There's no `code` field, and an extra `code` property is ignored.

The merged coupon must satisfy the [terms rules](#terms-rules-create-and-update). In addition, `usageLimit` (merged) can't be lower than the current `usedCount`. Changing terms doesn't affect orders already placed. `usedCount` is never written by this route.

**Access:** Admin only.

**Path params:** `id`, string (uuid), required, `:guid` constraint.

**Request body** (all optional):

| Field | Type | Notes |
|---|---|---|
| `discountType` | `DiscountType` (number) \| null | |
| `discountValue` | number \| null | |
| `minimumOrderAmount` | number \| null | `null` = keep, **can't clear** |
| `maximumDiscountAmount` | number \| null | `null` = keep, **can't clear** |
| `startDate` | string (date-time, UTC) \| null | |
| `endDate` | string (date-time, UTC) \| null | |
| `usageLimit` | number \| null | `null` = keep, **can't clear** |
| `isActive` | boolean \| null | How a coupon is withdrawn (`false`) or re-enabled (`true`) |

```json
{ "endDate": "2027-01-31T23:59:59Z", "isActive": true }
```

**Validation** (`UpdateCouponRequestValidator`, 400 bare array). Each rule applies only when its field is sent (non-null).

| Field | Rule | Message |
|---|---|---|
| `discountType` | defined enum value | `DiscountType must be either Percentage or FixedAmount.` |
| `discountValue` | > 0 | `DiscountValue must be greater than zero.` |
| `discountValue` | ≤ 100, only when `discountType` = 1 is **also sent** | `A percentage coupon cannot exceed 100.` |
| `minimumOrderAmount` | ≥ 0 | `MinimumOrderAmount cannot be negative.` |
| `maximumDiscountAmount` | > 0 | `MaximumDiscountAmount must be greater than zero.` |
| `endDate` | > `startDate`, only when **both** are sent | `EndDate must be after StartDate.` |
| `usageLimit` | > 0 | `UsageLimit must be greater than zero.` (shorter than the create message) |

Cross-field checks against stored values (for example only `discountValue: 150` sent to an existing Percentage coupon, or only an `endDate` earlier than the stored `startDate`) are caught by the service instead, as 400 `{message}` with the service wording.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated | `CouponResponse` (re-read) |
| 400 | Validator failure | bare array |
| 400 | Malformed JSON or wrong types | ProblemDetails |
| 400 | Terms rule on the merged coupon | `{ "message": ... }`, see [terms rules](#terms-rules-create-and-update), e.g. `A percentage coupon cannot exceed 100, but DiscountValue was 150.` or `EndDate (2026-08-01 00:00:00Z) must be after StartDate (2026-09-01 00:00:00Z).` |
| 400 | Merged `usageLimit` < `usedCount` | `{ "message": "UsageLimit ({usageLimit}) cannot be lower than the {usedCount} redemption(s) already made. Deactivate the coupon instead." }` |
| 401 / 403 | Auth | empty |
| 404 | Non-GUID id | empty |
| 404 | No such coupon | `{ "message": "Coupon with ID {id} not found" }` (**with** a `message`, unlike `GET /{id}`'s ProblemDetails) |

---

### POST /api/Coupons/preview

Quotes what a code would take off the **caller's own cart as it stands** (read-only: `usedCount` doesn't move, and it can be called on every keystroke). The subtotal is the cart's `totalAmount`, never a value sent by the client. The coupon goes through every [redeemability rule](#redeemability-rules-in-the-order-they-are-checked) and then the [discount computation](#discount-computation). A successful preview doesn't reserve anything, so checkout can still refuse the code (e.g. the usage limit runs out, or the cart changed).

The cart is **not** created by this route. Cart lines are not re-checked for purchasability (see [carts.md](carts.md#known-quirks)).

**Access:** effectively **Admin only** (class `Admin` + action `User,Admin`). Customers get 403. The cart used is the caller's own (for an admin, the admin's cart).

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `code` | string | yes (must be present) | Any case, surrounding whitespace allowed. Trimmed and upper-cased before lookup |

```json
{ "code": "save15" }
```

**Validation** (`PreviewCouponRequestValidator`):

| Field | Rule | Message |
|---|---|---|
| `code` | not empty or whitespace (missing or `null` fails binding first: ProblemDetails) | `Code is required.` |
| `code` | length ≤ 40 (before trimming) | `Code cannot exceed 40 characters.` |

No character-pattern check here: a code with invalid characters just isn't found (404).

**Responses** (in evaluation order):

| Status | When | Body |
|---|---|---|
| 200 | Code applies | `CouponPreviewResponse` |
| 400 | Validator failure | e.g. `["Code is required."]` |
| 400 | `code` missing, malformed JSON | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Not Admin (**including every `User`**) | empty |
| 404 | Caller has no cart yet | `{ "message": "Cart for user with ID {userId} not found" }` |
| 404 | No coupon with that code | `{ "message": "Coupon with code {NORMALISEDCODE} not found" }` |
| 409 | Switched off | `{ "message": "Coupon {CODE} is not active." }` |
| 409 | Before the window opens | `{ "message": "Coupon {CODE} cannot be used before {startDate:u}." }`, e.g. `Coupon SAVE15 cannot be used before 2026-10-01 00:00:00Z.` |
| 409 | After the window closes | `{ "message": "Coupon {CODE} expired on {endDate:u}." }`, e.g. `Coupon SAVE15 expired on 2026-12-31 23:59:59Z.` |
| 409 | Usage limit reached | `{ "message": "Coupon {CODE} has been redeemed {usedCount} time(s), which is its limit." }` |
| 400 | Cart subtotal below the minimum (including an **empty cart**, subtotal 0, on a coupon with a minimum) | `{ "message": "Coupon {CODE} requires an order of at least {minimumOrderAmount}, but the order comes to {subtotal}." }` |

An empty cart on a coupon **without** a minimum returns 200 with `subtotal: 0, discountAmount: 0, total: 0`.

```json
{
  "code": "SAVE15",
  "discountType": "Percentage",
  "discountValue": 15,
  "subtotal": 42000,
  "discountAmount": 5000,
  "total": 37000
}
```

## Known quirks

- **Preview is unreachable for customers.** The class-level `[Authorize(Roles = "Admin")]` and the action-level `[Authorize(Roles = "User,Admin")]` both apply, so a `User` token gets 403 on `POST /api/Coupons/preview`, even though the code documents it as the basket's "apply coupon" box. Until the backend changes, the storefront can't preview coupons for customers. It can only send the code to checkout and handle the 404/409/400 there.
- **`discountType` is a string in responses but a number in requests.** `CouponResponse` and `CouponPreviewResponse` return `"Percentage"`/`"FixedAmount"` (formatter `.ToString()`), while `POST`/`PATCH` bodies must send `1`/`2` (no string enum converter). Query strings accept either.
- **PATCH can't clear nullable terms.** `null` and omitted both mean "keep", so `minimumOrderAmount`, `maximumDiscountAmount` and `usageLimit` can never be reset to "none" once set. The workaround is to set a value with the same effect (min `0`, a very large cap or limit) or to create a new coupon.
- **The minimum-order failure is 400, other refusals are 409.** `CouponMinimumOrderAmountException` isn't in the conflict list, so it maps to 400 `{message}`, while not-active, expired, not-yet-started and limit-reached are 409. Branch on status and show `message`.
- **The 404 shape differs between routes.** `GET /{id}` and `GET /code/{code}` return ProblemDetails with no `message` (`return NotFound()`), while `PATCH /{id}` for a missing coupon returns 404 `{ "message": "Coupon with ID ... not found" }`.
- **The validator and the service word the same rule differently.** For example, the validator says `A percentage coupon cannot exceed 100.` and the service says `A percentage coupon cannot exceed 100, but DiscountValue was 150.`, the validator says `UsageLimit must be greater than zero.` (PATCH) and the service says `UsageLimit must be greater than zero when set. Leave it empty for an unlimited coupon.`, and the dates message differs too. Which one you get depends on whether the full pair was in the request.
- **Create rejects surrounding whitespace in `code`,** although the code comments say it's trimmed: the pattern validator runs on the raw value, so `" SAVE10 "` fails with `Code may contain only letters, digits, dashes and underscores.` Preview and lookup do trim.
- **Dates in messages use the `u` format with a literal `Z`** (`2026-10-01 00:00:00Z`: a space instead of `T`), unlike the ISO strings in response bodies (see [Dates and times](README.md#dates-and-times)). The value is UTC in both cases.
- **`endDate` is an exact instant.** Sending a date-only `2026-12-31` means the coupon expires at 00:00:00 on Dec 31 (UTC).
- **Body dates with a non-UTC offset** (e.g. `+03:00`) are converted by the JSON deserializer to the *server's* local time before being stored in a `timestamp without time zone` column (legacy Npgsql timestamp mode). Always send UTC with `Z`.
- **A concurrent duplicate create returns 500** (unique index) instead of 409 when two requests pass the "code is free" check at the same moment.
- **`orderBy=UpdatedAt` with `Desc`** lists never-edited coupons (`updatedAt: null`) first, because PostgreSQL sorts NULLs first in descending order.
- **`usedCount` isn't given back on cancellation**, and `usageLimit` is global, not per customer. One customer can use a code on many orders.

# Orders

An order is a committed checkout: the caller's cart, frozen at the prices, names and SKUs it had at that moment, with its own copy of the delivery address, its payment attempts and its parcel. Customers place, list, read and cancel their own orders. Staff search every order and move orders through their lifecycle.

**Base path:** `/api/Orders`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Orders` | Admin only | Search every order (paged) |
| GET | `/api/Orders/me` | User or Admin | The caller's own order history (paged) |
| GET | `/api/Orders/{id}` | Owner or Admin | One order with its lines, address, payments and shipment |
| POST | `/api/Orders/checkout` | User or Admin | Turn the caller's cart into an order, then empty the cart |
| POST | `/api/Orders/{id}/cancel` | Owner only (Admins too, but only for their **own** orders) | Cancel the caller's own order before it ships |
| PATCH | `/api/Orders/{id}/status` | Admin only | Move an order to a new status |

The controller has `[Authorize(Roles = "User,Admin")]` at class level. `GET /api/Orders` and `PATCH /{id}/status` also carry `[Authorize(Roles = "Admin")]`. "Owner" means `order.userId` equals the caller's token id. `GET /{id}` checks ownership through `UserOwnerOrAdminPolicy`, which always lets Admins through. `POST /{id}/cancel` checks ownership in the service and has **no** Admin bypass. Shared rules for routing, JSON, dates, paging, auth and error shapes are in [README → Conventions](README.md#conventions).

## Models

### OrderResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | |
| `userId` | string (uuid) | no | The customer who placed the order. |
| `orderNumber` | string | no | Customer-facing reference, format `ORD-yyyyMMdd-XXXXXXXX` (UTC date of placement + 8 upper-case hex characters), e.g. `ORD-20260924-3F9A1C07`. Unique. |
| `status` | string (OrderStatus **name**) | no | **A string, not a number**: e.g. `"Pending"` (the formatter calls `Status.ToString()`, as for every response enum, see [JSON](README.md#json)). Requests send the number. See [Enums](#enums). |
| `items` | OrderItemResponse[] | no | Non-deleted lines, sorted by `createdAt` ascending. |
| `shippingAddress` | OrderShippingAddressResponse | yes | The address as given at checkout. `null` only on orders placed before addresses were recorded. |
| `payments` | PaymentResponse[] | no | Every non-deleted payment attempt, oldest first. Same shape as [payments.md → PaymentResponse](payments.md#paymentresponse). A new order has exactly one, `Pending`. |
| `shipment` | ShipmentResponse | yes | Same shape as [shipments.md → ShipmentResponse](shipments.md#shipmentresponse). A new order has one, `Pending`. `null` only on orders placed before shipments were tracked. |
| `itemCount` | number | no | Number of **lines**, not units. |
| `subtotal` | number | no | Sum of line `totalAmount`s. Stored at checkout, never recomputed. |
| `discountAmount` | number | no | Order-wide coupon discount. `0` without a coupon. |
| `couponCode` | string | yes | The coupon code as stored on the coupon (trimmed, upper-case). `null` without a coupon. |
| `shippingAmount` | number | no | As sent by the client at checkout. |
| `totalAmount` | number | no | `subtotal - discountAmount + shippingAmount`. Stored at checkout. This is what every payment attempt is for. |
| `createdAt` | string (date-time, UTC) | no | When the order was placed. Checkout, cancel and status changes all answer with the order **re-read from the database**, so in practice order timestamps (nested ones included) have no `Z`. See [Dates and times](README.md#dates-and-times). |
| `updatedAt` | string (date-time, UTC) | yes | `null` until the first status change. |
| `createdById` | string (uuid) | no | The user who checked out (the customer). |
| `updatedById` | string (uuid) | yes | The user who made the last status change. |

### OrderItemResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | |
| `orderId` | string (uuid) | no | |
| `productVariantId` | string (uuid) | no | Link back to the catalogue. Render the copied fields below instead of re-fetching the variant. |
| `productName` | string | no | Product name **at checkout**. |
| `sku` | string | no | Variant SKU **at checkout**. |
| `unitPrice` | number | no | The unit price stored on the **cart line** (see [checkout](#post-apiorderscheckout)), not the catalogue price at checkout time. |
| `quantity` | number | no | |
| `discountAmount` | number | no | Line-level discount. **Always `0`** today: coupons discount the order as a whole. |
| `totalAmount` | number | no | `quantity * unitPrice - discountAmount`. |
| `createdAt` | string (date-time, UTC) | no | The same timestamp for every line on an order. |

### OrderShippingAddressResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | |
| `orderId` | string (uuid) | no | |
| `fullName` | string | no | Recipient, not necessarily the account holder. |
| `phoneNumber` | string | no | |
| `country` | string | no | |
| `city` | string | no | |
| `area` | string | yes | District/neighbourhood. |
| `street` | string | no | |
| `building` | string | no | House or building number. |

All values are stored exactly as sent (not trimmed).

### OrderListResponse

`{ "totalCount": number, "data": OrderResponse[] }`. Every item is a full `OrderResponse`, including items, address, payments and shipment. See [paging](README.md#paging-sorting-filtering).

### Enums

**OrderStatus.** Numbers are sent in the request body and in the `status` query filter (name also accepted there). The **name** comes back in `OrderResponse.status`.

| Name | Value | Meaning |
|---|---|---|
| `Pending` | 1 | Placed by the customer, not yet accepted. Stock is **reserved** from this point. Every new order starts here. |
| `Confirmed` | 2 | Accepted by staff. |
| `Processing` | 3 | Being prepared. |
| `Shipped` | 4 | Handed to the carrier. Reserved stock becomes a real deduction. Can no longer be cancelled. |
| `Delivered` | 5 | Reached the customer. Terminal. |
| `Cancelled` | 6 | Called off before shipping. Reserved stock released. Terminal. |

**PaymentMethod** (checkout request body, number). Full description in [payments.md](payments.md#enums).

| Name | Value |
|---|---|
| `CashOnDelivery` | 1 |
| `Card` | 2 |
| `ZainCash` | 3 |
| `FastPay` | 4 |
| `BankTransfer` | 5 |

**OrderOrderBy** (query `orderBy`, name or number):

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Default. |
| `UpdatedAt` | 2 | Nullable: PostgreSQL puts `null`s first in `Desc`, last in `Asc`. |
| `TotalAmount` | 3 | |
| `Status` | 4 | Sorts by the numeric value (lifecycle order), not alphabetically. |

There is no secondary sort key.

### State machine

Any pair not listed is refused with **409** `"An order cannot move from {Current} to {Next}."`. Asking for the status the order already has is refused with **409** `"Order is already {Current}."`. Nothing ever moves backwards, and `Delivered` / `Cancelled` are terminal.

| From | To | Triggered by | Endpoint |
|---|---|---|---|
| — | Pending | The customer (any User or Admin, for their own cart) | `POST /api/Orders/checkout` |
| Pending | Confirmed | Admin | `PATCH /api/Orders/{id}/status` |
| Pending | Cancelled | The order's owner, or Admin | `POST /api/Orders/{id}/cancel` (owner), `PATCH /api/Orders/{id}/status` (Admin) |
| Confirmed | Processing | Admin | `PATCH /api/Orders/{id}/status` |
| Confirmed | Cancelled | The order's owner, or Admin | `POST /api/Orders/{id}/cancel` (owner), `PATCH /api/Orders/{id}/status` (Admin) |
| Processing | Shipped | Admin | `PATCH /api/Orders/{id}/status` |
| Processing | Cancelled | The order's owner, or Admin | `POST /api/Orders/{id}/cancel` (owner), `PATCH /api/Orders/{id}/status` (Admin) |
| Shipped | Delivered | Admin | `PATCH /api/Orders/{id}/status` |
| Delivered | — | — | Terminal |
| Cancelled | — | — | Terminal |

`Pending → Processing`, `Pending → Shipped`, `Confirmed → Shipped` etc. are **not** allowed: staff must step through every status.

#### Side effects of each transition

Stock is changed **before** the status is written. Payments and the shipment are synced **after** it.

| Entering | Stock (per order line, via the variant's inventory row) | Payments | Shipment |
|---|---|---|---|
| `Pending` (checkout) | `reservedQuantity += quantity` | One new payment, `Pending`, for `totalAmount`, with the chosen method | One new shipment, `Pending` |
| `Confirmed` | — | — | — |
| `Processing` | — | — | — |
| `Shipped` | `quantity -= line qty` (clamped at 0) and `reservedQuantity -= line qty` (clamped at 0 and at the new `quantity`) | — | Synced towards `Shipped` (silently skipped if not allowed; see [shipments.md](shipments.md#how-this-relates-to-order-status)) |
| `Delivered` | — | Every `Pending` **CashOnDelivery** payment → `Paid` (`paidAt` set). Pending payments of any other method are left `Pending`. | Synced towards `Delivered` |
| `Cancelled` | `reservedQuantity -= line qty` (clamped at 0). On-hand `quantity` untouched. | Every `Pending` payment → `Failed`. A `Paid` payment stays `Paid`: **no automatic refund**. | **Not touched** (stays `Pending`) |

A line whose variant has no inventory row is skipped when shipping or cancelling. Order status does **not** depend on payment status: staff can confirm, ship and deliver an order whose card payment is still `Pending`, and a payment turning `Paid` never moves the order.

## Endpoints

### GET /api/Orders

Searches all orders. Soft-deleted orders are never returned.

**Access:** Admin only.

**Query params:**

| Param | Type | Notes |
|---|---|---|
| `orderId` | string (uuid) | Exact match on the order id. |
| `userId` | string (uuid) | Exact match on the customer. |
| `orderNumber` | string | Exact, case-sensitive match. Empty or whitespace is ignored. |
| `status` | OrderStatus | Name (`Pending`) or number (`1`). |
| `createdFrom` | string (date-time) | `createdAt >= createdFrom` (inclusive). Compared against the stored UTC values. |
| `createdTo` | string (date-time) | `createdAt <= createdTo` (inclusive). A date-only value means midnight at the **start** of that day. |
| `minTotalAmount` | number | `totalAmount >= minTotalAmount`. |
| `maxTotalAmount` | number | `totalAmount <= maxTotalAmount`. |
| `orderBy` | OrderOrderBy | Default `CreatedAt`. |
| `orderByDirection` | `Asc`=0 / `Desc`=1 | Default `Desc`. |
| `page` | number | 1-based. `<= 0` becomes 1. |
| `pageSize` | number | Default 10. `<= 0` becomes 10. No maximum. |

All filters combine with AND.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always, for an admin | `OrderListResponse` |
| 400 | A query value cannot be bound (e.g. `status=Foo`, bad uuid) | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Signed in without the Admin role | empty |

### GET /api/Orders/me

The caller's own order history. Takes the same filters as `GET /api/Orders`. `userId` is always replaced with the caller's id from the token, so any `userId` in the query is ignored.

**Access:** User or Admin. An Admin gets only their own orders.

**Query params:** Same as [GET /api/Orders](#get-apiorders). `userId` is ignored.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always | `OrderListResponse` (may be empty) |
| 400 | Unbindable query value | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token has neither the User nor the Admin role | empty |

```json
{
  "totalCount": 1,
  "data": [ { "id": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d", "orderNumber": "ORD-20260924-3F9A1C07", "status": "Pending", "...": "full OrderResponse, see the checkout example" } ]
}
```

### GET /api/Orders/{id}

**Access:** Owner or Admin.

**Path params:**

| Param | Type | Notes |
|---|---|---|
| `id` | string (uuid) | `:guid` constraint. A non-uuid value gives 404 with an empty body. |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found and the caller may see it | `OrderResponse` |
| 401 | No or invalid token | empty |
| 403 | The order exists but belongs to someone else (caller not Admin) | empty |
| 404 | No such order, or soft-deleted | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` ([Errors](README.md#errors) shape 4) |
| 404 | Non-uuid `id` (route mismatch) | Empty |

### POST /api/Orders/checkout

Places the caller's cart as an order. The steps run in this order:

1. **Load the cart** of the caller (by token id). No cart row → 404. Only non-deleted lines count, taken in the order they were added. No lines → 400.
2. **Check every line before writing anything.** For each line: the variant must exist and not be soft-deleted (404), must be `isActive` (409), its product must exist (404), and the variant's inventory must have `availableQuantity` (`quantity - reservedQuantity`) of at least the line quantity. A missing inventory row counts as out of stock (409). The product name and variant SKU are copied here.
3. **Price the lines.** Line total = `quantity × cartLine.unitPrice`, with a line discount of `0`. The unit price comes from the **cart line**, which was set from the catalogue when the item was last added or its quantity last updated (`/api/Carts`), not re-read now. `subtotal` = sum of line totals.
4. **Redeem the coupon** if `couponCode` is non-blank (null, `""` and whitespace mean no coupon). The code is trimmed and upper-cased, then looked up. It must exist and not be soft-deleted, be active, `startDate <= now <= endDate`, have redemptions left, and `subtotal >= minimumOrderAmount` (when set). Its usage count is then incremented atomically, which is the only place a coupon use is spent. Discount: a percentage is `round(subtotal × value / 100, 2, away from zero)`, a fixed amount is the value. Either is capped at `maximumDiscountAmount` (when set) and clamped to `[0, subtotal]`. A code that fails any check **stops the checkout**. It is never silently dropped. The intended pre-check is [`POST /api/Coupons/preview`](coupons.md), but that endpoint is currently **Admin only** (see Known quirks), so for a customer the checkout call itself is the only check.
5. **Sanity-check amounts** (defensive, unreachable through validated input): discount ≥ 0, shipping ≥ 0, discount ≤ subtotal.
6. **Write the order** (status `Pending`, `totalAmount = subtotal - discountAmount + shippingAmount`, generated `orderNumber`) together with its shipping address, then write all lines.
7. **Reserve stock**: for each line, re-check availability, then `reservedQuantity += quantity`. On-hand `quantity` is not changed until the order ships.
8. **Open a payment**: `Pending`, method = `paymentMethod`, amount = `totalAmount`. Nothing is charged. See [payments.md](payments.md) for how it gets settled.
9. **Open a shipment**: `Pending`, no carrier or tracking number.
10. **Clear the cart**: every line is soft-deleted. The cart row itself stays.

The response is the freshly re-read order, including the one payment and the shipment. **None of this runs in a database transaction.** See [Known quirks](#known-quirks) for what a failure part-way through leaves behind.

The client supplies `shippingAmount`. The server does not calculate shipping.

**Access:** User or Admin. It always uses the caller's own cart.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `couponCode` | string \| null | no | Omitted, `null`, `""` or whitespace means no coupon. Case and surrounding spaces don't matter. |
| `shippingAmount` | number | no | Defaults to `0`. Must be `>= 0`. |
| `shippingAddress` | object | yes | Must be present in the JSON (C# `required`). |
| `shippingAddress.fullName` | string | yes | Present in the JSON (C# `required`). |
| `shippingAddress.phoneNumber` | string | yes | Present in the JSON. 7–20 characters, any characters (no format check). |
| `shippingAddress.country` | string | yes | Present in the JSON. |
| `shippingAddress.city` | string | yes | Present in the JSON. |
| `shippingAddress.area` | string \| null | no | Optional. |
| `shippingAddress.street` | string | yes | Present in the JSON. |
| `shippingAddress.building` | string | yes | Present in the JSON. |
| `paymentMethod` | PaymentMethod (number) | yes | Must be present in the JSON, as a **number** 1–5. A string name gives a 400 ProblemDetails. |

```json
{
  "couponCode": "save10",
  "shippingAmount": 5000,
  "shippingAddress": {
    "fullName": "Ali Hassan",
    "phoneNumber": "07701234567",
    "country": "Iraq",
    "city": "Baghdad",
    "area": "Karrada",
    "street": "Street 62",
    "building": "14"
  },
  "paymentMethod": 1
}
```

**Validation** (400, bare JSON array of messages, all failures together). `shippingAddress`, `paymentMethod` and the required address fields are C# `required`: **missing or `null` fails model binding first** with a 400 ProblemDetails ([Errors](README.md#errors) shape 2), so the validator's "required"/null messages below are only a backstop. Empty or whitespace strings do reach the validator.

- `couponCode` longer than 40 characters (checked only when non-blank): `"CouponCode cannot exceed 40 characters."`
- `shippingAmount` negative: `"ShippingAmount cannot be negative."`
- `shippingAddress` is `null` (backstop, binding answers first): `"ShippingAddress is required."`
- `paymentMethod` not one of 1–5 (e.g. `0`, `6`): `"PaymentMethod must be one of CashOnDelivery, Card, ZainCash, FastPay or BankTransfer."`
- `fullName`, `country`, `city`, `street`, `building`: each is checked the same way (`{Name}` is `FullName`, `Country`, `City`, `Street` or `Building`, and `{Display}` is FluentValidation's spaced name: `Full Name`, `Country`, `City`, `Street`, `Building`):
  - `null`: ProblemDetails from binding (see above). The validator's own null rule is not reached.
  - `""` or whitespace only: two messages, `"'{Display}' must not be empty."` and `"{Name} cannot be empty or whitespace."`
  - longer than 100 characters: `"{Name} cannot exceed 100 characters."`
- `phoneNumber`:
  - `null`: ProblemDetails from binding (see above).
  - `""`: `"'Phone Number' must not be empty."`, `"PhoneNumber cannot be empty or whitespace."` and `"PhoneNumber must be at least 7 characters long."`
  - whitespace only, shorter than 7: same three as `""`. Whitespace only, 7 or more characters: the first two only.
  - shorter than 7 characters: `"PhoneNumber must be at least 7 characters long."`
  - longer than 20 characters: `"PhoneNumber cannot exceed 20 characters."`
- `area` longer than 100 characters (checked only when non-blank): `"Area cannot exceed 100 characters."`

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Order placed. `Location` header points to `/api/Orders/{id}` | `OrderResponse` |
| 400 | Validator failure | bare array (messages above) |
| 400 | `shippingAddress`, `paymentMethod` or a required address field missing from the JSON or `null`; `paymentMethod` sent as a string; malformed JSON | ProblemDetails |
| 415 | Missing body or no `Content-Type: application/json` | ProblemDetails |
| 400 | Cart has no live lines | `{ "message": "Cannot check out an empty cart." }` |
| 400 | Basket below the coupon's minimum | `{ "message": "Coupon {CODE} requires an order of at least {minimumOrderAmount}, but the order comes to {subtotal}." }` |
| 400 | (defensive, not reachable with validated input) | `{ "message": "DiscountAmount cannot be negative." }` / `"ShippingAmount cannot be negative."` / `"DiscountAmount ({discount}) cannot be greater than the subtotal ({subtotal})."` |
| 401 | No or invalid token | empty |
| 403 | Token has neither the User nor the Admin role | empty |
| 404 | Caller has never had a cart | `{ "message": "Cart for user with ID {userId} not found" }` |
| 404 | A cart line's variant was deleted | `{ "message": "Product variant with ID {variantId} not found" }` |
| 404 | A variant's product row is gone | `{ "message": "Product with ID {productId} not found" }` |
| 404 | Coupon code doesn't exist (or is soft-deleted) | `{ "message": "Coupon with code {CODE} not found" }` (code shown trimmed and upper-cased) |
| 409 | A cart line's variant is inactive | `{ "message": "Product variant {variantId} is not active." }` |
| 409 | No inventory row for a variant | `{ "message": "Product variant {variantId} is out of stock." }` |
| 409 | Not enough available stock | `{ "message": "Product variant {variantId} has {available} unit(s) available but {requested} were requested." }` |
| 409 | Coupon switched off | `{ "message": "Coupon {CODE} is not active." }` |
| 409 | Coupon window not open yet | `{ "message": "Coupon {CODE} cannot be used before {startDate}." }` |
| 409 | Coupon expired | `{ "message": "Coupon {CODE} expired on {endDate}." }` |
| 409 | Coupon used up | `{ "message": "Coupon {CODE} has been redeemed {usedCount} time(s), which is its limit." }` |
| 409 | Coupon's last use taken by a concurrent checkout | `{ "message": "Coupon {CODE} has been fully redeemed." }` |
| 500 | Could not generate a unique order number in 5 tries, or another unexpected failure | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` header |

Dates in the coupon messages use the .NET `u` format, e.g. `2026-10-01 00:00:00Z`. Variant and product ids in messages are lowercase hyphenated uuids. Stock is checked in step 2 **and** again in step 7, so the 409 stock messages can come from either step. From step 7 the order already exists (see Known quirks).

Example (2 × 25000 + 1 × 15000, `SAVE10` = 10%, shipping 5000):

```json
{
  "id": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
  "userId": "a1b2c3d4-0000-4000-8000-000000000001",
  "orderNumber": "ORD-20260924-3F9A1C07",
  "status": "Pending",
  "items": [
    {
      "id": "5d0c9a4e-1111-4a2b-8c3d-000000000001",
      "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
      "productVariantId": "9e7d6c5b-2222-4a2b-8c3d-000000000001",
      "productName": "Cotton T-Shirt",
      "sku": "TSHIRT-BLK-M",
      "unitPrice": 25000,
      "quantity": 2,
      "discountAmount": 0,
      "totalAmount": 50000,
      "createdAt": "2026-09-24T10:15:00.123456"
    },
    {
      "id": "5d0c9a4e-1111-4a2b-8c3d-000000000002",
      "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
      "productVariantId": "9e7d6c5b-2222-4a2b-8c3d-000000000002",
      "productName": "Canvas Cap",
      "sku": "CAP-NVY",
      "unitPrice": 15000,
      "quantity": 1,
      "discountAmount": 0,
      "totalAmount": 15000,
      "createdAt": "2026-09-24T10:15:00.123456"
    }
  ],
  "shippingAddress": {
    "id": "7a6b5c4d-3333-4a2b-8c3d-000000000001",
    "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
    "fullName": "Ali Hassan",
    "phoneNumber": "07701234567",
    "country": "Iraq",
    "city": "Baghdad",
    "area": "Karrada",
    "street": "Street 62",
    "building": "14"
  },
  "payments": [
    {
      "id": "3c2b1a09-4444-4a2b-8c3d-000000000001",
      "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
      "paymentMethod": "CashOnDelivery",
      "paymentStatus": "Pending",
      "amount": 63500,
      "transactionId": null,
      "paidAt": null,
      "createdAt": "2026-09-24T10:15:00.456789",
      "updatedAt": null,
      "createdById": "a1b2c3d4-0000-4000-8000-000000000001",
      "updatedById": null
    }
  ],
  "shipment": {
    "id": "6f1c0e0e-6a55-4c1b-9d38-0f7b5f6c2a11",
    "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
    "trackingNumber": null,
    "shippingProvider": null,
    "status": "Pending",
    "shippedAt": null,
    "deliveredAt": null,
    "createdAt": "2026-09-24T10:15:00.512345",
    "updatedAt": null,
    "createdById": "a1b2c3d4-0000-4000-8000-000000000001",
    "updatedById": null
  },
  "itemCount": 2,
  "subtotal": 65000,
  "discountAmount": 6500,
  "couponCode": "SAVE10",
  "shippingAmount": 5000,
  "totalAmount": 63500,
  "createdAt": "2026-09-24T10:15:00.123456",
  "updatedAt": null,
  "createdById": "a1b2c3d4-0000-4000-8000-000000000001",
  "updatedById": null
}
```

### POST /api/Orders/{id}/cancel

Cancels the caller's **own** order. This is allowed from `Pending`, `Confirmed` or `Processing`. It releases the reserved stock and fails every `Pending` payment. A `Paid` payment is **not** refunded (staff do that through [`PATCH /api/Payments/{id}/status`](payments.md#patch-apipaymentsidstatus)). The shipment and the coupon redemption are left as they are. See the [side effects table](#side-effects-of-each-transition).

Someone else's order is reported as **404** (with a message), not 403, so a stranger can't learn that it exists. This applies to Admins as well: an Admin cancelling another user's order gets 404 and must use `PATCH /api/Orders/{id}/status` with `6` instead.

**Access:** Owner only (User or Admin role, and `order.userId` must equal the caller).

**Path params:** `id`, string (uuid). `:guid` constraint.

**Request body:** none.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Cancelled | `OrderResponse` (`status: "Cancelled"`) |
| 401 | No or invalid token | empty |
| 403 | Token has neither the User nor the Admin role | empty |
| 404 | Non-uuid `id` | empty |
| 404 | No such order, soft-deleted, **or not the caller's** | `{ "message": "Order with ID {id} not found" }` |
| 409 | Already cancelled | `{ "message": "Order is already Cancelled." }` |
| 409 | `Shipped` or `Delivered` | `{ "message": "An order cannot move from Shipped to Cancelled." }` / `"An order cannot move from Delivered to Cancelled."` |

### PATCH /api/Orders/{id}/status

Moves any order to a new status, following the [state machine](#state-machine), and applies the [side effects](#side-effects-of-each-transition). Payment status is not checked.

**Access:** Admin only.

**Path params:** `id`, string (uuid). `:guid` constraint.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | OrderStatus (number) | yes | Must be a **number** 1–6. A string name such as `"Shipped"` cannot be bound and gives a 400 ProblemDetails. |

```json
{ "status": 2 }
```

**Validation** (400, bare JSON array):

- A number outside the enum (e.g. `0`, `7`): `"Status must be one of Pending, Confirmed, Processing, Shipped, Delivered or Cancelled."`

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Moved | `OrderResponse` (re-read after the payment/shipment sync, so `payments` and `shipment` reflect it) |
| 400 | Invalid enum number | bare array (message above) |
| 400 | `status` missing, `null`, a string, or malformed JSON | ProblemDetails |
| 401 / 403 | No token / not Admin | empty |
| 404 | Non-uuid `id` | empty |
| 404 | Order not found (or soft-deleted) | `{ "message": "Order with ID {id} not found" }` |
| 409 | Target equals the current status | `{ "message": "Order is already {Current}." }`, e.g. `"Order is already Pending."` |
| 409 | Transition not allowed | `{ "message": "An order cannot move from {Current} to {Next}." }`, e.g. `"An order cannot move from Pending to Shipped."` |
| 500 | Unexpected failure while adjusting stock or syncing | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` |

Status names in messages are the enum names.

## Known quirks

- **Enums are names out, numbers in** (the API-wide rule in [JSON](README.md#json)). `status`, `payments[].paymentMethod`, `payments[].paymentStatus` and `shipment.status` arrive as names, while `PATCH …/status` and the checkout `paymentMethod` need **numbers**. The frontend needs a name↔number map.
- **Checkout is not atomic.** Each step saves on its own and nothing is rolled back:
  - A failure **after step 4** (for example the final stock re-check in step 7 losing a race) leaves the coupon use **spent** with no order to show for it.
  - A failure **from step 7 on** leaves an order in the database (status `Pending`, possibly with some lines reserved and others not, possibly without a payment or shipment) while the request answers with an error and the **cart is not cleared**. Retrying then creates a second order.
- **No idempotency on checkout.** Two concurrent submits can both pass the checks and create two orders from the same cart. A sequential double-submit gets `400 "Cannot check out an empty cart."` on the second call, because the first one cleared the cart. Disable the button while the request is in flight.
- **Cart prices can be stale.** Lines are billed at the unit price stored on the cart line when it was last added or updated, not at the current catalogue price. A customer who left an item in the cart for weeks pays the old price, whether it went up or down.
- **The client sets `shippingAmount`.** Any value `>= 0`, including `0`, is accepted. Nothing on the server works out shipping.
- **Customers can't preview a coupon.** Checkout's design assumes the basket page calls `POST /api/Coupons/preview` first. But `CouponsController` is `[Authorize(Roles = "Admin")]` at class level, and the preview action's `User,Admin` doesn't lift that, so a `User` token gets 403. A bad code surfaces only as a checkout error (404/409/400 above). Map those messages back to the coupon field.
- **Cancelling doesn't give back the coupon use.** The coupon's used count is not decremented on cancel.
- **Cancelling doesn't refund.** A `Paid` payment stays `Paid` on a cancelled order. Only `Pending` payments are failed.
- **Cancelling leaves the shipment `Pending`.** See [shipments.md → Known quirks](shipments.md#known-quirks).
- **Delivered does not settle online payments.** Only `CashOnDelivery` payments are auto-settled on `Delivered`. A `Card`/`ZainCash`/`FastPay`/`BankTransfer` payment still `Pending` stays `Pending`, and the order still shows `Delivered`.
- **Order and payment are not coupled.** An order can be shipped and delivered unpaid, and a payment becoming `Paid` does not confirm the order.
- **Inconsistent "not yours" answers.** `GET /api/Orders/{id}` answers **403** (empty) for someone else's order, while `POST /api/Orders/{id}/cancel` answers **404** with a message.
- **Admins cannot use `/cancel` on other users' orders.** There is no Admin bypass in the service. Admins must use `PATCH /{id}/status` with `6`.
- **No concurrency guard on transitions.** Status updates are unconditional `UPDATE`s. Two simultaneous transitions (for example two cancels) can both pass the transition check, so reserved stock can be released twice. The release is clamped at 0, so it cannot go negative.
- **Line order within an order is not guaranteed.** Items are sorted by `createdAt`, but every line of an order shares the same timestamp, so the order the lines come back in is up to the database.
- **List responses are heavy.** Every `OrderResponse` in `GET /api/Orders` and `/me` embeds all lines, the address, every payment and the shipment. With no `pageSize` cap, a large page is expensive.

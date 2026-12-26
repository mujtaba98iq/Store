# Shipments

A shipment is the parcel for an order: its carrier, its tracking number, and how far along it is. Every order has at most one. Checkout opens one automatically (status `Pending`). Staff move it along its lifecycle. Customers can only read the parcels for their own orders.

**Base path:** `/api/Shipments`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Shipments` | Admin only | Search every shipment (paged) |
| GET | `/api/Shipments/me` | User or Admin | The caller's own shipments (paged) |
| GET | `/api/Shipments/order/{orderId}` | Owner or Admin | The shipment for one order |
| GET | `/api/Shipments/{id}` | Owner or Admin | One shipment by id |
| POST | `/api/Shipments` | Admin only | Open a shipment for an order that has none |
| PATCH | `/api/Shipments/{id}` | Admin only | Set the carrier and/or tracking number |
| PATCH | `/api/Shipments/{id}/status` | Admin only | Move the shipment to a new status |

The controller has `[Authorize(Roles = "User,Admin")]` at class level. The admin-only actions also carry `[Authorize(Roles = "Admin")]`. "Owner" means the user who owns the shipment's **order** (`order.userId` equals the caller's token id). Ownership is checked through the `UserOwnerOrAdminPolicy`, which always lets Admins through. Shared rules for routing, JSON, dates, paging, auth and error shapes are in [README → Conventions](README.md#conventions).

## Models

### ShipmentResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | |
| `orderId` | string (uuid) | no | The order this shipment belongs to. It never changes. |
| `trackingNumber` | string | yes | `null` until staff set it. |
| `shippingProvider` | string | yes | Carrier name, free text. `null` until staff set it. |
| `status` | string (ShipmentStatus **name**) | no | **A string, not a number**: e.g. `"Pending"`, `"OutForDelivery"`. The formatter calls `Status.ToString()`, as for every response enum ([JSON](README.md#json)). Requests send the number. See [Enums](#enums). |
| `shippedAt` | string (date-time, UTC) | yes | Set the first time the shipment enters `Shipped`, then never changed. |
| `deliveredAt` | string (date-time, UTC) | yes | Set the first time the shipment enters `Delivered`, then never changed. A shipment that goes `Delivered` → `Returned` keeps it. A shipment returned before delivery keeps `null`. |
| `createdAt` | string (date-time, UTC) | no | Every write answers with the shipment re-read from the database, so in practice these timestamps have no `Z`. Parse both forms anyway, see [Dates and times](README.md#dates-and-times). |
| `updatedAt` | string (date-time, UTC) | yes | `null` until the first update. |
| `createdById` | string (uuid) | no | The user whose request created it. For checkout-created shipments this is the customer. |
| `updatedById` | string (uuid) | yes | |

### ShipmentListResponse

`{ "totalCount": number, "data": ShipmentResponse[] }`. See [paging](README.md#paging-sorting-filtering).

### Enums

**ShipmentStatus.** Numbers are sent in the request body and in the `status` query filter. The **name** comes back in responses.

| Name | Value | Meaning |
|---|---|---|
| `Pending` | 1 | Waiting for the warehouse. Nothing picked yet. Every new shipment starts here. |
| `Preparing` | 2 | Being picked and packed. |
| `Shipped` | 3 | Handed to the carrier. Sets `shippedAt`. |
| `OutForDelivery` | 4 | With the courier for delivery today. |
| `Delivered` | 5 | Reached the customer. Sets `deliveredAt`. |
| `Returned` | 6 | Came back: refused, undeliverable, or sent back by the customer. Terminal. |

**ShipmentOrderBy** (query `orderBy`, name or number):

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Default. |
| `UpdatedAt` | 2 | |
| `ShippedAt` | 3 | |
| `DeliveredAt` | 4 | |
| `Status` | 5 | Sorts by the numeric value (lifecycle order), not alphabetically. |

### State machine

Staff moves (`PATCH /api/Shipments/{id}/status`). Any pair not listed is refused with 409. Asking for the status the shipment already has is also refused with 409.

| From | To | Triggered by | Endpoint |
|---|---|---|---|
| Pending | Preparing | Admin | `PATCH /api/Shipments/{id}/status` |
| Pending | Shipped | Admin, or the order moving to `Shipped` | `PATCH /api/Shipments/{id}/status`, or order status update (see below) |
| Preparing | Shipped | Admin, or the order moving to `Shipped` | same as above |
| Shipped | OutForDelivery | Admin | `PATCH /api/Shipments/{id}/status` |
| Shipped | Delivered | Admin, or the order moving to `Delivered` | `PATCH /api/Shipments/{id}/status`, or order status update |
| Shipped | Returned | Admin | `PATCH /api/Shipments/{id}/status` |
| OutForDelivery | Delivered | Admin, or the order moving to `Delivered` | `PATCH /api/Shipments/{id}/status`, or order status update |
| OutForDelivery | Returned | Admin | `PATCH /api/Shipments/{id}/status` |
| Delivered | Returned | Admin | `PATCH /api/Shipments/{id}/status` |
| Returned | — | — | Terminal |

`Preparing` is optional: `Pending → Shipped` is allowed directly. Nothing ever moves backwards.

#### How this relates to order status

Order status and shipment status are two separate fields, and they are coupled in **one direction only**.

- **Checkout** (placing an order) creates the shipment with status `Pending`. It has no tracking number and no carrier.
- **Order → `Shipped`** (via the Orders status endpoint) syncs the shipment towards `Shipped`. **Order → `Delivered`** syncs it towards `Delivered`. The sync is silent. If the shipment is already in the target status, or the move is not allowed from where it is, the shipment is left alone and the order change still succeeds. Examples:
  - The shipment is already `OutForDelivery` or `Delivered` when the order is marked `Shipped`: the shipment stays where it is.
  - The shipment is still `Pending`/`Preparing` when the order is marked `Delivered`. This cannot happen via orders alone, because the order must pass through `Shipped` first, which moves the shipment too. It can happen only if something else held the shipment back. In that case the shipment stays behind.
  - The shipment is `Returned`: it stays `Returned`.
- If the order has no shipment (it was placed before shipments existed), the sync creates one (`Pending`, created by the user who made the order update) and then applies the move.
- **Order → `Confirmed` / `Processing` / `Cancelled`** does nothing to the shipment. A cancelled order's shipment stays `Pending`.
- **Changing shipment status never changes the order.** It does not change stock or payments either. Marking a shipment `Delivered` does **not** mark the order delivered and does **not** settle a cash-on-delivery payment. Only the order's own status change does those things. If the frontend needs "delivered" to mean something for the customer, drive it through the order status endpoint.

Order statuses, for reference: Pending=1, Confirmed=2, Processing=3, Shipped=4, Delivered=5, Cancelled=6. Order transitions: Pending→Confirmed|Cancelled, Confirmed→Processing|Cancelled, Processing→Shipped|Cancelled, Shipped→Delivered.

#### One shipment per order

The database has a unique key on `Shipments.OrderId` (a one-to-one with Order). `POST /api/Shipments` checks for an existing shipment on the order first and answers 409 if there is one. The order a shipment belongs to cannot be changed.

## Endpoints

### GET /api/Shipments

Searches all shipments. Soft-deleted shipments are never returned.

**Access:** Admin only.

**Query params:**

| Param | Type | Notes |
|---|---|---|
| `shipmentId` | string (uuid) | Exact match on the shipment id. |
| `orderId` | string (uuid) | Exact match. |
| `userId` | string (uuid) | The owner of the shipment's order. Matched through the order. |
| `trackingNumber` | string | Exact, case-sensitive match. Empty or whitespace is ignored. |
| `shippingProvider` | string | Exact, case-sensitive match. Empty or whitespace is ignored. |
| `status` | ShipmentStatus | Name (`Shipped`) or number (`3`). |
| `createdFrom` | string (date-time) | `createdAt >= createdFrom` (inclusive). Compared against UTC values. |
| `createdTo` | string (date-time) | `createdAt <= createdTo` (inclusive). A date-only value means midnight at the start of that day. |
| `orderBy` | ShipmentOrderBy | Default `CreatedAt`. |
| `orderByDirection` | `Asc`=0 / `Desc`=1 | Default `Desc`. |
| `page` | number | 1-based. `<= 0` becomes 1. |
| `pageSize` | number | Default 10. `<= 0` becomes 10. Maximum 200; larger values are clamped. |

When sorting by a nullable column (`UpdatedAt`, `ShippedAt`, `DeliveredAt`), PostgreSQL puts `null`s **first** in `Desc` and **last** in `Asc`. There is no secondary sort key.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always, for an admin | `ShipmentListResponse` |
| 400 | A query value cannot be bound (e.g. `status=Foo`, bad uuid) | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Signed in without the Admin role | empty |

```json
{
  "totalCount": 1,
  "data": [
    {
      "id": "6f1c0e0e-6a55-4c1b-9d38-0f7b5f6c2a11",
      "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
      "trackingNumber": "JD014600006212345678",
      "shippingProvider": "DHL",
      "status": "Shipped",
      "shippedAt": "2026-09-20T09:14:03.512",
      "deliveredAt": null,
      "createdAt": "2026-09-19T17:02:44.120",
      "updatedAt": "2026-09-20T09:14:03.512",
      "createdById": "a1b2c3d4-0000-4000-8000-000000000001",
      "updatedById": "a1b2c3d4-0000-4000-8000-0000000000ad"
    }
  ]
}
```

### GET /api/Shipments/me

Returns the shipments for the caller's own orders. It takes the same filters as `GET /api/Shipments`. `userId` is always replaced with the caller's id from the token, so any `userId` in the query is ignored.

**Access:** User or Admin. An Admin gets only the shipments for their own orders.

**Query params:** Same as [GET /api/Shipments](#get-apishipments). `userId` is ignored.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always | `ShipmentListResponse` (may be empty) |
| 400 | Unbindable query value | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token has neither the User nor the Admin role | empty |

### GET /api/Shipments/order/{orderId}

Returns the one shipment for an order. Ownership is checked against the order, not the shipment.

**Access:** Owner of the order, or Admin.

**Path params:**

| Param | Type | Notes |
|---|---|---|
| `orderId` | string (uuid) | `:guid` constraint. A non-uuid value gives 404 with an empty body. |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found and the caller may see it | `ShipmentResponse` |
| 401 | No or invalid token | empty |
| 403 | The order exists but belongs to someone else (and the caller is not Admin) | empty |
| 404 | No such order (or it is soft-deleted) | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` ([Errors](README.md#errors) shape 4) |
| 404 | The order exists and is the caller's, but has no shipment | Same ProblemDetails |
| 404 | Non-uuid `orderId` (route mismatch) | Empty |

The two 404 cases look the same. Treat 404 as "no shipment to show". Orders placed through checkout always have a shipment.

### GET /api/Shipments/{id}

**Access:** Owner of the shipment's order, or Admin.

**Path params:** `id`, string (uuid). `:guid` constraint.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found and the caller may see it | `ShipmentResponse` |
| 401 | No or invalid token | empty |
| 403 | The shipment exists but its order belongs to someone else | empty |
| 404 | No such shipment (or soft-deleted), or its order could not be loaded | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` (shape 4) |
| 404 | Non-uuid `id` (route mismatch) | Empty |

### POST /api/Shipments

Opens a shipment for an order that has none. Checkout already does this for every new order, so this endpoint is only for orders placed before shipment tracking existed. The new shipment always starts as `Pending`. The order's status is **not** checked, so a shipment can be opened for a cancelled or delivered order.

**Access:** Admin only.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `orderId` | string (uuid) | yes | Must be present in the JSON (C# `required`). |
| `trackingNumber` | string \| null | no | Omitted or `null` means not set. |
| `shippingProvider` | string \| null | no | Omitted or `null` means not set. |

```json
{ "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d", "trackingNumber": null, "shippingProvider": "Aramex" }
```

**Validation** (400, bare JSON array of messages):

- `orderId` is the empty uuid (`00000000-0000-0000-0000-000000000000`): `"OrderId is required."`
- `trackingNumber` is present (not null) and empty or whitespace: `"TrackingNumber cannot be empty or whitespace."`
- `trackingNumber` is longer than 100 characters: `"TrackingNumber cannot exceed 100 characters."`
- `shippingProvider` is present (not null) and empty or whitespace: `"ShippingProvider cannot be empty or whitespace."`
- `shippingProvider` is longer than 100 characters: `"ShippingProvider cannot exceed 100 characters."`

Values are stored as sent. They are not trimmed.

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Created. The `Location` header points to `/api/Shipments/{id}` | `ShipmentResponse` (`status: "Pending"`) |
| 400 | Validator failure | `["OrderId is required."]` etc. |
| 400 | `orderId` missing from the JSON, `null`, or not a uuid; malformed JSON | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Not Admin | empty |
| 404 | Order not found (or soft-deleted) | `{ "message": "Order with ID {orderId} not found" }` |
| 409 | Order already has a shipment | `{ "message": "Order {orderNumber} already has a shipment." }` (uses the order **number**, not the id) |
| 500 | Two creates for the same order race past the check and hit the unique key | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` header |

```json
{
  "id": "6f1c0e0e-6a55-4c1b-9d38-0f7b5f6c2a11",
  "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
  "trackingNumber": null,
  "shippingProvider": "Aramex",
  "status": "Pending",
  "shippedAt": null,
  "deliveredAt": null,
  "createdAt": "2026-09-24T10:00:00.000",
  "updatedAt": null,
  "createdById": "a1b2c3d4-0000-4000-8000-0000000000ad",
  "updatedById": null
}
```

### PATCH /api/Shipments/{id}

Sets the carrier and/or tracking number. It works in any status, including `Delivered` and `Returned`. It never changes the status.

**Access:** Admin only.

**Path params:** `id`, string (uuid). `:guid` constraint.

**Request body** (both optional):

| Field | Type | Notes |
|---|---|---|
| `trackingNumber` | string \| null | Omitted or `null` keeps the current value. There is no way to clear it back to `null`. |
| `shippingProvider` | string \| null | Omitted or `null` keeps the current value. There is no way to clear it. |

```json
{ "trackingNumber": "JD014600006212345678" }
```

An empty body `{}` is accepted. It changes nothing except `updatedAt` and `updatedById`.

**Validation** (400, bare JSON array):

- `"TrackingNumber cannot be empty or whitespace."` (sent, but empty or whitespace. Blank does not clear the value.)
- `"TrackingNumber cannot exceed 100 characters."`
- `"ShippingProvider cannot be empty or whitespace."`
- `"ShippingProvider cannot exceed 100 characters."`

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated | `ShipmentResponse` |
| 400 | Validator failure | bare array |
| 400 | Malformed JSON / wrong types | ProblemDetails |
| 401 / 403 | No token / not Admin | empty |
| 404 | Non-uuid `id` | empty |
| 404 | Shipment not found (or soft-deleted) | `{ "message": "Shipment with ID {id} not found" }` |

### PATCH /api/Shipments/{id}/status

Moves the shipment to a new status, following the [state machine](#state-machine). Entering `Shipped` sets `shippedAt` if it is still empty. Entering `Delivered` sets `deliveredAt` if it is still empty. This endpoint does **not** change the order, stock, or payments. See [How this relates to order status](#how-this-relates-to-order-status).

**Access:** Admin only.

**Path params:** `id`, string (uuid). `:guid` constraint.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | ShipmentStatus (number) | yes | Must be a **number** (1–6). A string name such as `"Shipped"` cannot be bound and gives a 400 ProblemDetails. |

```json
{ "status": 3 }
```

**Validation** (400, bare JSON array):

- A number outside the enum (e.g. `0`, `7`): `"Status must be one of Pending, Preparing, Shipped, OutForDelivery, Delivered or Returned."`

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Moved | `ShipmentResponse` |
| 400 | Invalid enum number | bare array (message above) |
| 400 | `status` missing, `null`, a string, or malformed JSON | ProblemDetails |
| 401 / 403 | No token / not Admin | empty |
| 404 | Non-uuid `id` | empty |
| 404 | Shipment not found | `{ "message": "Shipment with ID {id} not found" }` |
| 409 | Target equals the current status | `{ "message": "Shipment is already {Current}." }` (for example `"Shipment is already Shipped."`) |
| 409 | Transition not allowed | `{ "message": "A shipment cannot move from {Current} to {Next}." }` (for example `"A shipment cannot move from Pending to Delivered."`) |

Status names in these messages are the enum names (`OutForDelivery`, not "Out for delivery").

## Known quirks

- **Enums are names out, numbers in** (the API-wide rule in [JSON](README.md#json)). `status` arrives as `"Pending"`, `"Shipped"` and so on, but `PATCH …/status` needs the **number**, and the `status` query filter accepts either. The frontend needs a name↔number map.
- **Shipment status and order status can drift apart.** An admin can mark a shipment `Shipped`/`Delivered`/`Returned` while the order is still `Pending` or `Processing`. Nothing syncs back to the order. The reserved stock is not settled, and a cash-on-delivery payment is not settled on shipment `Delivered`.
- **Cancelling an order leaves its shipment `Pending`.** No status reflects the cancellation, so a cancelled order's shipment looks exactly like one still waiting for the warehouse. Check the order status when displaying it.
- **`POST /api/Shipments` does not check order status.** A shipment can be opened for a `Cancelled` or `Delivered` order.
- **Owner reads answer 403 for someone else's order or shipment** (`Forbid()`). This reveals that the id exists. `GET /api/Orders/{id}`, `GET /api/Carts/{id}` and the Payments owner reads also answer 403. `GET /api/Wishlist/{id}`, `GET /api/Reviews/{id}` (for an unapproved review) and `POST /api/Orders/{id}/cancel` answer 404 instead.
- **`trackingNumber` / `shippingProvider` cannot be cleared** once set. `null` means "keep" and blank is rejected.
- **Unique-key race on create.** Two simultaneous `POST`s for the same order can both pass the existence check. The second then fails with a 500 (`"An unexpected error occurred."`) instead of the 409.
- **`GET /api/Shipments/me` can include shipments of soft-deleted orders.** The `userId` filter reads the order through a navigation that does not exclude soft-deleted orders. `GET /order/{orderId}` answers 404 for the same order, because `FindById` on orders does exclude them.

# Payments

A payment is one attempt to settle an order, always for the order's full `totalAmount`. An order can have several: a declined attempt followed by a retry, or a settled payment that was later refunded. Checkout opens the first attempt automatically. Customers read their own payments and can open a fresh attempt (for example to switch method). Staff record the outcome: paid, failed or refunded.

**Base path:** `/api/Payments`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Payments` | Admin only | Search every payment (paged) |
| GET | `/api/Payments/me` | User or Admin | Payments on the caller's own orders (paged) |
| GET | `/api/Payments/order/{orderId}` | Owner or Admin | Every attempt against one order, oldest first (not paged) |
| GET | `/api/Payments/{id}` | Owner or Admin | One payment by id |
| POST | `/api/Payments` | Owner or Admin | Open a new attempt against an order (fails any pending one) |
| PATCH | `/api/Payments/{id}/status` | Admin only | Mark an attempt paid, failed or refunded |

The controller has `[Authorize(Roles = "User,Admin")]` at class level. `GET /api/Payments` and `PATCH /{id}/status` also carry `[Authorize(Roles = "Admin")]`. "Owner" means the user who owns the payment's **order** (`order.userId` equals the caller's token id). Payments have no user of their own. Ownership is checked through `UserOwnerOrAdminPolicy`, which always lets Admins through. Shared rules for routing, JSON, dates, paging, auth and error shapes are in [README → Conventions](README.md#conventions).

## Models

### Payment providers: there is no online payment flow yet

On `main`, **no payment provider is integrated**. The `StoreBackend/Integration` project contains no source files, there is no `IPaymentProvider` in `Domain`, and no endpoint takes a provider callback, webhook or return URL. Concretely, for the frontend:

- **Nothing is charged by the API, whatever the method.** `Card`, `ZainCash`, `FastPay`, `BankTransfer` and `CashOnDelivery` all behave the same: the payment is created `Pending` and stays there until something below moves it.
- **No response contains a redirect/checkout URL** or any provider data. `POST /api/Orders/checkout` and `POST /api/Payments` return the plain order/payment. There is nothing for the frontend to navigate to.
- **How a payment reaches its final status:**
  - `CashOnDelivery`: automatically `Paid` when staff mark the order `Delivered` ([orders.md](orders.md#side-effects-of-each-transition)).
  - Every other method: only when an **Admin** calls [`PATCH /api/Payments/{id}/status`](#patch-apipaymentsidstatus) with `2` (Paid, plus the provider's `transactionId`) or `3` (Failed). This is the "provider's answer is written down here" step, done by hand.
- **How the frontend learns the outcome:** there is no push. Re-fetch `GET /api/Payments/{id}`, `GET /api/Payments/order/{orderId}` or `GET /api/Orders/{id}` (its `payments` array) when the page is opened or refreshed.
- **Is an order paid?** Yes if any of its payments has `paymentStatus: "Paid"`. `"Refunded"` means the money went back. The newest attempt is the last element of the oldest-first list.

Provider integration work (ZainCash etc.) exists only as uncommitted changes stashed on the `PaymentsMethods` branch. It is **not** part of this contract. Update this page when it lands.

### PaymentResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | |
| `orderId` | string (uuid) | no | |
| `paymentMethod` | string (PaymentMethod **name**) | no | **A string, not a number**: e.g. `"CashOnDelivery"`. Rendered with `ToString()`, like every response enum ([JSON](README.md#json)). |
| `paymentStatus` | string (PaymentStatus **name**) | no | **A string, not a number**: e.g. `"Pending"`. Rendered with `ToString()`. |
| `amount` | number | no | The order's `totalAmount` at the moment the attempt was opened. Never taken from the request. |
| `transactionId` | string | yes | Provider reference. `null` until staff supply one. Cash-on-delivery payments settled on delivery keep `null`. |
| `paidAt` | string (date-time, UTC) | yes | Set the first time the payment becomes `Paid`. Kept after a refund. |
| `createdAt` | string (date-time, UTC) | no | Every write answers with the payment re-read from the database, so in practice these timestamps have no `Z`. Parse both forms anyway, see [Dates and times](README.md#dates-and-times). |
| `updatedAt` | string (date-time, UTC) | yes | `null` until the first status change. |
| `createdById` | string (uuid) | no | Who opened the attempt. For the checkout-created payment, the customer. |
| `updatedById` | string (uuid) | yes | Who made the last status change (an Admin, the customer whose new attempt failed this one, or the user who moved the order). |

### PaymentListResponse

`{ "totalCount": number, "data": PaymentResponse[] }`. See [paging](README.md#paging-sorting-filtering).

### Enums

**PaymentMethod.** A number in request bodies and the `paymentMethod` query filter (name also accepted there). The **name** comes back in responses.

| Name | Value | Meaning |
|---|---|---|
| `CashOnDelivery` | 1 | Collected by the courier. Settled automatically when the order is marked `Delivered`. Never needs a `transactionId`. |
| `Card` | 2 | Settled by an Admin (with a `transactionId`). |
| `ZainCash` | 3 | Settled by an Admin (with a `transactionId`). No ZainCash integration on `main`. |
| `FastPay` | 4 | Settled by an Admin (with a `transactionId`). |
| `BankTransfer` | 5 | The customer pays at their bank. Confirmed by an Admin (with a `transactionId`) once the funds are seen. |

**PaymentStatus.** A number in the request body and the `paymentStatus` query filter (name also accepted there). The **name** comes back in responses.

| Name | Value | Meaning |
|---|---|---|
| `Pending` | 1 | Opened, not settled. Every new payment starts here. |
| `Paid` | 2 | Money received. Sets `paidAt`. |
| `Failed` | 3 | Did not go through, or was superseded or voided. Terminal: a retry is a **new** payment. |
| `Refunded` | 4 | Money returned, recorded on the payment that took it. Terminal. |

**PaymentOrderBy** (query `orderBy`, name or number):

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Default. |
| `UpdatedAt` | 2 | Nullable: PostgreSQL puts `null`s first in `Desc`, last in `Asc`. |
| `Amount` | 3 | |
| `PaidAt` | 4 | Nullable, same `null` placement. |
| `PaymentStatus` | 5 | Sorts by the numeric value (lifecycle order), not alphabetically. |

There is no secondary sort key.

### State machine

The Admin endpoint enforces this table. Any pair not listed is refused with **409** `"A payment cannot move from {Current} to {Next}."`. Asking for the current status is refused with **409** `"Payment is already {Current}."`. The automatic moves below only ever touch `Pending` payments.

| From | To | Triggered by | Endpoint |
|---|---|---|---|
| — | Pending | Checkout (the customer) | `POST /api/Orders/checkout` |
| — | Pending | The order's owner, or Admin | `POST /api/Payments` |
| Pending | Paid | Admin. A `transactionId` is required unless the method is `CashOnDelivery` | `PATCH /api/Payments/{id}/status` |
| Pending | Paid | Automatic, `CashOnDelivery` only, when the order is marked `Delivered` (by an Admin) | `PATCH /api/Orders/{id}/status` |
| Pending | Failed | Admin | `PATCH /api/Payments/{id}/status` |
| Pending | Failed | Automatic: a new attempt is opened for the same order (by the owner or an Admin) | `POST /api/Payments` |
| Pending | Failed | Automatic: the order is cancelled (by its owner or an Admin) | `POST /api/Orders/{id}/cancel`, `PATCH /api/Orders/{id}/status` |
| Paid | Refunded | Admin | `PATCH /api/Payments/{id}/status` |
| Failed | — | — | Terminal |
| Refunded | — | — | Terminal |

`Paid → Failed`, `Failed → Paid`, `Refunded → *` and any move back to `Pending` are refused. Payment status changes **never** change the order's status, stock or shipment.

**Order rules for opening an attempt:** the order must not be `Cancelled`, and none of its payments may be `Paid`. A `Refunded` payment does not count as paid, so a refunded order can be paid again. Any other order status (including `Shipped` and `Delivered`) accepts a new attempt.

## Endpoints

### GET /api/Payments

Searches all payments. Soft-deleted payments are never returned.

**Access:** Admin only.

**Query params:**

| Param | Type | Notes |
|---|---|---|
| `paymentId` | string (uuid) | Exact match on the payment id. |
| `orderId` | string (uuid) | Exact match. |
| `userId` | string (uuid) | Owner of the payment's order. Matched through the order. |
| `paymentMethod` | PaymentMethod | Name (`Card`) or number (`2`). |
| `paymentStatus` | PaymentStatus | Name (`Paid`) or number (`2`). |
| `createdFrom` | string (date-time) | `createdAt >= createdFrom` (inclusive). Compared against the stored UTC values. |
| `createdTo` | string (date-time) | `createdAt <= createdTo` (inclusive). A date-only value means midnight at the **start** of that day. |
| `minAmount` | number | `amount >= minAmount`. |
| `maxAmount` | number | `amount <= maxAmount`. |
| `orderBy` | PaymentOrderBy | Default `CreatedAt`. |
| `orderByDirection` | `Asc`=0 / `Desc`=1 | Default `Desc`. |
| `page` | number | 1-based. `<= 0` becomes 1. |
| `pageSize` | number | Default 10. `<= 0` becomes 10. Maximum 200; larger values are clamped. |

All filters combine with AND.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always, for an admin | `PaymentListResponse` |
| 400 | A query value cannot be bound (e.g. `paymentStatus=Foo`, bad uuid) | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Signed in without the Admin role | empty |

```json
{
  "totalCount": 1,
  "data": [
    {
      "id": "3c2b1a09-4444-4a2b-8c3d-000000000001",
      "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
      "paymentMethod": "Card",
      "paymentStatus": "Paid",
      "amount": 63500,
      "transactionId": "TXN-88213377",
      "paidAt": "2026-09-24T11:02:10.004512",
      "createdAt": "2026-09-24T10:15:00.456789",
      "updatedAt": "2026-09-24T11:02:10.004512",
      "createdById": "a1b2c3d4-0000-4000-8000-000000000001",
      "updatedById": "a1b2c3d4-0000-4000-8000-0000000000ad"
    }
  ]
}
```

### GET /api/Payments/me

The payments on the caller's own orders. It takes the same filters as `GET /api/Payments`. `userId` is always replaced with the caller's id from the token, so any `userId` in the query is ignored.

**Access:** User or Admin. An Admin gets only the payments on their own orders.

**Query params:** Same as [GET /api/Payments](#get-apipayments). `userId` is ignored.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always | `PaymentListResponse` (may be empty) |
| 400 | Unbindable query value | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token has neither the User nor the Admin role | empty |

### GET /api/Payments/order/{orderId}

Every non-deleted payment against one order, **oldest first**, as a plain array (not paged, no `totalCount`). Ownership is checked against the order, so an order with no payments answers `[]` rather than 404.

**Access:** Owner of the order, or Admin.

**Path params:**

| Param | Type | Notes |
|---|---|---|
| `orderId` | string (uuid) | `:guid` constraint. A non-uuid value gives 404 with an empty body. |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Order found and the caller may see it | `PaymentResponse[]` (may be empty) |
| 401 | No or invalid token | empty |
| 403 | The order belongs to someone else (caller not Admin) | empty |
| 404 | No such order, or soft-deleted | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` ([Errors](README.md#errors) shape 4) |
| 404 | Non-uuid `orderId` (route mismatch) | Empty |

```json
[
  { "id": "3c2b1a09-4444-4a2b-8c3d-000000000001", "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d", "paymentMethod": "Card", "paymentStatus": "Failed", "amount": 63500, "transactionId": null, "paidAt": null, "createdAt": "2026-09-24T10:15:00.456789", "updatedAt": "2026-09-24T10:40:12.300000", "createdById": "a1b2c3d4-0000-4000-8000-000000000001", "updatedById": "a1b2c3d4-0000-4000-8000-000000000001" },
  { "id": "8e9f0a1b-5555-4a2b-8c3d-000000000002", "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d", "paymentMethod": "CashOnDelivery", "paymentStatus": "Pending", "amount": 63500, "transactionId": null, "paidAt": null, "createdAt": "2026-09-24T10:40:12.310000", "updatedAt": null, "createdById": "a1b2c3d4-0000-4000-8000-000000000001", "updatedById": null }
]
```

### GET /api/Payments/{id}

**Access:** Owner of the payment's order, or Admin.

**Path params:** `id`, string (uuid). `:guid` constraint.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found and the caller may see it | `PaymentResponse` |
| 401 | No or invalid token | empty |
| 403 | The payment's order belongs to someone else | empty |
| 404 | No such payment (or soft-deleted), or its order could not be loaded | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` (shape 4) |
| 404 | Non-uuid `id` (route mismatch) | Empty |

### POST /api/Payments

Opens a fresh attempt against an order, for the order's full `totalAmount`. Use it to retry after a `Failed` attempt, or to switch method (for example from `Card` to `CashOnDelivery`). Steps:

1. The order is loaded (404 if missing or soft-deleted) and ownership is checked (403).
2. The order must not be `Cancelled` (409).
3. No existing payment on the order may be `Paid` (409).
4. Every `Pending` payment on the order is moved to `Failed` (with `updatedById` = the caller). An order never has two pending attempts at once.
5. A new `Pending` payment is created with the given method and `amount = order.totalAmount`.

Nothing is charged and no provider is contacted (see [Payment providers](#payment-providers-there-is-no-online-payment-flow-yet)). There is no idempotency key: every successful call creates a new row and fails the previous pending one.

**Access:** Owner of the order, or Admin.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `orderId` | string (uuid) | yes | Must be present in the JSON (C# `required`). |
| `paymentMethod` | PaymentMethod (number) | yes | Must be present in the JSON, as a **number** 1–5. A string name gives a 400 ProblemDetails. |

There is no `amount` field. The amount always comes from the order.

```json
{ "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d", "paymentMethod": 1 }
```

**Validation** (400, bare JSON array):

- `orderId` is the empty uuid (`00000000-0000-0000-0000-000000000000`): `"OrderId is required."`
- `paymentMethod` not one of 1–5: `"PaymentMethod must be one of CashOnDelivery, Card, ZainCash, FastPay or BankTransfer."`

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Created. `Location` header points to `/api/Payments/{id}` | `PaymentResponse` (`paymentStatus: "Pending"`) |
| 400 | Validator failure | bare array (messages above) |
| 400 | `orderId`/`paymentMethod` missing from the JSON, `orderId` not a uuid, `paymentMethod` a string, malformed JSON | ProblemDetails |
| 401 | No or invalid token | empty |
| 403 | Token has neither role, or the order belongs to someone else | empty |
| 404 | Order not found (or soft-deleted) | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` (shape 4): the controller checks before the service, so there is no domain message |
| 409 | Order is cancelled | `{ "message": "Order {orderNumber} has been cancelled and cannot be paid for." }` |
| 409 | Order already has a `Paid` payment | `{ "message": "Order {orderNumber} has already been paid." }` |

Both 409 messages use the order **number** (e.g. `ORD-20260924-3F9A1C07`), not the id.

```json
{
  "id": "8e9f0a1b-5555-4a2b-8c3d-000000000002",
  "orderId": "0b8a7f0c-2d3e-4b5a-9c6d-7e8f9a0b1c2d",
  "paymentMethod": "CashOnDelivery",
  "paymentStatus": "Pending",
  "amount": 63500,
  "transactionId": null,
  "paidAt": null,
  "createdAt": "2026-09-24T10:40:12.310000",
  "updatedAt": null,
  "createdById": "a1b2c3d4-0000-4000-8000-000000000001",
  "updatedById": null
}
```

### PATCH /api/Payments/{id}/status

Records the outcome of an attempt, following the [state machine](#state-machine). This is where a provider's answer is written down (by hand, today).

- **→ Paid:** for any method other than `CashOnDelivery`, a transaction reference is required: the request's `transactionId`, or failing that one already stored on the payment. The reference must not already belong to a **different** payment. `paidAt` is set if still empty.
- **→ Failed / Refunded:** no reference needed. `paidAt` is left unchanged (a refunded payment keeps its `paidAt`).
- If `transactionId` is sent, it is stored on **any** transition and replaces the stored one. Omitted or `null` keeps the stored value.
- The order's status, stock and shipment are not touched. Marking `Refunded` does not cancel the order.

**Access:** Admin only.

**Path params:** `id`, string (uuid). `:guid` constraint.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `paymentStatus` | PaymentStatus (number) | yes | Must be present in the JSON, as a **number** 1–4. |
| `transactionId` | string \| null | no | Provider reference. Omitted or `null` keeps the current value. Stored as sent (not trimmed). |

```json
{ "paymentStatus": 2, "transactionId": "TXN-88213377" }
```

**Validation** (400, bare JSON array):

- `paymentStatus` not one of 1–4: `"PaymentStatus must be one of Pending, Paid, Failed or Refunded."`
- `transactionId` sent (not null) but empty or whitespace: `"TransactionId cannot be empty or whitespace."`
- `transactionId` longer than 100 characters: `"TransactionId cannot exceed 100 characters."`

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated | `PaymentResponse` |
| 400 | Validator failure | bare array (messages above) |
| 400 | `paymentStatus` missing, `null` or a string; malformed JSON | ProblemDetails |
| 400 | → Paid on a non-cash payment with no reference in the request or on the payment | `{ "message": "A {PaymentMethod} payment needs a TransactionId before it can be marked as paid." }`, e.g. `"A Card payment needs a TransactionId before it can be marked as paid."` |
| 401 / 403 | No token / not Admin | empty |
| 404 | Non-uuid `id` | empty |
| 404 | Payment not found (or soft-deleted) | `{ "message": "Payment with ID {id} not found" }` |
| 409 | Target equals the current status | `{ "message": "Payment is already {Current}." }`, e.g. `"Payment is already Paid."` |
| 409 | Transition not allowed | `{ "message": "A payment cannot move from {Current} to {Next}." }`, e.g. `"A payment cannot move from Failed to Paid."` |
| 409 | → Paid with a reference already on another payment | `{ "message": "Transaction {transactionId} has already been recorded against another payment." }` |
| 500 | A `transactionId` that already belongs to another payment was sent on a transition that skips the duplicate check (→ Failed, → Refunded, or → Paid on `CashOnDelivery`), or two Paid updates raced; the unique index rejects it | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` |

The transition check runs before the reference check. An invalid transition always answers 409 even if the reference is also missing.

## Known quirks

- **No provider integration.** Every non-cash payment needs an Admin to mark it `Paid` by hand. There's no redirect URL, callback or webhook. See [Payment providers](#payment-providers-there-is-no-online-payment-flow-yet).
- **Enums are names out, numbers in** (the API-wide rule in [JSON](README.md#json)). `paymentMethod` and `paymentStatus` arrive as names, request bodies need the **numbers**, query filters accept either. The frontend needs a name↔number map.
- **A customer can fail a payment that is about to be settled.** `POST /api/Payments` by the owner moves every `Pending` attempt to `Failed` without asking. If staff (or, later, a provider) then try to mark the old attempt `Paid`, they get `409 "A payment cannot move from Failed to Paid."`.
- **No idempotency on `POST /api/Payments`.** A double-click opens two attempts. The first is immediately `Failed` by the second. Both show in the history.
- **Duplicate `transactionId` can surface as 500.** The duplicate check runs only for → Paid on non-cash methods. Sending another payment's reference with → Failed, → Refunded, or → Paid on `CashOnDelivery` hits the database's unique index and answers `500 "An unexpected error occurred."` instead of the 409.
- **A refund can overwrite the charge reference.** Sending `transactionId` with → Refunded replaces the reference stored when the payment was marked `Paid`. The original is lost.
- **Refunds don't touch the order.** A `Refunded` payment leaves the order in its current status, and a new payment can then be opened and paid for the same order.
- **Online payments are not auto-settled on delivery.** Only `CashOnDelivery` is marked `Paid` when the order is delivered. A pending card/wallet/bank payment stays `Pending` on a `Delivered` order.
- **Cancelling an order never refunds.** Only `Pending` attempts are failed. A `Paid` one stays `Paid` until an Admin marks it `Refunded`.
- **`amount` is a snapshot.** It is the order's `totalAmount` when the attempt was opened. Order totals never change after checkout, so today this always equals `order.totalAmount`.
- **`GET /api/Payments/me` (and the `userId` filter) can include payments of soft-deleted orders**, and `GET /api/Payments/{id}` still shows a payment whose order is soft-deleted. The order navigation used for these doesn't exclude soft-deleted orders. `GET /api/Payments/order/{orderId}` and `POST /api/Payments` answer 404 for the same order.
- **Owner reads answer 403 for someone else's order or payment** (`Forbid()`). This reveals that the id exists.

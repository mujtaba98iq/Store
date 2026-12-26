# P0-08: Give staff an order management screen

> **Parent:** STORE-P0-008 · **Children:** 4 · **Status:** IN PROGRESS · **Launch gate:** Yes
> Basis: `main` at `91741dc` (= `origin/main`, the owner's commit of the formerly staged changes; line numbers are unchanged), inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-008-01 | Admin orders list page | Frontend | APPROVED (owner-approved, committed `31e0ada`) | — | Yes | — |
| STORE-P0-008-02 | Return the allowed next statuses with each order | Backend | BLOCKED: D5 open parts | 009-01 | Yes | — |
| STORE-P0-008-03 | Admin order details with status actions | Frontend | BLOCKED: after 008-02 | 008-02 | Yes | — |
| STORE-P0-008-04 | Enter shipment tracking from the order screen | Frontend | BLOCKED: after 008-03 | 008-03 (soft: 009-04) | No | — |

## STORE-P0-008: Give staff an order management screen

| Field | Value |
|---|---|
| Task ID | STORE-P0-008 |
| Title | Give staff an order management screen |
| Priority | P0 · launch gate |
| Type | Frontend |
| Status | IN PROGRESS |
| Approval | — (the actions follow the lifecycle rules confirmed in D5, task 009-01) |

### Problem description

Customers can now place orders from the new checkout page, but staff have no screen to see or process them. The backend already lets an Admin list orders, read one, and move it through its statuses. The frontend has no admin orders route, no list, and no way to call the status endpoint.

Until this exists, staff can work orders only by calling the API by hand, for example through the API reference page. Moving an order also has side effects: shipping deducts stock, delivery settles the cash-on-delivery payment, cancelling releases stock. Doing that by hand is error-prone. In practice, orders stay `Pending`, and no cash-on-delivery payment is ever settled.

### Current implementation

Backend (ready):
- ✅ `GET /api/orders` is Admin-only ([OrdersController.cs:17-24](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L17-L24)). Filters: `OrderId`, `UserId`, `OrderNumber`, `Status`, `CreatedFrom`, `CreatedTo`, `MinTotalAmount`, `MaxTotalAmount`, `OrderBy` ([OrderFilters.cs:5-22](../../../StoreBackend/Domain/Orders/DTOs/OrderFilters.cs#L5-L22)), plus `Page`, `PageSize` and `OrderByDirection` from `ListingOptions` ([ListingOptions.cs:4-26](../../../StoreBackend/Sheard/Type/ListingOptions.cs#L4-L26)). Sort keys: `CreatedAt`, `UpdatedAt`, `TotalAmount`, `Status` ([OrderOrderBy.cs:3-9](../../../StoreBackend/Domain/Orders/DTOs/OrderOrderBy.cs#L3-L9)).
- ✅ Each listed order comes with its lines, address, payments and shipment ([OrdersRepository.cs:142-155](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L142-L155)). The response has `userId` but no customer name or username ([OrderResponse.cs:6-57](../../../StoreBackend/RestApi/Orders/DTOs/Responses/OrderResponse.cs#L6-L57)). The address snapshot does carry the recipient's `fullName` and `phoneNumber`.
- ✅ `OrderNumber` is an exact-match filter ([OrdersRepository.cs:68-70](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L68-L70)).
- ✅ `GET /api/orders/{id}` serves the owner or an Admin ([OrdersController.cs:116-130](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L116-L130)).
- ✅ `PATCH /api/orders/{id}/status` with `{ status }` is Admin-only ([OrdersController.cs:99-114](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L99-L114)). Allowed moves: Pending → Confirmed or Cancelled; Confirmed → Processing or Cancelled; Processing → Shipped or Cancelled; Shipped → Delivered ([OrderService.cs:47-55](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L47-L55)).
- ✅ Side effects of a move: Shipped settles reserved stock and Cancelled releases it ([OrderService.cs:284-288](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L284-L288)). Shipped and Delivered sync the shipment; Delivered settles cash on delivery; Cancelled voids outstanding payments ([OrderService.cs:308-332](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L308-L332)).
- ✅ A refused move throws `InvalidOrderStatusTransitionException`, which returns 409 ([DomainExceptionStatusMap.cs:22-31](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs#L22-L31)).
- ✅ Shipments: Admin `PATCH /api/shipments/{id}` sets `trackingNumber` and `shippingProvider` ([ShipmentsController.cs:103-108](../../../StoreBackend/RestApi/Shipments/Controllers/ShipmentsController.cs#L103-L108)). Admin `PATCH /api/shipments/{id}/status` changes the shipment status directly ([ShipmentsController.cs:126-131](../../../StoreBackend/RestApi/Shipments/Controllers/ShipmentsController.cs#L126-L131)).

Frontend (missing):
- ✅ `ApiOrdersService` has only `mine`, `getById`, `checkout` and `cancel` ([orders.ts:36-94](../../../Store-frontend/src/app/core/services/api/orders.ts#L36-L94)). There is no admin list and no status update.
- ✅ Routes: `orders` and `orders/:id` are the customer's pages under `authGuard`. The admin pages (`categories`, `users`, `product-variants`, `inventories`) are top-level paths under `adminGuard` ([app.routes.ts:50-103](../../../Store-frontend/src/app/app.routes.ts#L50-L103)). No admin orders route exists.
- ✅ The header shows admin links through an `adminOnly` flag ([header.ts:59-98](../../../Store-frontend/src/app/core/layout/header/header.ts#L59-L98)).
- ✅ Reusable parts: `OrderStatusBadge` ([order-status.ts:75](../../../Store-frontend/src/app/shared/components/order-status/order-status.ts#L75)), `OrderProgress` ([order-progress.ts:180](../../../Store-frontend/src/app/modules/orders/components/order-progress/order-progress.ts#L180)), `Modal` and `BusyButton` (imported by [order-details.ts:4-6](../../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.ts#L4-L6)), test fixtures in [order-fixtures.ts](../../../Store-frontend/src/app/modules/orders/testing/order-fixtures.ts), and the admin list pattern in `modules/inventories` ([inventories-store.ts](../../../Store-frontend/src/app/modules/inventories/data-access/inventories-store.ts)).
- ✅ The customer page copies the cancel rule into the frontend (`CANCELLABLE_STATUSES`, [order-status.ts:32-36](../../../Store-frontend/src/app/core/models/enums/order-status.ts#L32-L36)). This is the duplication 008-02 avoids for admins.

### Required changes

1. An admin list of all orders with filters and paging. (008-01)
2. The API tells the client which statuses an order may move to next, so the UI never copies the rules. (008-02)
3. An admin order page that shows everything about the order and offers only the allowed moves, with confirmation for those that change stock or money. (008-03)
4. Tracking number and courier entry on that page. (008-04)

### Detailed implementation steps

1. Start 008-01 now: it needs nothing new from the backend.
2. When 009-01 (D5) is confirmed, build 008-02 alongside 009-02 and 009-03, which change the same rules.
3. Build 008-03 on 008-02's field, then 008-04 as a section of the same page.
4. Add one admin header link for the new list.

### Affected files or modules

Existing (verified):
- `Store-frontend/src/app/app.routes.ts`
- `Store-frontend/src/app/core/services/api/orders.ts`
- `Store-frontend/src/app/core/models/interfaces/order.ts`
- `Store-frontend/src/app/core/layout/header/header.ts`
- `Store-frontend/src/app/modules/orders/testing/order-fixtures.ts`
- `StoreBackend/RestApi/Orders/DTOs/Responses/OrderResponse.cs`, `StoreBackend/RestApi/Orders/Formatters/OrderResponseFormatter.cs`
- `StoreBackend/Domain/Orders/Services/OrderService.cs`, `IOrderService` (same folder)
- `docs/api/orders.md`

New (proposed): `Store-frontend/src/app/modules/admin-orders/` (pages, data-access stores, specs); `Store-frontend/src/app/core/services/api/shipments.ts`.

### API changes

- `OrderResponse` gains `allowedNextStatuses` (008-02). Additive.
- Everything else uses existing endpoints.

### Database changes

None.

### Dependencies

- **Hard:** 009-01 (D5) for 008-02 and so for 008-03 and 008-04.
- **Soft:** 009-02 (same code as 008-02); 010-04 (page-size cap protects the list endpoint).
- **Decisions:** D5 via 009-01.

### Acceptance criteria

- [ ] An Admin can list all orders, filter by status, date range, order number and amount, and page through them.
- [ ] An Admin can open any order and see items, address, payments, shipment and totals.
- [ ] The page offers only the moves the API says are allowed, and a move updates the page.
- [ ] Moves that change stock or money ask for confirmation first.
- [ ] A non-admin cannot reach the screen, and the API refuses them anyway.

### Test scenarios

**Success**
- List, filter, open, confirm a Pending order, ship it, mark it delivered: each step shows the new status, and the payment shows Paid after delivery.

**Failure**
- The status call returns 409 because someone else moved the order first: the page shows the message and reloads.

**Edge**
- An order with no shipment row or no payments renders without errors.
- An order in a final status (Delivered, Cancelled) shows no action buttons.

**Security**
- A `User` token opening the admin route is redirected by `adminGuard`; calling `GET /api/orders` or `PATCH …/status` directly returns 403.

### Definition of Done

- [ ] All four children done and reviewed.
- [ ] Specs green; `ng build` passes; backend tests for 008-02 green in CI (once 011-06 exists).
- [ ] `docs/api/orders.md` documents `allowedNextStatuses`.
- [ ] Walked through once end to end against a local backend.

### Risks and notes

- The rules behind the buttons will change in P0-09 (payment guards, shipment ownership, returns). Because 008-02 serves them from the API, the UI does not need to change when they do.
- 🔶 Customer search by name or phone is not supported by `OrderFilters`. For P0, staff can filter by order number (exact), status and dates. Partial search is a P1 change.

---

## STORE-P0-008-01: Admin orders list page

| Field | Value |
|---|---|
| Task ID | STORE-P0-008-01 |
| Title | Admin orders list page |
| Priority | P0 · launch gate |
| Type | Frontend |
| Status | APPROVED. Owner-approved and committed in `31e0ada`. Developer 2; independent review PASS by Reviewer 2 (2026-12-26, 3 rounds) |
| Gate | Yes |
| Approval | — |

### Problem description

Staff cannot see incoming orders. The API offers an Admin listing with filters, but no page calls it.

### Current implementation

- ✅ `GET /api/orders` with the filters listed in the parent task ([OrdersController.cs:17-24](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L17-L24), [OrderFilters.cs:5-22](../../../StoreBackend/Domain/Orders/DTOs/OrderFilters.cs#L5-L22)).
- ✅ The page size defaults to 10. It had no upper limit until 010-04, which caps it at 200 ([ListingOptions.cs:6-19](../../../StoreBackend/Sheard/Type/ListingOptions.cs#L6-L19), applied at [OrdersRepository.cs:24](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L24)).
- ✅ The customer list uses `ApiOrdersService.mine` with `Page`, `PageSize` and `Status` params ([orders.ts:14-26](../../../Store-frontend/src/app/core/services/api/orders.ts#L14-L26), [orders.ts:44-53](../../../Store-frontend/src/app/core/services/api/orders.ts#L44-L53)).
- ✅ The inventories admin page is the nearest pattern: signal store with filter inputs, `PAGE_SIZE`, total pages, error message ([inventories-store.ts:118-209](../../../Store-frontend/src/app/modules/inventories/data-access/inventories-store.ts#L118-L209)).
- ✅ The `orders` path belongs to the customer ([app.routes.ts:53-58](../../../Store-frontend/src/app/app.routes.ts#L53-L58)).

### Required changes

- A route and page for the admin list, guarded by `adminGuard`.
- An API method for `GET /api/orders` with the admin filters.
- A store that holds filters, page and sort, as the inventories store does.
- A header link for admins.

Route naming is a technical choice, not a business decision. Options: `admin/orders` (recommended: clear, does not clash with the customer's `orders`, leaves room to group admin pages later), `manage/orders`, or `all-orders`.

### Detailed implementation steps

1. In `core/services/api/orders.ts`, add an `AdminOrdersQuery` type and a `list(query: Signal<AdminOrdersQuery>)` method returning `httpResource<PaginatedResult<Order>>` for `GET ${ORDERS_URL}`. Send only the filters that are set: `Page`, `PageSize`, `Status`, `OrderNumber`, `CreatedFrom`, `CreatedTo`, `MinTotalAmount`, `MaxTotalAmount`, `OrderBy`, `OrderByDirection`.
2. New (proposed) `modules/admin-orders/data-access/admin-orders-store.ts`: signals for each filter, page, sort; `PAGE_SIZE = 20`; `totalPages`; `errorMessage`; a `hasFilters` flag and `clearFilters()`. Copy the shape of `InventoriesStore`.
3. New (proposed) `modules/admin-orders/pages/admin-orders/admin-orders.{ts,html,scss}`:
   - Filter bar: status select (from `OrderStatus`), order number, from/to dates, min/max total.
   - Table or cards: order number (link to the details page from 008-03), date, recipient name and phone (from `shippingAddress`), item count, total, order status (`OrderStatusBadge`), latest payment status, shipment status.
   - Paging control (the customer list uses a `Pager` component; reuse it).
   - Empty, loading and error states.
4. In `app.routes.ts`, add `{ path: 'admin/orders', title: 'STOR — Manage Orders', canActivate: [adminGuard], loadComponent: … }` before the `**` route.
5. In `header.ts`, add `{ label: 'Manage orders', link: '/admin/orders', activeClass: 'nav__link--active', adminOnly: true }`. A distinct label is needed because admins also see the customer "Orders" link ([header.ts:61](../../../Store-frontend/src/app/core/layout/header/header.ts#L61)).
6. New (proposed) `admin-orders.spec.ts` using `order-fixtures.ts`: renders rows, sends the right query params, shows the empty state, and handles an error.

### Affected files or modules

- `Store-frontend/src/app/core/services/api/orders.ts`
- `Store-frontend/src/app/app.routes.ts`
- `Store-frontend/src/app/core/layout/header/header.ts`
- `Store-frontend/src/app/modules/orders/testing/order-fixtures.ts` (more fixtures if needed)
- New (proposed): `Store-frontend/src/app/modules/admin-orders/data-access/admin-orders-store.ts`, `Store-frontend/src/app/modules/admin-orders/pages/admin-orders/*`

### API changes

None. Uses `GET /api/orders`.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** none. 010-04's page-size cap changes nothing here as long as the page asks for 20.
- **Decisions:** none.

### Acceptance criteria

- [ ] `/admin/orders` lists all customers' orders, newest first, 20 per page.
- [ ] Each filter changes the request and the results; clearing filters resets them.
- [ ] Each row links to the order's admin page.
- [ ] Only admins see the header link, and the route is guarded.

### Test scenarios

**Success**
- Default load: request has `Page=1&PageSize=20`, rows render with status badges.
- Status filter `Pending`: request carries `Status=Pending`.

**Failure**
- API returns 500: the error message shows and the page does not crash.

**Edge**
- No orders: the empty state shows.
- Date range across midnight: 🔶 the backend runs with Npgsql's legacy timestamp behaviour, so check that `CreatedFrom`/`CreatedTo` filter on the day the admin expects, and send UTC ISO strings.
- An order whose `shippingAddress` is null renders "—" for the recipient.

**Security**
- A `User` account navigating to `/admin/orders` is redirected by `adminGuard`.
- The page never sends `UserId` from user input unless an admin filter explicitly uses it.

### Definition of Done

- [ ] Code reviewed; spec green; `ng build` passes.
- [ ] Checked by hand with an admin and a user account against a local backend.
- [ ] Tests green in CI (once 011-06 exists).

### Risks and notes

- Every listed order is loaded with its lines, payments and shipment ([OrdersRepository.cs:142-155](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L142-L155)). At 20 per page this is fine. A slimmer list response is a P1 optimisation.
- The response has no customer username, only `userId`. Showing the recipient from the address is enough for P0.
- ✅ Implemented 2026-12-26 at `/admin/orders`. Rows link to `/orders/:id` until 008-03 adds the admin details page; see the note in 008-03. Totals use the currency pipe with no currency code, so 012-02 can switch the app to IQD in one place.
- ✅ Existing bug, out of scope (confirmed by both developer and reviewer): the API returns `createdAt` without a `Z`, and the date pipe reads it as local time. An order placed in Baghdad between 00:00 and 02:59 matches that day's date filter but is shown with the previous day's date. This affects every page that shows order dates (`docs/api/README.md` already mentions it). Fix it centrally, as its own task, by serialising `DateTime` as UTC or parsing it as UTC in the frontend.

---

## STORE-P0-008-02: Return the allowed next statuses with each order

| Field | Value |
|---|---|
| Task ID | STORE-P0-008-02 |
| Title | Return the allowed next statuses with each order |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: D5 open parts |
| Gate | Yes |
| Approval | — |

### Problem description

The admin page needs to know which buttons to show. If it copies the transition table into Angular, every rule change in P0-09 (payment guards, shipment ownership, returns) has to be made twice. The customer page already does this for cancellation (`CANCELLABLE_STATUSES`), and the two copies can drift.

### Current implementation

- ✅ The rules are a private dictionary inside `OrderService` ([OrderService.cs:47-55](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L47-L55)), checked by `EnsureTransitionIsAllowed` ([OrderService.cs:457](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L457)).
- ✅ The order response is built by `OrderResponseFormatter.One` ([OrderResponseFormatter.cs:26](../../../StoreBackend/RestApi/Orders/Formatters/OrderResponseFormatter.cs#L26)) and has no field about allowed moves ([OrderResponse.cs:6-57](../../../StoreBackend/RestApi/Orders/DTOs/Responses/OrderResponse.cs#L6-L57)).
- ✅ The frontend copies the customer's cancel rule ([order-status.ts:27-36](../../../Store-frontend/src/app/core/models/enums/order-status.ts#L27-L36)).

### Required changes

- One place in Domain that answers "which statuses may this order move to next?". It is used both when a move is attempted and when the response is built.
- `OrderResponse.allowedNextStatuses`: the statuses staff may move the order to, under the rules confirmed in 009-01, including payment guards from 009-03.
- Optional, recommended: `canCancel` for the caller, so the customer page can drop `CANCELLABLE_STATUSES`. Keep it out of scope if it slows P0.

### Detailed implementation steps

1. Move the transition table out of `OrderService` into a new (proposed) `StoreBackend/Domain/Orders/Services/OrderLifecycle.cs` with `IReadOnlyList<OrderStatus> AllowedNext(Order order)`. It applies the table, plus any guard 009-03 adds (for example "not Shipped until Paid" for prepaid methods), which needs the order's payments; the list query already includes them ([OrdersRepository.cs:142-155](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L142-L155)).
2. `EnsureTransitionIsAllowed` calls the same method, so the two can never disagree.
3. Add `public required List<string> AllowedNextStatuses { get; set; }` to `OrderResponse`. Fill it in `OrderResponseFormatter.One` from `OrderLifecycle.AllowedNext(order)`, as status names like the `Status` field.
4. Coordinate with 009-02 and 009-03, which edit the same code. Ideally one developer does 008-02 right after 009-02.
5. Add `allowedNextStatuses: readonly string[]` to the frontend `Order` interface and to `order-fixtures.ts`.
6. Update [docs/api/orders.md](../../api/orders.md) with the field and its meaning ("statuses an Admin may move this order to now").

### Affected files or modules

- `StoreBackend/Domain/Orders/Services/OrderService.cs`
- `StoreBackend/RestApi/Orders/DTOs/Responses/OrderResponse.cs`
- `StoreBackend/RestApi/Orders/Formatters/OrderResponseFormatter.cs`
- `Store-frontend/src/app/core/models/interfaces/order.ts`
- `Store-frontend/src/app/modules/orders/testing/order-fixtures.ts`
- `docs/api/orders.md`
- New (proposed): `StoreBackend/Domain/Orders/Services/OrderLifecycle.cs`

### API changes

- Every order response (`GET /api/orders`, `GET /api/orders/me`, `GET /api/orders/{id}`, checkout, cancel, status update) gains `allowedNextStatuses: string[]`. Additive; existing clients ignore it.

### Database changes

None.

### Dependencies

- **Hard:** 009-01: the rules must be confirmed before they are exposed.
- **Soft:** 009-02, which edits the same code.
- **Decisions:** D5.

### Acceptance criteria

- [ ] For every status, `allowedNextStatuses` equals the confirmed table in 009-01.
- [ ] A move listed in `allowedNextStatuses` succeeds, and a move not listed returns 409, for the same order state.
- [ ] Delivered and Cancelled orders return an empty list.

### Test scenarios

**Success**
- Table-driven unit test: for each `OrderStatus`, `AllowedNext` matches the confirmed table.
- A formatter test: the response carries the names.

**Failure**
- Attempting a status not in the list returns 409 (`InvalidOrderStatusTransitionException`).

**Edge**
- With 009-03's guards: a prepaid order that is not Paid does not list `Shipped` (if D5 says so).

**Security**
- The field reveals only the public lifecycle; it grants nothing. The `PATCH` endpoint still checks the Admin role and the rules on every call.

### Definition of Done

- [ ] Code reviewed; unit tests for `OrderLifecycle` and the formatter green in CI (once 011-06 exists).
- [ ] `docs/api/orders.md` updated.
- [ ] No transition rule remains inside `OrderService` outside `OrderLifecycle`.

### Risks and notes

- If the guards in 009-03 depend on data the list query does not load, `AllowedNext` must not trigger extra queries per row. Keep its inputs to what `WithDetails` already loads.

---

## STORE-P0-008-03: Admin order details with status actions

| Field | Value |
|---|---|
| Task ID | STORE-P0-008-03 |
| Title | Admin order details with status actions |
| Priority | P0 · launch gate |
| Type | Frontend |
| Status | BLOCKED: after 008-02 |
| Gate | Yes |
| Approval | — |

### Problem description

Staff need one page per order that shows everything and lets them move it along. Some moves are irreversible and have side effects on stock and money, so the page must make those consequences clear before they happen.

### Current implementation

- ✅ `GET /api/orders/{id}` serves Admins ([OrdersController.cs:116-130](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L116-L130)); `PATCH /api/orders/{id}/status` takes `{ status }` ([OrdersController.cs:99-114](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L99-L114), [UpdateOrderStatusRequest.cs](../../../StoreBackend/RestApi/Orders/DTOs/Requests/UpdateOrderStatusRequest.cs)).
- ✅ Side effects: Shipped deducts stock; Cancelled releases stock and voids pending payments; Delivered settles cash on delivery ([OrderService.cs:284-288](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L284-L288), [OrderService.cs:308-332](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L308-L332)).
- ✅ The customer details page already renders items, totals, address, progress and a cancel confirmation using `OrderProgress`, `OrderStatusBadge`, `Modal` and `BusyButton` ([order-details.ts:20](../../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.ts#L20)).
- ✅ `ApiOrdersService.getById` exists ([orders.ts:59-70](../../../Store-frontend/src/app/core/services/api/orders.ts#L59-L70)); there is no `updateStatus`.

### Required changes

- Route `admin/orders/:id`, guarded by `adminGuard`.
- A page showing: order number and status, progress, items, totals, recipient and address, payments (method, status, amount), shipment (status, tracking).
- One button per entry in `allowedNextStatuses` (008-02). The page never decides on its own which moves exist.
- Confirmation dialogs that state the consequence: "Cancel: releases reserved stock and voids pending payments", "Mark shipped: deducts the items from stock", "Mark delivered: records the cash payment as received".
- `updateStatus(id, status)` in the API service.

A separate admin page is recommended over adding an "admin mode" to the customer page. The two audiences need different actions and wording. Shared presentational pieces (item list, totals) can be extracted if duplication grows.

### Detailed implementation steps

1. Add `updateStatus(id: string, status: OrderStatus): Observable<Order>` to `ApiOrdersService`: `PATCH ${ORDERS_URL}/${id}/status` with `{ status }`. ✅ The API registers no `JsonStringEnumConverter` or other JSON options (a search of `StoreBackend/RestApi` finds none), so an enum in a request body binds by **number**. The frontend's `PaymentMethod` comment says the same. Responses render the status as a **name** ([OrderResponseFormatter.cs:48](../../../StoreBackend/RestApi/Orders/Formatters/OrderResponseFormatter.cs#L48)). So map the name to its number (`Pending = 1` … `Cancelled = 6`, [OrderStatus.cs](../../../StoreBackend/Domain/Orders/Data/OrderStatus.cs)) in one helper next to the frontend `OrderStatus` enum, and pin it in a spec.
2. New (proposed) `modules/admin-orders/data-access/admin-order-details-store.ts`: loads the order via `getById`, exposes `allowedNextStatuses`, runs `updateStatus`, tracks busy and error state, and reloads after success.
3. New (proposed) `modules/admin-orders/pages/admin-order-details/admin-order-details.{ts,html,scss}`: the sections above; action buttons from `allowedNextStatuses`; a `Modal` per destructive move with the consequence text; `BusyButton` while saving.
4. On 409 (someone else moved it, or 009-02's race protection fired), show the API message and reload the order.
5. Do not offer manual payment status changes here. `PATCH /api/payments/{id}/status` exists, but payment rules belong to 009-03, and delivery already settles cash on delivery. Revisit after 009-03.
6. Route `{ path: 'admin/orders/:id', canActivate: [adminGuard], loadComponent: … }`; the 008-01 list links to it.
7. New (proposed) spec: renders sections from fixtures, shows exactly the buttons in `allowedNextStatuses`, opens the modal, sends the PATCH, handles 409.

### Affected files or modules

- `Store-frontend/src/app/core/services/api/orders.ts`
- `Store-frontend/src/app/app.routes.ts`
- `Store-frontend/src/app/modules/orders/testing/order-fixtures.ts`
- Reused (unchanged): `modules/orders/components/order-progress/order-progress.ts`, `shared/components/order-status/order-status.ts`, `shared/components/modal/modal.ts`, `shared/directives/busy-button.ts`
- New (proposed): `Store-frontend/src/app/modules/admin-orders/data-access/admin-order-details-store.ts`, `Store-frontend/src/app/modules/admin-orders/pages/admin-order-details/*`

### API changes

None of its own. Uses `GET /api/orders/{id}`, `PATCH /api/orders/{id}/status`, and 008-02's field.

### Database changes

None.

### Dependencies

- **Hard:** 008-02 (the buttons come from the API).
- **Soft:** 008-01 (navigation from the list).
- **Decisions:** D5 via 008-02.

### Acceptance criteria

- [ ] The page shows every section listed above for any order.
- [ ] The buttons shown are exactly `allowedNextStatuses`.
- [ ] Cancel, Shipped and Delivered require a confirmation that names the consequence.
- [ ] After a successful move, the page shows the new status, payment and shipment state from the API response.
- [ ] A 409 shows the message and the current state.

### Test scenarios

**Success**
- Pending order: buttons "Confirm" and "Cancel"; confirming sends `PATCH` with `Confirmed`; the page updates.
- Shipped order: "Mark delivered"; after it, the payment shows Paid.

**Failure**
- 409 on PATCH: message shown, order reloaded, buttons recomputed.
- 404 (order deleted or wrong id): "Order not found".

**Edge**
- `allowedNextStatuses` empty: no action area, just the status.
- Double click on an action: `BusyButton` prevents a second request.

**Security**
- A `User` account opening `/admin/orders/{id}` is redirected; calling the PATCH directly returns 403 (backend test exists or is added in 011-04).

### Definition of Done

- [ ] Code reviewed; specs green; `ng build` passes.
- [ ] Walked through Pending → Delivered and Pending → Cancelled against a local backend; stock and payment changes checked in the inventories page and the order.
- [ ] Tests green in CI (once 011-06 exists).

### Risks and notes

- Until 009-02 lands, two admins pressing "Cancel" at the same moment could release stock twice (a backend issue, tracked there). The page cannot prevent it; it only shows the 409 once 009-02 returns one.
- Copy for the confirmation texts should be reviewed by the owner, since it explains business effects.
- ✅ Found during 008-01 (2026-12-26): until this task ships, the admin list links each row to the customer page `/orders/:id`. An admin sees the customer layout there ("Your order", "← My orders") and a "Cancel order" button for Pending, Confirmed and Processing orders. Pressing it fails with a 404 toast, because cancel checks ownership ([OrderService.cs:267-270](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L267-L270)). Nothing is harmed. When this page exists, point the list rows (`modules/admin-orders/pages/admin-orders/admin-orders.html`) at it.

---

## STORE-P0-008-04: Enter shipment tracking from the order screen

| Field | Value |
|---|---|
| Task ID | STORE-P0-008-04 |
| Title | Enter shipment tracking from the order screen |
| Priority | P0 · not a launch gate |
| Type | Frontend |
| Status | BLOCKED: after 008-03 |
| Gate | No |
| Approval | — |

### Problem description

Staff hand parcels to a courier and need to record the tracking number and courier so they, and later the customer, can follow the delivery. The API supports this; the UI does not.

### Current implementation

- ✅ Checkout creates a pending shipment for every order ([OrderService.cs:171-175](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L171-L175)).
- ✅ Admin `PATCH /api/shipments/{id}` with `{ trackingNumber?, shippingProvider? }` ([ShipmentsController.cs:103-108](../../../StoreBackend/RestApi/Shipments/Controllers/ShipmentsController.cs#L103-L108), [UpdateShipmentRequest.cs](../../../StoreBackend/RestApi/Shipments/DTOs/Requests/UpdateShipmentRequest.cs)); both fields have a maximum length ([UpdateShipmentRequestValidator.cs:15-25](../../../StoreBackend/RestApi/Shipments/Validators/UpdateShipmentRequestValidator.cs#L15-L25)).
- ✅ The order response includes the shipment with `trackingNumber`, `shippingProvider` and `status` ([order.ts:60-66](../../../Store-frontend/src/app/core/models/interfaces/order.ts#L60-L66)).
- ✅ The frontend has no shipments API service (`core/services/api/` holds `auth.ts`, `carts.ts`, `categories.ts`, `orders.ts`).

### Required changes

- A small form on the admin order page to set or edit tracking number and courier.
- A shipments API service with `update(id, body)`.
- Do **not** use `PATCH /api/shipments/{id}/status` from this screen. Whether staff may move the shipment independently of the order is decided in 009-04 (D5). Until then, order moves drive the shipment status.

### Detailed implementation steps

1. New (proposed) `core/services/api/shipments.ts` with `update(id: string, body: { trackingNumber: string | null; shippingProvider: string | null }): Observable<Shipment>`, following `orders.ts` (errors shown inline for field errors).
2. In the 008-03 page, add a "Delivery" section: current tracking and courier; an edit form with the backend's max lengths; save with `BusyButton`; field errors from a 400 shown inline.
3. After saving, reload the order so the section reflects the stored values.
4. Hide the form when the order is Cancelled; show read-only values when Delivered.
5. Spec: renders values, sends the PATCH with the shipment id (not the order id), shows field errors.

### Affected files or modules

- The 008-03 page and store (new, proposed): `Store-frontend/src/app/modules/admin-orders/...`
- `Store-frontend/src/app/core/models/interfaces/order.ts` (reuse the existing shipment type)
- New (proposed): `Store-frontend/src/app/core/services/api/shipments.ts`

### API changes

None. Uses `PATCH /api/shipments/{id}`.

### Database changes

None.

### Dependencies

- **Hard:** 008-03 (the page this lives on).
- **Soft:** 009-04, which decides whether a shipment status control ever appears here.
- **Decisions:** D5 via 008-03.

### Acceptance criteria

- [ ] An Admin can set and change the tracking number and courier from the order page.
- [ ] Values over the backend limits are refused with a field error.
- [ ] No shipment status control exists on this screen.

### Test scenarios

**Success**
- Enter a tracking number and courier, save: PATCH sent to `/api/shipments/{shipmentId}`, page shows the values.

**Failure**
- 400 for a too-long value: inline error. 404 (no shipment row): message, form disabled.

**Edge**
- Clearing the tracking number: sends `null`; 🔶 check that the backend treats `null` as "clear" and not "leave unchanged", and document what it does.

**Security**
- A `User` token cannot call the endpoint (403, existing `[Authorize(Roles = "Admin")]`).

### Definition of Done

- [ ] Code reviewed; spec green; `ng build` passes.
- [ ] Checked against a local backend.
- [ ] Tests green in CI (once 011-06 exists).

### Risks and notes

- 🔶 Customers do not see tracking numbers today unless the customer order page shows the shipment's fields. Showing them to customers is a small follow-up, not part of P0.

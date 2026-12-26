# P0-09: Keep order, payment and shipment states consistent

> **Parent:** STORE-P0-009 · **Children:** 6 · **Status:** BLOCKED · **Launch gate:** Yes
> Basis: `main` at `91741dc` (= `origin/main`, the owner's commit of the formerly staged changes; line numbers are unchanged), inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-009-01 | Confirm the order lifecycle rules | Documentation | BLOCKED: D5, D6 open parts (Q5–Q8) | — | Yes | ⚠ D5 |
| STORE-P0-009-02 | Make order transitions atomic and race-safe | Backend | BLOCKED: after 003-01, 004-01 | 003-01, 004-01 | Yes | — |
| STORE-P0-009-03 | Check the payment state before moving an order | Backend | BLOCKED: after 009-01 | 009-01 (soft: 009-02) | Yes | — |
| STORE-P0-009-04 | Keep the shipment in step with the order | Backend | BLOCKED: after 009-01 | 009-01 (soft: 009-02) | Yes | — |
| STORE-P0-009-05 | Handle returned and refused shipments | Backend | BLOCKED: after 009-01, 009-04; D6 | 009-01, 009-04 | Yes | ⚠ D6 |
| STORE-P0-009-06 | Transition-matrix tests | Testing | BLOCKED: after 009-02, 011-02 | 009-02, 011-02 | Yes | — |

## STORE-P0-009: Keep order, payment and shipment states consistent

| Field | Value |
|---|---|
| Task ID | STORE-P0-009 |
| Title | Keep order, payment and shipment states consistent |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED |
| Approval | ⚠ D5 (lifecycle rules, 009-01). ⚠ D6 (returns, 009-05). |

### Problem description

An order, its payments and its shipment each have their own status. Today they can disagree, and nothing notices.

**Not atomic, not race-safe.** A status change runs as separate commits: stock, then the order, then payment and shipment. Two concurrent changes, such as a customer cancel and an admin cancel or a double-clicked "Ship", can both pass the check and both move stock.

**Payments are never consulted.** An order paid by card, ZainCash, FastPay or bank transfer can be shipped and marked delivered while its payment is still Pending. A customer can also swap a cash-on-delivery payment for another method after checkout, and then nothing ever settles it.

**The shipment follows silently, or not at all.** Staff can move the shipment on its own, for example to Returned or Delivered. Later order changes then skip the shipment without saying so.

**Returns do nothing.** A refused cash-on-delivery parcel, a common case, has these effects:

- the units stay deducted;
- the order stays Shipped forever;
- the payment stays Pending forever.

### Current implementation

- ✅ Allowed order moves ([OrderService.cs:47-55](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L47-L55)):
  - Pending → Confirmed or Cancelled
  - Confirmed → Processing or Cancelled
  - Processing → Shipped or Cancelled
  - Shipped → Delivered
  - Delivered and Cancelled are terminal.
- ✅ `Transition` ([OrderService.cs:275-301](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L275-L301)) runs these steps:
  1. Check the move against an order read without tracking (`FindOrThrow`, :398-402).
  2. Settle stock at Shipped, release it at Cancelled (:282-290).
  3. Write the status with an unguarded `ExecuteUpdateAsync` ([OrdersRepository.cs:115-131](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L115-L131)).
  4. Sync payment and shipment (:298).
  Each step commits separately.
- ✅ `SyncPaymentAndShipment` ([OrderService.cs:308-332](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L308-L332)):
  - Shipped → shipment Shipped.
  - Delivered → shipment Delivered, plus `SettleCashOnDelivery`. A pending online payment "is deliberately left alone for somebody to look at" (:319-321).
  - Cancelled → `VoidOutstanding`.
- ✅ `SettleCashOnDelivery` marks only Pending **cash-on-delivery** payments as Paid ([PaymentService.cs:104-118](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L104-L118)). `VoidOutstanding` moves only Pending payments to Failed ([PaymentService.cs:120-130](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L120-L130)); a Paid payment stays Paid on cancel, as intended by the comment at [OrderService.cs:326-328](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L326-L328).
- ✅ `POST /api/payments` lets the order's owner record a new payment attempt ([PaymentsController.cs:75-97](../../../StoreBackend/RestApi/Payments/Controllers/PaymentsController.cs#L75-L97)) at any order status except Cancelled ([PaymentService.cs:153-159](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L153-L159)). Older Pending attempts are failed first ([PaymentService.cs:43-46](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L43-L46)).
- ✅ Checkout accepts any payment method in the enum ([CheckoutRequestValidator.cs:28-30](../../../StoreBackend/RestApi/Orders/Validators/CheckoutRequestValidator.cs#L28-L30)). The frontend always sends cash on delivery ([checkout-store.ts:183](../../../Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts#L183)). `main` has no online payment provider; that work is in `stash@{0}` (see P0-02).
- ✅ Shipment moves ([ShipmentService.cs:17-25](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs#L17-L25)):
  - Pending → Preparing or Shipped
  - Preparing → Shipped
  - Shipped → OutForDelivery, Delivered or Returned
  - OutForDelivery → Delivered or Returned
  - Delivered → Returned
  - Returned is terminal.
  `SyncWithOrderStatus` returns silently when the move is not allowed ([ShipmentService.cs:109-115](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs#L109-L115)). Admins can set any allowed shipment status directly ([ShipmentsController.cs:126-127](../../../StoreBackend/RestApi/Shipments/Controllers/ShipmentsController.cs#L126-L127)). `Returned` (= 6, [ShipmentStatus.cs:35](../../../StoreBackend/Domain/Shipments/Data/ShipmentStatus.cs#L35)) has no side effect anywhere.
- ✅ `OrderStatus` values "may be added to but never renumbered" ([OrderStatus.cs:3-6](../../../StoreBackend/Domain/Orders/Data/OrderStatus.cs#L3-L6)). The column is an integer (`Orders.Status`, model snapshot).
- ✅ Customers cancel through `POST /api/orders/{id}/cancel` ([OrdersController.cs:80](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L80)). It uses the same rules as admins, so a customer can cancel up to Processing. The frontend mirrors this in `CANCELLABLE_STATUSES` ([order-status.ts](../../../Store-frontend/src/app/core/models/enums/order-status.ts)).
- ✅ Coupon uses are not given back on cancel, on purpose ([Coupon.cs:87-89](../../../StoreBackend/Domain/Coupons/Data/Coupon.cs#L87-L89)).

### Required changes

1. A written, owner-approved lifecycle covering order, payment and shipment, and who may do what (009-01).
2. Atomic transitions with a compare-and-set on the status (009-02).
3. Payment guards that follow the approved rules (009-03).
4. One owner for the shipment status, and no silent divergence (009-04).
5. A defined path for returned and refused parcels (009-05).
6. A test matrix covering every move and its side effects (009-06).

### Detailed implementation steps

1. The owner answers D5 (009-01) and D6 (009-05). Record the answers in this file.
2. In parallel, build 009-02. It needs only 003-01 and 004-01, not the decisions.
3. Implement 009-03 and 009-04 on top of 009-02, then 009-05.
4. Grow 009-06 alongside each step.
5. Update the API docs ([docs/api/orders.md](../../api/orders.md), [payments.md](../../api/payments.md), [shipments.md](../../api/shipments.md)) and the frontend order enum.

### Affected files or modules

- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs)
- [StoreBackend/Domain/Orders/Data/IOrdersRepository.cs](../../../StoreBackend/Domain/Orders/Data/IOrdersRepository.cs) and [StoreBackend/Data/Orders/OrdersRepository.cs](../../../StoreBackend/Data/Orders/OrdersRepository.cs)
- [StoreBackend/Domain/Orders/Data/OrderStatus.cs](../../../StoreBackend/Domain/Orders/Data/OrderStatus.cs)
- [StoreBackend/Domain/Payments/Services/PaymentService.cs](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs)
- [StoreBackend/Domain/Shipments/Services/ShipmentService.cs](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs)
- [StoreBackend/RestApi/Orders/](../../../StoreBackend/RestApi/Orders/), [RestApi/Payments/](../../../StoreBackend/RestApi/Payments/) and [RestApi/Shipments/](../../../StoreBackend/RestApi/Shipments/): validators and controllers
- [Store-frontend/src/app/core/models/enums/order-status.ts](../../../Store-frontend/src/app/core/models/enums/order-status.ts)

### API changes

All depend on D5 and D6:

- new 409 responses on transitions;
- possibly a narrower customer cancel window;
- fewer payment methods accepted at checkout and in `POST /api/payments`;
- fewer shipment statuses accepted from `PATCH /api/shipments/{id}/status`;
- a new `Returned` order status.

The child tasks give the details.

### Database changes

None required. A new `OrderStatus` value is stored in the existing integer column. Inventory changes come from P0-04.

### Dependencies

- **Hard:** 003-01 and 004-01 (for 009-02); 011-02 (for 009-06).
- **Soft:** none.
- **Decisions:** D5, D6.
- **Downstream:** 008-02 exposes the confirmed rules to the admin UI.

### Acceptance criteria

- [ ] The lifecycle table in 009-01 is approved by the owner and matches the code.
- [ ] Every transition is all-or-nothing. Two concurrent transitions of one order: exactly one succeeds.
- [ ] No order reaches Shipped or Delivered in a state the approved rules forbid, such as an unpaid prepaid order.
- [ ] Order and shipment never disagree silently.
- [ ] A refused parcel has a defined outcome for order status, stock and payment.
- [ ] 009-06 covers every pair of statuses.

### Test scenarios

- **Success**
  - The happy path: Pending → Confirmed → Processing → Shipped → Delivered, cash on delivery. The payment ends Paid, the shipment Delivered, and stock is settled once.
- **Failure**
  - Forbidden moves return 409 with no side effect.
  - An unpaid prepaid order cannot ship (per D5).
- **Edge**
  - Two parallel cancels.
  - Cancel racing ship.
  - A refused delivery.
  - A shipment moved by staff before the order.
- **Security**
  - A customer cannot use the admin `PATCH /api/orders/{id}/status`.
  - A customer cannot cancel another customer's order: it returns 404 ([OrderService.cs:265-270](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L265-L270)).
  - A customer cannot change the payment method once forbidden by D5.

### Definition of Done

- [ ] D5 and D6 recorded in this file.
- [ ] All six children done and reviewed.
- [ ] 009-06 green in CI.
- [ ] API docs and the frontend enum updated.

### Risks and notes

- These changes make silent inconsistencies loud. Expect existing data to contain orders that now fail a check. Run the read-only queries listed in 009-03 and 009-04 before deploying.
- The online-payments stash changes `PaymentService` as well (P0-02). Whoever merges it must re-apply 009-03's guards.

---

## STORE-P0-009-01: Confirm the order lifecycle rules

| Field | Value |
|---|---|
| Task ID | STORE-P0-009-01 |
| Title | Confirm the order lifecycle rules |
| Priority | P0 · launch gate |
| Type | Documentation |
| Status | BLOCKED: D5, D6 open parts (Q5–Q8) |
| Gate | Yes |
| Approval | ⚠ D5. Every question below needs the owner's answer. |

### Problem description

Several rules that decide who can move an order, and when, are business decisions. Today they are either implicit in code or missing. Developers must not invent them. This task collects the questions, gives options and a recommendation for each, and records the owner's answers as the rule set that 009-03, 009-04, 009-05 and 008-02 implement.

### Current implementation

| Question | Today (✅ confirmed in code) |
|---|---|
| Until when may a customer cancel? | Pending, Confirmed or Processing ([OrderService.cs:47-55](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L47-L55); `CANCELLABLE_STATUSES` in [order-status.ts](../../../Store-frontend/src/app/core/models/enums/order-status.ts)). |
| Must a prepaid order be Paid before it moves on? | No check anywhere in `Transition` ([OrderService.cs:275-301](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L275-L301)). |
| Which payment methods are accepted? | All five at checkout ([CheckoutRequestValidator.cs:28-30](../../../StoreBackend/RestApi/Orders/Validators/CheckoutRequestValidator.cs#L28-L30)). No provider exists in `main`. |
| Can the payment method change after checkout? | Yes, by the owner, at any status except Cancelled ([PaymentService.cs:24-63](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L24-L63)). |
| What happens to a Paid payment on cancel? | It stays Paid. A refund is left to staff ([OrderService.cs:326-328](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L326-L328)). |
| Who drives the shipment status? | Both: the order syncs it silently, and staff can set it directly ([ShipmentService.cs:88-118](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs#L88-L118)). |
| Is a coupon use given back on cancel? | No, on purpose ([Coupon.cs:87-89](../../../StoreBackend/Domain/Coupons/Data/Coupon.cs#L87-L89)). |
| What happens to a returned parcel? | Nothing. See 009-05 (D6). |

### Required changes

The owner answers Q1–Q6. The answers are written into the "Approved rules" table below and become the specification.

### Detailed implementation steps

1. The owner reviews the questions and picks one option each.

   **Q1. Customer cancellation window**
   - **(a)** Pending only.
   - **(b) Pending and Confirmed (recommended).** Once the warehouse starts Processing, goods may already be packed, so cancellation goes through staff.
   - **(c)** Up to Processing, as today.

   *Admins may still cancel up to Processing under every option.*

   **Q2. Prepaid payment methods** (Card, ZainCash, FastPay, BankTransfer)
   - **(a) Until online payments are integrated, accept only cash on delivery at checkout and in `POST /api/payments` (recommended for P0).**
   - **(b)** Require a Paid payment before the order may move from Pending to Confirmed when the method is not cash on delivery.
   - **(c)** Both: (a) now, and (b) when online payments ship (recommended long term).

   **Q3. Changing the payment method after checkout**
   - **(a) Only while the order is Pending and nothing is Paid (recommended).**
   - **(b)** At any non-cancelled status, as today.

   **Q4. Owner of the shipment status**
   - **(a) The order drives Shipped and Delivered. Staff set only the in-between statuses (Preparing, OutForDelivery), the tracking number and the carrier. Returned goes through 009-05 (recommended).**
   - **(b)** The shipment drives the order, for example shipment Delivered moves the order to Delivered.
   - **(c)** Independent, as today.

   **Q5. Cancelling an order with a Paid payment**
   - **(a) Refuse the cancel until staff mark the payment Refunded (recommended).** The refund is a deliberate act and the books stay right.
   - **(b)** Allow the cancel and flag "refund due" on the order. This needs a new field.
   - **(c)** Allow it silently, as today.

   **Q6. Coupon use on cancel**
   - **(a) Keep it consumed, as today (recommended).** The existing reason is that otherwise a customer could drain a limited campaign by placing and cancelling orders.
   - **(b)** Give it back on cancel.

2. Record the answers in the table, with date and name.
3. Update [docs/api/orders.md](../../api/orders.md) with the resulting state table.

**Approved rules** (to be filled in by the owner):

| Q | Answer | Date | Approved by |
|---|---|---|---|
| Q1 | | | |
| Q2 | | | |
| Q3 | | | |
| Q4 | | | |
| Q5 | | | |
| Q6 | | | |

### Affected files or modules

- This file.
- [docs/api/orders.md](../../api/orders.md): the state table, once approved.

### API changes

None by this task. It defines the changes that 009-03, 009-04 and 008-02 make.

### Database changes

None. Q5 option (b) would add a column, to be specified if chosen.

### Dependencies

- **Hard:** none.
- **Soft:** none.
- **Decisions:** this task *is* D5.
- **Blocks:** 009-03, 009-04, 009-05, 008-02.

### Acceptance criteria

- [ ] Each of Q1–Q6 has a recorded answer, date and approver.
- [ ] A single state table (order × payment × shipment, actor) derived from the answers is in [docs/api/orders.md](../../api/orders.md).

### Test scenarios

- **Success**
  - None: decision task. 009-06 turns the approved table into tests.
- **Failure**
  - None: decision task.
- **Edge**
  - Check the table covers every pair from the current enums: 6 order statuses (7 with Returned), 4 payment statuses and 6 shipment statuses.
- **Security**
  - The table must say, for every action, whether the actor is the customer, an admin or the system.

### Definition of Done

- [ ] Answers recorded.
- [ ] State table published.
- [ ] 009-03, 009-04 and 008-02 updated to reference the answers.

### Risks and notes

- Until Q2 is answered, a customer calling the API directly can place a Card order that nobody can collect. Q2 (a) closes this gap with a one-line validator change.

---

## STORE-P0-009-02: Make order transitions atomic and race-safe

| Field | Value |
|---|---|
| Task ID | STORE-P0-009-02 |
| Title | Make order transitions atomic and race-safe |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: after 003-01, 004-01 |
| Gate | Yes |
| Approval | — |

### Problem description

**Not atomic.** A transition moves stock, writes the status and syncs payment and shipment as separate commits. If `SettleCashOnDelivery` fails after the status is written, the order says Delivered and the cash payment stays Pending. The code's own comment chose "stock before status" so a retry is possible (:279-281). Inside a transaction that ordering trick is no longer needed.

**Not race-safe.** Both concurrent requests read the order without tracking, both pass `EnsureTransitionIsAllowed` against the same old status, and both run the stock step. 🔶 Two cancels, or a cancel and a ship, can therefore release or settle the same stock twice. This is inferred from the code, not reproduced. Today's clamps hide the result, and units disappear from the books.

### Current implementation

- ✅ `UpdateStatus` and `Cancel` load the order with `FindOrThrow` (`AsNoTracking`, [OrdersRepository.cs:101-106](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L101-L106)), then call `Transition` ([OrderService.cs:254-301](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L254-L301)).
- ✅ The status write has no condition on the current status ([OrdersRepository.cs:115-131](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L115-L131)).
- ✅ Stock moves are read-modify-writes with clamps ([OrderService.cs:338-384](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L338-L384)).
- ✅ Payment and shipment updates each commit separately (`ExecuteUpdateAsync` in [PaymentsRepository.cs:135](../../../StoreBackend/Data/Payments/PaymentsRepository.cs#L135) and [ShipmentsRepository.cs:119](../../../StoreBackend/Data/Shipments/ShipmentsRepository.cs#L119)).

### Required changes

Run the whole transition in one transaction. Make the status write a compare-and-set, done **first**, so the order row lock serializes concurrent transitions. Use the atomic stock methods from 004-01.

### Detailed implementation steps

1. Add to `IOrdersRepository` and `OrdersRepository`:
   ```csharp
   Task<bool> TryUpdateStatus(Guid id, OrderStatus expected, OrderStatus next, string updatedById);
   ```
   implemented as:
   ```sql
   UPDATE "Orders" SET "Status" = @next, "UpdatedAt" = @now, "UpdatedById" = @by
   WHERE "Id" = @id AND "Status" = @expected AND "DeletedAt" IS NULL;
   ```
   (`ExecuteUpdateAsync`, returning `affected == 1`.)
2. Rewrite `Transition` inside `unitOfWork.InTransaction` (003-01):
   1. `EnsureTransitionIsAllowed(order.Status, next)`. It remains the readable rule check.
   2. `TryUpdateStatus(order.Id, order.Status, next, by)`. On `false`, another request got there first. Throw `InvalidOrderStatusTransitionException` ("The order changed while you were updating it. Reload and try again."), which maps to 409. Because this `UPDATE` takes the row lock, a concurrent second transition waits, then matches 0 rows.
   3. Stock: Shipped → `TrySettle`, Cancelled → `TryRelease` for each item (004-01). A `false` result throws (004-04's mismatch exception), and the whole transition rolls back.
   4. Payment and shipment sync, as decided in 009-03 and 009-04.
3. Remove the old `ordersRepository.Update(order)` call from `Transition`, and the clamping bodies of `SettleReservedStock` and `ReleaseReservedStock`.
4. Replace the comment at :279-281 ("stock moves before the status") with one that explains the compare-and-set and the single transaction.
5. Read the updated order after the commit for the response.
6. Make no change to which transitions are allowed. That is 009-01's output.

### Affected files or modules

- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs): `Transition` (:275-301), `SettleReservedStock` (:338-361), `ReleaseReservedStock` (:367-384)
- [StoreBackend/Domain/Orders/Data/IOrdersRepository.cs](../../../StoreBackend/Domain/Orders/Data/IOrdersRepository.cs) and [StoreBackend/Data/Orders/OrdersRepository.cs](../../../StoreBackend/Data/Orders/OrdersRepository.cs): `TryUpdateStatus`

### API changes

No contract change. A concurrent transition now returns 409 instead of a second success, and a stock mismatch returns 409 (004-04).

### Database changes

None.

### Dependencies

- **Hard:**
  - 003-01: the transaction port.
  - 004-01: `TrySettle` and `TryRelease`.
- **Soft:** 004-04 (same methods).
- **Decisions:** none. The rules themselves come from 009-01, but atomicity does not depend on them.
- **Not dependent on:** 003-02. Checkout and transitions are different methods.

### Acceptance criteria

- [ ] A transition issues one `BEGIN` and one `COMMIT`.
- [ ] A fault injected in the payment or shipment sync leaves the order status, stock and payment unchanged.
- [ ] Two parallel cancels of one Pending order: exactly one 200 and one 409. `ReservedQuantity` drops by the order quantity exactly once.
- [ ] Parallel ship and cancel of one Processing order: exactly one succeeds, and stock reflects only that one.

### Test scenarios

- **Success**
  - Each allowed transition still works, with the same side effects as today, minus the clamps.
- **Failure**
  - `SettleCashOnDelivery` throws (test double) at Delivered: the order stays Shipped and the payment stays Pending.
  - A stock mismatch at Shipped: the order stays Processing.
- **Edge**
  - 10 parallel cancels: exactly one 200.
  - Ship and cancel racing.
  - Admin ship racing a customer cancel.
- **Security**
  - The customer cancel path still checks ownership before the compare-and-set ([OrderService.cs:265-270](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L265-L270)).

### Definition of Done

- [ ] Reviewed.
- [ ] Concurrency and fault tests on PostgreSQL (part of 009-06) green in CI.
- [ ] Clamping code removed.
- [ ] Comment updated.

### Risks and notes

- Removing the clamps means drifted counters now block a transition (see 004-04's note). Run 004-02's pre-check, and 004-04's open-orders query, before deploying.

---

## STORE-P0-009-03: Check the payment state before moving an order

| Field | Value |
|---|---|
| Task ID | STORE-P0-009-03 |
| Title | Check the payment state before moving an order |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: after 009-01 |
| Gate | Yes |
| Approval | — (implements D5 answers Q2, Q3, Q5) |

### Problem description

The order lifecycle never looks at the money. Three confirmed holes:

1. **Prepaid orders ship unpaid.** Checkout accepts Card, ZainCash, FastPay and BankTransfer ([CheckoutRequestValidator.cs:28-30](../../../StoreBackend/RestApi/Orders/Validators/CheckoutRequestValidator.cs#L28-L30)). No provider exists in `main`, so such a payment can only become Paid through an admin `PATCH` with a transaction ID. Meanwhile the order can be confirmed, shipped and delivered. At Delivered, only cash-on-delivery payments are settled ([PaymentService.cs:104-118](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L104-L118)).
2. **A cash order can be made unsettleable.** ✅ Traced in code, not run. The owner calls `POST /api/payments` with another method on a non-cancelled order ([PaymentsController.cs:75-97](../../../StoreBackend/RestApi/Payments/Controllers/PaymentsController.cs#L75-L97)). `Record` then:
   - marks the cash-on-delivery attempt Failed ([PaymentService.cs:43-46](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L43-L46));
   - opens a Pending attempt with the new method.

   At delivery, `SettleCashOnDelivery` finds no Pending cash-on-delivery payment and settles nothing. The order ends Delivered while its only live payment stays Pending forever. The courier still collects the cash, but the books never record it.
3. **Cancel ignores money already taken.** `VoidOutstanding` touches only Pending payments ([PaymentService.cs:120-130](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L120-L130)). A Paid order can be cancelled, and nothing records that a refund is owed.

### Current implementation

- ✅ No payment lookup in `Transition` ([OrderService.cs:275-301](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L275-L301)).
- ✅ `EnsureOrderCanTakeMoney` refuses only Cancelled orders ([PaymentService.cs:153-159](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L153-L159)).
- ✅ `RecordPaymentRequestValidator` accepts any enum value for `PaymentMethod` (`IsInEnum`, [RecordPaymentRequestValidator.cs:14-16](../../../StoreBackend/RestApi/Payments/Validators/RecordPaymentRequestValidator.cs#L14-L16)), the same as checkout.
- ✅ Useful exceptions already exist and map to 409: `OrderAlreadyPaidException` and `OrderNotPayableException` ([DomainExceptionStatusMap.cs:32-33](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs#L32-L33)).

### Required changes

Implement the D5 answers. With the recommended answers:

- **Q2 (a):** accept only cash on delivery at checkout and in `POST /api/payments` until online payments exist.
- **Q3 (a):** allow `POST /api/payments` only while the order is Pending and nothing is Paid.
- **Q5 (a):** refuse to cancel an order with a Paid payment until it is Refunded.
- **Q2 (c), later:** when online payments ship, require Paid before Pending → Confirmed for non-cash methods.

### Detailed implementation steps

1. **Q2 (a)**
   - In [CheckoutRequestValidator.cs:28-30](../../../StoreBackend/RestApi/Orders/Validators/CheckoutRequestValidator.cs#L28-L30) and [RecordPaymentRequestValidator.cs](../../../StoreBackend/RestApi/Payments/Validators/RecordPaymentRequestValidator.cs), restrict `PaymentMethod` to the set of enabled methods.
   - Read the set from configuration, for example `Payments:EnabledMethods`, defaulting to `["CashOnDelivery"]`. Enabling online payments later then needs no code change.
   - Return 400 with a clear message.
2. **Q3 (a):** in `PaymentService.Record`, after `EnsureOrderCanTakeMoney`, refuse when `order.Status != Pending`. Throw `OrderNotPayableException` ("Payment method can only be changed before the order is confirmed.").
3. **Q5 (a):** in `OrderService.Transition` for `next == Cancelled`, inside the 009-02 transaction:
   - Load the payments (`paymentService.FindByOrderId`).
   - If any is Paid, throw `OrderAlreadyPaidException` ("Order {number} has been paid. Refund the payment before cancelling.").
4. **Q2 (c), for later:** add a guard for `Pending → Confirmed`. If the latest payment's method is not cash on delivery and its status is not Paid, throw `OrderNotPayableException`. Implement it now behind the same configuration, so it is inert while only cash on delivery is enabled.
5. Before deploying, run these read-only queries and send the counts, not personal data, to the owner. Each finds orders that the new rules would treat as inconsistent.
   ```sql
   -- non-COD payments on orders that are not Pending or Cancelled
   SELECT o."Id", o."OrderNumber", o."Status", p."PaymentMethod", p."PaymentStatus"
   FROM "Orders" o JOIN "Payments" p ON p."OrderId" = o."Id"
   WHERE p."PaymentMethod" <> 1 AND o."Status" NOT IN (1, 6) AND o."DeletedAt" IS NULL;
   -- Delivered orders with no Paid payment
   SELECT o."Id", o."OrderNumber" FROM "Orders" o
   WHERE o."Status" = 5 AND o."DeletedAt" IS NULL
     AND NOT EXISTS (SELECT 1 FROM "Payments" p WHERE p."OrderId" = o."Id" AND p."PaymentStatus" = 2);
   ```
   The enum values come from `PaymentMethod` (CashOnDelivery = 1), `PaymentStatus` (Paid = 2) and `OrderStatus` (Pending = 1, Delivered = 5, Cancelled = 6).

### Affected files or modules

- [StoreBackend/RestApi/Orders/Validators/CheckoutRequestValidator.cs](../../../StoreBackend/RestApi/Orders/Validators/CheckoutRequestValidator.cs)
- [StoreBackend/RestApi/Payments/Validators/RecordPaymentRequestValidator.cs](../../../StoreBackend/RestApi/Payments/Validators/RecordPaymentRequestValidator.cs)
- [StoreBackend/Domain/Payments/Services/PaymentService.cs](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs): `Record`
- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs): `Transition`
- New (proposed): a `Payments:EnabledMethods` configuration key, documented next to the other configuration in P0-01 and P0-10.

### API changes

- `POST /api/orders/checkout` and `POST /api/payments`: 400 for methods that are not enabled. With the default, only `CashOnDelivery` (1) is accepted.
- `POST /api/payments`: 409 once the order is past Pending.
- `POST /api/orders/{id}/cancel` and `PATCH /api/orders/{id}/status` to Cancelled: 409 when a payment is Paid.

### Database changes

None.

### Dependencies

- **Hard:** 009-01 (D5 answers Q2, Q3, Q5).
- **Soft:** 009-02. It edits the same `Transition`, so put the cancel guard inside its transaction.
- **Decisions:** D5.

### Acceptance criteria

- [ ] Checkout with `paymentMethod: 2` (Card) returns 400 while only cash on delivery is enabled.
- [ ] The owner cannot replace the payment of a Confirmed order (409).
- [ ] Cancelling a Paid order returns 409. Refunding it first, then cancelling, works.
- [ ] The read-only queries have run, and their counts are recorded.

### Test scenarios

- **Success**
  - A cash order runs the full path to Delivered, and the payment ends Paid.
  - The owner switches methods while the order is Pending: this still works if more methods are enabled.
- **Failure**
  - Card at checkout: 400.
  - Replace payment on a Processing order: 409.
  - Cancel a Paid order: 409.
- **Edge**
  - The configuration enables Card. The Pending → Confirmed guard then refuses an unpaid Card order and allows a Paid one.
- **Security**
  - A customer cannot record a payment on someone else's order: 403 ([PaymentsController.cs:87-90](../../../StoreBackend/RestApi/Payments/Controllers/PaymentsController.cs#L87-L90)). Keep this.
  - The amount is still taken from the order, never from the request ([PaymentService.cs:48-57](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L48-L57)).

### Definition of Done

- [ ] Reviewed.
- [ ] Tests (part of 009-06) green in CI.
- [ ] [docs/api/orders.md](../../api/orders.md) and [docs/api/payments.md](../../api/payments.md) updated.
- [ ] The configuration key is documented.

### Risks and notes

- The online-payments stash rewrites `PaymentService`; its `EnsureOrderCanTakeMoney` is still used only in `Record`. Merging it later must keep these guards.
- The frontend sends cash on delivery only ([checkout-store.ts:183](../../../Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts#L183)), so step 1 does not affect the UI.

---

## STORE-P0-009-04: Keep the shipment in step with the order

| Field | Value |
|---|---|
| Task ID | STORE-P0-009-04 |
| Title | Keep the shipment in step with the order |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: after 009-01 |
| Gate | Yes |
| Approval | — (implements D5 answer Q4) |

### Problem description

Two writers move the shipment: the order's sync and staff, through the shipment endpoints. The sync gives up silently when the move is not allowed. Confirmed sequences that end inconsistent:

- Staff mark the shipment **Returned** (terminal). Later the order is moved to Delivered. The sync is skipped silently, **and `SettleCashOnDelivery` still marks the cash Paid**, for a parcel that came back ([OrderService.cs:316-323](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L316-L323); [ShipmentService.cs:109-115](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs#L109-L115)).
- Staff mark the shipment **Delivered** while the order is Processing. The order never moves, and stock is never settled until someone ships the order.
- Staff mark the shipment **Shipped** while the order is Pending. Goods "leave" while the stock is still only reserved.

### Current implementation

- ✅ `PATCH /api/shipments/{id}/status` (Admin) allows any move in the shipment table ([ShipmentsController.cs:126-127](../../../StoreBackend/RestApi/Shipments/Controllers/ShipmentsController.cs#L126-L127); [ShipmentService.cs:88-95](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs#L88-L95), [:17-25](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs#L17-L25)).
- ✅ `SyncWithOrderStatus` creates a shipment if one is missing, then returns silently when the status is equal or not allowed ([ShipmentService.cs:97-118](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs#L97-L118)).
- ✅ `PATCH /api/shipments/{id}` (Admin) updates the tracking number and carrier only ([ShipmentService.cs:72-86](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs#L72-L86); [ShipmentsController.cs:103-104](../../../StoreBackend/RestApi/Shipments/Controllers/ShipmentsController.cs#L103-L104)). That is harmless.

### Required changes

With the recommended Q4 (a), the order drives Shipped and Delivered:

1. Staff may set only `Preparing` and `OutForDelivery` through the shipment status endpoint. `Shipped` and `Delivered` come from order transitions, and `Returned` from the 009-05 flow.
2. The sync becomes strict. If the order moves and the shipment cannot follow, the transition fails with 409 and rolls back (inside 009-02's transaction). It does not skip silently.
3. A staff move must fit the order: `Preparing` only while the order is Confirmed or Processing, and `OutForDelivery` only while it is Shipped.

### Detailed implementation steps

1. In `ShipmentService.UpdateStatus`:
   - Reject `Shipped`, `Delivered` and `Returned` with `InvalidShipmentStatusTransitionException` (409), with a message pointing to the order action.
   - For `Preparing` and `OutForDelivery`, load the order and check the rule from step 3 above.
2. Replace the silent `return` in `SyncWithOrderStatus` (:112-115):
   - If the shipment is already at the target status, return (idempotent).
   - If the move is not allowed, throw `InvalidShipmentStatusTransitionException` ("The shipment is {current} and cannot become {target}.").
3. Keep the fallback that creates a missing shipment (:99-107) for old orders.
4. Make sure the sync runs inside the 009-02 transaction, so a refusal also undoes the order status and stock.
5. Update [UpdateShipmentStatusRequestValidator.cs](../../../StoreBackend/RestApi/Shipments/Validators/UpdateShipmentStatusRequestValidator.cs) (attached at [ShipmentsController.cs:130](../../../StoreBackend/RestApi/Shipments/Controllers/ShipmentsController.cs#L130)) to reject the system-only statuses early with 400.
6. Read-only pre-deploy query: orders whose shipment status disagrees with the order status.
   ```sql
   SELECT o."OrderNumber", o."Status" AS order_status, s."Status" AS shipment_status
   FROM "Orders" o JOIN "Shipments" s ON s."OrderId" = o."Id"
   WHERE o."DeletedAt" IS NULL AND (
     (o."Status" IN (1,2,3) AND s."Status" IN (3,4,5,6)) OR
     (o."Status" = 4 AND s."Status" IN (1,2,5,6)) OR
     (o."Status" = 5 AND s."Status" <> 5));
   ```
   The values come from `OrderStatus`, and from `ShipmentStatus` (Pending 1, Preparing 2, Shipped 3, OutForDelivery 4, Delivered 5, Returned 6).

If the owner picks Q4 (b) (shipment drives order), the inverse applies: shipment Delivered calls the order transition. Specify that before implementing.

### Affected files or modules

- [StoreBackend/Domain/Shipments/Services/ShipmentService.cs](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs): `UpdateStatus` (:88-95) and `SyncWithOrderStatus` (:97-118)
- [StoreBackend/RestApi/Shipments/Validators/](../../../StoreBackend/RestApi/Shipments/Validators/): status request validator
- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs): the sync call inside the transaction

### API changes

`PATCH /api/shipments/{id}/status`:

- returns 400 or 409 for `Shipped`, `Delivered` and `Returned`;
- returns 409 for `Preparing` or `OutForDelivery` at the wrong order status.

Order transitions return 409 when the shipment cannot follow.

### Database changes

None.

### Dependencies

- **Hard:** 009-01 (D5 Q4).
- **Soft:** 009-02. The strict sync is only safe inside its transaction.
- **Decisions:** D5.
- **Blocks:** 009-05.

### Acceptance criteria

- [ ] Staff cannot set Shipped, Delivered or Returned through the shipment endpoint.
- [ ] Moving an order to Delivered when its shipment is Returned returns 409. The payment is not settled, and nothing changes.
- [ ] No silent skip remains in `SyncWithOrderStatus`.
- [ ] The pre-deploy query has run, and its count is recorded.

### Test scenarios

- **Success**
  - Order Processing → Shipped: the shipment becomes Shipped.
  - Staff set OutForDelivery.
  - Order → Delivered: the shipment becomes Delivered.
- **Failure**
  - Staff set Delivered directly: refused.
  - Order → Delivered while the shipment is Returned: 409 and full rollback.
- **Edge**
  - An old order with no shipment: the sync creates it, as today.
  - A repeated order transition to the same status is still refused by `EnsureTransitionIsAllowed` ([OrderService.cs:459-462](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L459-L462)).
- **Security**
  - Shipment endpoints stay Admin-only ([ShipmentsController.cs:126](../../../StoreBackend/RestApi/Shipments/Controllers/ShipmentsController.cs#L126)).

### Definition of Done

- [ ] Reviewed.
- [ ] Tests (part of 009-06) green in CI.
- [ ] [docs/api/shipments.md](../../api/shipments.md) updated.
- [ ] Query count recorded.

### Risks and notes

- The admin UI (P0-08) must offer only the statuses staff may set. 008-02 exposes them from the API.

---

## STORE-P0-009-05: Handle returned and refused shipments

| Field | Value |
|---|---|
| Task ID | STORE-P0-009-05 |
| Title | Handle returned and refused shipments |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: after 009-01, 009-04; D6 |
| Gate | Yes |
| Approval | ⚠ D6: what a returned or refused parcel does to the order, the stock and the payment. |

### Problem description

With cash on delivery, a customer refusing the parcel at the door is a normal event. Today:

- stock was settled at Shipped, so the units are gone from the books ([OrderStatus.cs:17-21](../../../StoreBackend/Domain/Orders/Data/OrderStatus.cs#L17-L21); [OrderService.cs:284-286](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L284-L286));
- the order can only go Shipped → Delivered ([OrderService.cs:52](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L52)), so it stays Shipped forever;
- the cash payment stays Pending forever;
- the shipment can be marked Returned, but nothing reacts.

Reports, stock levels and the books are wrong for every refused parcel.

### Current implementation

- ✅ No `Returned` order status. `OrderStatus` ends at `Cancelled = 6` ([OrderStatus.cs:28](../../../StoreBackend/Domain/Orders/Data/OrderStatus.cs#L28)).
- ✅ The shipment table allows Shipped, OutForDelivery or Delivered → Returned, and Returned is terminal ([ShipmentService.cs:21-24](../../../StoreBackend/Domain/Shipments/Services/ShipmentService.cs#L21-L24)). There are no side effects.
- ✅ No inventory method puts units back on the shelf. `Quantity` only ever decreases, at settlement.

### Required changes

⚠ **D6 options:**

| Option | Order | Stock | Payment | Notes |
|---|---|---|---|---|
| **A. New `Returned` order status (recommended)** | Shipped → Returned, appended as `Returned = 7` | Restock `Quantity += q` per item, with a per-return "restock" choice (default yes; no for damaged goods) | Pending cash-on-delivery attempt → Failed. A Paid payment stays and needs a refund (as Q5). | Clear reporting. Separates "never delivered" from "cancelled before shipping". |
| **B. Reuse Cancelled after Shipped** | Allow Shipped → Cancelled | Restock as in A | As in A | No new status, but reports can no longer tell refusals from early cancels. |
| **C. Manual (today)** | — | — | — | Not acceptable for launch. |

Recommendation: **A.** Returns after a successful delivery (Delivered → returned for a refund) are a different flow with money going back. They belong in P1, unless the owner says otherwise.

### Detailed implementation steps

For option A:

1. Append `Returned = 7` to `OrderStatus`, with a doc comment ("Handed to the carrier, then refused or undeliverable. Stock may be put back; uncollected cash is written off."). Never renumber.
2. Add `[OrderStatus.Shipped] = [OrderStatus.Delivered, OrderStatus.Returned]` and `[OrderStatus.Returned] = []` to `AllowedTransitions` ([OrderService.cs:47-55](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L47-L55)).
3. Add `Task<bool> TryRestock(Guid productVariantId, int quantity, string updatedById)` to the inventory repository and service (`SET "Quantity" = "Quantity" + @q WHERE … AND "DeletedAt" IS NULL`), following 004-01.
4. API: either extend `PATCH /api/orders/{id}/status` with an optional `restock` boolean, used only for `Returned`, or add `POST /api/orders/{id}/return` with `{ restock: bool }`. Recommended: the dedicated endpoint, because it reads clearly and is easy to authorize (Admin only).
5. In the 009-02 transaction, for Shipped → Returned:
   1. Compare-and-set the status.
   2. If `restock`, call `TryRestock` for each item. A missing row throws (004-04 style).
   3. Sync the shipment to `Returned`, allowed from Shipped and OutForDelivery.
   4. Call `paymentService.VoidOutstanding`, which marks Pending payments Failed.
6. Under 009-04's rules, staff cannot set the shipment to Returned directly. Returned comes only from this flow.
7. Frontend: add `Returned` to [order-status.ts](../../../Store-frontend/src/app/core/models/enums/order-status.ts). It stays off `ORDER_PROGRESS`, like Cancelled. Show a label on the customer's order pages. 008-03 adds the admin button.

### Affected files or modules

- [StoreBackend/Domain/Orders/Data/OrderStatus.cs](../../../StoreBackend/Domain/Orders/Data/OrderStatus.cs)
- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs)
- [StoreBackend/Domain/Inventories/](../../../StoreBackend/Domain/Inventories/) and [StoreBackend/Data/Inventories/InventoriesRepository.cs](../../../StoreBackend/Data/Inventories/InventoriesRepository.cs): `TryRestock`
- [StoreBackend/RestApi/Orders/Controllers/OrdersController.cs](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs): new endpoint or extended request
- [StoreBackend/RestApi/Orders/DTOs/Requests/](../../../StoreBackend/RestApi/Orders/DTOs/Requests/): a new request DTO
- [Store-frontend/src/app/core/models/enums/order-status.ts](../../../Store-frontend/src/app/core/models/enums/order-status.ts)

### API changes

- New `POST /api/orders/{id}/return` (Admin) with body `{ "restock": true }`, returning the updated order. Or the extended status `PATCH`, if preferred.
- Order responses may now carry `"status": "Returned"`. Clients that switch over every status must handle the new value.

### Database changes

None. `Orders.Status` is an integer column, and value 7 needs no migration. None of the D6 options (A, B or C) needs a schema change.

### Dependencies

- **Hard:** 009-01 (the lifecycle context), 009-04 (the shipment owner rules), D6.
- **Soft:** 004-01 (restock follows its pattern), 009-02 (the transaction).
- **Decisions:** D6.

### Acceptance criteria

- [ ] D6 recorded here.
- [ ] (A) A Shipped cash-on-delivery order can be marked Returned with these results:
  - the order is Returned;
  - the shipment is Returned;
  - the cash-on-delivery payment is Failed;
  - with `restock = true`, `Quantity` goes back up by the item quantities;
  - with `restock = false`, nothing goes back.
- [ ] Only Admin can do it. Customers get 403.
- [ ] Returned is terminal.

### Test scenarios

- **Success**
  - Refused parcel with restock.
  - Refused parcel without restock (damaged).
- **Failure**
  - Return a Processing order: 409.
  - Return a Delivered order: 409 (P1 flow).
  - The stock row is missing: 409, rolled back.
- **Edge**
  - A shipment that is OutForDelivery when returned.
  - Two parallel returns: one succeeds and stock is restocked once.
- **Security**
  - A `User` token gets 403.
  - The restock flag cannot be used to add stock to an order that never shipped (guarded by the Shipped-only move).

### Definition of Done

- [ ] Reviewed.
- [ ] Tests (part of 009-06) green in CI.
- [ ] [docs/api/orders.md](../../api/orders.md) updated.
- [ ] Frontend enum and labels updated.

### Risks and notes

- Existing orders stuck at Shipped with a Returned shipment can be moved with the new flow after deployment. List them with 009-04's query.
- 🔶 If the online-payments work is merged, a Paid online payment on a returned order needs a refund. That follows Q5 and is not automated here.
- **From the 011-01 test audit (2026-12-26, [test-audit.md](../../testing/test-audit.md)):** when the Returned status is added, add it to the admin-orders status list assertion.

---

## STORE-P0-009-06: Transition-matrix tests

| Field | Value |
|---|---|
| Task ID | STORE-P0-009-06 |
| Title | Transition-matrix tests |
| Priority | P0 · launch gate |
| Type | Testing |
| Status | BLOCKED: after 009-02, 011-02 |
| Gate | Yes |
| Approval | — |

### Problem description

The order lifecycle has 6 statuses today (7 with Returned), each with side effects on stock, payment and shipment. No test covers any transition: the backend's only tests are error-handling tests ([RestApi.Test/ErrorHandling](../../../StoreBackend/RestApi.Test/ErrorHandling)). Every rule in this item needs a test that checks the side effects, not just the status code.

### Current implementation

- ✅ No order, payment or shipment tests exist.
- ✅ The PostgreSQL test package is referenced but unused ([RestApi.Test.csproj:26](../../../StoreBackend/RestApi.Test/RestApi.Test.csproj#L26)). 011-02 builds the harness.

### Required changes

A table-driven integration suite over every (from, to) pair, plus actor, payment, shipment and concurrency cases. Every case asserts the full side-effect set.

### Detailed implementation steps

1. Use the 011-02 harness with real HTTP calls through `WebApplicationFactory` and test tokens for one Admin and two Users.
2. **Matrix.** For each `from` in all statuses and each `to` in all statuses:
   1. Seed an order at `from` with consistent stock, payment and shipment.
   2. Call the admin endpoint.
   3. Allowed pairs: expect 200 and assert the expected side effects.
   4. Forbidden pairs: expect 409 and assert that *nothing* changed (order, inventory, payments, shipment).
   Generate the expected table from 009-01's approved rules, not from the code under test.
3. Side effects to assert, per allowed move:
   - **Shipped:** `Quantity` and `Reserved` both drop by the item quantities; the shipment becomes Shipped with `ShippedAt` set.
   - **Cancelled:** `Reserved` drops; Pending payments become Failed.
   - **Delivered:** the shipment becomes Delivered; the cash-on-delivery payment becomes Paid with `PaidAt` set.
   - **Returned** (009-05): restock per the flag; the shipment becomes Returned; the cash-on-delivery payment becomes Failed.
4. **Actor cases.**
   - The customer cancels their own order at each status. Allowed per Q1, otherwise 409.
   - The customer cancels another customer's order: 404.
   - The customer calls the admin status `PATCH`: 403.
5. **Payment cases** (009-03):
   - a non-enabled method at checkout;
   - a payment replaced after Pending;
   - cancelling a Paid order.
6. **Shipment cases** (009-04):
   - a staff shipment move that is not allowed;
   - order → Delivered while the shipment is Returned.
7. **Concurrency** (009-02): run each 20 times.
   - 2 and 10 parallel cancels: exactly one 200, and stock released once.
   - Ship racing cancel.
8. **Fault injection** (009-02): a sync step throws, and everything rolls back.
9. In the pull request, show a red run of the concurrency case against today's code, so the test is known to detect the bug.

### Affected files or modules

- New (proposed): `StoreBackend/RestApi.Test/Orders/OrderTransitionTests.cs` and `OrderTransitionConcurrencyTests.cs`. The folder follows 011-02.
- No production code.

### API changes

None.

### Database changes

None. The tests run in a throwaway container.

### Dependencies

- **Hard:** 009-02 (atomic transitions), 011-02 (harness).
- **Soft:** 009-03, 009-04 and 009-05. Add their cases as each lands.
- **Decisions:** the expected table comes from 009-01.

### Acceptance criteria

- [ ] Every (from, to) pair from the approved table has a test case.
- [ ] Every allowed case asserts stock, payment and shipment. Every forbidden case asserts no change.
- [ ] The concurrency cases pass 20 iterations.
- [ ] A recorded red run against the old code.

### Test scenarios

- **Success**
  - All allowed pairs.
- **Failure**
  - All forbidden pairs.
  - All refused payment and shipment cases.
- **Edge**
  - Concurrency.
  - Fault injection.
  - An old order with no shipment row.
- **Security**
  - The actor cases in step 4.

### Definition of Done

- [ ] Reviewed with the assertions inspected (011-01 method).
- [ ] Green in CI on every pull request.
- [ ] Red run recorded.
- [ ] The expected table is kept next to the test and linked from 009-01.

### Risks and notes

- A matrix that only checks status codes would pass while side effects are wrong. The side-effect assertions are the point of this task.
- Keep the expected table in one place. Generate it from data, not copied into many test methods, so that a rule change from D5 is one edit.

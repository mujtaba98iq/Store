# P0-03: Make checkout atomic

> **Parent:** STORE-P0-003 · **Children:** 5 · **Status:** IN PROGRESS · **Launch gate:** Yes
> Basis: `main` at `91741dc` (= `origin/main`, the owner's commit of the formerly staged changes; line numbers are unchanged), inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-003-01 | Add a transaction port in Domain, implemented in Data | Backend | BLOCKED: Q1 Docker | — | Yes | — |
| STORE-P0-003-02 | Run checkout in one database transaction | Backend | BLOCKED: after 003-01, 004-01 | 003-01, 004-01 | Yes | — |
| STORE-P0-003-03 | Serialize concurrent checkouts of the same cart | Backend | BLOCKED: after 003-02 | 003-02 | Yes | — |
| STORE-P0-003-04 | Return 409, not 500, for database conflicts | Backend | APPROVED (owner-approved, committed `31e0ada`) | — | Yes | — |
| STORE-P0-003-05 | Checkout failure-injection tests on PostgreSQL | Testing | BLOCKED: after 003-02, 003-03, 011-02 | 003-02, 003-03, 011-02 | Yes | — |

## STORE-P0-003: Make checkout atomic

| Field | Value |
|---|---|
| Task ID | STORE-P0-003 |
| Title | Make checkout atomic |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | IN PROGRESS |
| Approval | None for the parent. No child needs a 🔒 action. |

### Problem description

A checkout runs about ten database writes, and each one commits on its own. If any step after the first write fails, the database keeps whatever was already written. Possible leftovers:

- a spent coupon use;
- an order with no items;
- items with no stock reserved;
- reserved stock with no payment or shipment;
- a placed order whose cart was never cleared.

Nothing undoes these. The code says so itself: a stranded redemption "is put right the same way, by hand" ([OrderService.cs:94-98](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L94-L98)). Two quick submits of the same cart can also both succeed, which creates two orders from one cart. Database conflicts (unique, check, deadlock) reach the customer as a bare 500.

### Current implementation

- ✅ `OrderService.Checkout` ([OrderService.cs:59-186](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L59-L186)) runs these steps in order:
  1. Read the cart (:61-62).
  2. Validate each line (:77-86).
  3. Redeem the coupon (:99).
  4. Check the amounts (:102).
  5. Insert the order and its address (:111-129).
  6. Insert the items (:134-149).
  7. Reserve stock per line (:151-154).
  8. Record the payment (:164-169).
  9. Create the shipment (:171-175).
  10. Clear the cart (:179-183).
- ✅ Every repository method commits on its own: `SaveChangesAsync` in `OrdersRepository.Create` ([OrdersRepository.cs:9-14](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L9-L14)) and `OrderItemsRepository.CreateMany` ([OrderItemsRepository.cs:41-46](../../../StoreBackend/Data/Orders/OrderItemsRepository.cs#L41-L46)), and `ExecuteUpdateAsync` in `CouponsRepository.TryConsume` ([CouponsRepository.cs:171-185](../../../StoreBackend/Data/Coupons/CouponsRepository.cs#L171-L185)).
- ✅ No `BeginTransaction`, `TransactionScope` or concurrency token exists anywhere in the backend.
- ✅ `ApplicationDbContext` is registered with `AddDbContext`, which makes it scoped ([Data/DataSetup.cs:36-39](../../../StoreBackend/Data/DataSetup.cs#L36-L39)). Every repository in one request shares one context and one connection, so one explicit transaction can cover them all. `EnableRetryOnFailure` is not configured.
- ✅ The cart is read with `AsNoTracking` before anything is locked ([CartsRepository.cs:77-82](../../../StoreBackend/Data/Carts/CartsRepository.cs#L77-L82)).
- ✅ Database exceptions are not mapped. They fall through to the 500 branch of [GlobalExceptionHandler.cs:119-121](../../../StoreBackend/RestApi/ErrorHandling/GlobalExceptionHandler.cs#L119-L121).

### Required changes

1. A transaction port that Domain can use without knowing EF Core (003-01).
2. All of checkout inside one transaction. Stock is reserved with the atomic operation from 004-01, and steps run in a lock-friendly order (003-02).
3. A row lock on the customer's cart, so a double submit cannot create two orders (003-03).
4. Database conflicts become 409 with the existing `ApiError` body (003-04).
5. Failure-injection tests on real PostgreSQL that prove nothing is left behind (003-05).

### Detailed implementation steps

1. Build 003-01 and 003-04 in parallel. Neither depends on anything.
2. Once 004-01 lands, build 003-02 on top of both.
3. Add the cart lock (003-03) inside the transaction from 003-02.
4. Write 003-05 against the 011-02 harness. Run it together with 004-05.

### Affected files or modules

- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs): checkout flow.
- [StoreBackend/Data/DataSetup.cs](../../../StoreBackend/Data/DataSetup.cs): registers the new port.
- [StoreBackend/Data/Carts/CartsRepository.cs](../../../StoreBackend/Data/Carts/CartsRepository.cs) and [StoreBackend/Domain/Carts/Data/ICartsRepository.cs](../../../StoreBackend/Domain/Carts/Data/ICartsRepository.cs): cart lock.
- [StoreBackend/RestApi/ErrorHandling/GlobalExceptionHandler.cs](../../../StoreBackend/RestApi/ErrorHandling/GlobalExceptionHandler.cs): conflict mapping.
- New (proposed): `StoreBackend/Domain/Data/IUnitOfWork.cs`, `StoreBackend/Data/UnitOfWork.cs`, and tests under `StoreBackend/RestApi.Test/` (location set by 011-02).

### API changes

- No new endpoints.
- `POST /api/orders/checkout` keeps its request and its 201 response ([OrdersController.cs:48-73](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L48-L73)).
- Behaviour changes:
  - A conflict returns 409 instead of 500.
  - A second submit of the same cart returns 400 "Cannot check out an empty cart." ([OrderService.cs:69-72](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L69-L72)) instead of creating a second order.

### Database changes

None. A transaction and a `SELECT … FOR UPDATE` need no schema change.

### Dependencies

- **Hard:** 004-01, for 003-02. A transaction alone does not stop two checkouts reading the same stock; see [DEPENDENCIES.md](DEPENDENCIES.md#focus-how-p03-p04-p05-p09-and-p011-relate). 011-02, for 003-05.
- **Soft:** none.
- **Decisions:** none.
- **Downstream:** 009-02 reuses the port from 003-01. 005-04 rewrites the same method, so it should land after 003-02.

### Acceptance criteria

- [ ] If any step of checkout throws, the database is exactly as it was before the request:
  - no order, address, item, payment or shipment rows;
  - `ReservedQuantity` and coupon `UsedCount` unchanged;
  - cart items still active.
- [ ] Two simultaneous checkouts of the same cart produce exactly one order.
- [ ] Unique, check, serialization and deadlock errors return 409 with the `ApiError` shape and no SQL or constraint text.
- [ ] Together with P0-04, 20 parallel checkouts against 10 units produce exactly 10 orders (004-05).

### Test scenarios

- **Success**
  - A one-line and a three-line cart, with and without a coupon, check out. The rows and the totals are correct, and the cart is empty afterwards.
- **Failure**
  - A fault injected after each write step (003-05) leaves no trace.
  - An exhausted coupon returns 409, and no stock is reserved.
- **Edge**
  - Two submits of the same cart 0 ms apart.
  - Lines given in different orders by two customers buying the same two variants (no deadlock).
  - An order-number collision on insert.
- **Security**
  - A customer cannot check out another customer's cart. The user ID comes from the token ([OrdersController.cs:48-73](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L48-L73)).
  - A 409 body never contains SQL, constraint names or stack traces.

### Definition of Done

- [ ] All five children done and reviewed.
- [ ] 003-05 and 004-05 green in CI (once 011-06 exists) and stable across 20 consecutive runs.
- [ ] [docs/api/orders.md](../../api/orders.md) documents the 409 and empty-cart responses of checkout.
- [ ] The comment at [OrderService.cs:94-98](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L94-L98) about fixing stranded redemptions "by hand" is removed, because it no longer applies.

### Risks and notes

- PostgreSQL aborts a transaction after any error (SQLSTATE `25P02`, "current transaction is aborted"). Nothing inside the transaction may catch a database exception and carry on. Retries happen outside, by starting a new transaction.
- If `EnableRetryOnFailure` is ever turned on, explicit transactions must run inside `Database.CreateExecutionStrategy().ExecuteAsync(...)`, or EF Core throws. Note this in 003-01.
- Holding row locks for the whole checkout serializes buyers of the same variant. That is the intended behaviour, but keep the transaction free of network calls; none exist today.

---

## STORE-P0-003-01: Add a transaction port in Domain, implemented in Data

| Field | Value |
|---|---|
| Task ID | STORE-P0-003-01 |
| Title | Add a transaction port in Domain, implemented in Data |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: Q1 Docker |
| Gate | Yes |
| Approval | — |

### Problem description

Domain services such as `OrderService` coordinate several repositories but cannot group their writes. Domain has no reference to EF Core ([Domain.csproj](../../../StoreBackend/Domain/Domain.csproj) lists no EF package), so it cannot call `Database.BeginTransactionAsync` itself, and it should not.

### Current implementation

- ✅ Repository interfaces live in Domain and are implemented in Data: for example `Domain/Orders/Data/IOrdersRepository.cs` → `Data/Orders/OrdersRepository.cs`, and `Domain/Inventories/Data/IInventoriesRepository.cs` → `Data/Inventories/InventoriesRepository.cs`. This is the project's port convention.
- ✅ Shared Domain abstractions sit in `Domain/Data/`, which today holds only `IAuditableEntity.cs`.
- ✅ Repositories are registered scoped in [Data/DataSetup.cs](../../../StoreBackend/Data/DataSetup.cs) next to the scoped `ApplicationDbContext`.
- ✅ No transaction abstraction exists.

### Required changes

Add a small port, `IUnitOfWork`, in `Domain/Data`. Implement it in Data on top of `ApplicationDbContext.Database` and register it scoped.

### Detailed implementation steps

1. Create `Domain/Data/IUnitOfWork.cs`. Keep it free of EF types:
   ```csharp
   namespace Domain.Data;
   public interface IUnitOfWork
   {
       Task<T> InTransaction<T>(Func<Task<T>> work, CancellationToken cancellationToken = default);
       Task InTransaction(Func<Task> work, CancellationToken cancellationToken = default);
   }
   ```
2. Create `Data/UnitOfWork.cs`:
   - If `dbContext.Database.CurrentTransaction` is not null, run `work` and return. This joins an outer transaction, so nested service calls are safe.
   - Otherwise call `BeginTransactionAsync(IsolationLevel.ReadCommitted)`, run `work`, then `CommitAsync`.
   - On any exception, call `RollbackAsync(CancellationToken.None)`, then `dbContext.ChangeTracker.Clear()` so no half-saved entity survives in the scope, then rethrow.
   - Use `IsolationLevel.ReadCommitted`, which is PostgreSQL's default. Correctness comes from conditional updates (004-01) and row locks (003-03), not from SERIALIZABLE, which would need retry loops.
3. Register it in `Data/DataSetup.cs`: `services.AddScoped<IUnitOfWork, UnitOfWork>();`.
4. Write a short XML doc comment on the interface covering:
   - no catching of database exceptions inside `work`;
   - no network calls inside `work`;
   - the need for `CreateExecutionStrategy` if a retry strategy is ever enabled.

### Affected files or modules

- [StoreBackend/Data/DataSetup.cs](../../../StoreBackend/Data/DataSetup.cs): one registration.
- New (proposed): `StoreBackend/Domain/Data/IUnitOfWork.cs` and `StoreBackend/Data/UnitOfWork.cs`.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** none.
- **Decisions:** none.
- **Used by:** 003-02, 009-02.

### Acceptance criteria

- [ ] `IUnitOfWork` exists in Domain with no EF Core or Npgsql reference.
- [ ] Work that throws inside `InTransaction` leaves no rows behind. Proven by a test on PostgreSQL.
- [ ] A nested `InTransaction` call joins the outer transaction. An inner exception rolls back the whole outer unit.
- [ ] `ExecuteUpdateAsync` calls made inside `work` are rolled back too.

### Test scenarios

- **Success**
  - Two inserts through two different repositories inside `InTransaction` are both committed.
- **Failure**
  - An insert followed by a thrown exception leaves no row.
  - An `ExecuteUpdateAsync` followed by an exception leaves the column unchanged.
- **Edge**
  - Nested `InTransaction` with the inner call throwing.
  - Cancellation token triggered mid-work: rolled back, no exception swallowed.
- **Security**
  - None. The port grants no access; it only groups writes.

### Definition of Done

- [ ] Code reviewed.
- [ ] Integration tests on PostgreSQL (011-02 harness) green in CI once 011-06 exists.
- [ ] Doc comment on the interface states the three rules from step 4.

### Risks and notes

- The EF Core InMemory provider, referenced in [RestApi.Test.csproj:18](../../../StoreBackend/RestApi.Test/RestApi.Test.csproj#L18), ignores transactions and does not support `ExecuteUpdateAsync`. These tests must use PostgreSQL (`Testcontainers.PostgreSql` is already referenced at [RestApi.Test.csproj:26](../../../StoreBackend/RestApi.Test/RestApi.Test.csproj#L26)).
- 🔶 Some repositories reuse entities that the context already tracks. After a rollback, clearing the change tracker prevents a stale tracked entity from being saved by a later call in the same scope.
- ✅ Found in the 003-04 review (2026-12-26): the 409 mapping in `GlobalExceptionHandler` recognises the shape that the default `NpgsqlExecutionStrategy` produces. It wraps 40001 and 40P01 in one `InvalidOperationException`. If this task, or any later one, turns on `EnableRetryOnFailure`, a 40001 that runs out of retries arrives instead as `RetryLimitExceededException` → `DbUpdateException` → `PostgresException`, and is answered with 500. Extend the handler and its tests together with that change.

---

## STORE-P0-003-02: Run checkout in one database transaction

| Field | Value |
|---|---|
| Task ID | STORE-P0-003-02 |
| Title | Run checkout in one database transaction |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: after 003-01, 004-01 |
| Gate | Yes |
| Approval | — |

### Problem description

Checkout's ten writes commit separately. A failure at step N keeps steps 1 to N−1 forever. The worst cases:

- A coupon use is spent for an order that never existed.
- An order and its items exist with no stock reserved. This is exactly what the losers of the 20-against-10 test would leave behind if only 004-01 were applied.
- Stock is reserved for an order that has no payment or shipment row, so staff cannot process it.

### Current implementation

- ✅ The step order is in [OrderService.cs:59-186](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L59-L186). The coupon is consumed at :99, before the order exists, by an atomic `TryConsume` ([CouponsRepository.cs:171-185](../../../StoreBackend/Data/Coupons/CouponsRepository.cs#L171-L185), called from [CouponService.cs:145-147](../../../StoreBackend/Domain/Coupons/Services/CouponService.cs#L145-L147)).
- ✅ Stock is checked at :83 and reserved at :151-154. Both go through `FindInventoryWithStock` (:404-419), then `ReserveStock` (:386-396) sets `ReservedQuantity = inventory.ReservedQuantity + quantity` (:393). That is a read-modify-write.
- ✅ `InventoriesRepository.FindByProductVariantId` is a tracked query ([InventoriesRepository.cs:117-123](../../../StoreBackend/Data/Inventories/InventoriesRepository.cs#L117-L123)). EF Core returns the instance it already tracks without refreshing its values (documented identity-resolution behaviour). So the reservation at :393 is computed from the value read at validation time, :83. That widens the race window to the whole checkout.
- ✅ `GenerateOrderNumber` (:442-455) checks for an existing number before the insert, then relies on the unique index on `OrderNumber` (`b.HasIndex("OrderNumber").IsUnique()`, [ApplicationDbContextModelSnapshot.cs:329-330](../../../StoreBackend/Data/Migrations/ApplicationDbContextModelSnapshot.cs#L329-L330)). After 5 clashes it throws `InvalidOperationException`, which becomes a 500 (:454).

### Required changes

Wrap the whole method in `IUnitOfWork.InTransaction`. Inside it, reserve stock with the atomic `TryReserve` from 004-01. Reorder the steps so locks are taken in a deterministic order and the most contended lock is taken last.

### Detailed implementation steps

1. Inject `IUnitOfWork` into `OrderService`. It is registered scoped like the service ([OrdersModule.cs:9](../../../StoreBackend/Domain/Orders/OrdersModule.cs#L9)).
2. Move the whole body of `Checkout` into `unitOfWork.InTransaction(async () => { … })`, with this order:
   1. *(003-03 adds the cart lock here.)* Read the cart and its active items.
   2. Validate each line: `FindPurchasableVariant` and `FindProduct`, unchanged. Keep the friendly pre-check `FindInventoryWithStock` only as an early 409 for the obvious case. It must not be the authority, and it should read without tracking (see risks).
   3. **Reserve stock first.** Sort the lines by `ProductVariantId` and call `inventoryService.TryReserve(variantId, quantity, updatedById)` (004-01) for each. On `false`, throw `InsufficientStockException`, which is already mapped to 409 ([DomainExceptionStatusMap.cs:28](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs#L28)). The sort gives every transaction the same lock order, which prevents deadlocks between carts that share variants.
   4. Redeem the coupon (`TryConsume`). It is now inside the transaction, so a later failure gives the use back. Taking the hot coupon row last keeps its lock short.
   5. `EnsureAmountsAreConsistent`, unchanged.
   6. Generate the order number, then insert the order and its address.
   7. Insert the items.
   8. `paymentService.Record`, then `shipmentService.Create`. Both see the uncommitted order on the same connection.
   9. `cartService.Clear`.
3. Remove the old `ReserveStock` read-modify-write (:386-396) once nothing calls it.
4. Read the final order (`ordersRepository.FindById`) after the commit, outside the lambda, so the response shows committed data.
5. Replace the comments that no longer hold:
   - :74-76 ("must not leave stock reserved") is now true for every step, not just validation.
   - :94-98 ("put right … by hand") is gone.
6. Do not catch exceptions inside the lambda. A clash on the order number's unique index aborts the PostgreSQL transaction. It surfaces as 409 via 003-04 and the client retries. The pre-check keeps this rare: 8 hex characters per day give about 4.3 billion values.

### Affected files or modules

- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs): `Checkout` (:59-186), `ReserveStock` (:386-396), comments at :74-76 and :90-98.
- [StoreBackend/Domain/Inventories/Services/IInventoryService.cs](../../../StoreBackend/Domain/Inventories/Services/IInventoryService.cs) and [InventoryService.cs](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs): expose `TryReserve`, added by 004-01.

### API changes

None to the contract. Fewer 500s, and more clean 409s when stock runs out mid-checkout.

### Database changes

None.

### Dependencies

- **Hard:** 003-01 for the port. 004-01 for `TryReserve`: without it, two transactions under READ COMMITTED can still both read `ReservedQuantity = n` and both write `n+1`, so more than 10 of 20 checkouts succeed. See [DEPENDENCIES.md](DEPENDENCIES.md#focus-how-p03-p04-p05-p09-and-p011-relate).
- **Soft:** none.
- **Decisions:** none. The coupon stays spent on a successful order that is later cancelled ([Coupon.cs:87-89](../../../StoreBackend/Domain/Coupons/Data/Coupon.cs#L87-L89)). That is a lifecycle question for D5 (009-01), not for this task.
- **Followed by:** 003-03, 003-05, 004-05, and 005-04, which edits the same method.

### Acceptance criteria

- [ ] Checkout runs inside exactly one database transaction. Verified with EF SQL logging in a test: one `BEGIN` and one `COMMIT`.
- [ ] Stock is reserved only through `TryReserve`, in `ProductVariantId` order.
- [ ] A failure at any step leaves zero new rows, unchanged `ReservedQuantity`, unchanged `UsedCount`, and an intact cart (003-05).
- [ ] The response for a successful checkout is unchanged: 201 with the same body.

### Test scenarios

- **Success**
  - Multi-line cart with a percentage coupon. Totals equal subtotal − discount + shipping. Every row is present.
- **Failure**
  - Coupon limit reached while stock is available: 409, and no reservation remains.
  - Stock runs out between the pre-check and `TryReserve`: 409 and nothing written.
- **Edge**
  - Cart A holds [X, Y] and cart B holds [Y, X], checked out together 50 times: no deadlock (`40P01`).
  - A forced order-number clash, using a test double for the generator: 409 and nothing written.
- **Security**
  - The amount is still taken from the server: `Payment.Amount = order.TotalAmount` ([PaymentService.cs:51-60](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L51-L60)). A rollback never leaves a payment with an amount but no order.

### Definition of Done

- [ ] Reviewed.
- [ ] 003-05 and 004-05 green in CI.
- [ ] Old `ReserveStock` removed.
- [ ] Outdated comments replaced.
- [ ] [docs/api/orders.md](../../api/orders.md) lists 409 for out-of-stock and coupon exhaustion during checkout.

### Risks and notes

- 🔶 Tracked reads of inventory rows inside checkout may later be written back whole by some other call in the same scope; see 004-01 and 004-03. Use `AsNoTracking` for read-only checks inside the transaction.
- The comment at :94-98 explains why the coupon is consumed before the order exists, to avoid two customers passing the limit check. That reasoning still holds: the atomic `TryConsume` stays. It is now simply undone on failure.
- Row locks on popular variants and coupons are held until commit. Keep the transaction body free of slow work.

---

## STORE-P0-003-03: Serialize concurrent checkouts of the same cart

| Field | Value |
|---|---|
| Task ID | STORE-P0-003-03 |
| Title | Serialize concurrent checkouts of the same cart |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: after 003-02 |
| Gate | Yes |
| Approval | — |

### Problem description

A double click, a network retry or two open tabs can send two checkout requests for the same cart. Both read the same cart items before either clears them, so both create an order from the same lines. Stock is reserved twice. The customer receives two orders, and with cash on delivery, two parcels.

### Current implementation

- ✅ Each customer has one active cart. The unique index on `Carts.UserId` is filtered by `"DeletedAt" IS NULL` (`ApplicationDbContextModelSnapshot.cs`, `Carts` entity; table at [:74](../../../StoreBackend/Data/Migrations/ApplicationDbContextModelSnapshot.cs#L74)), and [Cart.cs:6-10](../../../StoreBackend/Domain/Carts/Data/Cart.cs#L6-L10) says "A customer keeps a single cart".
- ✅ `Checkout` reads the cart with `AsNoTracking` ([CartsRepository.cs:77-82](../../../StoreBackend/Data/Carts/CartsRepository.cs#L77-L82)) and takes no lock ([OrderService.cs:61-67](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L61-L67)).
- ✅ The cart is cleared only at the end (:179-183), by soft-deleting its items ([CartService.cs:131-147](../../../StoreBackend/Domain/Carts/Services/CartService.cs#L131-L147)).
- 🔶 The frontend shows a spinner while a checkout is in flight (commit `49c7674`, "Add spinner in all button"). Whether it also disables the button was not checked, and a client-side guard is not a defence anyway.

### Required changes

At the very start of the checkout transaction, lock the customer's cart row with `SELECT … FOR UPDATE`. Only then read its items. The second request waits for the first to commit. It then reads the committed state (items soft-deleted) and fails with the existing empty-cart error.

### Detailed implementation steps

1. Add `Task<Guid?> LockActiveCartOfUser(Guid userId)` to `ICartsRepository` ([Domain/Carts/Data/ICartsRepository.cs](../../../StoreBackend/Domain/Carts/Data/ICartsRepository.cs)), and implement it in [CartsRepository.cs](../../../StoreBackend/Data/Carts/CartsRepository.cs) with raw SQL. EF Core 10 has no LINQ `FOR UPDATE`.
   ```sql
   SELECT "Id" FROM "Carts"
   WHERE "UserId" = @userId AND "DeletedAt" IS NULL
   FOR UPDATE
   ```
   Use `dbContext.Database.SqlQuery<Guid>($"...")` with interpolated parameters. Never concatenate strings.
2. Expose it through `ICartService`, or call the repository from `OrderService` if the team prefers. Keep it inside the 003-02 transaction, as the first statement.
3. Read the cart items *after* the lock. Under READ COMMITTED, every statement after the lock wait sees the first transaction's committed changes, so the second request finds no active items. It throws `EmptyCartCheckoutException`, which maps to 400 by default ([DomainExceptionStatusMap.cs:47](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs#L47)).
4. If no cart exists, keep today's `ResourceNotFoundException` (404).
5. Choose the response for the losing request. Options:
   - **A (recommended for P0):** keep 400 "Cannot check out an empty cart." The frontend already handles checkout errors. No API change.
   - **B:** accept an `Idempotency-Key` header and return the first order's 201 to the repeat. This needs a new table (key, user, response, expiry) and frontend changes. Better for flaky mobile networks, but more work. Suggested for P1.
6. Alternative to the row lock, if a cart row might not exist: `pg_advisory_xact_lock(hashtext(@userId::text))`. The row lock is preferred because the cart row always exists at checkout time; checkout already fails without it.

### Affected files or modules

- [StoreBackend/Domain/Carts/Data/ICartsRepository.cs](../../../StoreBackend/Domain/Carts/Data/ICartsRepository.cs) and [StoreBackend/Data/Carts/CartsRepository.cs](../../../StoreBackend/Data/Carts/CartsRepository.cs): new lock method.
- [StoreBackend/Domain/Carts/Services/ICartService.cs](../../../StoreBackend/Domain/Carts/Services/ICartService.cs) and [CartService.cs](../../../StoreBackend/Domain/Carts/Services/CartService.cs): optional pass-through.
- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs): first statement of the checkout transaction.

### API changes

With option A, none to the contract. A repeated checkout now returns 400 instead of creating a second order. Option B would add an optional `Idempotency-Key` request header.

### Database changes

None for option A. Option B would add a new table (proposed name `IdempotencyKeys`).

### Dependencies

- **Hard:** 003-02. The lock is only held while a transaction is open.
- **Soft:** none.
- **Decisions:** the choice between A and B is technical. Recommendation: A in P0, B in P1.

### Acceptance criteria

- [ ] 10 simultaneous checkout requests for the same cart produce exactly 1 order and 9 × 400 empty-cart responses.
- [ ] Stock is reserved once, and `UsedCount` is incremented once.
- [ ] Checkouts of *different* customers are not serialized against each other, apart from shared stock rows.

### Test scenarios

- **Success**
  - A single checkout behaves as before.
- **Failure**
  - 10 parallel submits of one cart: 1 × 201 and 9 × 400. Exactly one order row and one payment row.
- **Edge**
  - The first request fails (for example, out of stock). The second, queued behind it, gets the same failure, not an empty-cart error, because the rollback kept the items.
  - The customer adds an item while a checkout is in flight. `AddItem` does not take the lock. 🔶 Decide whether `AddItem` and `UpdateItem` should also lock the cart row; recommended yes, low cost.
- **Security**
  - The lock is keyed on the user ID taken from the token, so one customer cannot block another customer's cart.

### Definition of Done

- [ ] Reviewed.
- [ ] Parallel same-cart test (part of 003-05) green in CI.
- [ ] Raw SQL parameterized.
- [ ] [docs/api/orders.md](../../api/orders.md) notes the empty-cart response for a repeated submit.

### Risks and notes

- `FOR UPDATE` blocks the second request until the first finishes. A slow checkout makes the repeat wait, which is acceptable.
- If a cart is ever soft-deleted and recreated, the filtered unique index allows a new row. The lock targets the active row only, which is correct.

---

## STORE-P0-003-04: Return 409, not 500, for database conflicts

| Field | Value |
|---|---|
| Task ID | STORE-P0-003-04 |
| Title | Return 409, not 500, for database conflicts |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | APPROVED. Owner-approved and committed in `31e0ada`. Developer 1; independent review PASS by Reviewer 1 (2026-12-26, 2 rounds) |
| Gate | Yes |
| Approval | — |

### Problem description

Once checkout, stock and transitions rely on the database to refuse conflicting writes, those refusals become normal events, not faults:

- unique violations (`23505`);
- check violations (`23514`, from 004-02);
- optimistic-concurrency failures (from 004-03);
- serialization failures (`40001`);
- deadlocks (`40P01`).

Today every one of them becomes "An unexpected error occurred." with status 500. That tells the client nothing it can act on, and it counts as a server fault in the logs.

### Current implementation

- ✅ `GlobalExceptionHandler.Describe` handles only `ValidationException` (400), `DomainException` (via the map), `UnauthorizedAccessException` (401) and `ImageStorageException` (502). Everything else is 500 ([GlobalExceptionHandler.cs:85-122](../../../StoreBackend/RestApi/ErrorHandling/GlobalExceptionHandler.cs#L85-L122)).
- ✅ No mention of `DbUpdateException`, `DbUpdateConcurrencyException` or `PostgresException` anywhere in `RestApi`.
- ✅ `DomainExceptionStatusMap.Conflicts` lists the domain exceptions that become 409 ([DomainExceptionStatusMap.cs:22-39](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs#L22-L39)).
- ✅ The body is `ApiError { Message, Errors? }` ([ApiError.cs:14-25](../../../StoreBackend/RestApi/ErrorHandling/ApiError.cs#L14-L25)). A trace header is added only for status ≥ 500 (:71-74).
- ✅ The handler's documented principle is that no message from outside the handler reaches the caller (:80-84). The new branches must keep it.
- ✅ Tests exist in [RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs) and [ExceptionHandlingPipelineTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs).

### Required changes

Add branches that recognise the database conflicts and answer 409 with a fixed, generic sentence. Log the SQLSTATE and constraint name at Warning, never in the body.

### Detailed implementation steps

1. In `Describe`, before the `_` branch, add:
   - `DbUpdateConcurrencyException` → 409, "This record was changed by someone else. Reload it and try again."
   - A conflict recognised by a helper `TryGetPostgresConflict(exception, out string sqlState)`:
     - The helper unwraps `DbUpdateException.InnerException`, and also accepts a bare `PostgresException`, which is what `ExecuteUpdateAsync` and raw SQL throw.
     - It returns `true` for `23505`, `23514`, `40001` and `40P01`.
     - Answer 409 with one of two fixed sentences:
       - `23505` and `23514`: "The request conflicts with the current state of the store. Please try again."
       - `40001` and `40P01`: "The store was busy with a conflicting request. Please try again."
2. In `Log`, add a Warning line for these, with SQLSTATE, `ConstraintName` and `TableName` from the `PostgresException`. A 409 is otherwise logged at Information, so the explicit Warning keeps constraint hits visible, because they usually point at a missing guard.
3. Keep other database errors, such as a connection failure, at 500. They are faults.
4. Packages: RestApi already references Data, which brings in `Microsoft.EntityFrameworkCore` and `Npgsql.EntityFrameworkCore.PostgreSQL` ([Data.csproj:11-17](../../../StoreBackend/Data/Data.csproj#L11-L17)). Add a direct reference only if the transitive one is not visible at compile time.
5. Alternative considered: translate these exceptions inside Data into a new `ConcurrencyConflictException : DomainException` and add it to `Conflicts`. That is cleaner layering but touches every repository. Recommended: the handler, for P0.

### Affected files or modules

- [StoreBackend/RestApi/ErrorHandling/GlobalExceptionHandler.cs](../../../StoreBackend/RestApi/ErrorHandling/GlobalExceptionHandler.cs): new branches and log line.
- [StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs): new cases.

### API changes

Behavioural only. Some responses that were 500 become 409 with an `ApiError` body, and they no longer carry `X-Trace-Id`, which is sent only for status ≥ 500. Document the new 409s in [docs/api/README.md](../../api/README.md) or the per-resource files.

### Database changes

None.

### Dependencies

- **Hard:** none. It can land before the features that produce these errors.
- **Soft:** none.
- **Decisions:** none.
- **Used by:** 003-02 (order-number clash), 004-02 (check violation), 004-03 (concurrency token), 007-07 (unique username), 009-02.

### Acceptance criteria

- [ ] Each of the four SQLSTATEs, wrapped in `DbUpdateException` and bare, returns 409 with the fixed sentence.
- [ ] `DbUpdateConcurrencyException` returns 409.
- [ ] No response body contains SQL, a constraint name, a table name or an exception message from Npgsql.
- [ ] Other database errors still return 500 with `X-Trace-Id`.

### Test scenarios

- **Success**
  - The unit tests construct `new PostgresException(message, "ERROR", "ERROR", sqlState)` for each code and assert the status and body.
- **Failure**
  - SQLSTATE `08006` (connection failure) still returns 500 with a trace header.
- **Edge**
  - `DbUpdateException` with a null inner exception returns 500.
  - A nested `AggregateException` is not unwrapped. Document this.
- **Security**
  - Assert the body does not contain the constraint name passed into the fake exception. This guards against leaking the schema.

### Definition of Done

- [ ] Reviewed.
- [ ] Unit tests green in CI.
- [ ] API docs list the new 409 cases.
- [ ] The existing 33 error-handling tests still pass.

### Risks and notes

- A 409 for `40001` and `40P01` invites a client retry. The frontend should show "please try again" rather than retrying automatically in a loop.
- A check violation means a code path missed its guard. Watch the Warning logs after 004-02 ships.

---

## STORE-P0-003-05: Checkout failure-injection tests on PostgreSQL

| Field | Value |
|---|---|
| Task ID | STORE-P0-003-05 |
| Title | Checkout failure-injection tests on PostgreSQL |
| Priority | P0 · launch gate |
| Type | Testing |
| Status | BLOCKED: after 003-02, 003-03, 011-02 |
| Gate | Yes |
| Approval | — |

### Problem description

"Checkout is atomic" is a claim about what the database holds after a failure. Only a test that makes each step fail on a real database, then inspects every affected table, can prove it. No such test exists. The backend has 33 tests, all on error handling ([RestApi.Test/ErrorHandling](../../../StoreBackend/RestApi.Test/ErrorHandling)), and `Domain.Test` and `Data.Test` contain no test files.

### Current implementation

- ✅ No checkout test exists.
- ✅ `RestApi.Test` references `Testcontainers.PostgreSql` ([RestApi.Test.csproj:26](../../../StoreBackend/RestApi.Test/RestApi.Test.csproj#L26)), `Microsoft.AspNetCore.Mvc.Testing` and `Moq`, but no fixture uses them yet. 011-02 builds the harness.
- ✅ The steps to break are listed in [OrderService.cs:59-186](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L59-L186).

### Required changes

Write an integration suite that runs checkout against PostgreSQL. A fault is injected at each step in turn, and the suite asserts that the database is unchanged. Add the double-submit test from 003-03.

### Detailed implementation steps

1. Use the 011-02 fixture: a PostgreSQL container with migrations applied, a fresh database or a reset between tests, and real repositories.
2. Seed:
   - one user with a cart of 2 lines (variants X and Y, quantity 1 each);
   - inventories `Quantity = 5`, `ReservedQuantity = 0`;
   - a coupon with `UsageLimit = 1`, `UsedCount = 0`.
3. Inject faults by wrapping each collaborator in a thin decorator that throws on demand, registered in place of the real one:
   - `IOrderItemsRepository.CreateMany`
   - `IInventoryService.TryReserve` for the second line
   - `IPaymentService.Record`
   - `IShipmentService.Create`
   - `ICartService.Clear`
   - a forced unique clash on `OrderNumber`, by seeding an order with the number a stubbed generator will return
4. After each failed checkout, assert in fresh queries (a new `DbContext`):
   - `Orders`, `OrderShippingAddresses`, `OrderItems`, `Payments` and `Shipments` have no new rows;
   - `Inventories.ReservedQuantity` is 0 for X and Y;
   - `Coupons.UsedCount` is 0;
   - the cart's items still have `DeletedAt IS NULL`.
5. Assert the HTTP status for each case. An injected `Exception` gives 500, a stock refusal 409, an order-number clash 409 (via 003-04).
6. Double submit (003-03): send 10 parallel requests for the same cart through `WebApplicationFactory`. Expect exactly 1 × 201, 9 × 400, one order, `ReservedQuantity` = 1 for X and Y, and `UsedCount` = 1.
7. Run the parallel test in a loop (for example 20 iterations) in CI to expose flakiness.

### Affected files or modules

- New (proposed): `StoreBackend/RestApi.Test/Orders/CheckoutAtomicityTests.cs`. The folder follows whatever 011-02 settles on.
- Uses the harness from 011-02. No production code changes.

### API changes

None.

### Database changes

None. The tests run in a throwaway container.

### Dependencies

- **Hard:**
  - 003-02: the behaviour under test.
  - 003-03: the double-submit case.
  - 011-02: the PostgreSQL harness. The InMemory provider cannot run transactions or `ExecuteUpdateAsync`.
- **Soft:** none.
- **Decisions:** none.

### Acceptance criteria

- [ ] One test per injection point, each asserting all seven checks from step 4.
- [ ] The double-submit test passes 20 iterations in a row.
- [ ] The tests fail when run against today's `Checkout` without 003-02. Show this once in the pull request, so the tests are known to detect the bug and do not just pass.

### Test scenarios

- **Success**
  - A control test: the same seed with no fault produces every row and decrements nothing it shouldn't.
- **Failure**
  - The six injection points from step 3.
- **Edge**
  - Fault in the *last* step (`Clear`).
  - Fault with a coupon present, and fault with none.
- **Security**
  - None specific. Authorization is covered by 011-04.

### Definition of Done

- [ ] Reviewed: each test's assertions inspected, per the 011-01 method, not only "it passes".
- [ ] Green in CI on every pull request.
- [ ] The pull request records the red run against the old code.

### Risks and notes

- Decorators that throw must sit at the seam the production code calls, not inside EF Core, or the test proves less than it claims.
- 🔶 The test's runtime depends on container start-up. Share one container per test class and reset data between tests.

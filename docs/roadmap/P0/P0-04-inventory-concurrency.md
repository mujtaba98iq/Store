# P0-04: Prevent overselling under concurrent checkouts

> **Parent:** STORE-P0-004 · **Children:** 5 · **Status:** BLOCKED · **Launch gate:** Yes
> Basis: `main` at `91741dc` (= `origin/main`, the owner's commit of the formerly staged changes; line numbers are unchanged), inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-004-01 | Add atomic, conditional stock operations | Backend | BLOCKED: Q1 Docker | — | Yes | — |
| STORE-P0-004-02 | Enforce the stock rules with CHECK constraints | Database | BLOCKED: Q2 migration | — | Yes | 🔒 migration on shared data |
| STORE-P0-004-03 | Make admin inventory edits safe against checkouts | Backend, Database, Frontend | BLOCKED: Q1 Docker (D7 answered) | ⚠ D7 | Yes | ⚠ D7 |
| STORE-P0-004-04 | Guard inventory deletion and settlement of missing rows | Backend | BLOCKED: after 004-01 | 004-01 | Yes | — |
| STORE-P0-004-05 | Prove it: 20 parallel checkouts against 10 units | Testing | BLOCKED: after 004-01, 003-02, 011-02 | 004-01, 003-02, 011-02 | Yes | — |

## STORE-P0-004: Prevent overselling under concurrent checkouts

| Field | Value |
|---|---|
| Task ID | STORE-P0-004 |
| Title | Prevent overselling under concurrent checkouts |
| Priority | P0 · launch gate |
| Type | Backend, Database |
| Status | BLOCKED |
| Approval | 🔒 004-02 applies a migration to shared data. ⚠ 004-03 waits on D7. |

### Problem description

Stock is reserved with a read-modify-write. The code reads `ReservedQuantity`, adds the order quantity in C#, and writes the whole row back. Two checkouts that read the same value both write `n + 1`, so the store sells more units than it has. Admin stock edits overwrite the same row in the same way. An admin who saves the inventory form puts back the `ReservedQuantity` that was loaded into the form, which erases reservations made since.

The user's verification rule for this item: **"20 parallel checkout attempts against 10 available units must produce exactly 10 successful orders."**

### Current implementation

- ✅ `ReserveStock` sets `ReservedQuantity = inventory.ReservedQuantity + quantity` ([OrderService.cs:386-396](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L386-L396)). It goes through `InventoryService.Update` ([InventoryService.cs:55-73](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs#L55-L73)), which calls `InventoriesRepository.Update` → `dbContext.Inventories.Update(inventory)` + `SaveChangesAsync` ([InventoriesRepository.cs:125-130](../../../StoreBackend/Data/Inventories/InventoriesRepository.cs#L125-L130)). That writes every column, with no concurrency token and no `WHERE` guard.
- ✅ `FindById` and `FindByProductVariantId` are tracked and include `ProductVariant` ([InventoriesRepository.cs:109-123](../../../StoreBackend/Data/Inventories/InventoriesRepository.cs#L109-L123)).
- ✅ `Inventory` has `Quantity`, `ReservedQuantity` and a computed `AvailableQuantity = Quantity - ReservedQuantity` ([Inventory.cs:10-12](../../../StoreBackend/Domain/Inventories/Data/Inventory.cs#L10-L12)), ignored as a column ([ApplicationDbContext.cs:76-78](../../../StoreBackend/Data/ApplicationDbContext.cs#L76-L78)).
- ✅ The table is `"Inventories"` with integer columns `"Quantity"` and `"ReservedQuantity"`, and a unique index on `"ProductVariantId"` filtered by `"DeletedAt" IS NULL` ([ApplicationDbContextModelSnapshot.cs:269](../../../StoreBackend/Data/Migrations/ApplicationDbContextModelSnapshot.cs#L269); [ApplicationDbContext.cs:80-85](../../../StoreBackend/Data/ApplicationDbContext.cs#L80-L85)). There are no CHECK constraints.
- ✅ The rules `Quantity ≥ 0`, `Reserved ≥ 0` and `Reserved ≤ Quantity` are checked only in C#, on values that may be stale ([InventoryService.cs:107-123](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs#L107-L123)).
- ✅ Settlement at Shipped and release at Cancelled are read-modify-writes too. They clamp the numbers, and they silently skip a variant whose inventory row is missing ([OrderService.cs:338-384](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L338-L384)).
- ✅ The admin `PATCH /api/inventories/{inventoryId}` accepts `Quantity` and `ReservedQuantity` ([UpdateInventoryRequest.cs:5-6](../../../StoreBackend/RestApi/Inventories/DTOs/Requests/UpdateInventoryRequest.cs#L5-L6); [InventoriesController.cs:63-67](../../../StoreBackend/RestApi/Inventories/Controllers/InventoriesController.cs#L63-L67)). The admin form sends both on every edit ([inventory-form-store.ts:56-58](../../../Store-frontend/src/app/modules/inventories/data-access/inventory-form-store.ts#L56-L58)).
- ✅ `DELETE /api/inventories/{inventoryId}` ([InventoriesController.cs:80-83](../../../StoreBackend/RestApi/Inventories/Controllers/InventoriesController.cs#L80-L83)) soft-deletes with no check on reservations ([InventoryService.cs:76-92](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs#L76-L92)).
- ✅ `InsufficientStockException` already exists and maps to 409 ([DomainExceptionStatusMap.cs:28](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs#L28)).

### Required changes

1. Atomic, guarded `TryReserve`, `TryRelease` and `TrySettle` as single `UPDATE … WHERE` statements (004-01).
2. Database CHECK constraints as the last line of defence (004-02).
3. Admin edits that cannot overwrite reservations (004-03, after D7).
4. Refuse to delete a stock row that holds reservations, and fail loudly instead of skipping a missing row at settlement (004-04).
5. The 20-against-10 proof test (004-05).

### Detailed implementation steps

1. Start 004-01 and 004-02 on day one, in parallel with 003-01.
2. Before 004-02 is deployed, run its read-only pre-check query on every environment that has data. 🔒 Deploying the migration applies it, because migrations run at startup ([Program.cs:44](../../../StoreBackend/RestApi/Program.cs#L44)).
3. Do 004-04 right after 004-01. It edits the same new methods.
4. Do 004-03 once D7 is answered.
5. 004-05 closes the item. It needs 003-02 merged and the 011-02 harness.

### Affected files or modules

- [StoreBackend/Domain/Inventories/Data/IInventoriesRepository.cs](../../../StoreBackend/Domain/Inventories/Data/IInventoriesRepository.cs) and [StoreBackend/Data/Inventories/InventoriesRepository.cs](../../../StoreBackend/Data/Inventories/InventoriesRepository.cs)
- [StoreBackend/Domain/Inventories/Services/IInventoryService.cs](../../../StoreBackend/Domain/Inventories/Services/IInventoryService.cs) and [InventoryService.cs](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs)
- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs): callers of reserve, settle and release
- [StoreBackend/Data/ApplicationDbContext.cs](../../../StoreBackend/Data/ApplicationDbContext.cs): CHECK constraints
- [StoreBackend/RestApi/Inventories/](../../../StoreBackend/RestApi/Inventories/): request DTOs and validators (004-03)
- [Store-frontend/src/app/modules/inventories/](../../../Store-frontend/src/app/modules/inventories/): the admin form (004-03)
- New (proposed): one migration under `StoreBackend/Data/Migrations/` and tests under `StoreBackend/RestApi.Test/`

### API changes

- Checkout: no contract change. Losing checkouts get 409 (`InsufficientStockException`).
- `PATCH /api/inventories/{id}`: changes depend on D7 (004-03). The recommended option removes `reservedQuantity` from the request.
- `DELETE /api/inventories/{id}`: new 409 when the row holds reservations (004-04).

### Database changes

Three CHECK constraints on `"Inventories"` (004-02). An optional concurrency token, only if D7 keeps manual reserved edits (004-03).

### Dependencies

- **Hard:**
  - 003-02 and 011-02, for 004-05 only.
  - D7, for 004-03.
  - 004-01, for 004-04.
- **Soft:** none.
- **Decisions:** D7.
- **Downstream:** 003-02 and 009-02 both need 004-01.

### Acceptance criteria

- [ ] 20 parallel checkouts against 10 units give exactly 10 × 201 and 10 × 409, `ReservedQuantity = 10`, `Quantity = 10`, and no rows for the losers (004-05).
- [ ] No code path writes `ReservedQuantity` from a value read earlier in C#.
- [ ] The database refuses `Quantity < 0`, `ReservedQuantity < 0` and `ReservedQuantity > Quantity`.
- [ ] An admin save cannot undo a reservation made after the form was loaded.
- [ ] A stock row holding reservations cannot be deleted. Settling an order whose stock row is missing fails with a clear error instead of being skipped.

### Test scenarios

- **Success**
  - A single checkout reserves the exact quantity.
  - Shipping settles it.
  - Cancelling releases it.
- **Failure**
  - Over-asking returns 409.
  - Deleting a reserved row returns 409.
  - A direct SQL update that breaks a CHECK constraint is rejected.
- **Edge**
  - 20 against 10 at 1 unit each.
  - 10 against 10 at 2 units each (exactly 5 succeed).
  - An admin edit racing a checkout.
  - A soft-deleted row.
- **Security**
  - Only Admin may change stock (class-level `[Authorize(Roles = "Admin")]`, [InventoriesController.cs:9](../../../StoreBackend/RestApi/Inventories/Controllers/InventoriesController.cs#L9)).
  - A customer cannot alter reservations except by checking out or cancelling.

### Definition of Done

- [ ] All five children done and reviewed.
- [ ] 004-05 green in CI for 20 consecutive iterations.
- [ ] The migration has a working `Down`.
- [ ] [docs/api/inventories.md](../../api/inventories.md) updated.

### Risks and notes

- 🔶 `dbContext.Inventories.Update(inventory)` on an entity loaded with `Include(ProductVariant)` is documented EF Core behaviour to mark every reachable entity as Modified. If so, every stock write also rewrites the whole `ProductVariants` row with values loaded earlier, which can silently undo a concurrent admin edit of a variant's price or SKU. Confirm with SQL logging. The fix is the same as here: write with `ExecuteUpdateAsync`, column by column.
- Existing bad rows make the 004-02 migration fail at startup, and that stops the app. Run the pre-check first.

---

## STORE-P0-004-01: Add atomic, conditional stock operations

| Field | Value |
|---|---|
| Task ID | STORE-P0-004-01 |
| Title | Add atomic, conditional stock operations |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: Q1 Docker |
| Gate | Yes |
| Approval | — |

### Problem description

Reserve, release and settle all read the row in C#, compute the new number and write the whole row back. Two requests interleaving between the read and the write lose one update. With reservations, that is overselling. With release and settle, the counters drift.

### Current implementation

- ✅ Reserve: `ReservedQuantity = inventory.ReservedQuantity + quantity` ([OrderService.cs:393](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L393)), after an availability check on the same possibly-stale entity ([OrderService.cs:404-419](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L404-L419)).
- ✅ The entity is tracked. During checkout it is first loaded at :83 and later reused from the change tracker. EF Core's identity resolution returns the tracked instance without refreshing its values, so the "re-check" at :388 sees the value from :83.
- ✅ Settle: `Quantity = Max(0, Quantity - q)` and `Reserved = Min(quantity, Max(0, Reserved - q))`, clamped "because the counters can be edited by hand" ([OrderService.cs:348-351](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L348-L351)).
- ✅ Release: `Reserved = Max(0, Reserved - q)` ([OrderService.cs:377-382](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L377-L382)).
- ✅ The repository already uses this pattern elsewhere: `CouponsRepository.TryConsume` is a single guarded `ExecuteUpdateAsync` ([CouponsRepository.cs:171-185](../../../StoreBackend/Data/Coupons/CouponsRepository.cs#L171-L185)), and orders and carts use `ExecuteUpdateAsync` for their updates ([OrdersRepository.cs:115-131](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L115-L131)).

### Required changes

Add three repository methods, each a single conditional `UPDATE` that returns whether one row matched. Expose them through `IInventoryService`. Switch `OrderService` to use them.

### Detailed implementation steps

1. In `IInventoriesRepository` add:
   ```csharp
   Task<bool> TryReserve(Guid productVariantId, int quantity, string updatedById);
   Task<bool> TryRelease(Guid productVariantId, int quantity, string updatedById);
   Task<bool> TrySettle(Guid productVariantId, int quantity, string updatedById);
   ```
2. Implement them in `InventoriesRepository` with `ExecuteUpdateAsync`, following `TryConsume`. `TryReserve`:
   ```csharp
   var affected = await dbContext.Inventories
       .Where(i => i.ProductVariantId == productVariantId
                && i.DeletedAt == null
                && i.Quantity - i.ReservedQuantity >= quantity)
       .ExecuteUpdateAsync(s => s
           .SetProperty(i => i.ReservedQuantity, i => i.ReservedQuantity + quantity)
           .SetProperty(i => i.UpdatedAt, DateTime.UtcNow)
           .SetProperty(i => i.UpdatedById, updatedById));
   return affected == 1;
   ```
   The equivalent SQL:
   ```sql
   UPDATE "Inventories"
   SET "ReservedQuantity" = "ReservedQuantity" + @q, "UpdatedAt" = @now, "UpdatedById" = @by
   WHERE "ProductVariantId" = @variant AND "DeletedAt" IS NULL
     AND "Quantity" - "ReservedQuantity" >= @q;
   ```
   The other two:
   - `TryRelease`: `SET "ReservedQuantity" = "ReservedQuantity" - @q WHERE … AND "ReservedQuantity" >= @q`.
   - `TrySettle`: `SET "Quantity" = "Quantity" - @q, "ReservedQuantity" = "ReservedQuantity" - @q WHERE … AND "ReservedQuantity" >= @q`. With 004-02 in place, `Quantity ≥ ReservedQuantity` holds, so `Quantity ≥ @q` follows.
3. Why this is safe: under READ COMMITTED, a second `UPDATE` on the same row waits for the first to commit. PostgreSQL then re-evaluates the `WHERE` clause against the new row version. The 11th unit therefore fails the guard instead of overwriting.
4. In `InventoryService`:
   - Add `TryReserve`, `TryRelease` and `TrySettle`. They reject `quantity <= 0` with `InvalidInventoryQuantityException` and delegate to the repository.
   - Return `bool`. The caller decides which exception to raise: checkout raises `InsufficientStockException` (409); see 009-02 for transitions.
5. In `OrderService`:
   - 003-02 replaces `ReserveStock` (:386-396) with `TryReserve`.
   - 009-02 replaces the bodies of `SettleReservedStock` (:338-361) and `ReleaseReservedStock` (:367-384) with `TrySettle` and `TryRelease`.
   - If those tasks are not merged yet, switch the calls here and leave the transaction to them.
6. Make the friendly pre-check (`FindInventoryWithStock`, :404-419) read without tracking. Add `FindByProductVariantIdReadOnly` with `AsNoTracking`, or add `AsNoTracking` to a new query. Then no tracked copy is left for a later whole-row save to write back.
7. After an `ExecuteUpdateAsync`, any `Inventory` instance already tracked in the scope is stale. Do not pass such an instance to `InventoriesRepository.Update` in the same request. 004-03 removes the whole-row update from the admin path as well.

### Affected files or modules

- [StoreBackend/Domain/Inventories/Data/IInventoriesRepository.cs](../../../StoreBackend/Domain/Inventories/Data/IInventoriesRepository.cs)
- [StoreBackend/Data/Inventories/InventoriesRepository.cs](../../../StoreBackend/Data/Inventories/InventoriesRepository.cs)
- [StoreBackend/Domain/Inventories/Services/IInventoryService.cs](../../../StoreBackend/Domain/Inventories/Services/IInventoryService.cs) and [InventoryService.cs](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs)
- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs): call sites (shared with 003-02 and 009-02)

### API changes

None.

### Database changes

None. The guards are in the `WHERE` clauses; 004-02 adds the constraints.

### Dependencies

- **Hard:** none. Start immediately.
- **Soft:** none.
- **Decisions:** none.
- **Needed by:** 003-02, 004-04, 004-05, 009-02.

### Acceptance criteria

- [ ] The three methods exist, each issuing exactly one `UPDATE` statement (checked in SQL logs).
- [ ] `TryReserve` returns `false` and changes nothing when availability is below the quantity.
- [ ] `TryRelease` and `TrySettle` return `false` and change nothing when `ReservedQuantity` is below the quantity.
- [ ] No remaining code computes a new `ReservedQuantity` in C# from a read value.
- [ ] The read in `FindInventoryWithStock` is untracked.

### Test scenarios

All on PostgreSQL; InMemory does not support `ExecuteUpdateAsync`.

- **Success**
  - Reserve 3 of 10 (reserved 3).
  - Settle 3 (quantity 7, reserved 0).
  - Reserve 2, then release 2 (reserved 0).
- **Failure**
  - Reserve 11 of 10: `false`, row unchanged.
  - Release 5 with reserved 2: `false`, row unchanged.
  - Quantity 0 or −1: `InvalidInventoryQuantityException`.
- **Edge**
  - A soft-deleted row: all three return `false`.
  - A variant with no row: `false`.
  - 50 parallel `TryReserve(1)` against 10 units: exactly 10 `true`.
- **Security**
  - None. These are internal methods with no endpoint.

### Definition of Done

- [ ] Reviewed.
- [ ] Repository tests on PostgreSQL green in CI.
- [ ] Old read-modify-write code removed or scheduled in 003-02 and 009-02, with a link in the pull request.

### Risks and notes

- Removing the clamps changes behaviour: drift that was silently absorbed now surfaces as `false`. See 009-02 for how transitions react, and 004-02's pre-check for finding drift before deployment.
- 🔶 See the parent note on `DbSet.Update` also rewriting `ProductVariants`. This task removes that path from checkout. 004-03 removes it from the admin path.

---

## STORE-P0-004-02: Enforce the stock rules with CHECK constraints

| Field | Value |
|---|---|
| Task ID | STORE-P0-004-02 |
| Title | Enforce the stock rules with CHECK constraints |
| Priority | P0 · launch gate |
| Type | Database |
| Status | BLOCKED: Q2 migration |
| Gate | Yes |
| Approval | 🔒 Applying the migration to any shared database (staging, production). Migrations run automatically at startup today ([Program.cs:44](../../../StoreBackend/RestApi/Program.cs#L44)), so deploying is applying. |

### Problem description

The stock rules (no negative quantity, no negative reservation, no reservation above quantity) are only checked in C#, on values that can be stale. Any missed guard, manual SQL or future code path can store an impossible row. Nothing in the database would stop it.

### Current implementation

- ✅ C#-only checks: [InventoryService.cs:107-123](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs#L107-L123) and the request validators ([UpdateInventoryRequestValidator.cs:15-25](../../../StoreBackend/RestApi/Inventories/Validators/UpdateInventoryRequestValidator.cs#L15-L25)).
- ✅ The `Inventory` model configuration has no `HasCheckConstraint` ([ApplicationDbContext.cs:73-91](../../../StoreBackend/Data/ApplicationDbContext.cs#L73-L91)). The snapshot has none either.
- ✅ Columns are `"Quantity" integer` and `"ReservedQuantity" integer` on `"Inventories"` (snapshot, `Inventories` entity).

### Required changes

Add three named CHECK constraints in the model and a migration. Before deploying, find and fix any rows that would break them.

### Detailed implementation steps

1. **Pre-check (read-only).** Run on every database with data, soft-deleted rows included, because the constraint applies to them too:
   ```sql
   SELECT "Id", "ProductVariantId", "Quantity", "ReservedQuantity", "DeletedAt"
   FROM "Inventories"
   WHERE "Quantity" < 0 OR "ReservedQuantity" < 0 OR "ReservedQuantity" > "Quantity";
   ```
   If it returns rows, list them for the owner. Correcting them is a 🔒 data change that needs approval. Choose the correction per row, typically by recomputing `ReservedQuantity` from open orders (Pending, Confirmed, Processing).
2. In `ApplicationDbContext.OnModelCreating`, in the `Inventory` configuration:
   ```csharp
   modelBuilder.Entity<Inventory>().ToTable(t =>
   {
       t.HasCheckConstraint("CK_Inventories_Quantity_NonNegative", "\"Quantity\" >= 0");
       t.HasCheckConstraint("CK_Inventories_ReservedQuantity_NonNegative", "\"ReservedQuantity\" >= 0");
       t.HasCheckConstraint("CK_Inventories_ReservedQuantity_NotAboveQuantity", "\"ReservedQuantity\" <= \"Quantity\"");
   });
   ```
3. Generate the migration (proposed name `AddInventoryStockCheckConstraints`). Check that `Down` drops all three constraints.
4. Rely on 003-04 to turn a violation (`23514`) into 409. A violation means a guard is missing somewhere, so 003-04 also logs it at Warning.
5. 🔒 Before merging, confirm with the owner when the migration may be applied. Today it is applied by the next app start in each environment.

### Affected files or modules

- [StoreBackend/Data/ApplicationDbContext.cs](../../../StoreBackend/Data/ApplicationDbContext.cs): `Inventory` configuration (:73-91)
- [StoreBackend/Data/Migrations/ApplicationDbContextModelSnapshot.cs](../../../StoreBackend/Data/Migrations/ApplicationDbContextModelSnapshot.cs): regenerated
- New (proposed): `StoreBackend/Data/Migrations/<timestamp>_AddInventoryStockCheckConstraints.cs`

### API changes

None. A violation becomes 409 via 003-04 instead of 500.

### Database changes

```sql
ALTER TABLE "Inventories" ADD CONSTRAINT "CK_Inventories_Quantity_NonNegative" CHECK ("Quantity" >= 0);
ALTER TABLE "Inventories" ADD CONSTRAINT "CK_Inventories_ReservedQuantity_NonNegative" CHECK ("ReservedQuantity" >= 0);
ALTER TABLE "Inventories" ADD CONSTRAINT "CK_Inventories_ReservedQuantity_NotAboveQuantity" CHECK ("ReservedQuantity" <= "Quantity");
```

`Down` drops all three.

### Dependencies

- **Hard:** none. It can start now.
- **Soft:** 003-04, so that violations return 409, not 500. Not a blocker.
- **Decisions:** none. 🔒 owner approval to apply, and to correct any bad rows the pre-check finds.

### Acceptance criteria

- [ ] The pre-check has run on every environment with data, and the result is recorded in the pull request (row count only, no customer data).
- [ ] The migration applies cleanly on a copy of the data, and `Down` reverts it.
- [ ] A direct `UPDATE` that breaks any rule fails with SQLSTATE `23514`.

### Test scenarios

- **Success**
  - Valid rows insert and update as before.
- **Failure**
  - An insert with `Quantity = -1` fails.
  - `ReservedQuantity = 5` with `Quantity = 3` fails.
  - Each failure maps to 409 through the API.
- **Edge**
  - `ReservedQuantity = Quantity` (zero available) is allowed.
  - A soft-deleted row is still checked.
- **Security**
  - None. The constraint only adds protection.

### Definition of Done

- [ ] Reviewed.
- [ ] Migration tested up and down on PostgreSQL in CI (011-02 harness).
- [ ] Pre-check result recorded.
- [ ] 🔒 Owner approval recorded for applying it to shared environments.

### Risks and notes

- **Startup failure.** If a bad row exists when the app starts, `Database.Migrate()` throws and the app does not come up, because migrations run at startup. Run the pre-check first. 010-02 is planned to move migrations into an explicit step.
- `ADD CONSTRAINT … CHECK` scans the table while holding a lock. That is negligible at the current size. For a large table, `NOT VALID` followed by `VALIDATE CONSTRAINT` avoids a long lock.

---

## STORE-P0-004-03: Make admin inventory edits safe against checkouts

| Field | Value |
|---|---|
| Task ID | STORE-P0-004-03 |
| Title | Make admin inventory edits safe against checkouts |
| Priority | P0 · launch gate |
| Type | Backend, Database, Frontend (the admin inventory form) |
| Status | BLOCKED: Q1 Docker (D7 answered) |
| Gate | Yes |
| Approval | ⚠ D7: may admins still set `ReservedQuantity` by hand? |

### Problem description

The admin form loads a stock row, the admin edits it, and the save writes back **both** counts. Any reservation made between the load and the save is erased. The sequence:

1. The admin opens the row and sees `Quantity = 10`, `Reserved = 3`.
2. A customer checks out 1 unit, so `Reserved = 4`.
3. The admin changes `Quantity` to 12 and saves. The request sends `quantity: 12, reservedQuantity: 3`.
4. The row now says `Reserved = 3`, while 4 units are promised. One unit can be sold twice.

The same lost update happens without the form: `InventoryService.Update` writes the whole row from a tracked copy.

### Current implementation

- ✅ The form always sends both counts on edit: `patchFor` returns `{ quantity, reservedQuantity }` ([inventory-form-store.ts:52-58](../../../Store-frontend/src/app/modules/inventories/data-access/inventory-form-store.ts#L52-L58)).
- ✅ The request accepts both as optional ([UpdateInventoryRequest.cs:5-6](../../../StoreBackend/RestApi/Inventories/DTOs/Requests/UpdateInventoryRequest.cs#L5-L6)). The service merges them and writes the whole row ([InventoryService.cs:55-73](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs#L55-L73); [InventoriesRepository.cs:125-130](../../../StoreBackend/Data/Inventories/InventoriesRepository.cs#L125-L130)).
- ✅ Create also accepts `ReservedQuantity` ([CreateInventoryRequest.cs:7](../../../StoreBackend/RestApi/Inventories/DTOs/Requests/CreateInventoryRequest.cs#L7); [CreateInventoryParams.cs:7](../../../StoreBackend/Domain/Inventories/DTOs/CreateInventoryParams.cs#L7)).
- ✅ `OrderService` clamps settle and release "because the counters can be edited by hand" ([OrderService.cs:348-349](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L348-L349)). Manual reserved edits were anticipated, not ruled out.

### Required changes

Depending on D7:

**⚠ D7 options:**

| Option | What changes | Pros | Cons |
|---|---|---|---|
| **A. Reserved is system-only (recommended)** | Remove `ReservedQuantity` from the update and create requests. The form shows it read-only. `Quantity` is written with a guarded single `UPDATE`. | Simple. No lost update is possible. Admins can still fix shelf counts. | Admins lose a manual repair lever for drifted reservations (they become a developer task until a proper "recount" tool exists). |
| **B. Keep manual reserved edits, add optimistic concurrency** | Map PostgreSQL's `xmin` as a concurrency token. The response includes a `version`, and the request must send it back. A mismatch returns 409. | Keeps the repair lever. | Every checkout changes `xmin`, so during a sale admin saves often fail with 409 and must reload. Larger API and UI change. |
| **C. Delta adjustments** | Replace "set Quantity" with "adjust by ±N" (`Quantity = Quantity + @delta`). | Matches how warehouses work ("received 20"). Never conflicts. | New UI concept. Better as P1 on top of A. |

Recommendation: **A for P0, C in P1.** B only if the owner needs manual reserved edits.

### Detailed implementation steps

For option A:

1. Remove `ReservedQuantity` from `UpdateInventoryRequest`, `UpdateInventoryParams`, `CreateInventoryRequest` and `CreateInventoryParams`, and their validator rules ([UpdateInventoryRequestValidator.cs:15-25](../../../StoreBackend/RestApi/Inventories/Validators/UpdateInventoryRequestValidator.cs#L15-L25); [CreateInventoryRequestValidator.cs:19-27](../../../StoreBackend/RestApi/Inventories/Validators/CreateInventoryRequestValidator.cs#L19-L27)). New rows start at 0 reserved.
2. Add `Task<bool> TrySetQuantity(Guid id, int quantity, string updatedById)` to the repository:
   ```csharp
   dbContext.Inventories
       .Where(i => i.Id == id && i.DeletedAt == null && i.ReservedQuantity <= quantity)
       .ExecuteUpdateAsync(s => s
           .SetProperty(i => i.Quantity, quantity)
           .SetProperty(i => i.UpdatedAt, DateTime.UtcNow)
           .SetProperty(i => i.UpdatedById, updatedById));
   ```
   On 0 rows, re-read without tracking. If the row is missing, return 404. If `quantity < ReservedQuantity`, return 409 with a message giving the current reserved count. Add a new exception or reuse `InvalidInventoryQuantityException`. The latter maps to 400 today, so add it to `Conflicts` only if a 409 is wanted.
3. Make `InventoryService.Update` call `TrySetQuantity` and stop using the whole-row `InventoriesRepository.Update`. Keep `Update` only for `Delete`, which 004-04 also replaces.
4. Frontend: show `reservedQuantity` read-only in [inventory-form.html](../../../Store-frontend/src/app/modules/inventories/components/inventory-form/inventory-form.html) and stop sending it ([inventory-form-store.ts:56-58](../../../Store-frontend/src/app/modules/inventories/data-access/inventory-form-store.ts#L56-L58)). Update the model types in [inventory.model.ts](../../../Store-frontend/src/app/modules/inventories/models/inventory.model.ts) and the specs.
5. Once A ships, remove the clamps in settle and release. 009-02 does this.

For option B (only if D7 says yes):

1. Add `public uint Version { get; set; }` to `Inventory` and configure it with `.IsRowVersion()`. Npgsql maps a `uint` row version to the `xmin` system column, so no new column is added (🔶 confirm with the Npgsql 10 documentation).
2. Return `version` in the inventory response, and require it in the update request.
3. Load, set `OriginalValue` of `Version` to the client's value, and save. `DbUpdateConcurrencyException` becomes 409 via 003-04.
4. In the frontend, send the version and handle 409 with "reload".

### Affected files or modules

- [StoreBackend/RestApi/Inventories/DTOs/Requests/UpdateInventoryRequest.cs](../../../StoreBackend/RestApi/Inventories/DTOs/Requests/UpdateInventoryRequest.cs) and [CreateInventoryRequest.cs](../../../StoreBackend/RestApi/Inventories/DTOs/Requests/CreateInventoryRequest.cs)
- [StoreBackend/RestApi/Inventories/Validators/UpdateInventoryRequestValidator.cs](../../../StoreBackend/RestApi/Inventories/Validators/UpdateInventoryRequestValidator.cs) and [CreateInventoryRequestValidator.cs](../../../StoreBackend/RestApi/Inventories/Validators/CreateInventoryRequestValidator.cs)
- [StoreBackend/Domain/Inventories/DTOs/UpdateInventoryParams.cs](../../../StoreBackend/Domain/Inventories/DTOs/UpdateInventoryParams.cs) and [CreateInventoryParams.cs](../../../StoreBackend/Domain/Inventories/DTOs/CreateInventoryParams.cs)
- [StoreBackend/Domain/Inventories/Services/InventoryService.cs](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs), [StoreBackend/Data/Inventories/InventoriesRepository.cs](../../../StoreBackend/Data/Inventories/InventoriesRepository.cs) and [IInventoriesRepository.cs](../../../StoreBackend/Domain/Inventories/Data/IInventoriesRepository.cs)
- [Store-frontend/src/app/modules/inventories/](../../../Store-frontend/src/app/modules/inventories/): the form, the form store, the model and the specs
- Option B only: [StoreBackend/Domain/Inventories/Data/Inventory.cs](../../../StoreBackend/Domain/Inventories/Data/Inventory.cs) and [StoreBackend/Data/ApplicationDbContext.cs](../../../StoreBackend/Data/ApplicationDbContext.cs)

### API changes

- **A:** `reservedQuantity` is removed from the `PATCH /api/inventories/{id}` and `POST /api/inventories` requests. It is still returned in responses. This is a breaking change for any client that sends it; the admin UI is the only known client and changes in the same pull request. It also adds a 409 when `quantity` is below the current reservations.
- **B:** a `version` field in the inventory response, required in the update request. Adds 409 on a version mismatch.

### Database changes

- **A:** none.
- **B:** none physically (`xmin` is a system column). The model snapshot changes.

### Dependencies

- **Hard:** ⚠ D7.
- **Soft:** 004-01. It edits the same repository, so merge in sequence. 003-04, for the 409 mapping in option B.
- **Decisions:** D7.

### Acceptance criteria

- [ ] The four-step sequence in the problem description no longer loses a reservation. A test interleaves a checkout between the admin's load and save.
- [ ] (A) The API ignores or rejects `reservedQuantity` in the request; the response still shows it.
- [ ] (A) Setting `quantity` below the current reservations returns 409 and changes nothing.
- [ ] (B) A stale `version` returns 409 and changes nothing.
- [ ] The admin form works end to end with the new contract.

### Test scenarios

- **Success**
  - The admin raises `Quantity` from 10 to 12 while reserved is 4. The result is quantity 12, reserved 4.
- **Failure**
  - The admin sets `Quantity = 3` while reserved is 4: 409.
  - (B) The admin saves with a stale version: 409.
- **Edge**
  - The admin edits a soft-deleted row: 404.
  - The admin and a checkout act in the same millisecond, repeated 50 times: reserved is never lower than the open orders' quantities.
- **Security**
  - A `User`-role token gets 403 on `PATCH` ([InventoriesController.cs:9](../../../StoreBackend/RestApi/Inventories/Controllers/InventoriesController.cs#L9)).
  - (A) A crafted request that includes `reservedQuantity` cannot change it.

### Definition of Done

- [ ] D7 recorded in this file.
- [ ] Reviewed.
- [ ] Backend and frontend tests green in CI.
- [ ] [docs/api/inventories.md](../../api/inventories.md) updated.
- [ ] Inventory specs in the frontend updated, including [inventories.spec.ts](../../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts) where it builds update payloads.

### Risks and notes

- With option A, a counter that is already wrong cannot be fixed from the UI. Run the 004-02 pre-check, and plan a "recount reservations from open orders" admin action for P1.
- 🔶 Removing the whole-row `Update` from the admin path also removes the suspected side write to `ProductVariants`; see the parent's risks.

---

## STORE-P0-004-04: Guard inventory deletion and settlement of missing rows

| Field | Value |
|---|---|
| Task ID | STORE-P0-004-04 |
| Title | Guard inventory deletion and settlement of missing rows |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: after 004-01 |
| Gate | Yes |
| Approval | — |

### Problem description

An admin can soft-delete a stock row while open orders hold reservations on it. When one of those orders later ships or is cancelled, `SettleReservedStock` and `ReleaseReservedStock` find no active row and **silently skip it**. The order moves on, but the stock books never record that units left. Stock can then be re-created for the variant with the units counted again.

### Current implementation

- ✅ `InventoryService.Delete` sets `DeletedAt` with no check on `ReservedQuantity` ([InventoryService.cs:76-92](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs#L76-L92)).
- ✅ The filtered unique index allows a new row for the same variant after deletion ([ApplicationDbContext.cs:80-85](../../../StoreBackend/Data/ApplicationDbContext.cs#L80-L85)).
- ✅ `SettleReservedStock` and `ReleaseReservedStock` `continue` when `FindByProductVariantId` returns null ([OrderService.cs:343-346](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L343-L346), [:372-375](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L372-L375)). That lookup ignores soft-deleted rows ([InventoriesRepository.cs:117-123](../../../StoreBackend/Data/Inventories/InventoriesRepository.cs#L117-L123)).
- ✅ Deleting a *variant* that still has stock is already refused (`ProductVariantStillStockedException`, [ProductVariantService.cs:102](../../../StoreBackend/Domain/ProductVariants/Services/ProductVariantService.cs#L102)). The same idea is missing one level down.

### Required changes

1. Refuse to delete a stock row whose `ReservedQuantity > 0`, atomically.
2. When settle or release cannot find or update the row (`TrySettle` or `TryRelease` returns `false` from 004-01), fail the transition with a clear 409 instead of skipping.

### Detailed implementation steps

1. Add `Task<bool> TrySoftDelete(Guid id, string deletedById)` to the repository. It sets `DeletedAt` and `DeletedById` `WHERE "Id" = @id AND "DeletedAt" IS NULL AND "ReservedQuantity" = 0`.
2. In `InventoryService.Delete`: on 0 rows, re-read without tracking. If the row is missing, return `false`, which the controller turns into 404 as it does today. Otherwise throw a new `InventoryHasReservationsException : DomainException` (proposed name), with a message stating the reserved count and the SKU. Add it to `Conflicts` in [DomainExceptionStatusMap.cs:22-39](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs#L22-L39) so it returns 409.
3. In the code that replaces `SettleReservedStock` and `ReleaseReservedStock` (009-02): if `TrySettle` or `TryRelease` returns `false`, throw a new `StockLedgerMismatchException : DomainException` (proposed name, 409). Its message names the SKU and the order number. The transaction from 009-02 rolls back, so the order stays where it was. Log at Error.
4. ⚠ Behavioural note for the owner, decided with D5 in 009-01: today a drifted counter never blocks an order. After this change it does, until someone corrects the counter. This is the safer default, because silent drift is how overselling hides. If the owner prefers orders never to block, the alternative is an atomic clamp (`GREATEST("ReservedQuantity" - @q, 0)`) plus an Error log. Recommendation: block.
5. Remove the null-row `continue` branches.

### Affected files or modules

- [StoreBackend/Domain/Inventories/Services/InventoryService.cs](../../../StoreBackend/Domain/Inventories/Services/InventoryService.cs): `Delete`
- [StoreBackend/Data/Inventories/InventoriesRepository.cs](../../../StoreBackend/Data/Inventories/InventoriesRepository.cs) and [IInventoriesRepository.cs](../../../StoreBackend/Domain/Inventories/Data/IInventoriesRepository.cs): `TrySoftDelete`
- [StoreBackend/Domain/Orders/Services/OrderService.cs](../../../StoreBackend/Domain/Orders/Services/OrderService.cs): settle and release (:338-384), together with 009-02
- [StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs)
- New (proposed): `StoreBackend/Domain/Exeptions/InventoryHasReservationsException.cs` and `StoreBackend/Domain/Exeptions/StockLedgerMismatchException.cs`

### API changes

- `DELETE /api/inventories/{id}`: new 409 when the row holds reservations.
- `PATCH /api/orders/{id}/status` and `POST /api/orders/{id}/cancel`: new 409 when the stock books do not match (instead of a silent success).

### Database changes

None.

### Dependencies

- **Hard:** 004-01. `TrySettle` and `TryRelease` return the `false` this task reacts to.
- **Soft:** 009-02. Same methods, so land together or in sequence.
- **Decisions:** none required. Step 4's alternative is recorded under D5 if the owner wants it.

### Acceptance criteria

- [ ] Deleting a row with `ReservedQuantity > 0` returns 409 and leaves the row active.
- [ ] Deleting a row with `ReservedQuantity = 0` works as before (204).
- [ ] Shipping or cancelling an order whose stock row is missing or short returns 409. The order status, payment and shipment are unchanged.
- [ ] No `continue` on a missing inventory row remains in `OrderService`.

### Test scenarios

- **Success**
  - Delete an unreserved row.
  - Ship an order with a healthy row.
- **Failure**
  - Delete a reserved row: 409.
  - Ship an order after its row was deleted by direct SQL: 409, order still Processing.
- **Edge**
  - A delete racing a checkout on the same row. Either the checkout gets 409 (row gone) or the delete gets 409 (now reserved). Never both succeed.
- **Security**
  - Only Admin can delete ([InventoriesController.cs:9](../../../StoreBackend/RestApi/Inventories/Controllers/InventoriesController.cs#L9)).

### Definition of Done

- [ ] Reviewed.
- [ ] Tests on PostgreSQL green in CI.
- [ ] [docs/api/inventories.md](../../api/inventories.md) and [docs/api/orders.md](../../api/orders.md) list the new 409s.

### Risks and notes

- Existing orders whose rows were already deleted will now fail to ship or cancel. The 004-02 pre-check does not find these. Add a read-only query that lists open orders (Pending, Confirmed, Processing) with an item whose variant has no active inventory row, and run it before deploying.

---

## STORE-P0-004-05: Prove it: 20 parallel checkouts against 10 units

| Field | Value |
|---|---|
| Task ID | STORE-P0-004-05 |
| Title | Prove it: 20 parallel checkouts against 10 units |
| Priority | P0 · launch gate |
| Type | Testing |
| Status | BLOCKED: after 004-01, 003-02, 011-02 |
| Gate | Yes |
| Approval | — |

### Problem description

The user's rule: **"20 parallel checkout attempts against 10 available units must produce exactly 10 successful orders."** Only a real concurrent run against PostgreSQL can show this. The test must also show that the 10 losers leave nothing behind, because a passing count with orphan rows would be a false pass.

### Current implementation

- ✅ No such test exists. The backend's only tests are 33 error-handling tests ([RestApi.Test/ErrorHandling](../../../StoreBackend/RestApi.Test/ErrorHandling)).
- ✅ `Testcontainers.PostgreSql` is referenced ([RestApi.Test.csproj:26](../../../StoreBackend/RestApi.Test/RestApi.Test.csproj#L26)) but unused. The InMemory provider ([RestApi.Test.csproj:18](../../../StoreBackend/RestApi.Test/RestApi.Test.csproj#L18)) cannot run row locks, transactions or `ExecuteUpdateAsync`, so it cannot host this test.
- ✅ Today's code would fail it, for two separate reasons (see [DEPENDENCIES.md](DEPENDENCIES.md#focus-how-p03-p04-p05-p09-and-p011-relate)):
  1. The read-modify-write lets more than 10 reservations through ([OrderService.cs:386-396](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L386-L396)).
  2. Losers leave orders and items behind, because those are written before the reservation ([OrderService.cs:111-154](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L111-L154)).

### Required changes

Write the concurrency test through the real HTTP pipeline, and two variants of it. Run it repeatedly in CI.

### Detailed implementation steps

1. Use the 011-02 harness: a PostgreSQL container, migrations applied, `WebApplicationFactory<Program>`, and a helper that issues test JWTs for seeded users.
2. Configure the Npgsql connection pool with `Maximum Pool Size` ≥ 25, so the test measures locking, not pool starvation.
3. Seed:
   - one product and one active variant V;
   - an inventory row for V with `Quantity = 10`, `ReservedQuantity = 0`;
   - 20 distinct users, each with a cart holding V × 1;
   - no coupon, plus a second run with a coupon that has `UsageLimit = null`.
4. Build 20 `HttpClient` requests to `POST /api/orders/checkout` with each user's token and a valid address. Hold them on a `Barrier` or `TaskCompletionSource`, release them together, and `await Task.WhenAll`.
5. Assert, using a fresh `DbContext` for the database checks:
   - exactly 10 responses are 201 and exactly 10 are 409, with nothing else (no 500);
   - `Inventories`: `ReservedQuantity = 10` and `Quantity = 10`, unchanged until shipping;
   - `Orders`: exactly 10 rows, one per winning user, none for the losers;
   - `OrderItems`, `Payments`, `Shipments` and `OrderShippingAddresses`: exactly 10 rows each, all pointing at winning orders;
   - the losers' carts still hold V × 1 (`DeletedAt IS NULL`), and the winners' carts are empty;
   - in the coupon run, `Coupons.UsedCount = 10`.
6. Wrap steps 3–5 in a loop of 20 iterations, with a fresh seed each time. Any iteration failing fails the test.
7. Variant A: `Quantity = 10`, 10 users each ordering V × 2. Exactly 5 succeed, reserved = 10.
8. Variant B (with 004-03): 10 checkouts of V × 1 against `Quantity = 10`, while an admin `PATCH` sets `quantity = 15` mid-run. Expect 10 successes, `ReservedQuantity = 10` and `Quantity = 15`. Reserved is never lowered by the admin call.
9. In the pull request, show one red run against the code before 003-02 and 004-01. That proves the test detects the bug, in line with 011-01's rule that a passing test is not enough.

### Affected files or modules

- New (proposed): `StoreBackend/RestApi.Test/Orders/CheckoutConcurrencyTests.cs`. The folder follows the 011-02 layout.
- No production code.

### API changes

None.

### Database changes

None. The test runs in a throwaway container.

### Dependencies

- **Hard:**
  - 004-01: atomic reserve.
  - 003-02: the transaction, so losers leave no rows.
  - 011-02: the PostgreSQL harness.
- **Soft:** 003-04, so that a rare deadlock or serialization error returns 409, not 500. The test asserts there is no 500. 004-03, for variant B.
- **Decisions:** none.

### Acceptance criteria

- [ ] The main test passes 20 iterations in a row in CI.
- [ ] Every assertion in step 5 is present in the code. Review the assertions, not just the green tick.
- [ ] Variant A passes. Variant B passes once 004-03 is merged.
- [ ] A recorded red run against the old code.

### Test scenarios

- **Success**
  - Exactly 10 winners. All rows are consistent.
- **Failure**
  - Exactly 10 losers with 409 and no residue.
- **Edge**
  - 2 units per order.
  - An admin edit mid-run.
  - The coupon run.
  - 20 iterations to catch timing luck.
- **Security**
  - Each request uses its own user's token. No user can affect another's cart (implicitly checked: winners' and losers' carts match their own outcome).

### Definition of Done

- [ ] Reviewed, with the assertions inspected line by line.
- [ ] Runs on every pull request in CI (011-06) in under about 2 minutes. If it is slower, share one container and reset the data between iterations.
- [ ] Red run recorded.
- [ ] Linked from the P0 completion checklist in [README.md](README.md).

### Risks and notes

- A test that releases requests one after another (`foreach … await`) is not concurrent and would pass even on broken code. The barrier is required.
- Machines with few cores may serialize requests by accident. Assert that at least two transactions overlapped. For example, log `pg_stat_activity`, or check that the requests' start times overlap.

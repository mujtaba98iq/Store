# P0-05: Compute the shipping fee on the server

> **Parent:** STORE-P0-005 · **Children:** 5 · **Status:** BLOCKED · **Launch gate:** Yes
> Basis: `main` at `91741dc` (= `origin/main`, the owner's commit of the formerly staged changes; line numbers are unchanged), inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).

> ⚠ **The pricing model needs the owner's confirmation before any code is written.** This plan uses "a flat fee per governorate" as the working proposal from the audit. It is not a decided rule. D2 (task 005-01) must confirm or replace it, along with the rates.

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-005-01 | Confirm the shipping pricing rules | Documentation | BLOCKED: D2 threshold, Q13 | — | Yes | ⚠ D2 |
| STORE-P0-005-02 | Add the governorate to the shipping address | Backend, Database | BLOCKED: after 005-01; Q2 migration | 005-01 | Yes | 🔒 migration |
| STORE-P0-005-03 | Store shipping rates and compute the fee on the server | Backend, Database | BLOCKED: after 005-01; Q2 migration | 005-01 | Yes | 🔒 migration |
| STORE-P0-005-04 | Charge the server-computed fee at checkout | Backend | BLOCKED: after 005-02, 005-03 | 005-02, 005-03 (soft: 003-02) | Yes | — |
| STORE-P0-005-05 | Show the server's shipping quote at checkout | Frontend | BLOCKED: after 005-04 | 005-04 (soft: 012-02) | Yes | — |

## STORE-P0-005: Compute the shipping fee on the server

| Field | Value |
|---|---|
| Task ID | STORE-P0-005 |
| Title | Compute the shipping fee on the server |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED |
| Approval | ⚠ D2 shipping pricing (flat fee per governorate is a proposal, not a decision) · 🔒 migrations in 005-02 and 005-03 |

### Problem description

The client decides the shipping fee. The checkout request carries a `ShippingAmount` number, and the server adds it to the order total without checking it against anything. Any caller can send `0`, or any other non-negative number, and the order is billed with it. For cash on delivery, the payment amount is copied from the order total, so the courier is told to collect the wrong amount.

The Angular app sends `0` on every checkout today, so every order placed so far carries no delivery charge at all.

The server cannot price shipping yet because nothing describes where an order is going in a way a price can attach to. The address has a free-text `City` and a free-text `Country`, and no governorate.

### Current implementation

- ✅ `CheckoutRequest.ShippingAmount` is a plain `decimal` the client sends ([CheckoutRequest.cs:18-21](../../../StoreBackend/RestApi/Orders/DTOs/Requests/CheckoutRequest.cs#L18-L21)). The only rule is "not negative" ([CheckoutRequestValidator.cs:19-21](../../../StoreBackend/RestApi/Orders/Validators/CheckoutRequestValidator.cs#L19-L21)).
- ✅ The controller copies it into the domain parameters ([OrdersController.cs:58](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L58)). `CheckoutParams.ShippingAmount` carries it into the domain ([CheckoutParams.cs:24](../../../StoreBackend/Domain/Orders/DTOs/CheckoutParams.cs#L24)).
- ✅ `OrderService.Checkout` checks only that it is not negative ([OrderService.cs:102](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L102), [OrderService.cs:485-488](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L485-L488)). It then writes `ShippingAmount = checkoutParams.ShippingAmount` and `TotalAmount = subtotal - discountAmount + checkoutParams.ShippingAmount` ([OrderService.cs:124-125](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L124-L125)).
- ✅ The payment created at checkout takes its amount from the order total ([PaymentService.cs:57](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L57)).
- ✅ The address has `FullName`, `PhoneNumber`, `Country`, `City`, `Area?`, `Street`, `Building` and no governorate. This holds for the request ([ShippingAddressRequest.cs:8-34](../../../StoreBackend/RestApi/Orders/DTOs/Requests/ShippingAddressRequest.cs#L8-L34)), the domain DTO ([CheckoutShippingAddress.cs:8-16](../../../StoreBackend/Domain/Orders/DTOs/CheckoutShippingAddress.cs#L8-L16)) and the stored snapshot ([OrderShippingAddress.cs:13-50](../../../StoreBackend/Domain/Orders/Data/OrderShippingAddress.cs#L13-L50)).
- ✅ The frontend hard-codes `const SHIPPING_AMOUNT = 0` ([checkout-store.ts:32](../../../Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts#L32)). It sends it on every checkout ([checkout-store.ts:179-186](../../../Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts#L179-L186)) and shows "Free" when it is 0 ([checkout.html:143-152](../../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.html#L143-L152)).
- ✅ The address form defaults `Country` to `'Iraq'` ([address-form.ts:19](../../../Store-frontend/src/app/modules/checkout/components/address-form/address-form.ts#L19)). `City` is free text ([address-form.ts:65](../../../Store-frontend/src/app/modules/checkout/components/address-form/address-form.ts#L65)).
- ✅ The API docs state the current behaviour: "The client supplies `shippingAmount`. The server does not calculate shipping." ([orders.md:243](../../api/orders.md)).
- ✅ The only client of `shippingAmount` in the repository is the Angular app. A search of `*.ts`, `*.cs`, `*.md`, `*.html`, `*.http` and `*.json` outside build output found no other caller. The payments stash (`stash@{0}`) touches no file under `Orders/` and no checkout file.

### Required changes

1. The owner confirms the pricing rules (D2): model, rates, governorate list, free-shipping threshold, coupons and shipping, orders outside Iraq, any cash-on-delivery fee. (005-01)
2. The address carries a governorate code, validated against one list, and the order snapshot keeps it. (005-02)
3. Rates live on the server. One domain service turns "where and how much" into a fee, and an endpoint lets the checkout page show it. (005-03)
4. Checkout charges the server's fee and no longer reads a fee from the client. (005-04)
5. The checkout page asks for the governorate, shows the server's quote, and stops sending a fee. (005-05)

### Detailed implementation steps

1. Run 005-01 with the owner. Record the answers in that task's "Decision record" and copy the worked examples into the test plans of 005-03 and 005-04.
2. Build 005-02 and 005-03 in parallel. Both depend only on 005-01, and they share only the list of governorate codes, which 005-02 defines.
3. Build 005-04 once both are merged. If 003-02 (checkout in one transaction) is in flight, land 005-04 after it: both rewrite `OrderService.Checkout`.
4. Build 005-05 against the 005-04 API. Release 005-04 and 005-05 together, because 005-04 makes the governorate required.
5. Update [docs/api/orders.md](../../api/orders.md) (lines 36, 235 and 243 describe the client-supplied fee) and add the new shipping endpoints to the API docs.

### Affected files or modules

Backend, existing (all verified to exist):
- `StoreBackend/RestApi/Orders/DTOs/Requests/CheckoutRequest.cs`, `ShippingAddressRequest.cs`
- `StoreBackend/RestApi/Orders/Validators/CheckoutRequestValidator.cs`, `ShippingAddressRequestValidator.cs`
- `StoreBackend/RestApi/Orders/Controllers/OrdersController.cs`
- `StoreBackend/RestApi/Orders/DTOs/Responses/OrderShippingAddressResponse.cs`, `StoreBackend/RestApi/Orders/Formatters/OrderResponseFormatter.cs`
- `StoreBackend/Domain/Orders/DTOs/CheckoutParams.cs`, `CheckoutShippingAddress.cs`
- `StoreBackend/Domain/Orders/Data/OrderShippingAddress.cs`
- `StoreBackend/Domain/Orders/Services/OrderService.cs`
- `StoreBackend/Data/ApplicationDbContext.cs`, `StoreBackend/Data/Migrations/`
- `StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs`

Backend, new (proposed): a `Shipping` area in Domain, Data and RestApi (see 005-02 and 005-03).

Frontend, existing: `checkout-store.ts`, `checkout.html`, `checkout.ts`, `checkout.spec.ts`, `address-form.ts`, `core/models/interfaces/order.ts`, `modules/orders/testing/order-fixtures.ts`.

Docs: `docs/api/orders.md`, plus a new section for the shipping endpoints.

### API changes

- `POST /api/orders/checkout`: `shippingAmount` leaves the request contract (005-04). `shippingAddress.governorate` is added: optional in 005-02, required from 005-04.
- `OrderShippingAddressResponse` gains `governorate` (nullable, because older orders have none). Additive.
- New (proposed): `GET /api/shipping/governorates` and `GET /api/shipping/quote?governorate=` (005-03).

### Database changes

- `OrderShippingAddresses.Governorate`, a nullable short string column (005-02). 🔒
- New (proposed) table for shipping rates (005-03), unless D2 and 005-03 choose configuration instead. 🔒
- No change to `Orders.ShippingAmount` or `TotalAmount`. They keep storing what was billed. Their precision is 012-03's concern.

### Dependencies

- **Hard:** D2 (005-01) blocks every other child.
- **Soft:** 003-02, because 005-04 and 003-02 rewrite the same method. 012-02, because the currency display in 005-05 follows D1.
- **Decisions:** D2. D1 affects the rounding of rates (see 012-01).

### Acceptance criteria

- [ ] The owner's pricing rules are recorded in 005-01 and match the implemented rules.
- [ ] A checkout's `shippingAmount` and `totalAmount` are computed by the server from the stored rates and the destination. Nothing the client sends changes them.
- [ ] A checkout to a governorate with no active rate is refused with a clear 4xx error, and no order is created.
- [ ] The checkout page shows the same fee the order is billed with, for the same cart and governorate.
- [ ] For cash on delivery, the payment amount equals the server-computed total.
- [ ] Orders placed before the change still read correctly, with their stored fee and a null governorate.

### Test scenarios

**Success**
- A cart with subtotal S checked out to governorate G is billed fee(G); `totalAmount = S - discount + fee(G)`; the payment amount equals the total.
- The quote endpoint and the placed order agree for the same cart and governorate.

**Failure**
- No governorate, or an unknown code: 400 from the validator; no order, no coupon use.
- A governorate with no active rate: a domain error mapped to 4xx; nothing written.

**Edge**
- Subtotal exactly at the free-shipping threshold, if D2 sets one; a coupon that takes the subtotal below it.
- A rate changes between the quote and the checkout: the order uses the rate at checkout time, and the order page shows what was billed.
- A saved address from an old order has no governorate: the page makes the customer choose one.

**Security**
- A crafted request with `shippingAmount: 0` or `999999` is billed the server fee.
- The quote endpoint reads only the caller's own cart.

### Definition of Done

- [ ] All five children are done and reviewed.
- [ ] Unit tests for the fee rules and integration tests for checkout are green in CI, once 011-06 exists.
- [ ] `docs/api/orders.md` and the new shipping API doc are updated.
- [ ] Each migration has a working `Down` and was applied to a copy of real data first. 🔒
- [ ] The owner has signed off the worked examples from 005-01.

### Risks and notes

- 🔶 The audit's proposal is a flat fee per governorate. The owner may want zones, a nationwide flat fee, or something else. 005-03 keeps the rule in one service so the model can change without touching checkout.
- Every order placed until this ships has `ShippingAmount = 0`. If delivery was actually charged on the doorstep, the stored totals understate what was collected. That is a bookkeeping question for the owner, not something to fix in data.
- `Country` stays free text. If D2 says Iraq only, 005-03 rejects other countries explicitly rather than trusting the form's default.
- Rates are money: they follow the currency and rounding decided in D1 (012-01).

---

## STORE-P0-005-01: Confirm the shipping pricing rules

| Field | Value |
|---|---|
| Task ID | STORE-P0-005-01 |
| Title | Confirm the shipping pricing rules |
| Priority | P0 · launch gate |
| Type | Documentation |
| Status | BLOCKED: D2 threshold, Q13 |
| Gate | Yes |
| Approval | ⚠ D2 |

### Problem description

No rule says what delivery costs, so the code cannot implement one. The audit proposed a flat fee per governorate. That is a business decision with commercial consequences (margin, competitiveness, courier contracts), so the owner must confirm it, not a developer.

### Current implementation

- ✅ No shipping rule exists anywhere in the backend or frontend. The fee is whatever the client sends ([OrderService.cs:124-125](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L124-L125)), and the Angular app sends 0 ([checkout-store.ts:29-32](../../../Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts#L29-L32)).
- ✅ Products have no weight or size field ([Product.cs:8-26](../../../StoreBackend/Domain/Products/Data/Product.cs#L8-L26)). A weight-based rule would need new catalogue data.
- ✅ Coupons discount the goods subtotal only ([Coupon.cs:135](../../../StoreBackend/Domain/Coupons/Data/Coupon.cs#L135), `CalculateDiscountFor(decimal subtotal)`).
- ✅ Orders keep the fee they were billed (`Order.ShippingAmount`, [Order.cs:57](../../../StoreBackend/Domain/Orders/Data/Order.cs#L57)). A rate change never rewrites past orders.

### Required changes

The owner answers the questions below. The answers go in the "Decision record" at the end of this task, and the worked examples become test cases.

| # | Question | Options | Recommendation |
|---|---|---|---|
| 1 | Pricing model | A. Flat fee per governorate (audit proposal). B. One flat fee nationwide. C. Zones that group governorates (for example "Baghdad", "near", "far"). D. Weight or size based. | A, or C if the courier prices by zone. D needs product weights, which do not exist. |
| 2 | Governorate list and codes | 🔶 Iraq is commonly listed with 18 governorates. Some lists show Halabja separately. The owner supplies the exact list the courier uses, with a display name and a stable code for each. | Use the courier's list. Codes never change once used, because orders store them. |
| 3 | The rate for each governorate (or zone) | Owner supplies the amounts. | — |
| 4 | Free-shipping threshold | None, or free above an amount. If one exists: measured on the subtotal before or after the coupon discount? | If used, measure after the discount, so a coupon cannot push an order into free shipping. |
| 5 | Can a coupon discount shipping? | No (current behaviour: coupons touch only the subtotal) / yes. | No, for P0. |
| 6 | Orders outside Iraq | Refuse / accept with a manual fee. | Refuse in P0. Make `Country` a fixed value. |
| 7 | Cash-on-delivery fee | None / a fixed surcharge. | None, unless the courier charges one. |
| 8 | Who changes rates, and how | Through a migration for P0, with an admin screen later (P1) / an admin screen now. | Migration for P0. Changes are rare. |
| 9 | Rounding | Same as prices (D1, 012-01). | Same as prices. |

### Detailed implementation steps

1. Send the owner this table and the current state ("every order so far was billed 0 shipping").
2. Collect the answers, the governorate list with codes and names, and the rates.
3. Write three to five worked examples, each with a governorate, subtotal, coupon, expected fee and expected total, and get the owner to approve them.
4. Fill in the "Decision record" below and link it from README decision D2.
5. Hand the examples to whoever builds 005-03 and 005-04.

### Affected files or modules

- This file (decision record).
- [README.md](README.md), the D2 row (mark it decided).
- No code.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** none.
- **Coordination (not a dependency):** question 9 (rounding) is answered by D1 in 012-01; if D1 is still open, record "same as prices" and move on.
- **Decisions:** this task is D2.

### Acceptance criteria

- [ ] Every question in the table has an owner-approved answer.
- [ ] The governorate list has stable codes and display names.
- [ ] At least three worked examples are approved, including one at the free-shipping threshold if there is one.

### Test scenarios

This task has no code. Its worked examples become tests in 005-03 and 005-04:

**Success**
- A typical order to the cheapest and to the most expensive governorate.

**Failure**
- An order to a destination the owner says is not served.

**Edge**
- A subtotal exactly at the threshold, and a coupon that crosses it.

**Security**
- None: a decision record has no attack surface. The security cases live in 005-04.

### Definition of Done

- [ ] The decision record is filled in and approved by the owner.
- [ ] README D2 is marked decided, with a link here.
- [ ] 005-02 to 005-05 are moved from "Blocked by decision" to "Not started".

### Risks and notes

- Until this is answered, the store charges no delivery. If the store launches before P0-05 is done, the owner accepts that cost.
- 🔶 Governorate names have several spellings (Arabic, Kurdish, English). Store a code and show a name, so spelling never breaks a rate lookup.

**Decision record** (to fill in): model, list, rates, threshold, coupon rule, countries, COD fee, rounding, approved examples, approver and date.

---

## STORE-P0-005-02: Add the governorate to the shipping address

| Field | Value |
|---|---|
| Task ID | STORE-P0-005-02 |
| Title | Add the governorate to the shipping address |
| Priority | P0 · launch gate |
| Type | Backend, Database |
| Status | BLOCKED: after 005-01; Q2 migration |
| Gate | Yes |
| Approval | 🔒 migration on shared data |

### Problem description

A fee per governorate needs to know the governorate, and the address does not carry one. `City` is free text, so "Baghdad", "baghdad", "بغداد" and a district name would all be different strings. A price must not hang on free text.

### Current implementation

- ✅ The request has no governorate ([ShippingAddressRequest.cs:8-34](../../../StoreBackend/RestApi/Orders/DTOs/Requests/ShippingAddressRequest.cs#L8-L34)). The validator requires `FullName`, `Country`, `City`, `Street` and `Building` (each 100 characters at most) and a phone of 7–20 characters ([ShippingAddressRequestValidator.cs:16-38](../../../StoreBackend/RestApi/Orders/Validators/ShippingAddressRequestValidator.cs#L16-L38)).
- ✅ The controller maps the request field by field into `CheckoutShippingAddress` ([OrdersController.cs:59-67](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L59-L67)).
- ✅ `BuildShippingAddress` copies the fields onto the snapshot ([OrderService.cs:217-235](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L217-L235)).
- ✅ The snapshot entity has no governorate ([OrderShippingAddress.cs:13-50](../../../StoreBackend/Domain/Orders/Data/OrderShippingAddress.cs#L13-L50)). Its EF configuration is at [ApplicationDbContext.cs:221-258](../../../StoreBackend/Data/ApplicationDbContext.cs#L221-L258).
- ✅ The frontend address types have no governorate ([order.ts:33-41](../../../Store-frontend/src/app/core/models/interfaces/order.ts#L33-L41) for the response, [order.ts:106-115](../../../Store-frontend/src/app/core/models/interfaces/order.ts#L106-L115) for the request body).

### Required changes

- One list of governorate codes, defined once in Domain, from D2.
- `Governorate` on the request, the domain DTO and the snapshot entity, plus the response.
- The validator accepts only a code from the list.
- A nullable column, so existing orders stay valid.
- The field is **optional** in this task. 005-04 makes it required, released together with 005-05, so the deployed frontend keeps working in between.

### Detailed implementation steps

1. New (proposed): `StoreBackend/Domain/Shipping/Governorates.cs`, a static list of `{ Code, Name }` from D2 with `IsKnown(string code)`. Codes are short upper-case strings that never change.
2. Add `string? Governorate` to `ShippingAddressRequest`, `CheckoutShippingAddress` and `OrderShippingAddress`.
3. In `ShippingAddressRequestValidator`, when `Governorate` is present, it must satisfy `Governorates.IsKnown`, with the message "Governorate must be one of: …".
4. Map it in `OrdersController.Checkout` (next to [OrdersController.cs:63-64](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L63-L64)) and in `BuildShippingAddress`.
5. In `ApplicationDbContext`, configure `OrderShippingAddress.Governorate` with a small `HasMaxLength` (for example 10), not required.
6. Add a migration, for example `AddGovernorateToOrderShippingAddresses`: add a nullable column, no default, no backfill. `Down` drops the column.
7. Add `Governorate` to `OrderShippingAddressResponse` and to `OrderResponseFormatter`.
8. Add `governorate: string | null` to the frontend `OrderShippingAddress` interface. The form field itself is 005-05.
9. Update [docs/api/orders.md](../../api/orders.md) for the request and response fields.

### Affected files or modules

- `StoreBackend/RestApi/Orders/DTOs/Requests/ShippingAddressRequest.cs`
- `StoreBackend/RestApi/Orders/Validators/ShippingAddressRequestValidator.cs`
- `StoreBackend/RestApi/Orders/Controllers/OrdersController.cs`
- `StoreBackend/Domain/Orders/DTOs/CheckoutShippingAddress.cs`
- `StoreBackend/Domain/Orders/Data/OrderShippingAddress.cs`
- `StoreBackend/Domain/Orders/Services/OrderService.cs` (`BuildShippingAddress` only)
- `StoreBackend/Data/ApplicationDbContext.cs`
- `StoreBackend/Data/Migrations/` (new migration)
- `StoreBackend/RestApi/Orders/DTOs/Responses/OrderShippingAddressResponse.cs`
- `StoreBackend/RestApi/Orders/Formatters/OrderResponseFormatter.cs`
- `Store-frontend/src/app/core/models/interfaces/order.ts`
- New (proposed): `StoreBackend/Domain/Shipping/Governorates.cs`

### API changes

- Request: `shippingAddress.governorate` (string, optional for now, must be a known code when present).
- Response: `shippingAddress.governorate` (string or null). Additive.

### Database changes

- `OrderShippingAddresses.Governorate`: `varchar(10)` (or the chosen length), nullable. 🔒 Apply to shared environments only with approval.
- No backfill. 🔶 Guessing a governorate from `City` text is unreliable. If the owner wants old orders tagged, it is a manual, reviewed job, not part of this migration.

### Dependencies

- **Hard:** 005-01, for the list of codes.
- **Soft:** none. It does not need 005-03; the rates table references the same codes.
- **Decisions:** D2.

### Acceptance criteria

- [ ] A checkout with a known governorate stores it on the order's address and returns it.
- [ ] A checkout with an unknown governorate is refused with 400 and the field named.
- [ ] A checkout without a governorate still works (until 005-04).
- [ ] Existing orders read back with `governorate: null`.
- [ ] The migration applies and rolls back cleanly on a copy of real data.

### Test scenarios

**Success**
- A valid code is stored and echoed in `GET /api/orders/{id}` and `GET /api/orders/me`.

**Failure**
- Code `"XX"`, an empty string or 50 characters: 400 with a field error.

**Edge**
- Lower-case input (`"bgd"`): decide whether to normalise or refuse; recommended: refuse, and the client sends the code it was given.
- An order created before the migration returns `null`.

**Security**
- Script or SQL text in the field is refused by the list check and never stored.

### Definition of Done

- [ ] Code reviewed; validator unit tests and an integration test for the stored value.
- [ ] Migration reviewed, `Down` tested, applied to shared environments with approval. 🔒
- [ ] `docs/api/orders.md` updated.
- [ ] Tests green in CI (once 011-06 exists).

### Risks and notes

- Keep the list in one place. 005-03's rates and 005-05's dropdown must use the same codes, served by the API, not copied into the frontend.
- Making the field required here would break the live checkout page until 005-05 ships. That is why "required" moves to 005-04.

---

## STORE-P0-005-03: Store shipping rates and compute the fee on the server

| Field | Value |
|---|---|
| Task ID | STORE-P0-005-03 |
| Title | Store shipping rates and compute the fee on the server |
| Priority | P0 · launch gate |
| Type | Backend, Database |
| Status | BLOCKED: after 005-01; Q2 migration |
| Gate | Yes |
| Approval | 🔒 migration on shared data |

### Problem description

The server has no rates and no code that prices delivery. The checkout (005-04) and the checkout page (005-05) both need one authoritative answer to "what does delivery to G cost for this cart?".

### Current implementation

- ✅ No shipping area exists in Domain, Data or RestApi. The only shipping data is the per-order `ShippingAmount` ([Order.cs:57](../../../StoreBackend/Domain/Orders/Data/Order.cs#L57)).
- ✅ The project's pattern: Domain owns interfaces (ports) and services, Data implements repositories, and RestApi holds controllers, request validators and formatters. Domain exceptions are mapped to HTTP status in [DomainExceptionStatusMap.cs](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs).

### Required changes

- Rate storage. Two options:

| | A. Database table (recommended) | B. Configuration (`appsettings` section) |
|---|---|---|
| Change a rate | Migration now, admin screen later (P1), no redeploy | Redeploy |
| Audit trail | Audit columns like every other entity | Git history only |
| Same values in every environment | Yes, via the migration | Risk of drift between environment files |
| Effort | Entity, repository, migration | Options class and binding |

- A domain service that applies D2's rules (rate lookup, threshold, country rule) and returns a quote.
- Two endpoints: the governorate list (for the dropdown) and a quote for the caller's cart.

### Detailed implementation steps

1. New (proposed) `StoreBackend/Domain/Shipping/Data/ShippingRate.cs`: `Id`, `Governorate` (code from 005-02's list), `Amount` (decimal), `IsActive`, and the usual audit fields (`IAuditableEntity`).
2. New (proposed) `IShippingRatesRepository` in Domain (`FindActiveByGovernorate`, `FindAllActive`), implemented in `StoreBackend/Data/Shipping/ShippingRatesRepository.cs` and registered in `Data/DataSetup.cs` like the other repositories.
3. Configure the entity in `ApplicationDbContext`: a unique index on `Governorate` filtered on `DeletedAt IS NULL`, and `Amount` with the precision chosen in 012-03 (or `numeric` like the other money columns if 012-03 has not landed; then 012-03 includes this column).
4. Migration, for example `AddShippingRatesTable`, which creates the table and inserts the D2 rates with `InsertData`. `Down` drops the table. 🔒
5. New (proposed) `IShippingService.Quote(ShippingQuoteParams { Governorate, Country, Subtotal, DiscountAmount })` returning `ShippingQuote { Governorate, Amount, FreeShippingApplied }`:
   - Unknown or inactive governorate: throw a new (proposed) `ShippingNotAvailableException` (a `DomainException`). ✅ `DomainExceptionStatusMap` knows three outcomes: 404 for `ResourceNotFoundException`, 409 for the types in its `Conflicts` set, and 400 for everything else ([DomainExceptionStatusMap.cs:22-57](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs#L22-L57)). Leave the new exception out of `Conflicts` so it returns 400 with its message; the map needs no change.
   - Country rule from D2. For example, "Iraq only": compare case-insensitively and refuse others with the same exception.
   - Threshold rule from D2, measured on the base D2 names.
   - Rounding from D1 (012-03's helper once it exists).
6. New (proposed) `StoreBackend/RestApi/Shipping/Controllers/ShippingController.cs`:
   - `GET /api/shipping/governorates`: anonymous, returns `[{ code, name }]` for active rates only, so the dropdown never offers an unpriced destination.
   - `GET /api/shipping/quote?governorate=XX`: `[Authorize(Roles = "User,Admin")]`. Reads the caller's cart through `ICartService` (the same source checkout uses), runs the coupon preview only if a code is passed (optional; recommended: not in P0), and returns `{ governorate, shippingAmount, subtotal, total, freeShippingApplied }`.
7. Unit tests for `ShippingService` from the 005-01 worked examples.
8. API doc: a new `docs/api/shipping.md`, linked from `docs/api/README.md`.

### Affected files or modules

- `StoreBackend/Data/ApplicationDbContext.cs`, `StoreBackend/Data/DataSetup.cs`, `StoreBackend/Data/Migrations/`
- `StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs`
- `docs/api/README.md`
- New (proposed): `StoreBackend/Domain/Shipping/` (entity, port, service, params, exception), `StoreBackend/Data/Shipping/ShippingRatesRepository.cs`, `StoreBackend/RestApi/Shipping/` (controller, response DTOs), `docs/api/shipping.md`

### API changes

- New `GET /api/shipping/governorates`: anonymous, 200 with `[{ code, name }]`.
- New `GET /api/shipping/quote?governorate=`: authenticated. 200 with the quote; 400 for a missing or unknown code; 400 with a distinct message when the destination is not served; 404 when the caller has no cart (same as checkout).

### Database changes

- New (proposed) table `ShippingRates`: `Id uuid PK`, `Governorate varchar(10)` (unique among non-deleted rows), `Amount numeric` (precision per 012-03), `IsActive bool`, plus audit columns. Seeded with D2's rates by the migration. 🔒

### Dependencies

- **Hard:** 005-01 (rates and rules).
- **Soft:** none.
- **Coordination (not a dependency):** 005-02 defines the governorate code list this table references. Write the codes once; whichever of 005-02 and 005-03 lands first adds `Governorates.cs`. If 012-03 has landed, use its column precision and rounding helper; if not, 012-03 picks this column up.
- **Decisions:** D2; D1 for rounding.

### Acceptance criteria

- [ ] Every governorate in the D2 list has exactly one active rate after the migration.
- [ ] `ShippingService.Quote` returns the approved result for every 005-01 worked example.
- [ ] The governorate endpoint lists only governorates with an active rate.
- [ ] The quote endpoint uses the caller's cart and nobody else's.

### Test scenarios

**Success**
- Quote for each worked example; quote for a cart above the threshold returns 0 with `freeShippingApplied: true` (if D2 sets a threshold).

**Failure**
- Inactive rate: `ShippingNotAvailableException`, mapped status. Unknown code: 400. Country outside the D2 rule: refused.

**Edge**
- Empty cart: same response as checkout gives for an empty cart (`EmptyCartCheckoutException`), or a zero subtotal quote; decide and document.
- Two active rows for one governorate are prevented by the unique index.

**Security**
- The quote endpoint without a token: 401. A user cannot pass another user's id; the endpoint reads the id from the token only.
- The governorate endpoint exposes only codes, names and nothing internal.

### Definition of Done

- [ ] Service unit tests, repository integration test (on the 011-02 harness when available), controller tests.
- [ ] Migration reviewed, `Down` tested, applied with approval. 🔒
- [ ] `docs/api/shipping.md` written and linked.
- [ ] Tests green in CI (once 011-06 exists).

### Risks and notes

- If D2 picks zones instead of per-governorate fees, keep the table keyed by governorate and repeat the zone amount per row. The lookup stays the same.
- A rate edit through SQL bypasses audit. Until the P1 admin screen exists, rate changes go through a reviewed migration.

---

## STORE-P0-005-04: Charge the server-computed fee at checkout

| Field | Value |
|---|---|
| Task ID | STORE-P0-005-04 |
| Title | Charge the server-computed fee at checkout |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: after 005-02, 005-03 |
| Gate | Yes |
| Approval | — |

### Problem description

Even with rates on the server, checkout must actually use them and stop reading a fee from the client. This is the change that closes the tampering hole.

### Current implementation

- ✅ `Checkout` uses `checkoutParams.ShippingAmount` for the validation, the stored fee and the total ([OrderService.cs:102](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L102), [OrderService.cs:124-125](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L124-L125)).
- ✅ The coupon is redeemed before the fee is used ([OrderService.cs:99-100](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L99-L100)), so the discount is known when the fee is computed.
- ✅ The payment copies the total ([PaymentService.cs:57](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs#L57)), so fixing the total fixes the amount collected on delivery.
- ✅ The frontend is the only client sending `shippingAmount` (see the parent task).

### Required changes

- `Checkout` asks `IShippingService.Quote` (005-03) for the fee, using the destination's governorate and country and D2's base amount.
- `ShippingAmount` disappears from `CheckoutParams` and from the request contract.
- `Governorate` becomes required on checkout.

Options for the request field:

| Option | Behaviour | Trade-off |
|---|---|---|
| 1. Remove it (recommended) | The property is deleted. A client that still sends it is ignored. | Simplest. The only client is our Angular app, released together (005-05). |
| 2. Keep it and verify | The server rejects a request whose value differs from its own. | Catches a stale page, but couples the client to pricing and adds a failure mode. |
| 3. Keep it and ignore it | Documented as deprecated. | Leaves a misleading field in the contract. |

### Detailed implementation steps

1. Delete `ShippingAmount` from `CheckoutParams` ([CheckoutParams.cs:24](../../../StoreBackend/Domain/Orders/DTOs/CheckoutParams.cs#L24)) and from `CheckoutRequest` ([CheckoutRequest.cs:18-21](../../../StoreBackend/RestApi/Orders/DTOs/Requests/CheckoutRequest.cs#L18-L21)).
2. Delete the validator rule ([CheckoutRequestValidator.cs:19-21](../../../StoreBackend/RestApi/Orders/Validators/CheckoutRequestValidator.cs#L19-L21)) and the mapping ([OrdersController.cs:58](../../../StoreBackend/RestApi/Orders/Controllers/OrdersController.cs#L58)).
3. ✅ The API sets no custom JSON options (no `AddJsonOptions` or `UnmappedMemberHandling` in `StoreBackend/RestApi`), and System.Text.Json ignores unknown properties by default. An old client still sending `shippingAmount` is therefore accepted, with the value ignored. Pin this with an integration test so a future JSON setting cannot silently turn it into a 400.
4. Make `Governorate` required in `ShippingAddressRequestValidator` (005-02 made it optional).
5. Inject `IShippingService` into `OrderService`. After the coupon is redeemed, call `Quote` with the address and amounts, and use `quote.Amount` in `EnsureAmountsAreConsistent`, `ShippingAmount` and `TotalAmount`.
6. Keep the call inside the checkout transaction added by 003-02, so a quote failure rolls back the coupon use.
7. Update [docs/api/orders.md](../../api/orders.md): field table (line 36), checkout steps (line 235), and the sentence at line 243.
8. Integration tests (011-02 harness): tampered fee, missing governorate, unserved governorate.

### Affected files or modules

- `StoreBackend/Domain/Orders/Services/OrderService.cs`
- `StoreBackend/Domain/Orders/DTOs/CheckoutParams.cs`
- `StoreBackend/RestApi/Orders/DTOs/Requests/CheckoutRequest.cs`
- `StoreBackend/RestApi/Orders/Validators/CheckoutRequestValidator.cs`, `ShippingAddressRequestValidator.cs`
- `StoreBackend/RestApi/Orders/Controllers/OrdersController.cs`
- `docs/api/orders.md`

### API changes

- `POST /api/orders/checkout`: `shippingAmount` removed from the request; ignored if sent. `shippingAddress.governorate` required. New failure: 400 with a distinct message when the destination is not served. **Breaking** for any client relying on setting the fee, of which there is none besides the Angular app.
- The response is unchanged: `shippingAmount` and `totalAmount` now come from the server.

### Database changes

None.

### Dependencies

- **Hard:** 005-02 (field), 005-03 (service).
- **Soft:** 003-02. Both rewrite `Checkout`; land 003-02 first, then add the quote inside its transaction.
- **Decisions:** D2.

### Acceptance criteria

- [ ] A request with any `shippingAmount` value produces an order with the server fee.
- [ ] A request without a governorate is refused with 400.
- [ ] A request to an unserved destination is refused and leaves no order, no coupon use, no reservation.
- [ ] The payment amount equals the new total.
- [ ] The release is coordinated with 005-05.

### Test scenarios

**Success**
- Governorate with rate R: `shippingAmount = R`, `totalAmount = subtotal - discount + R`, payment amount equal.

**Failure**
- Missing governorate: 400. Unserved destination: mapped status, nothing written (needs 003-02's transaction to prove "nothing").

**Edge**
- Free-shipping threshold crossed by a coupon, per D2's base.
- An old client sends `shippingAmount`: accepted, ignored.

**Security**
- `shippingAmount: 0` and `shippingAmount: -1` and `shippingAmount: 1e9`: all billed R, none rejected for the field itself.

### Definition of Done

- [ ] Code reviewed; integration tests on PostgreSQL green in CI (once 011-02 and 011-06 exist).
- [ ] `docs/api/orders.md` updated.
- [ ] Deployed together with 005-05.

### Risks and notes

- Deploying this before 005-05 breaks checkout (the page sends no governorate). Release them together, or ship 005-05's form field first; the field is accepted from 005-02 onward.
- If 003-02 has not landed, a quote failure after the coupon is consumed leaves a spent coupon use. That is the existing non-atomic behaviour, not a new one, but it is one more reason to land 003-02 first.
- **From the 011-01 test audit (2026-12-26, [test-audit.md](../../testing/test-audit.md)):** the checkout spec asserts an exact request body that includes `shippingAmount: 0`. Rewrite that assertion when the client stops sending the fee.

---

## STORE-P0-005-05: Show the server's shipping quote at checkout

| Field | Value |
|---|---|
| Task ID | STORE-P0-005-05 |
| Title | Show the server's shipping quote at checkout |
| Priority | P0 · launch gate |
| Type | Frontend |
| Status | BLOCKED: after 005-04 |
| Gate | Yes |
| Approval | — |

### Problem description

The checkout page shows "Free" shipping and a total computed in the browser, and it sends a fee. Once the server prices delivery, the page must ask for the governorate, show the server's number, and send no fee.

### Current implementation

- ✅ `SHIPPING_AMOUNT = 0` ([checkout-store.ts:32](../../../Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts#L32)), exposed as `shippingAmount` ([checkout-store.ts:80](../../../Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts#L80)), added into `total` ([checkout-store.ts:86](../../../Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts#L86)) and sent with the checkout ([checkout-store.ts:185](../../../Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts#L185)).
- ✅ The summary shows the fee or "Free", and the total, with `currency: 'USD'` ([checkout.html:143-156](../../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.html#L143-L156)). `checkout.ts` exposes `shippingAmount` to the template ([checkout.ts:37](../../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.ts#L37)).
- ✅ The address form has country (default `'Iraq'`), city, area, street and building, with no governorate ([address-form.ts:19](../../../Store-frontend/src/app/modules/checkout/components/address-form/address-form.ts#L19), [address-form.ts:105-109](../../../Store-frontend/src/app/modules/checkout/components/address-form/address-form.ts#L105-L109)).
- ✅ Saved addresses are rebuilt from the customer's past orders ([checkout-store.ts:94-111](../../../Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts#L94-L111)). Old orders have no governorate.
- ✅ `CheckoutBody` has `shippingAmount` ([order.ts:121-128](../../../Store-frontend/src/app/core/models/interfaces/order.ts#L121-L128)); `ShippingAddressBody` has no governorate ([order.ts:106-115](../../../Store-frontend/src/app/core/models/interfaces/order.ts#L106-L115)).
- ✅ Tests pin the current behaviour: `checkout.spec.ts` expects `shippingAmount: 0` in the request body ([checkout.spec.ts:151](../../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L151)) and a total of `'$850.00'` ([checkout.spec.ts:112](../../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L112)). The order fixture uses `shippingAmount: 10` ([order-fixtures.ts:75](../../../Store-frontend/src/app/modules/orders/testing/order-fixtures.ts#L75)).

### Required changes

- A governorate dropdown in the address form, filled from `GET /api/shipping/governorates`.
- The summary shows the quote from `GET /api/shipping/quote` for the selected governorate: fee, "Free" only when the server says so, and the server's total.
- The checkout body sends `shippingAddress.governorate` and no `shippingAmount`.
- A saved address without a governorate asks for one before the order can be placed.

### Detailed implementation steps

1. Add `governorate` to `ShippingAddressBody` and `OrderShippingAddress` (if 005-02 has not already); remove `shippingAmount` from `CheckoutBody`.
2. New (proposed) `Store-frontend/src/app/core/services/api/shipping.ts`: `governorates()` (an `httpResource`) and `quote(governorate: Signal<string | null>)` (an `httpResource` that skips the request while no governorate is selected). Follow the pattern in `core/services/api/orders.ts`.
3. `address-form.ts`: add a required `governorate` control rendered as a `<select>`, with options passed in from the store. Keep `country` as is unless D2 fixes it to Iraq; in that case make it read-only.
4. `checkout-store.ts`: delete `SHIPPING_AMOUNT`, the `shippingAmount` field, and the browser-side `total`. Expose `quote`, `shippingAmount = quote.shippingAmount`, `total = quote.total`, and a loading or error state. `canPlaceOrder` also requires a governorate and a loaded quote.
5. Saved addresses: when the chosen saved address has no governorate, show the dropdown and block "Place order" until one is chosen.
6. `checkout.html`: show the quote; while it loads show a placeholder, not "Free"; when the quote fails with the "not served" error, show "We do not deliver to this governorate yet".
7. After the order is placed, the confirmation and the order page show the billed numbers from the order response (already the case: [order-details.html:120-121](../../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.html#L120-L121)).
8. Update `checkout.spec.ts` (body without `shippingAmount`, with `governorate`; summary from a mocked quote) and the fixtures.
9. Leave the currency pipe as it is. 012-02 replaces `'USD'` everywhere.

### Affected files or modules

- `Store-frontend/src/app/modules/checkout/data-access/checkout-store.ts`
- `Store-frontend/src/app/modules/checkout/pages/checkout/checkout.html`, `checkout.ts`, `checkout.spec.ts`
- `Store-frontend/src/app/modules/checkout/components/address-form/address-form.ts`
- `Store-frontend/src/app/core/models/interfaces/order.ts`
- `Store-frontend/src/app/modules/orders/testing/order-fixtures.ts`
- New (proposed): `Store-frontend/src/app/core/services/api/shipping.ts`

### API changes

None of its own. It consumes 005-03's endpoints and 005-04's checkout contract.

### Database changes

None.

### Dependencies

- **Hard:** 005-04 (contract) and therefore 005-02 and 005-03.
- **Soft:** 012-02, for the currency display.
- **Decisions:** D2 (and D1 for display).

### Acceptance criteria

- [ ] The customer must choose a governorate; the list matches the server's active rates.
- [ ] The fee and total shown equal the order's billed `shippingAmount` and `totalAmount`.
- [ ] The request body has `governorate` and no `shippingAmount`.
- [ ] "Free" appears only when the server's quote is 0.
- [ ] An unserved governorate shows a clear message and blocks the order.

### Test scenarios

**Success**
- Choose a governorate, see the mocked quote, place the order, and the request body matches.

**Failure**
- The quote request fails (500 or network): the page shows an error and "Place order" stays disabled.
- Quote returns 400 "not served": the message is shown.

**Edge**
- Switch governorate: the quote reloads and the total updates.
- A saved address from an old order without a governorate: the dropdown appears and is required.
- The cart changes in another tab: the next quote reflects it, and the order is billed by the server anyway.

**Security**
- Editing the DOM or the store to show a lower fee changes nothing billed (covered by 005-04's server tests; this spec only asserts no fee is sent).

### Definition of Done

- [ ] Code reviewed; specs updated and green; `ng build` passes.
- [ ] Manually checked against a local backend with 005-04 deployed.
- [ ] Released together with 005-04.
- [ ] Tests green in CI (once 011-06 exists).

### Risks and notes

- If the governorate list is copied into the frontend instead of fetched, the dropdown and the server drift apart. Fetch it.
- 🔶 The checkout page currently has no quote endpoint dependency. A slow quote delays the "Place order" button; show the summary skeleton rather than a stale number.
- **From the 011-01 test audit (2026-12-26, [test-audit.md](../../testing/test-audit.md)):** the checkout spec's exact body match with `shippingAmount: 0` must change with the server-side fee; see 005-04.

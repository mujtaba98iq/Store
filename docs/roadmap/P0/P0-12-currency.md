# P0-12: Settle the store currency

> **Parent:** STORE-P0-012 · **Children:** 4 · **Status:** BLOCKED · **Launch gate:** Yes
> Basis: `main` at `91741dc` (= `origin/main`, the owner's commit of the formerly staged changes; line numbers are unchanged), inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).

> ⚠ **The currency must be confirmed before any implementation.** The store looks aimed at Iraq: the address form defaults to Iraq, payment methods include ZainCash and FastPay, and cash on delivery is the only live method. That makes the Iraqi dinar (IQD) likely, but it is not decided. The UI shows US dollars today. Nothing in 012-02 to 012-04 may start until the owner confirms the currency and the rounding rule in 012-01 (D1).

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-012-01 | Confirm the store currency and rounding | Documentation | BLOCKED: D1 rounding, Q9, Q10 | — | Yes | ⚠ D1 |
| STORE-P0-012-02 | Centralize the currency display in the frontend | Frontend | BLOCKED: after 012-01 | 012-01 | Yes | — |
| STORE-P0-012-03 | Apply currency precision and rounding in the backend | Backend, Database | BLOCKED: after 012-01; Q2 migration | 012-01 | Yes | 🔒 migration |
| STORE-P0-012-04 | Convert existing prices and seed data | Database | BLOCKED: after 012-01, 012-03 | 012-01, 012-03 | Yes | 🔒 data change |

## STORE-P0-012: Settle the store currency

| Field | Value |
|---|---|
| Task ID | STORE-P0-012 |
| Title | Settle the store currency |
| Priority | P0 · launch gate |
| Type | Frontend, Backend |
| Status | BLOCKED |
| Approval | ⚠ D1 (currency and rounding; IQD must be confirmed) · 🔒 012-03 migration · 🔒 012-04 data change |

### Problem description

The store has no defined currency. The backend stores bare numbers with no currency anywhere. The frontend prints every amount as US dollars because `'USD'` is typed into 21 templates and one component default. If the store actually trades in dinars, every price shown to customers is labelled wrongly.

The seed catalogue is priced 24 to 84, a dollar scale. Coupon percentages are rounded to 2 decimal places. Admin price inputs step by 0.01. None of this was chosen for a currency; it is just what the code does.

Money rules also need a decision on rounding. Percentage coupons already produce fractions. The shipping fee in P0-05 will need the same rule.

### Current implementation

- ✅ The backend has no currency concept: no `Currency`, `IQD` or `USD` in any `*.cs` file outside migrations.
- ✅ All 14 money columns are `numeric` with no precision or scale ([ApplicationDbContextModelSnapshot.cs](../../../StoreBackend/Data/Migrations/ApplicationDbContextModelSnapshot.cs), lines 106, 189, 198, 201, 298, 305, 311, 314, 357, 377, 380, 467, 588, 645). These are `CartItems.UnitPrice`; `Coupons.DiscountValue`, `MaximumDiscountAmount` and `MinimumOrderAmount`; `Orders.DiscountAmount`, `ShippingAmount`, `Subtotal` and `TotalAmount`; `OrderItems.DiscountAmount`, `TotalAmount` and `UnitPrice`; `Payments.Amount`; `ProductVariants.Price`; and `Products.Price`.
- ✅ Percentage discounts round to 2 places, half away from zero ([Coupon.cs:26](../../../StoreBackend/Domain/Coupons/Data/Coupon.cs#L26), [Coupon.cs:138](../../../StoreBackend/Domain/Coupons/Data/Coupon.cs#L138)). Line totals are `Quantity × UnitPrice` with no rounding ([OrderService.cs:39](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L39)).
- ✅ Price validators check only "greater than 0", with no limit on decimal places (for example [CreateProductRequestValidator.cs:35-38](../../../StoreBackend/RestApi/Products/Validators/CreateProductRequestValidator.cs#L35-L38), [CreateProductVariantRequestValidator.cs:29-32](../../../StoreBackend/RestApi/ProductVariants/Validators/CreateProductVariantRequestValidator.cs#L29-L32)).
- ✅ The seed catalogue has nine products priced 24m to 84m ([CatalogSeeder.cs:28-56](../../../StoreBackend/Data/Seeding/CatalogSeeder.cs#L28-L56)).
- ✅ The frontend registers no locale and no default currency ([app.config.ts:14-33](../../../Store-frontend/src/app/app.config.ts#L14-L33); no `registerLocaleData`, `LOCALE_ID` or `DEFAULT_CURRENCY_CODE` anywhere in `src`). Angular therefore formats with its built-in `en-US` locale.
- ✅ 23 lines in 7 files contain `currency`: 21 pipe uses that pass `'USD'` explicitly, plus `product-card.ts`, which reads a `currencyCode` input that defaults to `'USD'`. The full list is in 012-02.
- ✅ Admin price inputs use `step="0.01"` ([product-variant-form.html:64](../../../Store-frontend/src/app/modules/product-variants/components/product-variant-form/product-variant-form.html#L64), [product-form.html:39](../../../Store-frontend/src/app/modules/products/components/product-form/product-form.html#L39)).
- ✅ Frontend tests assert dollar strings such as `'$850.00'` in three spec files (listed in 012-02).

### Required changes

1. The owner decides the currency, the number of decimals, the rounding rule and the display format. (012-01)
2. The frontend formats money in one place, from one setting. (012-02)
3. The backend applies one precision and rounding rule to every money column and computed amount. It validates inputs against that rule, and records the currency on each order. (012-03)
4. If the currency changes from what the existing data assumes, existing prices, coupons, open cart lines and seed values are converted under an approved, reversible procedure. (012-04)

### Detailed implementation steps

1. Run 012-01 with the owner and record the answers.
2. Build 012-02 and 012-03 in parallel. Both need only D1.
3. Run 012-04 after 012-03, on a backed-up database, with the owner's price list or rate. 🔒
4. Tell P0-05: shipping rates follow the same rule.

### Affected files or modules

- Frontend: the 7 files listed in 012-02, `app.config.ts`, the 3 spec files, two admin price forms.
- Backend: `Domain/Coupons/Data/Coupon.cs`, `Data/ApplicationDbContext.cs`, `Data/Migrations/`, the price and coupon validators under `RestApi/Products`, `RestApi/ProductVariants` and `RestApi/Coupons`, `Domain/Orders/Data/Order.cs`, `RestApi/Orders/DTOs/Responses/OrderResponse.cs`, `RestApi/Orders/Formatters/OrderResponseFormatter.cs`, `Data/Seeding/CatalogSeeder.cs`.
- Docs: `docs/api/orders.md`, `docs/api/products.md`, `docs/api/product-variants.md`, `docs/api/coupons.md` (money fields).

### API changes

- Money fields keep their names and types (JSON numbers).
- Price and coupon inputs with more decimals than the currency allows are refused with 400 (012-03).
- Recommended: `currencyCode` on order responses (012-03). Additive.

### Database changes

- Explicit precision and scale on all 14 money columns (012-03). 🔒
- Recommended: `Orders.CurrencyCode` (012-03). 🔒
- Data conversion only if the currency changes (012-04). 🔒

### Dependencies

- **Hard:** D1 (012-01) blocks everything else.
- **Soft:** none.
- **Decisions:** D1. P0-05's rates and 005-05's display follow it.

### Acceptance criteria

- [ ] The currency, decimals, rounding and display format are recorded and approved.
- [ ] Every amount in the UI uses the confirmed currency and format; no template names a currency itself.
- [ ] The backend rounds computed amounts by one rule and rejects inputs that break it.
- [ ] Existing data is consistent with the confirmed currency (converted, or verified to need no conversion).

### Test scenarios

**Success**
- A product priced in the confirmed currency shows the same formatted string on the card, the details page, the cart, checkout and the order page.

**Failure**
- Creating a price with too many decimals (for example 25000.5 if whole dinars) returns 400.

**Edge**
- A percentage coupon whose result falls exactly halfway between two allowed values rounds per D1.
- A historical order keeps its stored amounts and shows its own currency (if `CurrencyCode` is added).

**Security**
- None specific: currency display has no attack surface. Validation of input scale prevents odd values, not attacks.

### Definition of Done

- [ ] All four children done and reviewed.
- [ ] Frontend specs updated to the new format and green; backend tests for rounding and validation green in CI (once 011-06 exists).
- [ ] Migrations reviewed, `Down` tested, applied with approval; conversion verified with a before/after report. 🔒
- [ ] API docs describe the currency and the scale of money fields.

### Risks and notes

- The biggest risk is in 012-04, not the code. If prices are converted but open cart lines are not, customers check out at the old numbers (see 012-04).
- 🔶 ISO 4217 lists IQD with 3 decimal places (fils), while everyday prices in dinars are whole numbers. That gap is why the owner, not the code, must choose the rule.
- Arabic locale, right-to-left layout and Eastern Arabic digits are out of scope for P0 unless D1 asks for them.

---

## STORE-P0-012-01: Confirm the store currency and rounding

| Field | Value |
|---|---|
| Task ID | STORE-P0-012-01 |
| Title | Confirm the store currency and rounding |
| Priority | P0 · launch gate |
| Type | Documentation |
| Status | BLOCKED: D1 rounding, Q9, Q10 |
| Gate | Yes |
| Approval | ⚠ D1 |

### Problem description

Developers cannot pick the currency. It decides what customers see, what admins type, how coupons round and whether existing data must be converted. The user has asked for IQD to be confirmed before implementation.

### Current implementation

- ✅ The UI shows USD (`currency: 'USD'` in 21 places; see 012-02).
- ✅ The backend is currency-less, with 2-decimal coupon rounding ([Coupon.cs:26](../../../StoreBackend/Domain/Coupons/Data/Coupon.cs#L26)).
- ✅ Seed prices are 24–84 ([CatalogSeeder.cs:28-56](../../../StoreBackend/Data/Seeding/CatalogSeeder.cs#L28-L56)).
- ✅ The address form defaults to Iraq ([address-form.ts:19](../../../Store-frontend/src/app/modules/checkout/components/address-form/address-form.ts#L19)).
- ✅ Payment methods include ZainCash and FastPay ([payment-method.ts](../../../Store-frontend/src/app/core/models/enums/payment-method.ts)).

### Required changes

The owner answers:

| # | Question | Options | Recommendation |
|---|---|---|---|
| 1 | Currency | A. IQD. B. USD (current labels). C. Both (prices in one, a reference in the other). | ⚠ Owner decides. If the market is Iraq and cash on delivery, A is the natural fit. C is not recommended for P0. |
| 2 | Decimal places shown and stored | IQD: 0 (whole dinars) or 🔶 3 (ISO 4217). USD: 2. | Whole dinars if IQD; 2 if USD. |
| 3 | Rounding step for computed amounts (percentage coupons, any future fee formula) | 1 unit; or a larger step for IQD such as 250 or 1,000 (🔶 the owner confirms whether a step like this is customary for their prices); 0.01 for USD. | The smallest step that matches how prices are written. |
| 4 | Rounding direction | Half away from zero (current), half to even, always down (in the customer's favour). | Half away from zero, or always down for discounts. |
| 5 | Display format | Code ("IQD 25,000"), symbol, Arabic abbreviation ("25,000 د.ع"), position before or after. | One format everywhere; pinned by a test. |
| 6 | Existing prices | Re-enter (owner supplies a price list), convert at a rate (owner supplies the rate and the rounding), or none needed. | A price list: converted prices rarely look like real prices. |
| 7 | Record the currency on each order? | Yes / no. | Yes: cheap, and it keeps history readable if the currency ever changes. |
| 8 | Shipping fees (D2) use the same rule? | Yes / no. | Yes. |

### Detailed implementation steps

1. Send the owner this table, the evidence above, and three worked examples:
   - a 10% coupon on a subtotal that does not divide evenly;
   - a product price as it would be displayed;
   - a basket total.
2. Record the answers in the "Decision record" below.
3. Mark D1 decided in [README.md](README.md). Move 012-02 to 012-04 to "Not started".
4. Pass questions 2–4 to P0-05 (rates) and 012-03 (rounding helper).

### Affected files or modules

- This file (decision record); [README.md](README.md) (D1 row).
- No code.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** none.
- **Decisions:** this task is D1.

### Acceptance criteria

- [ ] Questions 1–8 have owner-approved answers.
- [ ] The worked examples have approved expected results, with exact formatted strings.

### Test scenarios

This task has no code. Its examples become tests:

**Success**
- Formatted price, basket total and coupon result strings, used in 012-02 and 012-03.

**Failure**
- An input with too many decimals, used in 012-03's validator tests.

**Edge**
- A coupon result exactly halfway between two allowed values.

**Security**
- None: a decision record has no attack surface.

### Definition of Done

- [ ] Decision record filled in and approved by the owner, with a date.
- [ ] README D1 marked decided and linked here.

### Risks and notes

- Choosing USD now and IQD later costs a second conversion with live orders. Settle it before launch.

**Decision record** (to fill in): currency, decimals, rounding step and direction, display format with an example string, existing-price approach, order currency (yes/no), shipping follows (yes/no), approver and date.

---

## STORE-P0-012-02: Centralize the currency display in the frontend

| Field | Value |
|---|---|
| Task ID | STORE-P0-012-02 |
| Title | Centralize the currency display in the frontend |
| Priority | P0 · launch gate |
| Type | Frontend |
| Status | BLOCKED: after 012-01 |
| Gate | Yes |
| Approval | — |

### Problem description

The currency is typed into each template. Changing it means editing 21 pipe calls and one component default, and missing one shows a wrong label. Digits and display style are not set anywhere, so they fall back to Angular's defaults for `en-US`.

### Current implementation

✅ Every line containing `currency` (outside spec files):

| File | Lines | How |
|---|---|---|
| [cart.html](../../../Store-frontend/src/app/modules/cart/pages/cart/cart.html) | 50, 93, 117 | `currency: 'USD'` |
| [checkout.html](../../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.html) | 117, 119, 141, 147, 155 | `currency: 'USD'` |
| [my-orders.html](../../../Store-frontend/src/app/modules/orders/pages/my-orders/my-orders.html) | 68 | `currency: 'USD'` |
| [order-details.html](../../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.html) | 63, 66, 70, 104, 114, 121, 129 | `currency: 'USD'` |
| [product-variants.html](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.html) | 167 | `currency: 'USD'` |
| [product-details.html](../../../Store-frontend/src/app/modules/products/pages/product-details/product-details.html) | 56, 87, 131, 132 | `currency: 'USD'` |
| [product-card.ts](../../../Store-frontend/src/app/shared/components/product-card/product-card.ts) | 45, 253 | `currency: currencyCode()` with `currencyCode = input('USD')`; no caller binds `[currencyCode]` |

That makes 21 explicit `'USD'` arguments plus one default. The matching `.ts` files import `CurrencyPipe`.

- ✅ No `DEFAULT_CURRENCY_CODE`, `LOCALE_ID` or locale registration exists ([app.config.ts:14-33](../../../Store-frontend/src/app/app.config.ts#L14-L33)).
- ✅ Specs assert dollar strings: [checkout.spec.ts:112](../../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L112) (`'$850.00'`), [my-orders.spec.ts:95](../../../Store-frontend/src/app/modules/orders/pages/my-orders/my-orders.spec.ts#L95) (`'$840.00'`), and [order-details.spec.ts:74](../../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.spec.ts#L74) plus [order-details.spec.ts:86-89](../../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.spec.ts#L86-L89) (5 lines).
- ✅ Admin price inputs step by 0.01 ([product-variant-form.html:64](../../../Store-frontend/src/app/modules/product-variants/components/product-variant-form/product-variant-form.html#L64), [product-form.html:39](../../../Store-frontend/src/app/modules/products/components/product-form/product-form.html#L39)).

### Required changes

- One setting for the currency code and its format.
- One way to print money that every template uses.
- Specs that pin the exact output once, plus updated page specs.
- Admin price inputs step by the confirmed unit.

Two ways to centralise:

| | A. A small project pipe, for example `money` (recommended) | B. `DEFAULT_CURRENCY_CODE` provider only |
|---|---|---|
| Templates | `{{ amount \| money }}` | `{{ amount \| currency }}` with no argument |
| Digits and display | Fixed inside the pipe | Each call still needs a `digitsInfo` argument for whole-dinar display |
| One place to change | Yes | Only the code; digits stay scattered |

### Detailed implementation steps

1. New (proposed) `Store-frontend/src/app/core/money/money.ts`: constants from D1 (`STORE_CURRENCY_CODE`, `STORE_CURRENCY_DIGITS`, display style). Also provide `DEFAULT_CURRENCY_CODE` with the same code in `app.config.ts`, so any stray `currency` pipe agrees.
2. New (proposed) `Store-frontend/src/app/shared/pipes/money.ts`: a standalone pipe that wraps Angular's `formatCurrency` (or `CurrencyPipe`) with the code, the display and `digitsInfo` from step 1 (for whole dinars, `'1.0-0'`).
3. Replace the 21 `currency: 'USD'` calls with `money`, and swap the `CurrencyPipe` imports in the 7 components for the new pipe.
4. In `product-card.ts`, remove the `currencyCode` input (no caller uses it) and use the pipe at line 45.
5. 🔶 Angular's built-in data decides how many digits a currency shows by default, and what symbol it gets under `en-US`. Do not rely on it. Write `money.spec.ts` asserting the exact strings approved in 012-01 (for example 25000 → the approved text), including negative values (the discount line shows `−` before the amount).
6. Update the page specs (`checkout.spec.ts`, `my-orders.spec.ts`, `order-details.spec.ts`) to the new strings, ideally built from the same pipe so they do not hard-code the format twice.
7. Set the admin price inputs' `step` to the confirmed unit (for whole dinars, `step="1"`, or the rounding step).
8. If 012-03 adds `currencyCode` to orders, the order pages (my-orders, order-details) pass the order's own code to the pipe, so historical orders keep their label.

### Affected files or modules

- `Store-frontend/src/app/app.config.ts`
- The 7 files in the table, and their components' imports (`cart.ts`, `checkout.ts`, `my-orders.ts`, `order-details.ts`, `product-variants.ts`, `product-details.ts`, `product-card.ts`)
- `checkout.spec.ts`, `my-orders.spec.ts`, `order-details.spec.ts`
- `Store-frontend/src/app/modules/product-variants/components/product-variant-form/product-variant-form.html`, `Store-frontend/src/app/modules/products/components/product-form/product-form.html`
- New (proposed): `Store-frontend/src/app/core/money/money.ts`, `Store-frontend/src/app/shared/pipes/money.ts`, `money.spec.ts`

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** 012-01.
- **Soft:** none. It does not wait for 012-03.
- **Decisions:** D1.

### Acceptance criteria

- [ ] No template or component outside the money module names a currency code (a search for `'USD'` in `src/app` finds nothing outside it).
- [ ] Every amount renders exactly as approved in 012-01.
- [ ] Admin price inputs accept only the confirmed unit.

### Test scenarios

**Success**
- `money` pipe: whole number, large number with grouping, zero.

**Failure**
- `null` or `undefined` input renders empty, not "NaN".

**Edge**
- Negative amounts (discount line), fractional input when the currency has 0 decimals (rounded per D1 for display only).

**Security**
- None: formatting has no attack surface.

### Definition of Done

- [ ] Code reviewed; all specs green; `ng build` passes.
- [ ] Every page with prices checked visually once.
- [ ] Tests green in CI (once 011-06 exists).

### Risks and notes

- If the currency becomes IQD and 012-04 has not run, the UI will show dollar-scale numbers (for example "IQD 67") as dinars. Release 012-02 together with 012-04.
- **From the 011-01 test audit (2026-12-26, [test-audit.md](../../testing/test-audit.md)):** specs assert hard-coded `$` strings (for example `checkout.spec.ts` and `my-orders.spec.ts`). Update them when the display changes to IQD.

---

## STORE-P0-012-03: Apply currency precision and rounding in the backend

| Field | Value |
|---|---|
| Task ID | STORE-P0-012-03 |
| Title | Apply currency precision and rounding in the backend |
| Priority | P0 · launch gate |
| Type | Backend, Database |
| Status | BLOCKED: after 012-01; Q2 migration |
| Gate | Yes |
| Approval | 🔒 migration on shared data |

### Problem description

The database accepts any number of decimals in any money column. The domain rounds in one place, to a fixed 2 decimals. Validators accept any scale. Without one rule, an admin can enter 25000.37 dinars, a coupon can produce half-dinars, and shipping (P0-05) would invent its own rounding.

### Current implementation

- ✅ 14 money columns are unbounded `numeric` (see the parent task for the list).
- ✅ `Coupon.MoneyDecimals = 2` and `Math.Round(…, MoneyDecimals, MidpointRounding.AwayFromZero)` are the only rounding ([Coupon.cs:26](../../../StoreBackend/Domain/Coupons/Data/Coupon.cs#L26), [Coupon.cs:138](../../../StoreBackend/Domain/Coupons/Data/Coupon.cs#L138)).
- ✅ Price validators check "> 0" only: [CreateProductRequestValidator.cs:35](../../../StoreBackend/RestApi/Products/Validators/CreateProductRequestValidator.cs#L35), [UpdateProductRequestValidator.cs:29](../../../StoreBackend/RestApi/Products/Validators/UpdateProductRequestValidator.cs#L29), [CreateProductVariantRequestValidator.cs:29](../../../StoreBackend/RestApi/ProductVariants/Validators/CreateProductVariantRequestValidator.cs#L29), [UpdateProductVariantRequestValidator.cs:24](../../../StoreBackend/RestApi/ProductVariants/Validators/UpdateProductVariantRequestValidator.cs#L24). Coupon amounts: [CreateCouponRequestValidator.cs:25-45](../../../StoreBackend/RestApi/Coupons/Validators/CreateCouponRequestValidator.cs#L25-L45), [UpdateCouponRequestValidator.cs:20-40](../../../StoreBackend/RestApi/Coupons/Validators/UpdateCouponRequestValidator.cs#L20-L40).
- ✅ `Order` has no currency field ([Order.cs:14-79](../../../StoreBackend/Domain/Orders/Data/Order.cs#L14-L79)).

### Required changes

- One money policy, with currency code, decimals, rounding step and direction from D1, used by every computed amount.
- Explicit precision and scale on every money column.
- Validators that refuse amounts the policy does not allow.
- Recommended: `CurrencyCode` stored on each order and returned in the response.

Column precision options:

| | A. `numeric(18,2)` everywhere (recommended) | B. `numeric(18,0)` for IQD | C. `numeric(18,3)` (ISO scale for IQD) |
|---|---|---|---|
| Fits | USD; and IQD stored as whole numbers with `.00` | IQD whole dinars only | IQD per ISO |
| A later currency change | No column change needed | Another migration, possible rounding | Another migration for USD |
| Effect on existing data | Rounds values with more than 2 decimals (check first) | Rounds away all decimals | Rounds values with more than 3 decimals |

With A, the domain policy (not the column) enforces whole dinars when D1 says so.

### Detailed implementation steps

1. New (proposed) `StoreBackend/Domain/Common/MoneyPolicy.cs`: `Code`, `Decimals`, `RoundingStep`, `MidpointRounding`, and `decimal Round(decimal amount)`. Domain receives it as a plain object, not as `IConfiguration` (the existing `AuthService` reads `IConfiguration` inside Domain; do not repeat that).
2. New (proposed) options class in RestApi, bound from a `Store:Currency` section in `appsettings.json` (code, decimals, step). Validate it at start-up (with 001-04's fail-fast checks) and register `MoneyPolicy` as a singleton.
3. Replace `Coupon.MoneyDecimals` with the policy. Either pass the policy into `CalculateDiscountFor`, or move the rounding into `CouponService`. Keep the clamp to subtotal and to `MaximumDiscountAmount` ([Coupon.cs:141-146](../../../StoreBackend/Domain/Coupons/Data/Coupon.cs#L141-L146)) after rounding.
4. Validators: add a scale rule (FluentValidation's `PrecisionScale`, or `Must(v => v == policy.Round(v))`) to the four price validators and the coupon amount rules (`DiscountValue` when the type is fixed amount, `MinimumOrderAmount`, `MaximumDiscountAmount`).
5. In `ApplicationDbContext`, set the chosen precision on all 14 columns, either with `HasPrecision(18, 2)` per property or with a convention for `decimal` in `ConfigureConventions`. Include the P0-05 shipping-rate column if it exists by then.
6. Before writing the migration, run read-only checks on a copy of real data, for example `SELECT count(*) FROM "Products" WHERE "Price" <> round("Price", 2)`, for each column. Any non-zero count goes to the owner before the migration rounds those values. 🔒
7. Recommended: add `Order.CurrencyCode` (`varchar(3)`, required), set from the policy at checkout, and add `CurrencyCode` to `OrderResponse` and the formatter. For existing rows the migration needs a value: use the code the old data was actually priced in. That is the same question as 012-04, so agree it there before applying.
8. Migration, for example `SetMoneyPrecisionAndOrderCurrency`: `AlterColumn` on each money column plus the new column. `Down` restores unbounded `numeric` and drops the column. 🔒
9. Update the money-field descriptions in `docs/api/orders.md`, `products.md`, `product-variants.md` and `coupons.md`.

### Affected files or modules

- `StoreBackend/Domain/Coupons/Data/Coupon.cs`, `StoreBackend/Domain/Coupons/Services/CouponService.cs`
- `StoreBackend/Domain/Orders/Data/Order.cs`, `StoreBackend/Domain/Orders/Services/OrderService.cs` (sets `CurrencyCode`)
- `StoreBackend/Data/ApplicationDbContext.cs`, `StoreBackend/Data/Migrations/`
- `StoreBackend/RestApi/Products/Validators/CreateProductRequestValidator.cs`, `UpdateProductRequestValidator.cs`
- `StoreBackend/RestApi/ProductVariants/Validators/CreateProductVariantRequestValidator.cs`, `UpdateProductVariantRequestValidator.cs`
- `StoreBackend/RestApi/Coupons/Validators/CreateCouponRequestValidator.cs`, `UpdateCouponRequestValidator.cs`
- `StoreBackend/RestApi/Orders/DTOs/Responses/OrderResponse.cs`, `StoreBackend/RestApi/Orders/Formatters/OrderResponseFormatter.cs`
- `StoreBackend/RestApi/appsettings.json` (non-secret `Store:Currency` section)
- `docs/api/*.md` (money fields)
- New (proposed): `StoreBackend/Domain/Common/MoneyPolicy.cs`, a RestApi options class and its registration

### API changes

- Price and coupon create/update: 400 when an amount has more decimals than the policy allows.
- Order responses: `currencyCode` (string), if step 7 is accepted. Additive.

### Database changes

- `ALTER COLUMN … TYPE numeric(18,2)` (or the chosen scale) on 14 columns. This rewrites those tables and rounds any value with more decimals. 🔒
- New `Orders.CurrencyCode varchar(3) NOT NULL` with a backfill value agreed in 012-04. 🔒

### Dependencies

- **Hard:** 012-01.
- **Soft:** none. It does not wait for 012-02.
- **Decisions:** D1.

### Acceptance criteria

- [ ] Every money column has explicit precision and scale in the model snapshot.
- [ ] Percentage coupons round per D1, verified by the 012-01 examples.
- [ ] Inputs that break the policy are refused with 400 and a clear message.
- [ ] New orders store and return the currency code (if accepted).
- [ ] The migration rounds nothing unexpected: the pre-checks were reviewed.

### Test scenarios

**Success**
- `MoneyPolicy.Round` for whole dinars and for 2-decimal USD; coupon 10% on an uneven subtotal equals the approved example.

**Failure**
- `POST` product with price 25000.5 under a whole-dinar policy: 400.
- Missing or invalid `Store:Currency` configuration: the app refuses to start.

**Edge**
- A midpoint value rounds per the chosen direction.
- A percentage discount larger than `MaximumDiscountAmount` is clamped after rounding.

**Security**
- None specific: the policy constrains data shape. Configuration values are not secrets.

### Definition of Done

- [ ] Code reviewed; unit tests for the policy and the coupon; validator tests; a migration test on the 011-02 harness.
- [ ] Pre-checks run and reviewed; migration applied with approval; `Down` tested. 🔒
- [ ] API docs updated.
- [ ] Tests green in CI (once 011-06 exists).

### Risks and notes

- `AlterColumn` on large tables locks them while rewriting. Today the tables are small; run it in a quiet window anyway.
- Putting the currency in configuration and in the frontend constant (012-02) means two places to change. That is acceptable for a single-currency store. A config endpoint is a later option.

---

## STORE-P0-012-04: Convert existing prices and seed data

| Field | Value |
|---|---|
| Task ID | STORE-P0-012-04 |
| Title | Convert existing prices and seed data |
| Priority | P0 · launch gate |
| Type | Database |
| Status | BLOCKED: after 012-01, 012-03 |
| Gate | Yes |
| Approval | 🔒 data change |

### Problem description

Existing data was entered with no currency in mind. The seed catalogue is on a dollar scale (24–84). If D1 picks IQD, every stored price, every fixed-amount coupon and every open cart line holds numbers that would be read as dinars, so 67 dollars becomes 67 dinars. If D1 picks USD, the task is to confirm that the data really is in dollars.

### Current implementation

- ✅ Seed products are priced 24m–84m ([CatalogSeeder.cs:28-56](../../../StoreBackend/Data/Seeding/CatalogSeeder.cs#L28-L56)). The seeder inserts only products whose `Id` is missing, so it does not overwrite converted rows ([CatalogSeeder.cs:85-93](../../../StoreBackend/Data/Seeding/CatalogSeeder.cs#L85-L93)). A fresh database still gets the old values. It runs on every start ([Program.cs:44-45](../../../StoreBackend/RestApi/Program.cs#L44-L45); see 010-02).
- ✅ Cart lines store their own `UnitPrice`, refreshed only when the line is added or changed ([CartService.cs:68-89](../../../StoreBackend/Domain/Carts/Services/CartService.cs#L68-L89), [CartService.cs:109](../../../StoreBackend/Domain/Carts/Services/CartService.cs#L109)). Checkout charges the cart line's price, not the catalogue's ([OrderService.cs:131-142](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L131-L142)).
- ✅ Coupons hold money in `DiscountValue` (fixed-amount type), `MaximumDiscountAmount` and `MinimumOrderAmount` (model snapshot lines 189–201).
- ✅ Orders, order items and payments store what was billed. They are history, not prices.
- 🔶 Whether real customer orders already exist, and in which currency they were actually paid, is unknown: no database access was used for this plan.

### Required changes

If D1 is USD:
- Verify with read-only queries that existing prices look like dollar amounts. Record the result. Nothing else.

If D1 is IQD:
- Convert, or replace from the owner's price list, `Products.Price`, `ProductVariants.Price`, the coupon money fields (fixed-amount `DiscountValue`, `MaximumDiscountAmount`, `MinimumOrderAmount`) and **`CartItems.UnitPrice` for every open cart**. Alternatively, empty open carts after telling customers. Percentage coupons keep their `DiscountValue`.
- Leave `Orders`, `OrderItems` and `Payments` unchanged. If 012-03 adds `Orders.CurrencyCode`, backfill existing rows with the currency they were really in (likely `USD` if they were placed under the dollar labels; the owner confirms).
- Update the seed constants in `CatalogSeeder` to the new prices, or stop seeding the catalogue outside development (010-02).

### Detailed implementation steps

1. Take a backup and confirm that it restores (010-08). 🔒
2. Run a read-only report: count and min/max of every price column; coupons by type; open carts and their lines; orders by status and date.
3. Owner input: a price list (preferred) or a rate plus the rounding from D1. Owner decides on open carts: reprice or empty.
4. Write the conversion as one reviewed script or EF migration that runs in a single transaction:
   - update product and variant prices;
   - update coupon money fields;
   - reprice open cart lines from the new variant price (same rule as `ResolveUnitPrice`), or soft-delete them;
   - backfill `Orders.CurrencyCode` if that column exists.
5. Re-run the report and compare it with the expected values. The owner signs off.
6. Update `CatalogSeeder` price constants, or remove the catalogue seeding from production per 010-02.
7. Release together with 012-02, so labels and numbers change at the same moment.

### Affected files or modules

- `StoreBackend/Data/Seeding/CatalogSeeder.cs`
- `StoreBackend/Data/Migrations/` (if the conversion is a migration)
- New (proposed): a reviewed SQL script or migration for the conversion, and the before/after report kept with the task

### API changes

None.

### Database changes

- Data updates on `Products`, `ProductVariants`, `Coupons`, `CartItems` (and `Orders.CurrencyCode` backfill). No schema change. 🔒 Every step needs the owner's approval and a verified backup.

### Dependencies

- **Hard:** 012-01 (what to convert to), 012-03 (columns and policy in place, so the new values fit).
- **Soft:** 010-08 (a tested backup), 010-02 (seeding policy).
- **Decisions:** D1, and the owner's price list or rate.

### Acceptance criteria

- [ ] Every product and variant price matches the owner's list (or rate rule) and the money policy.
- [ ] No open cart line holds an old-scale price.
- [ ] Fixed-amount coupons and thresholds are in the new currency.
- [ ] Historical orders are unchanged; their currency code (if added) is correct.
- [ ] A fresh development database seeds prices in the new currency, or production no longer seeds.

### Test scenarios

**Success**
- On a copy of production data: run the conversion, check the report matches the expected values, check out a cart, and confirm the order bills the new prices.

**Failure**
- The script stops halfway (simulated error): the transaction rolls back and nothing changes.

**Edge**
- A variant with no price (falls back to the product price) is handled.
- A soft-deleted product or coupon: decide whether to convert it too (recommended: yes, so restoring it later is safe).
- A cart line added between the report and the conversion is covered, because the conversion reprices every open line.

**Security**
- The script runs with an account that can write only the listed tables; it is not exposed as an API.

### Definition of Done

- [ ] Script or migration reviewed; tested on a copy of real data; before/after report signed off by the owner.
- [ ] Applied to production with approval, after a verified backup. 🔒
- [ ] Seeder updated, or seeding disabled in production.

### Risks and notes

- The open-cart trap is the main risk: checkout trusts the cart line's price ([OrderService.cs:131-142](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L131-L142)), so a forgotten cart checks out at dollar-scale numbers in dinars.
- A rate-converted price (for example 67 × rate) rarely matches how a shop prices things. The owner's price list avoids odd numbers.

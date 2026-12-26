# Test audit (STORE-P0-011-01)

## Method

- One row per test case. A `[Theory]` counts once per `InlineData` or `TheoryData` row; `it.each` counts once per row.
- "Claims" comes from the test name. "Actually asserts" comes from reading the test body.
- Verdicts: **verifies**, **weak** (asserts too little, or runs against its own copy of the system), **misleading** (passes while the claimed behaviour is broken, or asserts a defect). Verdicts record the test as found; rows marked "done here" were fixed by this audit.
- Mutation check: for each test that guards a P0 behaviour (auth, session and guards; error handling and secret leakage; cart and checkout pricing; orders; admin access and admin orders; inventory; money display; shipping) the production code it protects was broken in a scratch copy outside the repository, and the test had to fail. "yes" means it failed for at least one targeted mutation; it does not mean every possible break is caught. "n/a" means not P0-related. No mutation reached the repository.
- Mutations were run in scratch copies instead of the "throwaway branch" that 011-01 describes, deliberately: the task rules forbid git state changes and other tasks' uncommitted work is in the same working tree. Nothing mutated reached the repository.
- A passing suite was not counted as evidence.

## Snapshot

`main` at `31e0ada` plus the uncommitted batch-1 changes (the 010-07 test in `product-variants.spec.ts` and the 011-03 tests in `Domain.Test`, `Sheard.Test` and `Data.Test`), plus the spec fixes made by this audit, plus the work of 011-05 (rows marked "Done in 011-05" and the "Added by 011-05" table). Line links refer to the working tree after those fixes.

The new tests under `StoreBackend/RestApi.Test/Auth/` and `StoreBackend/Domain.Test/Auth/` are not listed; they are reviewed under 007-08.

Counts: 64 backend cases and 307 frontend cases (248 audited by 011-01, 59 added by 011-05).

## Totals by verdict

| Project | Cases | Verifies | Weak | Misleading |
|---|---|---|---|---|
| RestApi.Test | 57 | 48 | 9 | 0 |
| Domain.Test | 2 | 2 | 0 | 0 |
| Data.Test | 4 | 4 | 0 | 0 |
| Sheard.Test | 1 | 1 | 0 | 0 |
| Store-frontend | 307 | 287 | 11 | 9 |
| **Total** | **371** | **342** | **20** | **9** |

Verdicts are as found. 011-05 has since strengthened the 10 weak frontend rows it owned; the remaining weak frontend row belongs to 010-04.

## Acceptance status

- Criterion 2 ("any did-not-fail result is fixed") is met for the frontend. Three backend "no" results remain open (removing `app.UseExceptionHandler()`, a constant trace id, removing the hung-up-caller branch). They are handed to 011-04 (with 011-02 for the `Program`-level one) because backend edits were out of scope.
- Criterion 4 (real credential values gone from the two test files) is open and handed to 001-03.

## Results that need attention

Mutation results that were "no" when first run:

| Test | Broken code that went unnoticed | Outcome |
|---|---|---|
| checkout.spec.ts, server field error | Error shown beside every field | Fixed here |
| cart.spec.ts, API total | Total re-added from line subtotals | Fixed here |
| order-details.spec.ts, billed amounts | Total recomputed in the browser | Fixed here |
| product-details.spec.ts, chosen variant | First variant always added | Fixed here |
| categories.spec.ts (page), retry | "Try again" does nothing | Fixed here |
| products.spec.ts, retry | "Try again" does nothing | Fixed here |
| ExceptionHandlingPipelineTests (6 cases) | `app.UseExceptionHandler()` removed from `Program.cs` | 011-04 with 011-02 |
| GlobalExceptionHandlerTests, trace id | Header set to a constant unrelated to the log | 011-04 |
| GlobalExceptionHandlerTests, hung-up caller | Hung-up branch removed | 011-04 |

## Coverage gaps (not counted above)

| Gap | Evidence | Owner |
|---|---|---|
| No spec checks that a signed-out visitor does not see the header "Orders" link. | Removing the signed-in check from `navItems` in [header.ts](../../Store-frontend/src/app/core/layout/header/header.ts) left all 248 tests passing. **Closed by 011-05** (`header.spec.ts`). | 011-05 |
| No specs for `auth-store.ts`, `session.ts` or the two guards of their own (guards are only reached through the admin-orders access spec). Concurrent 401s sharing one refresh is untested. **Closed by 011-05** (guard, auth-store and session specs); cross-tab behaviour remains. | Reading the specs. | 007-09 |
| Many exception types in `DomainExceptionStatusMap` have no status test (for example coupon not active, coupon usage limit, payment and shipment status transitions, order not payable). | Reading the tests. | 011-04 |
| No backend test calls `AuthService` (outside the 007-08 tests), `OrderService`, a controller or a real database. Cart line updates are untested. | Reading the tests. | 011-04, 011-02 |
| The inventory and users pages have no retry test. **Closed by 011-05.** | Reading the specs. | 011-05 |

## Follow-ups by owner

| Owner | Follow-up |
|---|---|
| 001-03 | Replace the real Cloudinary API key and the real database password used as literals in `GlobalExceptionHandlerTests.cs` and `ExceptionHandlingPipelineTests.cs` with fake values. Rotation is 001-02. Until then the 011-01 criterion "real credential values are gone" is **not met**. |
| 005-04, 005-05 | Rewrite the checkout body assertion that expects `shippingAmount: 0`. |
| 007-01, 007-04 | Test sign-in failure and logout through `AuthService`. |
| 007-02 | Use a username without "@" in the refresh test and match the new request contract. |
| 007-09 | Cross-tab session specs, extending `auth-store.spec.ts` and `session.spec.ts`. |
| 009-05 | Add Returned to the admin-orders status list assertion. |
| 010-04 | Make the oversized-file spec submit and assert that nothing is uploaded. |
| 011-02 | Prove the unique indexes and database conflicts against PostgreSQL. |
| 011-04 | Load the real `Program` in the pipeline tests; assert the trace id value and the hung-up status; cover the untested exception types and services. |
| 011-05 | Done: header, guard, auth-store and session specs, retry specs, and every weak row it owned. |
| 012-02 | Update the hard-coded "$" assertions when the currency changes to IQD. |

## Backend

### RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs (24)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [DatabaseConflictHandlingTests.cs:96](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L96) | Answers_a_bare_database_conflict_with_409 (line 104): 23505 unique violation | Status 409 and the store-state sentence. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:97](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L97) | Answers_a_bare_database_conflict_with_409 (line 104): 23514 check violation | Status 409 and the store-state sentence. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:98](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L98) | Answers_a_bare_database_conflict_with_409 (line 104): 40001 serialization failure | Status 409 and the store-busy sentence. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:99](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L99) | Answers_a_bare_database_conflict_with_409 (line 104): 40P01 deadlock | Status 409 and the store-busy sentence. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:96](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L96) | Answers_a_database_conflict_raised_while_saving_with_409 (line 109): 23505 unique violation | Status 409 and the store-state sentence for a wrapped save failure. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:97](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L97) | Answers_a_database_conflict_raised_while_saving_with_409 (line 109): 23514 check violation | Status 409 and the store-state sentence for a wrapped save failure. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:98](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L98) | Answers_a_database_conflict_raised_while_saving_with_409 (line 109): 40001 serialization failure | Status 409 and the store-busy sentence for a wrapped save failure. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:99](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L99) | Answers_a_database_conflict_raised_while_saving_with_409 (line 109): 40P01 deadlock | Status 409 and the store-busy sentence for a wrapped save failure. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:96](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L96) | Answers_a_conflict_as_the_execution_strategy_delivers_it_with_409 (line 119): 23505 unique violation | Status 409 and the store-state sentence after EF's execution strategy wraps it (no real database). | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:97](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L97) | Answers_a_conflict_as_the_execution_strategy_delivers_it_with_409 (line 119): 23514 check violation | Status 409 and the store-state sentence after EF's execution strategy wraps it (no real database). | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:98](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L98) | Answers_a_conflict_as_the_execution_strategy_delivers_it_with_409 (line 119): 40001 serialization failure | Status 409 and the store-busy sentence after EF's execution strategy wraps it (no real database). | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:99](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L99) | Answers_a_conflict_as_the_execution_strategy_delivers_it_with_409 (line 119): 40P01 deadlock | Status 409 and the store-busy sentence after EF's execution strategy wraps it (no real database). | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:96](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L96) | Warns_with_the_state_constraint_and_table_of_a_conflict (line 181): 23505 unique violation | One warning log entry naming the state, constraint and table. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:97](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L97) | Warns_with_the_state_constraint_and_table_of_a_conflict (line 181): 23514 check violation | One warning log entry naming the state, constraint and table. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:98](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L98) | Warns_with_the_state_constraint_and_table_of_a_conflict (line 181): 40001 serialization failure | One warning log entry naming the state, constraint and table. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:99](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L99) | Warns_with_the_state_constraint_and_table_of_a_conflict (line 181): 40P01 deadlock | One warning log entry naming the state, constraint and table. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:140](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L140) | Answers a record changed by someone else with 409 | Status 409 and the stale-record sentence. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:144](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L144) | Prefers the stale record sentence over the inner database error | The stale-record sentence wins. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:150](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L150) | Answers any other database error with 500: 08006 | Status 500 and the generic sentence. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:151](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L151) | Answers any other database error with 500: 23503 | Status 500 and the generic sentence. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:152](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L152) | Answers any other database error with 500: 42P01 | Status 500 and the generic sentence. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:168](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L168) | Answers a failed save with no cause with 500 | Status 500. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:171](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L171) | Answers an invalid operation with no database cause with 500 | Status 500. | verifies | keep | - | yes |
| [DatabaseConflictHandlingTests.cs:176](../../StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs#L176) | Does not look inside an aggregate exception | Status 500. | verifies | keep | - | yes |

### RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs (6)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [ExceptionHandlingPipelineTests.cs:74](../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs#L74) | Answers a broken rule with its status and its sentence: /already-exists | Status and message from a stub endpoint in an app the test builds itself; Program.cs is never loaded. | weak | strengthen | 011-04, 011-02 | no for Program.cs wiring; yes for the handler |
| [ExceptionHandlingPipelineTests.cs:75](../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs#L75) | Answers a broken rule with its status and its sentence: /not-found | Status and message from a stub endpoint in an app the test builds itself; Program.cs is never loaded. | weak | strengthen | 011-04, 011-02 | no for Program.cs wiring; yes for the handler |
| [ExceptionHandlingPipelineTests.cs:76](../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs#L76) | Answers a broken rule with its status and its sentence: /bad-request | Status and message from a stub endpoint in an app the test builds itself; Program.cs is never loaded. | weak | strengthen | 011-04, 011-02 | no for Program.cs wiring; yes for the handler |
| [ExceptionHandlingPipelineTests.cs:77](../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs#L77) | Answers a broken rule with its status and its sentence: /unauthorized | Status and message from a stub endpoint in an app the test builds itself; Program.cs is never loaded. | weak | strengthen | 011-04, 011-02 | no for Program.cs wiring; yes for the handler |
| [ExceptionHandlingPipelineTests.cs:93](../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs#L93) | Answers an unexpected failure with 500 and nothing from inside the server | Status 500, generic sentence, no internal text (includes a literal equal to the real database password). Own app, not Program.cs. | weak | strengthen | 011-04, 011-02; 001-03 (credential) | no for Program.cs wiring; yes for the handler |
| [ExceptionHandlingPipelineTests.cs:114](../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs#L114) | Never answers with the developer exception page | No developer page from the test's own pipeline; moving UseExceptionHandler in Program.cs would not be noticed. | weak | strengthen | 011-04, 011-02 | no for Program.cs wiring; yes for the handler |

### RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs (27)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [GlobalExceptionHandlerTests.cs:57](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L57) | Answers a name already taken with 409 and the rule's own sentence | Status 409 and the exception message. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:67](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L67) | Answers something missing with 404 and the rule's own sentence | Status 404 and the exception message. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:77](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L77) | Answers a clash with the current state of the shop with 409: CouponCodeAlreadyExists | Status 409. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:78](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L78) | Answers a clash with the current state of the shop with 409: InsufficientStock | Status 409. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:79](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L79) | Answers a clash with the current state of the shop with 409: OrderAlreadyPaid | Status 409. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:80](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L80) | Answers a clash with the current state of the shop with 409: InvalidOrderStatusTransition | Status 409. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:81](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L81) | Answers a clash with the current state of the shop with 409: ShipmentAlreadyExists | Status 409. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:93](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L93) | Answers a request that could not be right with 400: InvalidReviewRating | Status 400. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:94](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L94) | Answers a request that could not be right with 400: EmptyCartCheckout | Status 400. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:95](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L95) | Answers a request that could not be right with 400: InvalidCartQuantity | Status 400. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:96](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L96) | Answers a request that could not be right with 400: InvalidOrderAmount | Status 400. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:108](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L108) | Answers a validation failure with 400 and the field it belongs to | Status 400 and the field errors. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:129](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L129) | Answers every failure to authenticate in the same words | Three 401 bodies built from exceptions the test creates itself are equal; AuthService is never called. | weak | strengthen | 007-01, 007-04, 011-04 | yes for the handler; no for sign-in logic (by inspection) |
| [GlobalExceptionHandlerTests.cs:146](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L146) | Never names the image store or repeats what it said | Body lacks the store details, including the real Cloudinary API key used as a literal. | verifies | strengthen | 001-03 (replace with a fake value) | yes |
| [GlobalExceptionHandlerTests.cs:159](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L159) | Answers an unexpected failure with 500 and a sentence of its own | Status 500 and the fixed sentence. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:169](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L169) | Never puts a stack trace in the response | Body lacks stack trace text. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:191](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L191) | Never names the exception type behind an unexpected failure | Body lacks the type name. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:202](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L202) | Never returns a database detail or a connection string | Body lacks the details, including a literal equal to the real database password. | verifies | strengthen | 001-03 (replace with a fake value) | yes |
| [GlobalExceptionHandlerTests.cs:215](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L215) | Never returns the authorization header or the token on the request | Body lacks the token and "access_token". | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:242](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L242) | Ties a withheld failure to its log line without saying so in the body | Only that the trace header is present on a 500 and absent on a 409; neither its value nor the log line is checked. | weak | strengthen | 011-04 | no (a constant header value passes) |
| [GlobalExceptionHandlerTests.cs:264](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L264) | Answers with a body of nothing but the message: InvalidOperationException | The body has only the message property. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:265](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L265) | Answers with a body of nothing but the message: UnauthorizedAccessException | The body has only the message property. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:266](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L266) | Answers with a body of nothing but the message: ImageStorageException | The body has only the message property. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:278](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L278) | Answers a validation failure with the message and the fields only | Exactly the message and fields properties. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:288](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L288) | Answers with the JSON the web client already reads | JSON content type. | verifies | keep | - | yes |
| [GlobalExceptionHandlerTests.cs:301](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L301) | Says nothing to a caller that has already hung up | Nothing is written; this also holds with the hung-up branch removed, because the write itself is cancelled. Status and error log are not checked. | weak | strengthen | 011-04 | no |
| [GlobalExceptionHandlerTests.cs:316](../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L316) | Steps aside once the response is already on its way | The handler returns false and leaves the response alone. | verifies | keep | - | yes |

### Domain.Test/Carts/CartServiceTests.cs (2)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [CartServiceTests.cs:65](../../StoreBackend/Domain.Test/Carts/CartServiceTests.cs#L65) | AddItem prices the line from the variant | The stored line has the variant price (new line only; updates are untested). | verifies | keep | 011-04 | yes |
| [CartServiceTests.cs:73](../../StoreBackend/Domain.Test/Carts/CartServiceTests.cs#L73) | AddItem falls back to the product price when the variant has none | The stored line has the product price. | verifies | keep | - | yes |

### Data.Test/ApplicationDbContextModelTests.cs (4)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [ApplicationDbContextModelTests.cs:24](../../StoreBackend/Data.Test/ApplicationDbContextModelTests.cs#L24) | Keeps a unique index: Inventory.ProductVariantId | The EF design-time model has the unique index with the expected filter. No database or migration is checked. | verifies | keep | 011-02 (database-level proof) | yes |
| [ApplicationDbContextModelTests.cs:25](../../StoreBackend/Data.Test/ApplicationDbContextModelTests.cs#L25) | Keeps a unique index: CartItem (CartId, ProductVariantId) | The EF design-time model has the unique index with the expected filter. No database or migration is checked. | verifies | keep | 011-02 (database-level proof) | yes |
| [ApplicationDbContextModelTests.cs:26](../../StoreBackend/Data.Test/ApplicationDbContextModelTests.cs#L26) | Keeps a unique index: Coupon.Code | The EF design-time model has the unique index with the expected filter. No database or migration is checked. | verifies | keep | 011-02 (database-level proof) | yes |
| [ApplicationDbContextModelTests.cs:27](../../StoreBackend/Data.Test/ApplicationDbContextModelTests.cs#L27) | Keeps a unique index: Order.OrderNumber | The EF design-time model has the unique index with the expected filter. No database or migration is checked. | verifies | keep | 011-02 (database-level proof) | yes |

### Sheard.Test/ListingOptionsTests.cs (1)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [ListingOptionsTests.cs:12](../../StoreBackend/Sheard.Test/ListingOptionsTests.cs#L12) | Defaults to ten rows newest first | PageSize 10 and descending direction. The ordering column is not checked. | verifies | keep | - | yes |

## Frontend

Paths are under `Store-frontend/src/app/`.

### app.spec.ts (2)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [app.spec.ts:14](../../Store-frontend/src/app/app.spec.ts#L14) | should create the app | The component instance is truthy. **Done in 011-05:** the shell renders the header, the router outlet and the toast host. | weak | strengthen (done in 011-05) | 011-05 | yes (after 011-05) |
| [app.spec.ts:24](../../Store-frontend/src/app/app.spec.ts#L24) | should render the brand in the header | The `.brand` text contains "STOR". | verifies | keep | - | n/a |

### core/interceptors/auth-interceptor.spec.ts (6)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [auth-interceptor.spec.ts:41](../../Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts#L41) | sends the catalogue request unauthenticated when signed out | The products request has no Authorization header. | verifies | keep | - | yes |
| [auth-interceptor.spec.ts:49](../../Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts#L49) | attaches the access token when signed in | The header is exactly `Bearer <stored token>`. | verifies | keep | - | yes |
| [auth-interceptor.spec.ts:59](../../Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts#L59) | never attaches a token to the auth endpoints | A login POST carries no Authorization header. Only the login URL is tried. | verifies | keep | - | yes |
| [auth-interceptor.spec.ts:69](../../Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts#L69) | refreshes once on a 401 and replays the request | One refresh call with body `{email, refreshToken}`, the replay carries the new token, the caller gets the data. The fixture username contains "@", so real usernames are never exercised. | misleading | rewrite | 007-02 | yes |
| [auth-interceptor.spec.ts:90](../../Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts#L90) | falls back to an anonymous read when the refresh fails | After a failed refresh the replay is anonymous, its data arrives and the store is signed out. | verifies | keep | - | yes |
| [auth-interceptor.spec.ts:107](../../Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts#L107) | does not replay a write anonymously | The POST fails with 401 to the caller; no replay is left outstanding. | verifies | keep | - | yes |

### core/interceptors/error-interceptor.spec.ts (18)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [error-interceptor.spec.ts:48](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L48) | says nothing about a request that worked | No toast. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:55](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L55) | shows the message the API sent rather than a canned one | One error toast with the API's message. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:68](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L68) | shows the validation messages a 400 came back with | One error toast with the field message. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:79](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L79) | shows the validation messages a 422 came back with | One error toast with the array message. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:90](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L90) | falls back to a sentence of its own for a 404 with no body | One error toast with the client's own 404 sentence. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:96](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L96) | reads a forbidden response as an error the reader cannot fix | One error toast with the permission sentence. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:104](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L104) | reads an expired session as a warning, not a failure | One warning toast with the session-expired sentence. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:112](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L112) | reads a rate limit as a warning | Toast kinds are exactly one warning. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:118](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L118) | reports a dead connection in plain language | Error toast containing "Cannot reach the Store API". | verifies | keep | - | yes |
| [error-interceptor.spec.ts:125](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L125) | keeps a server error to one sentence and shows nothing technical | The toast is the problem title only; no "System." and no password text. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:145](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L145) | leaves the error on its way to the caller | The rethrown error is truthy; it is not checked to be the 500. **Done in 011-05:** the caller receives an HttpErrorResponse with status 500. | weak | strengthen (done in 011-05) | 011-05 | yes |
| [error-interceptor.spec.ts:154](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L154) | says nothing for a request that asked to be silent | No toast. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:164](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L164) | leaves field messages to the form that can show them beside the field | No toast. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:176](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L176) | still speaks up for a form failure that no field can explain | One error toast. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:186](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L186) | reports a burst of the same failure once | One toast with repeats = 3. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:245](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L245) | says nothing about a 401 the token refresh recovered from | No toast after 401, refresh and replay. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:257](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L257) | says nothing when a dead session still leaves the catalogue readable | No toast after the anonymous retry succeeds. | verifies | keep | - | yes |
| [error-interceptor.spec.ts:267](../../Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts#L267) | reports a write the dead session cost, once | Exactly one session-expired warning. | verifies | keep | - | yes |

### core/services/api/categories.spec.ts (6)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [categories.spec.ts:40](../../Store-frontend/src/app/core/services/api/categories.spec.ts#L40) | asks for the categories once however many times the lookup is taken | One request for two lookups, same object, data arrives. | verifies | keep | - | n/a |
| [categories.spec.ts:57](../../Store-frontend/src/app/core/services/api/categories.spec.ts#L57) | does not ask at all until something takes the lookup | No request. | verifies | keep | - | n/a |
| [categories.spec.ts:63](../../Store-frontend/src/app/core/services/api/categories.spec.ts#L63) | puts the held list back in step when a category is created | One refetch and the held value holds both categories. | verifies | keep | - | n/a |
| [categories.spec.ts:81](../../Store-frontend/src/app/core/services/api/categories.spec.ts#L81) | puts the held list back in step when a category is renamed | A refetch is made; the held value is not checked. **Done in 011-05:** the held list shows the new name. | weak | strengthen (done in 011-05) | 011-05 | yes (after 011-05) |
| [categories.spec.ts:99](../../Store-frontend/src/app/core/services/api/categories.spec.ts#L99) | puts the held list back in step when a category is removed | A refetch is made; the held value is not checked. **Done in 011-05:** the held list is empty. | weak | strengthen (done in 011-05) | 011-05 | yes (after 011-05) |
| [categories.spec.ts:118](../../Store-frontend/src/app/core/services/api/categories.spec.ts#L118) | does not refetch a lookup that was never taken | No lookup request. | verifies | keep | - | n/a |

### core/services/common/toast.spec.ts (13)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [toast.spec.ts:25](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L25) | files each helper under its own kind | Kinds and messages in order. | verifies | keep | - | n/a |
| [toast.spec.ts:41](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L41) | takes a title beside the message | The title is stored. | verifies | keep | - | n/a |
| [toast.spec.ts:47](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L47) | ignores a message with nothing in it | Returns 0 and stores nothing. | verifies | keep | - | n/a |
| [toast.spec.ts:52](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L52) | keeps an error up longer than a success | After 4.5 s only the error remains. | verifies | keep | - | n/a |
| [toast.spec.ts:63](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L63) | stays up until it is dismissed when given no duration | Still present after a long time. | verifies | keep | - | n/a |
| [toast.spec.ts:70](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L70) | plays the toast out before dropping it | Marked leaving, then removed after 300 ms. | verifies | keep | - | n/a |
| [toast.spec.ts:80](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L80) | counts a repeat up rather than stacking a second copy | Same id, one message, repeats = 2. | verifies | keep | - | n/a |
| [toast.spec.ts:89](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L89) | treats the same words under a different kind as a different notification | Two toasts of different kinds. | verifies | keep | - | n/a |
| [toast.spec.ts:96](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L96) | gives a repeat the full time again | Still present 6 s after the first, gone later. | verifies | keep | - | n/a |
| [toast.spec.ts:108](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L108) | holds the countdown while the reader is on the stack | Stays while paused, leaves after resume. | verifies | keep | - | n/a |
| [toast.spec.ts:120](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L120) | leaves a toast raised while paused up until the reader leaves | Stays while paused, leaves after resume. | verifies | keep | - | n/a |
| [toast.spec.ts:132](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L132) | sends the oldest out once the stack would cover the page | Only the newest four remain. | verifies | keep | - | n/a |
| [toast.spec.ts:141](../../Store-frontend/src/app/core/services/common/toast.spec.ts#L141) | drops everything on clear | Stack empty. | verifies | keep | - | n/a |

### core/utils/api-error.spec.ts (12)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [api-error.spec.ts:9](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L9) | reads the field map the validation middleware nests under errors | Exact field map. | verifies | keep | - | yes |
| [api-error.spec.ts:18](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L18) | reads a single message per field inside that map | A single string becomes a one-item list. | verifies | keep | - | yes |
| [api-error.spec.ts:24](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L24) | reads a top-level field whose messages come as an array | Exact field map. | verifies | keep | - | yes |
| [api-error.spec.ts:28](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L28) | finds no fields in a bare array of messages | Empty map. | verifies | keep | - | yes |
| [api-error.spec.ts:32](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L32) | never reads a loose string outside the field map as a message | Empty map for a problem document. | verifies | keep | - | yes |
| [api-error.spec.ts:43](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L43) | finds no fields in something that is not a failed request | Empty map for an Error and for null. | verifies | keep | - | yes |
| [api-error.spec.ts:50](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L50) | prefers what the API said about this request | Returns the API's message. | verifies | keep | - | yes |
| [api-error.spec.ts:56](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L56) | joins the validation messages into one sentence | Messages joined with a space. | verifies | keep | - | yes |
| [api-error.spec.ts:62](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L62) | shows the title of a problem document and nothing else from it | Returns the title only, exactly. | verifies | keep | - | yes |
| [api-error.spec.ts:78](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L78) | falls back to its own sentence per status when the body says nothing | The expected sentence for 401, 403, 404, 429 and 500. | verifies | keep | - | yes |
| [api-error.spec.ts:86](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L86) | names the unreachable API rather than showing a status of zero | Contains "Cannot reach the Store API". | verifies | keep | - | yes |
| [api-error.spec.ts:90](../../Store-frontend/src/app/core/utils/api-error.spec.ts#L90) | has nothing to say about a request that did not fail | Returns null. | verifies | keep | - | yes |

### core/utils/image-delivery.spec.ts (6)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [image-delivery.spec.ts:7](../../Store-frontend/src/app/core/utils/image-delivery.spec.ts#L7) | asks for the size and format the page needs | Exact transformed URL. | verifies | keep | - | n/a |
| [image-delivery.spec.ts:13](../../Store-frontend/src/app/core/utils/image-delivery.spec.ts#L13) | transforms a URL that carries no version | Exact transformed URL without a version. | verifies | keep | - | n/a |
| [image-delivery.spec.ts:19](../../Store-frontend/src/app/core/utils/image-delivery.spec.ts#L19) | leaves a URL that already carries transformations alone | URL unchanged. | verifies | keep | - | n/a |
| [image-delivery.spec.ts:25](../../Store-frontend/src/app/core/utils/image-delivery.spec.ts#L25) | returns a non-Cloudinary URL untouched | URL unchanged. | verifies | keep | - | n/a |
| [image-delivery.spec.ts:31](../../Store-frontend/src/app/core/utils/image-delivery.spec.ts#L31) | returns a local asset untouched | Path unchanged. | verifies | keep | - | n/a |
| [image-delivery.spec.ts:35](../../Store-frontend/src/app/core/utils/image-delivery.spec.ts#L35) | returns an empty source untouched, which is what the card draws a placeholder for | Empty string. | verifies | keep | - | n/a |

### modules/admin-orders/admin-orders-access.spec.ts (5)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [admin-orders-access.spec.ts:29](../../Store-frontend/src/app/modules/admin-orders/admin-orders-access.spec.ts#L29) | lets an admin open /admin/orders | The router URL is /admin/orders. | verifies | keep | - | yes |
| [admin-orders-access.spec.ts:38](../../Store-frontend/src/app/modules/admin-orders/admin-orders-access.spec.ts#L38) | sends a signed-in shopper to sign in instead | The router URL is the login page with returnUrl. | verifies | keep | - | yes |
| [admin-orders-access.spec.ts:47](../../Store-frontend/src/app/modules/admin-orders/admin-orders-access.spec.ts#L47) | shows the header link to an admin | The header link reads "Manage orders". | verifies | keep | - | yes |
| [admin-orders-access.spec.ts:53](../../Store-frontend/src/app/modules/admin-orders/admin-orders-access.spec.ts#L53) | hides the header link from role User | No admin link in the header. | verifies | keep | - | yes |
| [admin-orders-access.spec.ts:53](../../Store-frontend/src/app/modules/admin-orders/admin-orders-access.spec.ts#L53) | hides the header link from role null | No admin link in the header. | verifies | keep | - | yes |

### modules/admin-orders/pages/admin-orders/admin-orders.spec.ts (16)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [admin-orders.spec.ts:102](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L102) | asks for twenty orders, newest first, and nothing else | Query parameters equal the default set exactly. | verifies | keep | - | yes |
| [admin-orders.spec.ts:108](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L108) | renders a row per order with what staff need to read | Order numbers, date, recipient, phone, statuses, payment, items and totals per row. | verifies | keep | - | yes |
| [admin-orders.spec.ts:150](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L150) | links each row to its order | Each row links to /orders/{id}. | verifies | keep | - | yes |
| [admin-orders.spec.ts:158](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L158) | renders a dash for an order with no recorded address | Dashes for name and phone. | verifies | keep | - | yes |
| [admin-orders.spec.ts:165](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L165) | offers every order status and sends the chosen one | The option list and the Status parameter. The list has no Returned status yet; it changes when 009-05 adds one. | verifies | keep | 009-05 | yes |
| [admin-orders.spec.ts:184](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L184) | sends what is entered in #order-number | The exact parameter and value sent for that filter box (dates as UTC bounds). | verifies | keep | - | yes |
| [admin-orders.spec.ts:184](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L184) | sends what is entered in #order-min | The exact parameter and value sent for that filter box (dates as UTC bounds). | verifies | keep | - | yes |
| [admin-orders.spec.ts:184](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L184) | sends what is entered in #order-max | The exact parameter and value sent for that filter box (dates as UTC bounds). | verifies | keep | - | yes |
| [admin-orders.spec.ts:184](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L184) | sends what is entered in #order-from | The exact parameter and value sent for that filter box (dates as UTC bounds). | verifies | keep | - | yes |
| [admin-orders.spec.ts:184](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L184) | sends what is entered in #order-to | The exact parameter and value sent for that filter box (dates as UTC bounds). | verifies | keep | - | yes |
| [admin-orders.spec.ts:200](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L200) | sends one request for keystrokes less than 300 ms apart | Nothing before 300 ms, then one request with the last value. | verifies | keep | - | yes |
| [admin-orders.spec.ts:215](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L215) | does not count an amount it cannot send as a filter | No request, unfiltered empty state, clear button disabled. | verifies | keep | - | yes |
| [admin-orders.spec.ts:226](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L226) | asks for the chosen page, and goes back to page one when a filter changes | Page=2, then Page=1 after a filter change. | verifies | keep | - | yes |
| [admin-orders.spec.ts:239](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L239) | clears every filter and returns to the first page | Default parameters, empty boxes, clear button disabled. | verifies | keep | - | yes |
| [admin-orders.spec.ts:263](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L263) | shows the empty state, worded for whether filters are on | The two empty-state sentences and no table. | verifies | keep | - | yes |
| [admin-orders.spec.ts:273](../../Store-frontend/src/app/modules/admin-orders/pages/admin-orders/admin-orders.spec.ts#L273) | shows the error from a failed read and recovers on retry | API message in the notice, no toast, retry refetches and shows the row. | verifies | keep | - | yes |

### modules/cart/pages/cart/cart.spec.ts (10)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [cart.spec.ts:131](../../Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts#L131) | lists the lines the API returns, labelled from the line itself | Line names and first SKU. | verifies | keep | - | yes |
| [cart.spec.ts:151](../../Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts#L151) | reads the cart without a second request to the catalogue | No productvariants request; names come from the cart. | verifies | keep | - | yes |
| [cart.spec.ts:158](../../Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts#L158) | counts units rather than lines, and shows the total the API worked out | "5 items", "2 lines" and a total whose number is 120 (independent of currency format), which differs from the line sum of 126. Before this audit the fixture total equalled the sum and re-adding lines in the browser passed. | misleading | strengthen (done here) | - | yes (after fix; before: no) |
| [cart.spec.ts:173](../../Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts#L173) | sends the new quantity outright rather than a delta | PATCH body {quantity: 3} and the count updates. | verifies | keep | - | yes |
| [cart.spec.ts:187](../../Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts#L187) | asks to confirm instead of sending a quantity of zero, which the API refuses | No request; confirm dialog titled Remove. | verifies | keep | - | yes |
| [cart.spec.ts:198](../../Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts#L198) | removes a line once the removal is confirmed | DELETE sent, empty state shown. | verifies | keep | - | yes |
| [cart.spec.ts:213](../../Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts#L213) | leaves the line alone when the removal is cancelled | No request, line still listed. | verifies | keep | - | yes |
| [cart.spec.ts:225](../../Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts#L225) | empties every line with one request once that is confirmed | One DELETE on the items collection, empty state. | verifies | keep | - | yes |
| [cart.spec.ts:240](../../Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts#L240) | keeps a line whose variant is gone, price and all | Fallback name, missing-SKU marker, subtotal 96. | verifies | keep | - | yes |
| [cart.spec.ts:250](../../Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts#L250) | reports a failed read where the lines would be, with a way to retry | Notice title present; "Try again" refetches and lists the line. | verifies | keep | - | yes |

### modules/categories/pages/categories/categories.spec.ts (13)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [categories.spec.ts:87](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L87) | lists the page the API returns | Row names and count. | verifies | keep | - | n/a |
| [categories.spec.ts:94](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L94) | asks the API for the first page ordered newest first | Exact paging and ordering parameters. | verifies | keep | - | n/a |
| [categories.spec.ts:105](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L105) | sends the typed term as the filter the chosen pill names | Name or Description parameter per pill. | verifies | keep | - | n/a |
| [categories.spec.ts:125](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L125) | translates the sort choice into OrderBy and OrderByDirection | OrderBy=2, direction 0. | verifies | keep | - | n/a |
| [categories.spec.ts:137](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L137) | pages through the results | Page=2. | verifies | keep | - | n/a |
| [categories.spec.ts:146](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L146) | jumps straight to a page the pager names | Page=3. | verifies | keep | - | n/a |
| [categories.spec.ts:155](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L155) | creates a category from the form | POST body, form closes, row listed. | verifies | keep | - | n/a |
| [categories.spec.ts:180](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L180) | patches the category with what the edit form holds | PATCH URL and body (name and the unchanged description). Renamed: the old name claimed only changed fields were sent. | misleading | rewrite (done here) | - | n/a |
| [categories.spec.ts:206](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L206) | deletes only after the confirmation is accepted | No DELETE before confirming, then the right URL and empty state. | verifies | keep | - | n/a |
| [categories.spec.ts:228](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L228) | announces a delete that worked | One success toast. | verifies | keep | - | n/a |
| [categories.spec.ts:245](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L245) | reports a delete the API refused and leaves the row in place | Permission error toast, row still listed. | verifies | keep | - | yes |
| [categories.spec.ts:263](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L263) | leaves a failed listing to the page and does not also toast it | Notice shown, no toast. | verifies | keep | - | yes |
| [categories.spec.ts:271](../../Store-frontend/src/app/modules/categories/pages/categories/categories.spec.ts#L271) | surfaces a failed listing with a retry | Notice without table; clicking "Try again" refetches and shows the row. Before this audit the button was never clicked. | misleading | strengthen (done here) | - | yes (after fix; before: no) |

### modules/checkout/pages/checkout/checkout.spec.ts (7)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [checkout.spec.ts:105](../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L105) | lists the cart and what it comes to | Item names and total "$850.00" (hard-coded USD). | verifies | keep | 012-02 | yes |
| [checkout.spec.ts:115](../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L115) | sends nothing until the new address is complete | No checkout request, at least one field error. | verifies | keep | - | yes |
| [checkout.spec.ts:125](../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L125) | places the order with the typed address and opens it | Exact body including `shippingAmount: 0`, which asserts the client-supplied fee that 005-04 removes; then navigation and cart reload. | misleading | rewrite | 005-04, 005-05 | yes |
| [checkout.spec.ts:162](../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L162) | starts on the most recent address used and sends it as it was | No address form; the latest address is sent unchanged. | verifies | keep | - | yes |
| [checkout.spec.ts:183](../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L183) | offers each past address once, and a new one | Two choices for two identical past orders plus new; choosing "new" opens the form. | verifies | keep | - | yes |
| [checkout.spec.ts:201](../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L201) | shows what the API refused beside the field it refused | The server message appears in the phone row only; no navigation. Before this audit it could appear under every field. | misleading | strengthen (done here) | - | yes (after fix; before: no) |
| [checkout.spec.ts:231](../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L231) | has nothing to check out from an empty cart | Empty title, no place-order button. | verifies | keep | - | yes |

### modules/home/pages/home/home.spec.ts (4)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [home.spec.ts:27](../../Store-frontend/src/app/modules/home/pages/home/home.spec.ts#L27) | asks the API for the single newest product | PageSize=1, OrderBy=1, direction 1. | verifies | keep | - | n/a |
| [home.spec.ts:72](../../Store-frontend/src/app/modules/home/pages/home/home.spec.ts#L72) | shows the returned product in the hero card | Name and transformed image URL. | verifies | keep | - | n/a |
| [home.spec.ts:86](../../Store-frontend/src/app/modules/home/pages/home/home.spec.ts#L86) | opens the featured product rather than carting it, which needs a variant first | Button reads "Choose options" and navigates to /products/p1. | verifies | keep | - | n/a |
| [home.spec.ts:100](../../Store-frontend/src/app/modules/home/pages/home/home.spec.ts#L100) | renders the hero without a card when the catalogue is empty | Hero title present, no product card. | verifies | keep | - | n/a |

### modules/inventories/pages/inventories/inventories.spec.ts (17, +1 in Added by 011-05)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [inventories.spec.ts:113](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L113) | lists the page the API returns | SKUs and count. | verifies | keep | - | yes |
| [inventories.spec.ts:122](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L122) | asks the API for the first page ordered newest first | Paging and ordering parameters, no filters. | verifies | keep | - | yes |
| [inventories.spec.ts:135](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L135) | sends the typed term as the Sku filter | Sku=glow. | verifies | keep | - | yes |
| [inventories.spec.ts:149](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L149) | sends the quantity bounds, and leaves a blank box off the request | MinQuantity=0 and MaxQuantity=50 once both are typed. The "leaves a blank box off the request" half is never asserted here (I:122 only checks absence with neither box touched). **Done in 011-05:** with only the minimum typed, no MaxQuantity is sent. | weak | strengthen (done in 011-05) | 011-05 | yes |
| [inventories.spec.ts:174](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L174) | sends the chosen availability pill as the IsAvailable filter, and drops it again | IsAvailable false, true, then absent. | verifies | keep | - | yes |
| [inventories.spec.ts:191](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L191) | translates the sort choice into OrderBy and OrderByDirection | OrderBy=6, direction 0. | verifies | keep | - | yes |
| [inventories.spec.ts:203](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L203) | pages through the results | Page=2. | verifies | keep | - | yes |
| [inventories.spec.ts:212](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L212) | marks a row with nothing left to sell | "Sold out" marker. | verifies | keep | - | yes |
| [inventories.spec.ts:220](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L220) | creates a stock row from the form | POST body and resulting state. | verifies | keep | - | yes |
| [inventories.spec.ts:268](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L268) | shows what is left to sell as the counts are typed | Preview shows 25. | verifies | keep | - | yes |
| [inventories.spec.ts:286](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L286) | refuses to send more reserved than is on hand | No POST, form stays, rule sentence shown. | verifies | keep | - | yes |
| [inventories.spec.ts:313](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L313) | sends only the counts on an edit, and keeps the variant out of it | No variant picker; PATCH body has only the counts. | verifies | keep | - | yes |
| [inventories.spec.ts:339](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L339) | deletes only after the confirmation is accepted | No DELETE before confirming, then the right URL. | verifies | keep | - | yes |
| [inventories.spec.ts:361](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L361) | announces a delete that worked | One success toast. | verifies | keep | - | yes |
| [inventories.spec.ts:378](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L378) | reports a delete the API refused and leaves the row in place | Permission error toast, row stays. | verifies | keep | - | yes |
| [inventories.spec.ts:396](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L396) | reports a variant that is already stocked, and keeps the dialog open | API message toasted, dialog stays. | verifies | keep | - | yes |
| [inventories.spec.ts:422](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L422) | leaves a failed listing to the page and does not also toast it | Notice, no table, no toast. No retry test exists for this page. **Done in 011-05:** a separate retry case covers the button. | verifies | keep (gap closed in 011-05) | 011-05 | yes |

### modules/orders/pages/my-orders/my-orders.spec.ts (5)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [my-orders.spec.ts:66](../../Store-frontend/src/app/modules/orders/pages/my-orders/my-orders.spec.ts#L66) | asks for the first page of every status | Page=1 and no Status. | verifies | keep | - | yes |
| [my-orders.spec.ts:73](../../Store-frontend/src/app/modules/orders/pages/my-orders/my-orders.spec.ts#L73) | renders a card per order with its number, status, item count and total | Number, status, preview, total "$840.00", item count and link per card. | verifies | keep | 012-02 | yes |
| [my-orders.spec.ts:102](../../Store-frontend/src/app/modules/orders/pages/my-orders/my-orders.spec.ts#L102) | sends the chosen status to the API and goes back to page one | Status and Page=1 sent after a filter; filtered empty title. | verifies | keep | - | yes |
| [my-orders.spec.ts:119](../../Store-frontend/src/app/modules/orders/pages/my-orders/my-orders.spec.ts#L119) | says so when the shopper has no orders at all | The empty-state sentence. | verifies | keep | - | yes |
| [my-orders.spec.ts:127](../../Store-frontend/src/app/modules/orders/pages/my-orders/my-orders.spec.ts#L127) | reports a failed read with a retry | Message in the notice; retry shows the card. | verifies | keep | - | yes |

### modules/orders/pages/order-details/order-details.spec.ts (7)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [order-details.spec.ts:65](../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.spec.ts#L65) | shows the lines at the prices they were bought for | Order number, line names, SKU and "$800.00 x 1". | verifies | keep | 012-02 | yes |
| [order-details.spec.ts:77](../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.spec.ts#L77) | shows the amounts the API billed, with the coupon behind the discount | Subtotal, discount, shipping and a total of $845.00, which is not the browser's arithmetic, plus payment method. Before this audit the fixture was self-consistent and recomputing passed. | misleading | strengthen (done here) | 012-02 | yes (after fix; before: no) |
| [order-details.spec.ts:95](../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.spec.ts#L95) | ticks every stop up to the current status | Done, current and remaining steps. | verifies | keep | - | yes |
| [order-details.spec.ts:106](../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.spec.ts#L106) | shows the shipping address as a read-only snapshot | Address lines and no button labelled "Edit"; other editable controls would pass. **Done in 011-05:** the address card holds no input, button, link or editable element. | weak | strengthen (done in 011-05) | 011-05 | yes |
| [order-details.spec.ts:120](../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.spec.ts#L120) | cancels after confirmation and shows the order the API answered with | POST cancel, status Cancelled, button gone, toast. | verifies | keep | - | yes |
| [order-details.spec.ts:139](../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.spec.ts#L139) | does not offer to cancel an order that has shipped | No cancel button for Shipped. Delivered is not tried here. | verifies | keep | - | yes |
| [order-details.spec.ts:145](../../Store-frontend/src/app/modules/orders/pages/order-details/order-details.spec.ts#L145) | reports someone else’s order as not found | "Order not found" for 403, no notice. | verifies | keep | - | yes |

### modules/product-variants/pages/product-variants/product-variants.spec.ts (20)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [product-variants.spec.ts:112](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L112) | lists the page the API returns | SKUs and count. | verifies | keep | - | n/a |
| [product-variants.spec.ts:119](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L119) | asks the API for the first page ordered newest first | Paging and ordering parameters, no filters. | verifies | keep | - | n/a |
| [product-variants.spec.ts:132](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L132) | loads the first page once, not again when the search debounce settles | No second request after the debounce. | verifies | keep | - | n/a |
| [product-variants.spec.ts:141](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L141) | sends the typed term as the Sku filter | Sku=glow. | verifies | keep | - | n/a |
| [product-variants.spec.ts:155](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L155) | sends the typed barcode as its own filter | Barcode=5012. | verifies | keep | - | n/a |
| [product-variants.spec.ts:168](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L168) | narrows to one product, and widens again | ProductId sent, then absent. | verifies | keep | - | n/a |
| [product-variants.spec.ts:185](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L185) | sends the chosen status pill as the IsActive filter, and drops it again | IsActive false, true, then absent. | verifies | keep | - | n/a |
| [product-variants.spec.ts:202](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L202) | translates the sort choice into OrderBy and OrderByDirection | OrderBy=3, direction 1. | verifies | keep | - | n/a |
| [product-variants.spec.ts:214](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L214) | pages through the results | Page=2. | verifies | keep | - | n/a |
| [product-variants.spec.ts:223](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L223) | says a variant with no price of its own sells at the product price | The inherited-price label. | verifies | keep | - | yes |
| [product-variants.spec.ts:229](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L229) | creates a variant, and leaves the blank optional fields off the request | Exact POST body without blank fields. | verifies | keep | - | n/a |
| [product-variants.spec.ts:264](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L264) | sends the price and barcode when they are filled in | Exact POST body with price and barcode. | verifies | keep | - | n/a |
| [product-variants.spec.ts:303](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L303) | refuses a SKU shorter than the API would accept | No POST, form stays, rule sentence. | verifies | keep | - | n/a |
| [product-variants.spec.ts:326](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L326) | sends an edit without the product, which is fixed for the variant | No product picker; exact PATCH URL and body. | verifies | keep | - | n/a |
| [product-variants.spec.ts:357](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L357) | deletes only after the confirmation is accepted | No DELETE before confirming, then the right URL. | verifies | keep | - | n/a |
| [product-variants.spec.ts:381](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L381) | announces a delete that worked | One success toast. | verifies | keep | - | n/a |
| [product-variants.spec.ts:398](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L398) | reports a variant the API refused to delete, and leaves the row in place | API message in an error toast, row stays. | verifies | keep | - | yes |
| [product-variants.spec.ts:420](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L420) | reports a SKU another variant already holds, and keeps the dialog open | API message toasted, dialog stays. | verifies | keep | - | yes |
| [product-variants.spec.ts:450](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L450) | leaves a failed listing to the page and does not also toast it | Notice, no table, no toast. | verifies | keep | - | yes |
| [product-variants.spec.ts:460](../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.spec.ts#L460) | refetches a failed listing from the Try again button | Clicking "Try again" refetches and lists the row. | verifies | keep | - | yes |

### modules/products/components/product-form/product-form.spec.ts (7)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [product-form.spec.ts:106](../../Store-frontend/src/app/modules/products/components/product-form/product-form.spec.ts#L106) | creates the product, uploads the file, then stores the URL it came back with | Product POST, then upload form data, then the URL is saved. | verifies | keep | - | n/a |
| [product-form.spec.ts:146](../../Store-frontend/src/app/modules/products/components/product-form/product-form.spec.ts#L146) | replaces the file behind an existing image and saves the URL with the edit | Image PATCH with the file, then product PATCH with the new URL. | verifies | keep | - | n/a |
| [product-form.spec.ts:166](../../Store-frontend/src/app/modules/products/components/product-form/product-form.spec.ts#L166) | posts a first image for a product that has none | POST upload for a product with no image, then product save. | verifies | keep | - | n/a |
| [product-form.spec.ts:178](../../Store-frontend/src/app/modules/products/components/product-form/product-form.spec.ts#L178) | leaves the image alone when an edit picks no file | Product PATCH body without imagePath; no upload request. | verifies | keep | - | n/a |
| [product-form.spec.ts:194](../../Store-frontend/src/app/modules/products/components/product-form/product-form.spec.ts#L194) | will not create a product without an image | The "choose an image" error. | verifies | keep | - | n/a |
| [product-form.spec.ts:202](../../Store-frontend/src/app/modules/products/components/product-form/product-form.spec.ts#L202) | rejects a file the API would reject anyway | The file type error; submitting sends nothing. | verifies | keep | - | n/a |
| [product-form.spec.ts:212](../../Store-frontend/src/app/modules/products/components/product-form/product-form.spec.ts#L212) | shows the size limit rather than uploading an oversized file | Only the size message is checked; the form is never submitted, so "rather than uploading" is not shown. | weak | strengthen | 010-04 | n/a |

### modules/products/components/product-gallery/product-gallery.spec.ts (8)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [product-gallery.spec.ts:44](../../Store-frontend/src/app/modules/products/components/product-gallery/product-gallery.spec.ts#L44) | opens on the first image and offers a thumbnail for every one | Stage image, all thumbnails, first active. | verifies | keep | - | n/a |
| [product-gallery.spec.ts:54](../../Store-frontend/src/app/modules/products/components/product-gallery/product-gallery.spec.ts#L54) | shows the thumbnail that was picked | Stage and pressed state follow the pick. | verifies | keep | - | n/a |
| [product-gallery.spec.ts:64](../../Store-frontend/src/app/modules/products/components/product-gallery/product-gallery.spec.ts#L64) | counts where the shopper is | Counter "2 / 3". | verifies | keep | - | n/a |
| [product-gallery.spec.ts:71](../../Store-frontend/src/app/modules/products/components/product-gallery/product-gallery.spec.ts#L71) | wraps round in both directions rather than stopping at the ends | Previous from first goes to last and back. | verifies | keep | - | n/a |
| [product-gallery.spec.ts:82](../../Store-frontend/src/app/modules/products/components/product-gallery/product-gallery.spec.ts#L82) | drops the rail, the arrows and the counter for a single image | Single class, no rail, arrows or counter. | verifies | keep | - | n/a |
| [product-gallery.spec.ts:91](../../Store-frontend/src/app/modules/products/components/product-gallery/product-gallery.spec.ts#L91) | enlarges the chosen image and closes again on Escape | Lightbox shows the chosen image; Escape closes it. | verifies | keep | - | n/a |
| [product-gallery.spec.ts:103](../../Store-frontend/src/app/modules/products/components/product-gallery/product-gallery.spec.ts#L103) | walks the images with the arrow keys while enlarged | Arrow key changes lightbox and stage. | verifies | keep | - | n/a |
| [product-gallery.spec.ts:114](../../Store-frontend/src/app/modules/products/components/product-gallery/product-gallery.spec.ts#L114) | goes back to the first image when the product changes underneath it | Stage and active thumb reset. | verifies | keep | - | n/a |

### modules/products/pages/product-details/product-details.spec.ts (13)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [product-details.spec.ts:159](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L159) | renders the product the route names | Title, category and description. | verifies | keep | - | n/a |
| [product-details.spec.ts:170](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L170) | takes the variants off the product rather than asking for them separately | Variant label listed, no productvariants request. | verifies | keep | - | n/a |
| [product-details.spec.ts:179](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L179) | offers the variants and picks the first, so the page is buyable at once | Both labels and the first selected. | verifies | keep | - | yes |
| [product-details.spec.ts:191](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L191) | never offers a variant the API would refuse to cart | Only the active variant, selected. | verifies | keep | - | yes |
| [product-details.spec.ts:203](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L203) | falls back to the product price for a variant that carries none | Price shows 48. | verifies | keep | - | yes |
| [product-details.spec.ts:210](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L210) | prefers the variant's own price once one is chosen | Price shows 72 after picking. | verifies | keep | - | yes |
| [product-details.spec.ts:224](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L224) | posts the chosen variant and quantity to the cart | Picks the second variant and expects body {productVariantId: v2, quantity: 2}. Before this audit there was one variant, so adding the first always passed. | misleading | strengthen (done here) | - | yes (after fix; before: no) |
| [product-details.spec.ts:244](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L244) | starts the count again when the shopper switches variant | Quantity returns to 1. | verifies | keep | - | yes |
| [product-details.spec.ts:260](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L260) | never steps the count below one, which the API refuses | The minus button is disabled at 1. | verifies | keep | - | yes |
| [product-details.spec.ts:267](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L267) | says so when the product has no variant anyone can buy | "not on sale yet" and no Add button. | verifies | keep | - | yes |
| [product-details.spec.ts:275](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L275) | reports a product that is no longer there rather than an empty page | A notice title exists; its wording is not checked. **Done in 011-05:** the exact "no longer exists" sentence and no product title. | weak | strengthen (done in 011-05) | 011-05 | yes (after 011-05) |
| [product-details.spec.ts:288](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L288) | shows a visitor the sizes, and sends them to sign in rather than to the API | No Add button; sign-in link with returnUrl. | verifies | keep | - | yes |
| [product-details.spec.ts:300](../../Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts#L300) | never asks a signed-out visitor for their cart | No cart request. | verifies | keep | - | yes |

### modules/products/pages/products/products.spec.ts (9, +1 in Added by 011-05)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [products.spec.ts:87](../../Store-frontend/src/app/modules/products/pages/products/products.spec.ts#L87) | renders the page the API returns | Card names and count. | verifies | keep | - | n/a |
| [products.spec.ts:94](../../Store-frontend/src/app/modules/products/pages/products/products.spec.ts#L94) | asks the API for the first page ordered newest first | Paging and ordering parameters, no Name. | verifies | keep | - | n/a |
| [products.spec.ts:104](../../Store-frontend/src/app/modules/products/pages/products/products.spec.ts#L104) | builds the category pills from the categories endpoint | Pill labels "All", "Moisturisers". | verifies | keep | - | n/a |
| [products.spec.ts:113](../../Store-frontend/src/app/modules/products/pages/products/products.spec.ts#L113) | sends the chosen category to the API instead of filtering in the browser | CategoryId=c1. | verifies | keep | - | n/a |
| [products.spec.ts:125](../../Store-frontend/src/app/modules/products/pages/products/products.spec.ts#L125) | translates the sort choice into OrderBy and OrderByDirection | OrderBy=3, direction 0. | verifies | keep | - | n/a |
| [products.spec.ts:137](../../Store-frontend/src/app/modules/products/pages/products/products.spec.ts#L137) | pages through the results | Page=2. | verifies | keep | - | n/a |
| [products.spec.ts:149](../../Store-frontend/src/app/modules/products/pages/products/products.spec.ts#L149) | surfaces a failed request with a retry | Notice without grid; clicking "Try again" refetches and shows the card. Before this audit the button was never clicked. | misleading | strengthen (done here) | - | yes (after fix; before: no) |
| [products.spec.ts:164](../../Store-frontend/src/app/modules/products/pages/products/products.spec.ts#L164) | opens a product rather than carting it, which needs a variant first | Button reads "Choose options" and navigates. | verifies | keep | - | n/a |
| [products.spec.ts:176](../../Store-frontend/src/app/modules/products/pages/products/products.spec.ts#L176) | hides the admin controls from a signed-out visitor | No new-product button and no card edit button. No positive admin case in this spec. **Done in 011-05:** a separate admin case shows both controls. | verifies | keep (gap closed in 011-05) | 011-05 | yes |

### modules/products/utils/product-image.spec.ts (14)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [product-image.spec.ts:35](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L35) | prefers an uploaded image over imagePath | Returns the uploaded URL. | verifies | keep | - | n/a |
| [product-image.spec.ts:39](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L39) | prefers the primary image over display order | Returns the primary URL. | verifies | keep | - | n/a |
| [product-image.spec.ts:53](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L53) | uses the lowest display order when none is primary | Returns the lowest display order. | verifies | keep | - | n/a |
| [product-image.spec.ts:62](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L62) | uses an absolute imagePath when nothing has been uploaded | Returns imagePath. | verifies | keep | - | n/a |
| [product-image.spec.ts:69](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L69) | returns nothing for a relative imagePath | Empty string for three relative paths. | verifies | keep | - | n/a |
| [product-image.spec.ts:75](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L75) | skips a relative uploaded url rather than requesting it | Empty string. | verifies | keep | - | n/a |
| [product-image.spec.ts:81](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L81) | falls through a relative upload to an absolute imagePath | Returns the absolute imagePath. | verifies | keep | - | n/a |
| [product-image.spec.ts:87](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L87) | does not mutate the images array while sorting | The input array order is unchanged (productImageUrl). | verifies | keep | - | n/a |
| [product-image.spec.ts:96](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L96) | lists the uploads primary first, then by display order | Exact ordered list. | verifies | keep | - | n/a |
| [product-image.spec.ts:115](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L115) | keeps an absolute imagePath as the last image | Upload then imagePath. | verifies | keep | - | n/a |
| [product-image.spec.ts:123](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L123) | drops relative candidates rather than offering a 404 | Only the absolute URL. | verifies | keep | - | n/a |
| [product-image.spec.ts:130](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L130) | does not offer the same picture twice | One entry. | verifies | keep | - | n/a |
| [product-image.spec.ts:136](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L136) | is empty when nothing is fetchable | Empty list. | verifies | keep | - | n/a |
| [product-image.spec.ts:140](../../Store-frontend/src/app/modules/products/utils/product-image.spec.ts#L140) | does not mutate the images array while sorting | The input array order is unchanged (productImageUrls). | verifies | keep | - | n/a |

### modules/users/pages/users/users.spec.ts (13, +1 in Added by 011-05)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [users.spec.ts:87](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L87) | lists the page the API returns | Row names and count. | verifies | keep | - | n/a |
| [users.spec.ts:94](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L94) | asks the API for the first page ordered newest first | Paging and ordering parameters, no filters. | verifies | keep | - | n/a |
| [users.spec.ts:105](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L105) | sends the typed term as the Username filter | Username=sar. | verifies | keep | - | n/a |
| [users.spec.ts:119](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L119) | sends the chosen role pill as the Role filter, and drops it again | Role=Admin, then absent. | verifies | keep | - | n/a |
| [users.spec.ts:131](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L131) | translates the sort choice into OrderBy and OrderByDirection | OrderBy=2, direction 0. | verifies | keep | - | n/a |
| [users.spec.ts:143](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L143) | pages through the results | Page=2. | verifies | keep | - | n/a |
| [users.spec.ts:152](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L152) | creates a user from the form | Exact POST body and resulting state. | verifies | keep | - | n/a |
| [users.spec.ts:189](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L189) | leaves the password out of an edit that did not set a new one | PATCH body has no password. | verifies | keep | - | yes |
| [users.spec.ts:215](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L215) | sends the password when the edit set one | PATCH body has the password. | verifies | keep | - | yes |
| [users.spec.ts:240](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L240) | deletes only after the confirmation is accepted | No DELETE before confirming, then the right URL. | verifies | keep | - | n/a |
| [users.spec.ts:262](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L262) | announces a delete that worked | One success toast. | verifies | keep | - | n/a |
| [users.spec.ts:279](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L279) | reports a delete the API refused and leaves the row in place | Permission error toast, row stays. | verifies | keep | - | yes |
| [users.spec.ts:297](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L297) | leaves a failed listing to the page and does not also toast it | Notice, no table, no toast. No retry test exists for this page. **Done in 011-05:** a separate retry case covers the button. | verifies | keep (gap closed in 011-05) | 011-05 | yes |

### shared/components/toast-host/toast-host.spec.ts (9)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [toast-host.spec.ts:32](../../Store-frontend/src/app/shared/components/toast-host/toast-host.spec.ts#L32) | renders nothing until something is announced | No toasts rendered. | verifies | keep | - | n/a |
| [toast-host.spec.ts:36](../../Store-frontend/src/app/shared/components/toast-host/toast-host.spec.ts#L36) | marks the stack as a labelled live region | role=region, aria-label and aria-live=polite. | verifies | keep | - | n/a |
| [toast-host.spec.ts:42](../../Store-frontend/src/app/shared/components/toast-host/toast-host.spec.ts#L42) | gives each kind its own class so it reads at a glance | Checks the classes of two kinds (info, success) only; error and warning are not rendered. **Done in 011-05:** all four kinds are checked. | weak | strengthen (done in 011-05) | 011-05 | yes (after 011-05) |
| [toast-host.spec.ts:57](../../Store-frontend/src/app/shared/components/toast-host/toast-host.spec.ts#L57) | interrupts for a failure and waits its turn for a confirmation | alert for error and warning, status for success and info. | verifies | keep | - | n/a |
| [toast-host.spec.ts:71](../../Store-frontend/src/app/shared/components/toast-host/toast-host.spec.ts#L71) | dismisses from the keyboard as well as the pointer | The close button has a label and a click starts leaving. It never checks that the control is a `<button>` and never presses a key, so a clickable `<div>` would pass. Missing: assert the tag name is BUTTON, or dispatch Enter/Space. **Done in 011-05:** the control is a focusable button of type "button". | weak | strengthen (done in 011-05) | 011-05 | yes (after 011-05) |
| [toast-host.spec.ts:89](../../Store-frontend/src/app/shared/components/toast-host/toast-host.spec.ts#L89) | closes on Escape from within the toast | Escape pressed on the dismiss button bubbles up to the toast, which starts leaving. | verifies | keep | - | yes |
| [toast-host.spec.ts:101](../../Store-frontend/src/app/shared/components/toast-host/toast-host.spec.ts#L101) | shows how many times a repeat arrived | One toast showing "x2". | verifies | keep | - | n/a |
| [toast-host.spec.ts:110](../../Store-frontend/src/app/shared/components/toast-host/toast-host.spec.ts#L110) | holds the countdown while the pointer is on the toast | Stays during hover, leaves after pointerleave. | verifies | keep | - | n/a |
| [toast-host.spec.ts:133](../../Store-frontend/src/app/shared/components/toast-host/toast-host.spec.ts#L133) | holds the countdown while the dismiss button has focus | Stays while the close button has focus. | verifies | keep | - | n/a |

### shared/directives/busy-button.spec.ts (8)

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [busy-button.spec.ts:44](../../Store-frontend/src/app/shared/directives/busy-button.spec.ts#L44) | leaves an idle button exactly as it was authored | No spinner, not disabled, no aria-busy, no inline colour. | verifies | keep | - | n/a |
| [busy-button.spec.ts:51](../../Store-frontend/src/app/shared/directives/busy-button.spec.ts#L51) | turns a ring inside the button while the action is out | Spinner present and centred, aria-busy true. | verifies | keep | - | n/a |
| [busy-button.spec.ts:62](../../Store-frontend/src/app/shared/directives/busy-button.spec.ts#L62) | gives the ring the colour the label was wearing | The spinner colour is not empty; it is not compared with the label colour. **Done in 011-05:** the ring has exactly the colour set on the button. | weak | strengthen (done in 011-05) | 011-05 | yes (after 011-05) |
| [busy-button.spec.ts:72](../../Store-frontend/src/app/shared/directives/busy-button.spec.ts#L72) | keeps the label in place so the button does not change size | Label still in the DOM and transparent. Size itself cannot be measured in jsdom. | verifies | keep | - | n/a |
| [busy-button.spec.ts:81](../../Store-frontend/src/app/shared/directives/busy-button.spec.ts#L81) | refuses a second press while the first is still working | Button disabled and the click handler did not run. | verifies | keep | - | n/a |
| [busy-button.spec.ts:91](../../Store-frontend/src/app/shared/directives/busy-button.spec.ts#L91) | stops and cleans up however the request ended | Spinner, styles and attributes removed; a later click is handled. | verifies | keep | - | n/a |
| [busy-button.spec.ts:109](../../Store-frontend/src/app/shared/directives/busy-button.spec.ts#L109) | survives being destroyed with the ring still turning | Destroying the fixture does not throw. | verifies | keep | - | n/a |
| [busy-button.spec.ts:116](../../Store-frontend/src/app/shared/directives/busy-button.spec.ts#L116) | disables without a ring for reasons that are not work in flight | Disabled, no spinner, no aria-busy. | verifies | keep | - | n/a |

### Added by 011-05

| Test | Claims | Actually asserts | Verdict | Action | Owner | Mutation |
|---|---|---|---|---|---|---|
| [admin-guard.spec.ts:39](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L39) | sends a signed-out visitor from /categories to sign in and back | URL is /login with the encoded returnUrl. | verifies | keep | - | yes |
| [admin-guard.spec.ts:39](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L39) | sends a signed-out visitor from /users to sign in and back | URL is /login with the encoded returnUrl. | verifies | keep | - | yes |
| [admin-guard.spec.ts:39](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L39) | sends a signed-out visitor from /product-variants to sign in and back | URL is /login with the encoded returnUrl. | verifies | keep | - | yes |
| [admin-guard.spec.ts:39](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L39) | sends a signed-out visitor from /inventories to sign in and back | URL is /login with the encoded returnUrl. | verifies | keep | - | yes |
| [admin-guard.spec.ts:39](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L39) | sends a signed-out visitor from /admin/orders to sign in and back | URL is /login with the encoded returnUrl. | verifies | keep | - | yes |
| [admin-guard.spec.ts:45](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L45) | sends a signed-in shopper away from /categories to sign in | A User role is sent to /login with returnUrl. | verifies | keep | - | yes |
| [admin-guard.spec.ts:45](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L45) | sends a signed-in shopper away from /users to sign in | A User role is sent to /login with returnUrl. | verifies | keep | - | yes |
| [admin-guard.spec.ts:45](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L45) | sends a signed-in shopper away from /product-variants to sign in | A User role is sent to /login with returnUrl. | verifies | keep | - | yes |
| [admin-guard.spec.ts:45](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L45) | sends a signed-in shopper away from /inventories to sign in | A User role is sent to /login with returnUrl. | verifies | keep | - | yes |
| [admin-guard.spec.ts:45](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L45) | sends a signed-in shopper away from /admin/orders to sign in | A User role is sent to /login with returnUrl. | verifies | keep | - | yes |
| [admin-guard.spec.ts:53](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L53) | lets an admin open /categories | URL stays on the page. | verifies | keep | - | yes |
| [admin-guard.spec.ts:53](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L53) | lets an admin open /users | URL stays on the page. | verifies | keep | - | yes |
| [admin-guard.spec.ts:53](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L53) | lets an admin open /product-variants | URL stays on the page. | verifies | keep | - | yes |
| [admin-guard.spec.ts:53](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L53) | lets an admin open /inventories | URL stays on the page. | verifies | keep | - | yes |
| [admin-guard.spec.ts:53](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L53) | lets an admin open /admin/orders | URL stays on the page. | verifies | keep | - | yes |
| [admin-guard.spec.ts:62](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L62) | lets an expired admin token through without trying to refresh it | /users opens and no refresh is requested. | verifies | keep | - | yes |
| [admin-guard.spec.ts:71](../../Store-frontend/src/app/core/guards/admin-guard.spec.ts#L71) | redirects once an API call has failed to refresh the expired session | After a 401 and a refused refresh, navigating goes to /login. | verifies | keep | - | yes |
| [auth-guard.spec.ts:32](../../Store-frontend/src/app/core/guards/auth-guard.spec.ts#L32) | sends a signed-out visitor from /cart to sign in and back | URL is /login with the encoded returnUrl, through the real route table. | verifies | keep | - | yes |
| [auth-guard.spec.ts:32](../../Store-frontend/src/app/core/guards/auth-guard.spec.ts#L32) | sends a signed-out visitor from /checkout to sign in and back | URL is /login with the encoded returnUrl, through the real route table. | verifies | keep | - | yes |
| [auth-guard.spec.ts:32](../../Store-frontend/src/app/core/guards/auth-guard.spec.ts#L32) | sends a signed-out visitor from /orders to sign in and back | URL is /login with the encoded returnUrl, through the real route table. | verifies | keep | - | yes |
| [auth-guard.spec.ts:32](../../Store-frontend/src/app/core/guards/auth-guard.spec.ts#L32) | sends a signed-out visitor from /orders/o1 to sign in and back | URL is /login with the encoded returnUrl, through the real route table. | verifies | keep | - | yes |
| [auth-guard.spec.ts:38](../../Store-frontend/src/app/core/guards/auth-guard.spec.ts#L38) | lets a signed-in shopper open /cart | URL stays on the page. | verifies | keep | - | yes |
| [auth-guard.spec.ts:38](../../Store-frontend/src/app/core/guards/auth-guard.spec.ts#L38) | lets a signed-in shopper open /checkout | URL stays on the page. | verifies | keep | - | yes |
| [auth-guard.spec.ts:38](../../Store-frontend/src/app/core/guards/auth-guard.spec.ts#L38) | lets a signed-in shopper open /orders | URL stays on the page. | verifies | keep | - | yes |
| [auth-guard.spec.ts:38](../../Store-frontend/src/app/core/guards/auth-guard.spec.ts#L38) | lets a signed-in shopper open /orders/o1 | URL stays on the page. | verifies | keep | - | yes |
| [auth-guard.spec.ts:48](../../Store-frontend/src/app/core/guards/auth-guard.spec.ts#L48) | lets an expired access token through without trying to refresh it | /cart opens and no HTTP request is made. | verifies | keep | - | yes |
| [header.spec.ts:36](../../Store-frontend/src/app/core/layout/header/header.spec.ts#L36) | does not show a signed-out visitor the Orders link | Products and Sign in links present, no Orders link. | verifies | keep | - | yes |
| [header.spec.ts:44](../../Store-frontend/src/app/core/layout/header/header.spec.ts#L44) | shows a signed-in shopper the Orders link | Orders link present. | verifies | keep | - | yes |
| [header.spec.ts:51](../../Store-frontend/src/app/core/layout/header/header.spec.ts#L51) | signs out from its button, drops the Orders link and goes home | Signed out, Orders link gone, navigates to /. | verifies | keep | - | yes |
| [auth-store.spec.ts:23](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L23) | starts signed out when nothing is stored | Not signed in, no token, not admin. | verifies | keep | - | yes |
| [auth-store.spec.ts:29](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L29) | restores the stored session | Tokens and admin flag come from storage. | verifies | keep | - | yes |
| [auth-store.spec.ts:39](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L39) | starts signed out when storage holds not json | Not signed in. | verifies | keep | - | yes |
| [auth-store.spec.ts:39](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L39) | starts signed out when storage holds null | Not signed in. The explicit null check and the catch each give this result alone. | verifies | keep | - | yes |
| [auth-store.spec.ts:39](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L39) | starts signed out when storage holds {"accessToken":"a"} | Not signed in. | verifies | keep | - | yes |
| [auth-store.spec.ts:39](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L39) | starts signed out when storage holds {"refreshToken":"r"} | Not signed in. | verifies | keep | - | yes |
| [auth-store.spec.ts:39](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L39) | starts signed out when storage holds {"accessToken":1,"refreshToken":"r"} | Not signed in. | verifies | keep | - | yes |
| [auth-store.spec.ts:51](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L51) | keeps a new session in memory and in storage | Signed in, email claim read, JSON stored under STOR.session. | verifies | keep | - | yes |
| [auth-store.spec.ts:61](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L61) | counts the role claim "Admin" as admin | isAdmin is true. | verifies | keep | - | yes |
| [auth-store.spec.ts:61](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L61) | counts the role claim ["User","Admin"] as admin | isAdmin is true. | verifies | keep | - | yes |
| [auth-store.spec.ts:67](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L67) | does not count the role claim admin as admin | isAdmin is false. | verifies | keep | - | yes |
| [auth-store.spec.ts:67](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L67) | does not count the role claim ADMIN as admin | isAdmin is false. | verifies | keep | - | yes |
| [auth-store.spec.ts:67](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L67) | does not count the role claim User as admin | isAdmin is false. | verifies | keep | - | yes |
| [auth-store.spec.ts:67](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L67) | does not count the role claim Administrator as admin | isAdmin is false. | verifies | keep | - | yes |
| [auth-store.spec.ts:67](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L67) | does not count the role claim undefined as admin | isAdmin is false. | verifies | keep | - | yes |
| [auth-store.spec.ts:76](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L76) | treats an unreadable token as signed in without claims | Signed in, claims null, not admin. | verifies | keep | - | yes |
| [auth-store.spec.ts:84](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L84) | forgets the session everywhere on clear | Signed out, no refresh token, storage key removed. | verifies | keep | - | yes |
| [auth-store.spec.ts:95](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L95) | starts signed out when storage cannot be read | Not signed in when getItem throws. | verifies | keep | - | yes |
| [auth-store.spec.ts:104](../../Store-frontend/src/app/core/services/common/auth-store.spec.ts#L104) | keeps the session for this tab when storage cannot be written | Signed in in memory when setItem throws. | verifies | keep | - | yes |
| [session.spec.ts:39](../../Store-frontend/src/app/core/services/common/session.spec.ts#L39) | stores what sign-in answers with and says so | Request body, stored tokens, success toast. | verifies | keep | - | yes |
| [session.spec.ts:51](../../Store-frontend/src/app/core/services/common/session.spec.ts#L51) | stays signed out when sign-in is refused | Caller gets the error, nothing stored, no toast. | verifies | keep | - | yes |
| [session.spec.ts:64](../../Store-frontend/src/app/core/services/common/session.spec.ts#L64) | signs out at once and tells the API to revoke the refresh token | Signed out before the response; logout body has email and refresh token. | verifies | keep | - | yes |
| [session.spec.ts:76](../../Store-frontend/src/app/core/services/common/session.spec.ts#L76) | stays signed out when the logout call fails | Still signed out. | verifies | keep | - | yes |
| [session.spec.ts:85](../../Store-frontend/src/app/core/services/common/session.spec.ts#L85) | signs out without a logout call when the token names nobody | Signed out, no logout request. | verifies | keep | - | yes |
| [session.spec.ts:94](../../Store-frontend/src/app/core/services/common/session.spec.ts#L94) | refreshes once for callers that arrive together, then again later | One request for two callers, both answered and stored; a later call makes a new request. | verifies | keep | - | yes |
| [session.spec.ts:111](../../Store-frontend/src/app/core/services/common/session.spec.ts#L111) | ends the session when the refresh is refused | Caller gets the error and the store is signed out. | verifies | keep | - | yes |
| [session.spec.ts:122](../../Store-frontend/src/app/core/services/common/session.spec.ts#L122) | fails without a request when there is nothing to refresh with | Error and no request. | verifies | keep | - | yes |
| [inventories.spec.ts:432](../../Store-frontend/src/app/modules/inventories/pages/inventories/inventories.spec.ts#L432) | refetches a failed listing from the Try again button | Clicking the button refetches, the notice goes and the row shows. | verifies | keep | - | yes |
| [products.spec.ts:183](../../Store-frontend/src/app/modules/products/pages/products/products.spec.ts#L183) | offers the admin controls to an admin | New-product button and card edit button present. | verifies | keep | - | yes |
| [users.spec.ts:306](../../Store-frontend/src/app/modules/users/pages/users/users.spec.ts#L306) | refetches a failed listing from the Try again button | Clicking the button refetches, the notice goes and the row shows. | verifies | keep | - | yes |

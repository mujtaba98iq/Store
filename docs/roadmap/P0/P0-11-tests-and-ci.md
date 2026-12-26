# P0-11: Build a test suite that can be trusted, and CI

> **Parent:** STORE-P0-011 · **Children:** 6 · **Status:** IN PROGRESS · **Launch gate:** Yes
> Basis: `main` at `91741dc` (= `origin/main`), inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).
> No test was run to write this file: running tests writes `bin/` and `obj/`, which the planning rules forbid. Every statement about a test comes from reading its source.

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-011-01 | Audit what the existing tests actually assert | Testing | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-011-02 | PostgreSQL integration-test harness | Testing | BLOCKED: Q1 Docker | — | Yes | — |
| STORE-P0-011-03 | Fix the test project wiring | Testing | APPROVED (uncommitted) | — | Yes | 🔒 only if a project is deleted |
| STORE-P0-011-04 | Tests for the existing critical paths | Testing | BLOCKED: after 011-02 | 011-02, 011-03 | Yes | — |
| STORE-P0-011-05 | Frontend lint and test review | Testing, Frontend | APPROVED (uncommitted) | — (soft: 011-01) | Yes | — |
| STORE-P0-011-06 | CI pipeline on GitHub Actions | DevOps | APPROVED (uncommitted) | — (soft: 011-03) | Yes | — |

---

## STORE-P0-011: Build a test suite that can be trusted, and CI

| Field | Value |
|---|---|
| Task ID | STORE-P0-011 |
| Title | Build a test suite that can be trusted, and CI |
| Priority | P0 · launch gate |
| Type | Testing |
| Status | IN PROGRESS |
| Approval | 🔒 only if 011-03 deletes a test project |

### Problem description

The owner's rule for this work:

> "Do not count a test as sufficient just because it passes. Check its assertions and whether it actually verifies the intended behavior."

Measured against that rule, the suite cannot catch the defects the P0 work fixes:

- **Backend.** All 33 backend test cases cover error-to-HTTP mapping. None touches orders, stock, coupons, auth, payments or shipments.
- **Domain.Test.** It cannot reference the Domain project.
- **Database behaviour.** No test runs against PostgreSQL, so transactions, locks and conditional updates are untestable.
- **Tests that lock in defects.** Some frontend tests pass because they assert the defect (the client-sent shipping fee of 0), or because their test data avoids it (an email-shaped username).
- **No CI.** Nothing runs automatically.

### Current implementation

- ✅ **Backend test projects** (all listed in [StoreBackend.slnx](../../../StoreBackend/StoreBackend.slnx)):
  - `RestApi.Test`: two files under `ErrorHandling/` with 33 cases, counting `[Fact]` and `[InlineData]` rows. [GlobalExceptionHandlerTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs) has 27; [ExceptionHandlingPipelineTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs) has 6.
    - [RestApi.Test.csproj](../../../StoreBackend/RestApi.Test/RestApi.Test.csproj) references `Testcontainers.PostgreSql`, `Testcontainers.MongoDb` (nothing in the solution uses Mongo), `Microsoft.EntityFrameworkCore.InMemory`, `Mvc.Testing`, `TestHost`, `Moq` and `xunit`.
    - No `.cs` file uses `WebApplicationFactory`, `PostgreSqlContainer` or `UseInMemoryDatabase`.
  - `Domain.Test`: test SDK, xunit and Moq, but **no `ProjectReference`** and no `.cs` files ([Domain.Test.csproj](../../../StoreBackend/Domain.Test/Domain.Test.csproj)).
  - `Data.Test`: references `Data` and `Testcontainers.PostgreSql`; no `.cs` files; no global `using Xunit` ([Data.Test.csproj:33](../../../StoreBackend/Data.Test/Data.Test.csproj#L33)).
  - `Sheard.Test`: no test SDK, no xunit, no `ProjectReference`, no `.cs` files ([Sheard.Test.csproj](../../../StoreBackend/Sheard.Test/Sheard.Test.csproj)). It is not a test project.
- ✅ **Frontend:** 23 spec files with 226 `it(…)` cases. Vitest runs through `@angular/build:unit-test` ([angular.json:80-82](../../../Store-frontend/angular.json#L80-L82)), and the `test` script is `ng test` ([package.json:9](../../../Store-frontend/package.json#L9)).
  - No ESLint configuration and no `lint` script.
  - No `.nvmrc` or `engines`; `packageManager` is `npm@11.8.0` ([package.json:12](../../../Store-frontend/package.json#L12)).
  - No specs for `auth-store.ts`, `session.ts`, `auth-guard.ts` or `admin-guard.ts`.
- ✅ **CI:** there is no `.github/` directory. The remote is GitHub.
- ✅ **Stash:** the online-payments stash (`stash@{0}`) holds 129 `[Fact]` and `[Theory]` test methods that have never been run (002-02, 002-03).

### Required changes

1. Review every existing test against the owner's rule, and record a verdict for each (011-01).
2. A harness that runs the real API against real PostgreSQL in a container (011-02).
3. Test projects that can test the code they are named after (011-03).
4. Tests for existing critical behaviour that no other P0 task owns (011-04).
5. ESLint for the frontend, and a review of its specs (011-05).
6. CI that builds both apps and runs everything on every pull request (011-06).

### Detailed implementation steps

The child tasks give the details. Run 011-01, 011-02, 011-03 and 011-06 in parallel in wave 1. Run 011-04 and 011-05 after them. The feature tests for 003-05, 004-05 and 009-06 use the harness from 011-02.

### Affected files or modules

- `StoreBackend/RestApi.Test/`, `StoreBackend/Domain.Test/`, `StoreBackend/Data.Test/` and `StoreBackend/Sheard.Test/`.
- `Store-frontend/` (ESLint configuration, `package.json` scripts, spec files).
- New (proposed): `.github/workflows/ci.yml`.

### API changes

None.

### Database changes

None. Tests use throwaway containers only.

### Dependencies

- **Hard:** none.
- **Soft:** 011-04 waits on 011-02 and 011-03.
- **Decisions:** none directly. D8 (the payments stash) affects 011-03; see there.
- **Downstream:**
  - 003-05, 004-05 and 009-06 need 011-02.
  - 002-04 (required checks) and 001-05 (scanning in CI) need 011-06.
  - Each P0 task's "Definition of Done" includes "green in CI".

### Acceptance criteria

- [ ] Every existing test has a recorded verdict (verifies, weak or misleading) and an action. Every misleading test is fixed or deleted.
- [ ] One command runs backend integration tests against PostgreSQL, locally and in CI.
- [ ] `Domain.Test` contains passing unit tests of Domain services.
- [ ] A pull request to `main` runs backend build and test, frontend lint, test and build, and the secret scan, and blocks the merge on failure.
- [ ] No test asserts only a status code where the behaviour is a change of state. State changes are asserted in the database or the response body.

### Test scenarios

- **Success:** CI is green on a clean pull request.
- **Failure:** a deliberately broken assertion on a throwaway branch makes CI red.
- **Edge:** a pull request touching only `docs/` still runs, or is skipped by a path filter; decide in 011-06.
- **Security:** CI needs no production secrets (test keys are generated inside the tests). The secret scan fails a pull request that adds a credential.

### Definition of Done

- [ ] All six children are done.
- [ ] CI is required on `main` (with 002-04).
- [ ] The 011-01 audit table is committed under `docs/testing/`.

### Risks and notes

- **Coverage percentages are not an acceptance criterion here.** A coverage threshold rewards tests without assertions, which is exactly what the owner's rule forbids. Publish coverage as information only.
- 🔶 **Docker.** Testcontainers needs Docker locally and on the CI runner. GitHub's `ubuntu-latest` runners have it; developer machines need Docker Desktop or an equivalent.

---

## STORE-P0-011-01: Audit what the existing tests actually assert

| Field | Value |
|---|---|
| Task ID | STORE-P0-011-01 |
| Title | Audit what the existing tests actually assert |
| Priority | P0 · launch gate |
| Type | Testing |
| Status | APPROVED (uncommitted), with two criteria handed to 011-04 and 001-03. Developer 2; independent review PASS by Reviewer 2 (2026-12-26, 2 rounds). Awaiting the owner's commit approval |
| Gate | Yes |
| Approval | — |

### Problem description

The owner's rule:

> "Do not count a test as sufficient just because it passes. Check its assertions and whether it actually verifies the intended behavior."

A passing test can fail to prove its claim in three ways:

1. It asserts too little, such as a status code without the state change.
2. It sets up its own copy of the system instead of the real one.
3. Its data or mocks avoid the case that fails in production, or it asserts the defect as the expected behaviour.

The examples below come from reading the current tests.

### Current implementation

Examples found while planning. Each is ✅, read in the source:

| Test | What it claims | What it asserts | Verdict |
|---|---|---|---|
| [ExceptionHandlingPipelineTests.cs:29-42](../../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs#L29-L42) | That the exception handler runs first, so the developer exception page can never answer. | It builds its **own** minimal app (`WebApplication.CreateBuilder`, `AddErrorHandling`, `UseExceptionHandler`) with stub endpoints. It never loads `RestApi/Program.cs`. | **Weak.** It proves the handler works when registered first. It would still pass if `Program.cs` moved `UseExceptionHandler()` ([ApiPipelineSetup.cs:45](../../../StoreBackend/RestApi/Setup/ApiPipelineSetup.cs#L45)) after other middleware. |
| [GlobalExceptionHandlerTests.cs:128-142](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L128-L142) `Answers_every_failure_to_authenticate_in_the_same_words` | That a client cannot tell why sign-in failed. | It builds the exceptions itself and checks that the three 401 bodies are equal. | **Weak.** It never calls `AuthService`. It cannot see the login timing difference (007-04), or that logout answers 401 for an unknown username and 200 for a known one (007-01). |
| [GlobalExceptionHandlerTests.cs:145-155](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L145-L155) | That responses never leak the image-store details. | `DoesNotContain` on a literal that is the **real** Cloudinary API key: checked equal to `Cloudinary:ApiKey` in `RestApi/appsettings.json`; value not reproduced here. | **Verifies**, but the test file itself leaks a credential. Replace it with a fake value (001-03). |
| [ExceptionHandlingPipelineTests.cs:54](../../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs#L54) and `GlobalExceptionHandlerTests` | That responses never contain connection details. | Asserts the absence of a `Password=…` fragment that matches the real database password in both appsettings files (checked; value not reproduced). | **Verifies**, with the same credential-leak problem. |
| [auth-interceptor.spec.ts:69-88](../../../Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts#L69-L88) | That on a 401 the app refreshes once and replays the request. | The body is `{ email: 'a@b.c', refreshToken: 'r1' }`, and the backend is mocked. | **Misleading for production.** The username contains `@`, so the backend's email-format rule ([RefreshRequestValidator.cs:18-24](../../../StoreBackend/RestApi/Auth/Validators/RefreshRequestValidator.cs#L18-L24)) is never exercised. Real usernames such as `hussen.iq` (the docs example) fail refresh (007-02). |
| [checkout.spec.ts:125-160](../../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L125-L160) | That the page places the order with the typed address. | An exact body match including `shippingAmount: 0` (:151). | **Locks in a defect.** It asserts that the client sends the shipping fee, which 005-04 removes. It must change with P0-05. |
| [checkout.spec.ts:112](../../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L112) and [my-orders.spec.ts:95](../../../Store-frontend/src/app/modules/orders/pages/my-orders/my-orders.spec.ts#L95) | That totals display correctly. | The strings `'$850.00'` and `'$840.00'`. | **Verifies today's output**, which is hard-coded USD. It must change with P0-12 (D1). |
| [my-orders.spec.ts:66-117](../../../Store-frontend/src/app/modules/orders/pages/my-orders/my-orders.spec.ts#L66-L117) | Paging and the status filter. | Asserts the query parameters sent and the rendered cards. | **Verifies.** A good model for other specs. |

Coverage gaps (✅):

- No backend test calls any Domain service, repository or controller other than through the error-handling stubs.
- No frontend spec covers `auth-store.ts`, `session.ts` or the two guards.

### Required changes

- A written audit of all 33 backend cases and all 226 frontend cases. Each row records:
  - test name and location;
  - the behaviour it claims (from its name);
  - what it actually asserts;
  - verdict: **verifies**, **weak** or **misleading** (passes while the behaviour is broken, or asserts a defect);
  - action: keep, strengthen, rewrite or delete;
  - owning P0 task, if the fix belongs to one.
- A mutation check for each test that guards a P0 behaviour. On a throwaway local branch that is **never committed or pushed**, break the production code the test claims to protect, and confirm that the test fails. Record "fails as expected: yes or no".
- Fix or delete every **misleading** test, or hand it to its owning task (for example, the checkout `shippingAmount` assertion goes to 005-04 and 005-05).
- If the owner brings in the payments stash (D8), its 129 test methods are audited the same way before they count as coverage.

### Detailed implementation steps

1. List the tests:
   - **Backend:** grep `[Fact]`, `[Theory]` and `[InlineData]` in `StoreBackend/*Test*/`.
   - **Frontend:** grep `it(` in `Store-frontend/src/**/*.spec.ts`.
2. Fill in the table, one row per test case (a `[Theory]` counts once per `InlineData`). Frontend cases per file, at the time of planning:
   - `product-variants.spec.ts` 19, `error-interceptor.spec.ts` 18, `inventories.spec.ts` 17;
   - `product-image.spec.ts` 14, `users.spec.ts` 13, `product-details.spec.ts` 13, `categories.spec.ts` (page) 13, `toast.spec.ts` 13;
   - `api-error.spec.ts` 12, `cart.spec.ts` 10;
   - `toast-host.spec.ts` 9, `products.spec.ts` 9;
   - `busy-button.spec.ts` 8, `product-gallery.spec.ts` 8;
   - `product-form.spec.ts` 7, `order-details.spec.ts` 7, `checkout.spec.ts` 7;
   - `image-delivery.spec.ts` 6, `categories.spec.ts` (API service) 6, `auth-interceptor.spec.ts` 6;
   - `my-orders.spec.ts` 5, `home.spec.ts` 4, `app.spec.ts` 2.
3. For each **weak** or **misleading** row, write the specific missing assertion. For example: "load `Program` through `WebApplicationFactory` and throw from a real endpoint".
4. Run the mutation check for every test tied to a P0 behaviour.
   - Do it in a local scratch branch. Delete the branch afterwards.
   - Never commit the mutation, and note the result only in the table.
5. Commit the table as `docs/testing/test-audit.md` (new, proposed), and open follow-up items for every action.
6. Apply the actions that belong to no other task. Hand the rest to their owners.

### Affected files or modules

- All files under `StoreBackend/RestApi.Test/ErrorHandling/` and every `Store-frontend/src/**/*.spec.ts`, read in full.
- New (proposed): `docs/testing/test-audit.md`.
- Edits only to tests whose action is "rewrite" or "delete" and that have no other owner.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** none. 011-05 uses this method for the frontend part.
- **Decisions:** none.

### Acceptance criteria

- [x] Every test case has exactly one row: 33 backend rows and 226 frontend rows, or the current counts at the time of the audit. *(64 backend and 248 frontend rows.)*
- [ ] Every P0-related test has a recorded mutation result. Any "did not fail" result is fixed. *(Partly met.*
  - *Every P0-related test has a mutation result.*
  - *The 6 frontend "did not fail" results are fixed.*
  - *The 3 backend ones need backend test changes, so they are handed to 011-04, with 011-02 for the `Program`-level one.)*
- [x] No **misleading** test remains without an action and an owner.
- [x] The real credential values are gone from the test files (with 001-03). *(Done in 001-03 part A, 2026-12-26: counted at 0 by Developer 2 and Reviewer 2. The 001-05 scanner will confirm it once it exists.)*

### Test scenarios

- **Success:** a sample of 10 rows re-checked by a second reviewer matches the verdicts.
- **Failure:** a mutation that the test does not catch is recorded as "weak" and fixed.
- **Edge:** a `[Theory]` where only some `InlineData` rows are weak is recorded per row.
- **Security:** test files containing real credentials are recorded and handed to 001-03. The credentials are rotated in 001-02.

### Definition of Done

- [ ] The audit table is reviewed and committed. *(Reviewed; not committed.)*
- [x] The follow-up actions are tracked. *(Each is added to its owning task's Risks and notes.)*
- [x] No mutation code reached any commit (check the PR diff). *(All mutations ran in scratch copies outside the repository.)*

### Risks and notes

- **This is reading work, and it will feel slow.** Do not skip the mutation step: it is the only proof that a test fails when the behaviour breaks.
- **Implemented (2026-12-26, uncommitted).**
  - New [docs/testing/test-audit.md](../../testing/test-audit.md) has one row per test case: 312 rows.
    - Backend: 64, of which 55 verify and 9 are weak.
    - Frontend: 248, of which 228 verify, 11 are weak and 9 are misleading.
  - The 007-08 tests are left out of the audit; they were reviewed under 007-08.
  - Mutations ran in scratch copies instead of a throwaway branch. The task rules forbid git state changes, and other tasks' uncommitted work shares the working tree.
- **Fixed here.** These are spec-only edits; no production code changed:
  - `checkout.spec.ts`: a server field error must appear only beside its own field.
  - `cart.spec.ts`: the total shown is the API's total, not the line subtotals added up again. The check reads the number, so it does not depend on the currency.
  - `order-details.spec.ts`: the billed amounts come from the API.
  - `product-details.spec.ts`: the chosen variant is the one added, not always the first.
  - `categories.spec.ts` and `products.spec.ts`: "Try again" really reloads. One misleading categories test name was also corrected.
  - The frontend suite still passes 248/248.
- **Handed off:**
  - the refresh spec's "@" username (007-02);
  - the checkout `shippingAmount: 0` body assertion (005-04, 005-05);
  - three backend mutations that went unnoticed (011-04);
  - the credential literals (001-03);
  - the frontend weak rows (011-05).
- **Review.** The reviewer counted every case from source and re-checked more than 20 rows. They changed two verdicts to weak, and re-ran the six fixes' mutations and the backend "no" results.
- **The test file holds the real Cloudinary API key** ([GlobalExceptionHandlerTests.cs:155](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L155); the value is not reproduced here). It entered history in commit `6785ea1` (2026-09-12). Add both to the 001-01 inventory.

---

## STORE-P0-011-02: PostgreSQL integration-test harness

| Field | Value |
|---|---|
| Task ID | STORE-P0-011-02 |
| Title | PostgreSQL integration-test harness |
| Priority | P0 · launch gate |
| Type | Testing |
| Status | BLOCKED: Q1 Docker |
| Gate | Yes |
| Approval | — |

### Problem description

Most P0 fixes depend on PostgreSQL behaviour: transactions (003-02), row locks (003-03), conditional `UPDATE … WHERE` through `ExecuteUpdateAsync` (004-01), CHECK and unique constraints (004-02, 007-07), and concurrent requests (004-05).

The EF Core InMemory provider, already referenced by `RestApi.Test`, has no transactions and no locks, does not enforce relational constraints, and does not support `ExecuteUpdateAsync`. A test on it would pass while production fails. The harness must use real PostgreSQL.

### Current implementation

- ✅ **Packages are referenced but unused.**
  - `RestApi.Test` references `Testcontainers.PostgreSql` 4.11.0, `Microsoft.AspNetCore.Mvc.Testing` and `Microsoft.EntityFrameworkCore.InMemory` ([RestApi.Test.csproj:16-26](../../../StoreBackend/RestApi.Test/RestApi.Test.csproj#L16-L26)).
  - No test uses any of them.
- ✅ **Start-up does useful work.** It applies migrations and seeds the catalogue unconditionally ([Program.cs:44-45](../../../StoreBackend/RestApi/Program.cs#L44-L45)). In a test host, migrations therefore run automatically against whatever connection string is configured.
- ✅ **Configuration keys.** The connection string is read from `DB_CONNECTION_STRING` ([ConfigurationKeys.cs](../../../StoreBackend/RestApi/Configration/ConfigurationKeys.cs)). JWT settings come from `Jwt:SecretKey`, `Jwt:Issuer` and `Jwt:Audience` ([AuthConfigurations.cs:26-31](../../../StoreBackend/RestApi/Setup/Auth/AuthConfigurations.cs#L26-L31)). Cloudinary settings come from the `Cloudinary` section.
- 🔶 **`Program` visibility.** `Program.cs` uses top-level statements and declares no `public partial class Program`. Whether `WebApplicationFactory<Program>` can see it depends on the SDK. Add the declaration if the compiler refuses.

### Required changes

- **A collection fixture** that starts one `postgres:15` container per test run (matching `Store-deployment/docker-compose.yml`), shared by all integration tests.
- **`StoreApiFactory : WebApplicationFactory<Program>`** that overrides configuration with:
  - the container's connection string;
  - a **test-only** random JWT key generated at fixture start;
  - test issuer and audience;
  - dummy Cloudinary settings.
- **Isolation between tests:**
  - **Recommended:** reset the data between tests with `TRUNCATE … RESTART IDENTITY CASCADE` on every table except `__EFMigrationsHistory`, through a small helper or the Respawn package.
  - **Alternative:** a database per test class, created from a template database.
- **`TestAuth`**, which mints access tokens for a given user id and role with the test key. It also has helpers that insert a `User` or an `Admin` row.
- **Test data builders** for product, variant, inventory, cart and coupon, writing through `ApplicationDbContext`.
- **A concurrency helper** that fires N requests at once with separate clients and tokens. Needed by 004-05 and 003-03.
- **Package clean-up:** remove the unused `Testcontainers.MongoDb`, and remove `EntityFrameworkCore.InMemory` so that nobody uses it by mistake.

### Detailed implementation steps

1. Create `StoreBackend/RestApi.Test/Integration/` (new) with these files:
   - `PostgresFixture.cs` (`IAsyncLifetime`, `PostgreSqlBuilder().WithImage("postgres:15")`)
   - `IntegrationCollection.cs` (`[CollectionDefinition]`)
   - `StoreApiFactory.cs`
   - `TestAuth.cs`
   - `TestData.cs`
   - `DatabaseReset.cs`
2. In `StoreApiFactory.ConfigureWebHost`, use `UseEnvironment("Testing")` and `ConfigureAppConfiguration` to add the in-memory overrides above.
   - Keep `EnableAutoMigration` so that the real migrations build the schema. The migrations are then tested too.
   - Decide whether `SeedCatalog` should run. After 010-02 it is controlled by configuration; until then, the reset step clears its rows.
3. If needed, add `public partial class Program { }` at the end of `RestApi/Program.cs`. This is the only production-code change in this task.
4. Write two smoke tests that prove the harness:
   - `GET /api/health` returns 200 ([RestApi/Test/HealthController.cs](../../../StoreBackend/RestApi/Test/HealthController.cs)).
   - A signed-in `User` adds an item to the cart and reads it back, asserting the row in the database.
5. Document how to run the harness in `StoreBackend/RestApi.Test/README.md` (new): Docker required; command `dotnet test StoreBackend/RestApi.Test`.
6. Remove the two unused packages from `RestApi.Test.csproj`.

### Affected files or modules

- [StoreBackend/RestApi.Test/RestApi.Test.csproj](../../../StoreBackend/RestApi.Test/RestApi.Test.csproj).
- New (proposed): `StoreBackend/RestApi.Test/Integration/*.cs` and `StoreBackend/RestApi.Test/README.md`.
- [StoreBackend/RestApi/Program.cs](../../../StoreBackend/RestApi/Program.cs): only the `partial class Program` line, if the compiler requires it.

### API changes

None.

### Database changes

None. The tests run against throwaway containers.

### Dependencies

- **Hard:** none.
- **Soft:** 011-03, so that the solution builds cleanly. 010-02, to control seeding by configuration.
- **Decisions:** none.
- **Downstream:** 003-05, 004-05, 009-06, 011-04, and the integration scenarios in P0-06 and P0-07.

### Acceptance criteria

- [ ] `dotnet test StoreBackend/RestApi.Test` starts PostgreSQL, applies all migrations and runs the smoke tests green, on a machine with Docker and no other setup.
- [ ] Tests do not depend on run order: each starts from an empty database plus its own data.
- [ ] No real secret is used. The JWT key is generated per run.
- [ ] A sample test proves `ExecuteUpdateAsync` and a transaction rollback work through the harness. This guards against someone switching back to InMemory.

### Test scenarios

- **Success:** the smoke tests pass, and so does a cart round-trip that asserts the database row.
- **Failure:** without Docker the run fails with a clear message, not a hang.
- **Edge:** two test classes in the same collection do not see each other's data. The first run pulls the image; later runs reuse it.
- **Security:**
  - A token signed with a different key gets 401 (proves validation is live in tests).
  - The `Testing` environment does not enable the developer exception page.

### Definition of Done

- [ ] Reviewed. It runs locally and in CI (011-06).
- [ ] The README explains how to use it.
- [ ] At least one P0 feature test (from 003-05 or 004-05) is written on it.

### Risks and notes

- **Container start-up adds roughly 5–15 seconds per run.** One shared container keeps it to once per run.
- **Run serially at first.** Parallel test classes against one database need per-class databases. Leave xUnit parallelisation off for the integration collection until the concurrency tests need otherwise.
- **From the 011-01 test audit (2026-12-26, [test-audit.md](../../testing/test-audit.md)):** prove the unique indexes from `ApplicationDbContextModelTests` and the database-conflict 409 mapping against a real PostgreSQL. The model tests read the EF model only.

---

## STORE-P0-011-03: Fix the test project wiring

| Field | Value |
|---|---|
| Task ID | STORE-P0-011-03 |
| Title | Fix the test project wiring |
| Priority | P0 · launch gate |
| Type | Testing |
| Status | APPROVED (uncommitted). Developer 1; independent review PASS by Reviewer 1 (2026-12-26, 2 rounds). Awaiting the owner's commit approval |
| Gate | Yes |
| Approval | 🔒 only if a project is deleted |

### Problem description

Three of the four test projects cannot test what their names promise. `Domain.Test` has no reference to `Domain`. `Sheard.Test` is not a test project at all. `Data.Test` is empty. A developer adding a Domain unit test hits a build error, and CI reports green over projects that test nothing.

### Current implementation

- ✅ **Domain.Test.** [Domain.Test.csproj](../../../StoreBackend/Domain.Test/Domain.Test.csproj) on `main` has the test SDK, xunit, Moq and coverlet, plus `BCrypt.Net-Next` and `JwtBearer` that it does not need, and **no `ProjectReference`**. It has no `.cs` files.
- ✅ **The stash already fixes Domain.Test.** In the payments stash, the same file adds `<ProjectReference Include="..\Domain\Domain.csproj" />` (line 26 of `git show stash@{0}:StoreBackend/Domain.Test/Domain.Test.csproj`). The stash also adds Domain.Test test files: `Payments/PaymentAbstractionLayeringTests.cs` and `Payments/PaymentCallbackHandlingTests.cs`, among others.
- ✅ **Data.Test.** [Data.Test.csproj](../../../StoreBackend/Data.Test/Data.Test.csproj) references `Data` (:33) and `Testcontainers.PostgreSql`. It has no `.cs` files and no global `using Xunit`.
- ✅ **Sheard.Test.** [Sheard.Test.csproj](../../../StoreBackend/Sheard.Test/Sheard.Test.csproj) references only `BCrypt.Net-Next` and `JwtBearer`. It has no test SDK and no project reference.
- ✅ **Solution.** All four are in [StoreBackend.slnx](../../../StoreBackend/StoreBackend.slnx).

### Required changes

- **`Domain.Test`:**
  - Add `<ProjectReference Include="..\Domain\Domain.csproj" />` and `<Using Include="Xunit" />`.
  - Remove the packages it does not use.
  - Add one real unit test, so that the wiring is proven.
  - Write the reference exactly as the stash does. Then a later stash merge either applies cleanly or conflicts on one identical line.
- **`Sheard.Test`.** Pick one:
  - **(a) Recommended:** make it a test project: test SDK, xunit, runner, a reference to `Sheard`. Add tests for `ListingOptions` and the page-size cap from 010-04.
  - **(b)** 🔒 Delete it and remove it from the solution.
- **`Data.Test`:**
  - Add `<Using Include="Xunit" />`.
  - Decide its role. Recommended: repository-level tests (for example the 004-01 atomic stock methods), using the same container approach as 011-02.
  - Or 🔒 delete it, if all database tests live in `RestApi.Test`.

### Detailed implementation steps

1. Check the state of D8 (002-03) first:
   - **The stash is being merged now:** take its `Domain.Test.csproj` change as the reference fix, and add only what is still missing (`Using Xunit`, package clean-up).
   - **The stash is parked or dropped:** make the change here.
2. Add `Domain.Test/Carts/CartServiceTests.cs` (new) with one Moq-based test of `CartService.AddItem` resolving the price on the server. The full set is in 011-04.
3. Convert `Sheard.Test.csproj`, copying the package versions from `Domain.Test`. Add `ListingOptionsTests.cs` (new).
4. Edit `Data.Test.csproj`. Add a placeholder fixture only if (a) is chosen for it; otherwise leave it for 004-01 to fill.
5. Confirm that `dotnet test StoreBackend/StoreBackend.slnx` discovers tests in every test project. Run it only during implementation, not during planning.

### Affected files or modules

- [StoreBackend/Domain.Test/Domain.Test.csproj](../../../StoreBackend/Domain.Test/Domain.Test.csproj).
- [StoreBackend/Data.Test/Data.Test.csproj](../../../StoreBackend/Data.Test/Data.Test.csproj).
- [StoreBackend/Sheard.Test/Sheard.Test.csproj](../../../StoreBackend/Sheard.Test/Sheard.Test.csproj).
- [StoreBackend/StoreBackend.slnx](../../../StoreBackend/StoreBackend.slnx), only if a project is deleted.
- New (proposed): `StoreBackend/Domain.Test/Carts/CartServiceTests.cs` and `StoreBackend/Sheard.Test/ListingOptionsTests.cs`.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** coordinate with 002-03 (D8), because the stash edits the same `Domain.Test.csproj`.
- **Decisions:** none of its own. Deleting a project needs 🔒 approval.

### Acceptance criteria

- [x] Each remaining test project references the project it tests and contains at least one passing test.
- [x] `dotnet test` on the solution lists tests from every test project.
- [x] Unused packages are removed from the test projects.

### Test scenarios

- **Success:** the new `CartServiceTests` test passes and asserts the resolved unit price, not just "no exception".
- **Failure:** changing `CartService` to take the client's price makes the test fail. This is the mutation check from 011-01.
- **Edge:** after a later stash merge, `Domain.Test.csproj` contains the Domain reference exactly once.
- **Security:** none. No security behaviour is touched.

### Definition of Done

- [ ] Reviewed. CI runs all the projects (011-06).
- [ ] Any deletion was approved by the owner.

### Risks and notes

- **Merge conflict with the stash.** Bringing in the payments stash (D8) also adds the Domain reference to `Domain.Test.csproj`. Doing both separately risks a conflict, or a duplicated `ProjectReference`, which gives a build warning or error. Do whichever lands first, and have the second one resolve against it.
- Small task. Do it early, because 011-04 and every Domain unit test in P0 depend on it.
- **Implemented (2026-12-26, uncommitted).** No project was deleted, so no 🔒 approval was needed.
  - `Domain.Test.csproj`:
    - adds the `Domain` reference, written exactly as in the stash;
    - adds `<Using Include="Xunit" />`;
    - drops `BCrypt.Net-Next` and `JwtBearer`.
  - `Sheard.Test.csproj`: option (a). It is now a test project referencing `Sheard`.
  - `Data.Test.csproj`:
    - adds `<Using Include="Xunit" />`;
    - drops BCrypt, JwtBearer, EF Design, EF Relational, Npgsql and `Testcontainers.PostgreSql`. The EF and Npgsql packages still arrive through `Data`.
    - A container package comes back with 004-01 or 011-02 if `Data.Test` gets database tests.
  - New `Domain.Test/Carts/CartServiceTests.cs`, with 2 tests:
    - the variant price wins;
    - the product price is the fallback.
    - Both assert the `UnitPrice` that `CartService` hands to `Create`.
  - New `Sheard.Test/ListingOptionsTests.cs`, with 1 test: the defaults are page size 10 and descending order.
  - New `Data.Test/ApplicationDbContextModelTests.cs`, with 4 tests:
    - They cover the unique indexes and filters for Inventory, CartItem, Coupon and Order.
    - They read EF's design-time model, which `dotnet ef migrations add` generates from.
    - No database connection is opened.
- **Results.**
  - Domain.Test 2/2, Sheard.Test 1/1, Data.Test 4/4, RestApi.Test 57/57.
  - The solution builds with 0 errors.
- **Review.** All 13 reviewer mutations were caught: 5 on `CartService`, 2 on `ListingOptions`, 6 on the model. The first round found a false code comment and missing final newlines. Both were fixed and re-reviewed.
- **Left for later.**
  - The page-size cap test in `Sheard.Test` comes with 010-04, because the cap does not exist yet. *(Added by 010-04, 2026-12-26: 16 new cases in `ListingOptionsTests`.)*
  - The model test checks the model code, not the migration files. The reviewer found 0 differences against the latest snapshot.

---

## STORE-P0-011-04: Tests for the existing critical paths

| Field | Value |
|---|---|
| Task ID | STORE-P0-011-04 |
| Title | Tests for the existing critical paths |
| Priority | P0 · launch gate |
| Type | Testing |
| Status | BLOCKED: after 011-02 |
| Gate | Yes |
| Approval | — |

### Problem description

Some behaviour already works and is not being changed by any P0 task, but has no test at all: server-side cart pricing, coupon discount maths, order totals, payment transitions, and who may call which endpoint. If a P0 change breaks it, nothing notices.

This task covers exactly that gap. It must not duplicate tests owned by other tasks:

- checkout atomicity: 003-05
- overselling: 004-05
- order transitions: 009-06
- auth flows: P0-07
- registration: P0-06

### Current implementation

- ✅ **No Domain test exists** on `main` (011-03).
- ✅ **What needs locking in:**
  - **Cart pricing.** The unit price is resolved on the server, from the variant price with a fallback to the product price (`CartService.ResolveUnitPrice` in [CartService.cs](../../../StoreBackend/Domain/Carts/Services/CartService.cs)).
  - **Coupons.** The discount rounds to 2 decimals, away from zero ([CouponService.cs](../../../StoreBackend/Domain/Coupons/Services/CouponService.cs) and `Coupon.cs`). The usage limit is consumed atomically by `TryConsume` ([CouponsRepository.cs:171-185](../../../StoreBackend/Data/Coupons/CouponsRepository.cs#L171-L185)).
  - **Order totals** in `OrderService.Checkout` ([OrderService.cs:124-125](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L124-L125)).
  - **Payments.** Status moves Pending → Paid or Failed, and Paid → Refunded ([PaymentService.cs](../../../StoreBackend/Domain/Payments/Services/PaymentService.cs)).
  - **Order ownership.** Users read only their own orders (`UserOwnerOrAdminPolicy` on `GET /api/orders/{id}`). The audit found no IDOR, and nothing keeps it that way.
- ✅ **Authorization rules are spread over 37 role attributes** (P0-07 parent). The coupon-preview bug (007-10) shows that stacked attributes are easy to get wrong.

### Required changes

- **Domain unit tests** (Moq, in `Domain.Test`):
  - cart price resolution;
  - coupon percentage and fixed discounts, rounding, cap at the subtotal, inactive or expired codes;
  - `EnsureAmountsAreConsistent`;
  - order number format `ORD-yyyyMMdd-XXXXXXXX` and the retry on collision;
  - the payment transition table.
- **Integration tests** (011-02 harness):
  - **Authorization matrix.** Every controller action against anonymous, `User` and `Admin`, with the expected status. Generate the list of actions by reflection, so that a new endpoint without an entry fails the test.
  - **Ownership.** User A cannot read user B's order, payment, shipment or cart, and gets 404 or 403 as documented.
  - **Checkout happy path end to end.** Assert the database rows (order, items, payment Pending, shipment Pending, cart emptied), not only the 201.
  - **Coupon usage limit.** With a limit of 1, two sequential checkouts using the code give one success and one `CouponUsageLimitReachedException` (409).
- Every test asserts outcomes (values, rows, bodies). Calls on mocks may be asserted only in addition.

### Detailed implementation steps

1. Write the Domain tests per service in `Domain.Test/<Module>/` (new).
2. Write `RestApi.Test/Integration/AuthorizationMatrixTests.cs` (new).
   - Enumerate the controller actions through `EndpointDataSource` in the test host.
   - Compare them with a table in the test that states the expected status per role.
3. Write `OwnershipTests.cs` and `CheckoutHappyPathTests.cs` (new).
4. Run the 011-01 mutation check on each new test, and record the result in the audit table.
5. Where a P0 task will change a behaviour (shipping fee, currency, transitions), assert today's behaviour and add a comment that names the task that will change it.

### Affected files or modules

- New (proposed): `StoreBackend/Domain.Test/{Carts,Coupons,Orders,Payments}/*Tests.cs` and `StoreBackend/RestApi.Test/Integration/{AuthorizationMatrix,Ownership,CheckoutHappyPath}Tests.cs`.
- Read-only references: the services and controllers listed above.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** 011-02 (harness), 011-03 (`Domain.Test` wiring).
- **Soft:** if the stash is merged (D8), its `Domain.Test/Payments/*` tests overlap the payment-transition tests here. Audit them (011-01) and reuse them instead of writing duplicates.
- **Decisions:** none.

### Acceptance criteria

- [ ] Every behaviour listed under "Required changes" has at least one test that fails when the behaviour is broken (mutation result recorded).
- [ ] The authorization matrix covers 100% of the controller actions and fails when an action is added without an entry.
- [ ] The checkout happy-path test asserts the rows in all five affected tables.

### Test scenarios

- **Success:** each happy path listed above.
- **Failure:**
  - Expired or inactive coupon.
  - Coupon at its usage limit.
  - A `User` calling an Admin action (403).
  - Anonymous calling any protected action (401).
- **Edge:**
  - A percentage discount that rounds at the half (for example 12.345 becomes 12.35).
  - A discount larger than the subtotal.
  - A variant without a price falls back to the product price.
- **Security:**
  - IDOR on orders, payments, shipments and carts.
  - Role-attribute stacking, which would have caught 007-10.
  - A token with role `admin` (lower case) is refused.

### Definition of Done

- [ ] Reviewed. Green in CI.
- [ ] The mutation results are in the 011-01 table.

### Risks and notes

- The authorization matrix must be updated in the same PR whenever an endpoint is added. That is intended: it forces a decision about who may call it.
- **From the 011-01 test audit (2026-12-26, [test-audit.md](../../testing/test-audit.md)):** three backend mutations went unnoticed. (1) `ExceptionHandlingPipelineTests` builds its own app, so removing `app.UseExceptionHandler()` from `Program.cs` leaves all 6 cases passing: load the real `Program` (needs 011-02). (2) A constant trace-id value passes `Ties_a_withheld_failure…`: assert that the header matches the logged id. (3) Removing the hung-up-caller branch passes `Says_nothing_to_a_caller_that_has_already_hung_up`: assert the status. Also cover the exception types in `DomainExceptionStatusMap` that have no status test, and `OrderService`.

---

## STORE-P0-011-05: Frontend lint and test review

| Field | Value |
|---|---|
| Task ID | STORE-P0-011-05 |
| Title | Frontend lint and test review |
| Priority | P0 · launch gate |
| Type | Testing, Frontend |
| Status | APPROVED (uncommitted). Developer 2; independent review PASS by Reviewer 2 (2026-12-26, 2 rounds). Awaiting the owner's commit approval |
| Gate | Yes |
| Approval | — |

### Problem description

The frontend has no linter, so `debugger;` statements and `console.log` reached the codebase, and nothing stops them coming back after 010-07 removes them. Its 226 tests have never been reviewed against the owner's rule, and the session, auth-store and guard code that protects admin pages has no tests.

### Current implementation

- ✅ **No linter.** No ESLint configuration file and no `lint` script ([package.json:4-10](../../../Store-frontend/package.json#L4-L10)).
- ✅ **Debug statements:**
  - `debugger;` at [header.ts:92](../../../Store-frontend/src/app/core/layout/header/header.ts#L92), [product-variants.ts:61](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts#L61) and [product-variants.ts:91](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts#L91).
  - `console.log` at [product-variants.ts:62](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts#L62).
  - 010-07 removes them.
- ✅ **Specs.** 23 spec files with 226 cases. No spec for `core/services/common/auth-store.ts`, `core/services/common/session.ts`, `core/guards/auth-guard.ts` or `core/guards/admin-guard.ts`.
- ✅ **Project rules.** The frontend requires AXE and WCAG AA compliance, OnPush, signals and native control flow ([Store-frontend/.claude/CLAUDE.md](../../../Store-frontend/.claude/CLAUDE.md)). None of this is checked automatically.

### Required changes

- Add `angular-eslint` (flat config `eslint.config.js`) with these rules:
  - `no-debugger: error` and `no-console: error`, allowing `console.error` if wanted;
  - the `@angular-eslint/template/accessibility` rule set;
  - `@angular-eslint/prefer-on-push-component-change-detection`;
  - `@angular-eslint/template/prefer-control-flow`.
- Add a `lint` script.
- Review the frontend specs with the 011-01 method. Its table already lists `auth-interceptor.spec.ts` (email-shaped username) and `checkout.spec.ts` (`shippingAmount: 0`, `$` strings).
- Add specs for both guards. `auth-store` and `session` specs come with 007-09; if 007-09 is not scheduled first, write them here.

### Detailed implementation steps

1. Add `angular-eslint` and `eslint` as dev dependencies, following the angular-eslint setup for Angular 21 (`ng add angular-eslint`). Commit the generated `eslint.config.js` and the `lint` target in `angular.json`.
2. Turn on the rules above.
3. Run lint and fix or justify each finding.
   - If 010-07 has not landed, the debug statements fail lint. Land 010-07 first, or in the same PR.
   - Do not bulk-disable rules. Each justified disable carries a comment.
4. Write `auth-guard.spec.ts` and `admin-guard.spec.ts` (new):
   - A signed-out visitor is redirected to `/login` with `returnUrl`.
   - A signed-in non-admin hitting an admin route is redirected.
   - An admin passes.
5. Review the specs: fill in the frontend half of the 011-01 table, and apply the actions with no other owner.
6. Change `auth-interceptor.spec.ts` to use a username without `@`, together with 007-02.

### Affected files or modules

- [Store-frontend/package.json](../../../Store-frontend/package.json) and [Store-frontend/angular.json](../../../Store-frontend/angular.json).
- New (proposed): `Store-frontend/eslint.config.js`, `Store-frontend/src/app/core/guards/auth-guard.spec.ts` and `admin-guard.spec.ts`.
- Existing spec files, per the review's actions.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** 011-01 (review method). 010-07 (debug statements removed). 007-02 and 007-09 (the auth specs change with them).
- **Decisions:** none.

### Acceptance criteria

- [x] `npm run lint` exits 0 on `main`, and fails on a branch that adds `debugger;`. *(Proved in a scratch copy, not on a branch.)*
- [x] Both guards have specs covering allow and redirect, including `returnUrl`.
- [x] Every frontend test has a row in the audit table. *(307 of 307.)*

### Test scenarios

- **Success:** lint passes; the guard specs pass.
- **Failure:** adding `console.log` or `debugger;` makes lint fail. A template `<img>` without `alt` fails the accessibility rule.
- **Edge:** the admin guard with an expired access token. *(Corrected 2026-12-26, after the code was read during 011-05.)*
  - Neither guard checks `exp` or refreshes, so an expired token still passes the guard.
  - The session is cleared only when an API call gets a 401 and its refresh is refused. The next navigation then redirects to `/login`.
  - A signed-in non-admin on an admin route is also sent to `/login`, not to a forbidden page.
  - The specs pin this behaviour (`admin-guard.spec.ts`). It is a UX gap, not a data exposure, because the API rejects the expired token.
- **Security:** the admin guard is a UX gate only. The test must not imply it protects data; the backend role check does.

### Definition of Done

- [ ] Reviewed. Lint and tests are green in CI (011-06). *(Reviewed: yes. CI comes with 011-06.)*
- [ ] The audit rows are committed. *(Not committed; awaiting the owner.)*

### Risks and notes

- The first lint run on an existing codebase usually finds many template accessibility issues. Fix the errors that affect real users first. Record any temporary rule downgrades with an owner and a date.
- **Gap found during 010-07 review (2026-12-26):** no spec checks that a signed-out visitor does not see the header's "Orders" link. When the reviewer removed the signed-in check from `navItems` in [header.ts](../../../Store-frontend/src/app/core/layout/header/header.ts), all 248 tests still passed. Add a header spec for it as part of the spec review. The admin-only check is already covered by `admin-orders-access.spec.ts`.
- **From the 011-01 test audit (2026-12-26, [test-audit.md](../../testing/test-audit.md)):** the audit marks frontend rows weak with owner 011-05. Strengthen them, including the header "Orders" link for a signed-out visitor, `toast-host.spec.ts` "dismisses from the keyboard", the half of `inventories.spec.ts:149` that is never asserted, and retry specs for the inventory and users pages. Guard and session-store specs are already in this task.
- **Implemented (2026-12-26, uncommitted).** Developer 2; Reviewer 2; 2 review rounds.
  - **ESLint:**
    - Added with `ng add angular-eslint@21`: `eslint.config.js`, a `lint` target in `angular.json` and a `lint` script.
    - New devDependencies: angular-eslint 21.4.0, eslint 10.17.0, @eslint/js 10.0.1 and typescript-eslint 8.59.2. They add 125 packages, all dev-only.
    - Every generated rule set is kept, including template accessibility. Added: `no-debugger` and `no-console` (which allows `console.error`), both as errors; OnPush is required; the new control flow is required.
  - **First lint run:** 4 findings, all fixed or justified. There are 3 inline disables, each on the next line only, for one rule, with a reason. `aria-relevant="additions text"`, which is the ARIA default, was removed from the toast host. The reviewer found no hidden accessibility defect.
  - **New specs** (59 cases): `auth-guard`, `admin-guard`, `auth-store`, `session` and `header`. They test current behaviour; 007-09 extends `auth-store` and `session`.
  - **The 011-01 rows owned here are done,** including the header “Orders” link for signed-out visitors, the toast keyboard close through the real button, the inventory blank box, and the inventory and users retry buttons.
  - [docs/testing/test-audit.md](../../testing/test-audit.md) has 371 rows. Frontend: 307 (287 verify, 11 weak, 9 misleading).
- **Results.**
  - `npm run lint` exits 0.
  - The frontend has 307/307 tests in 30 files.
  - The build succeeds with the 4 existing SCSS budget warnings.
  - `npm ci` works from the lockfile.
  - The reviewer ran 52 mutations; 51 were caught, and the one that survived changes no behaviour.
- **Follow-ups, not P0:**
  - The guards ignore token expiry (see the corrected Edge line above).
  - `prettier --check` warns on 28 existing files. Formatting is not part of the lint gate.
  - `typescript-eslint` could use `^8.59.2` to remove a duplicate 8.x copy.

---

## STORE-P0-011-06: CI pipeline on GitHub Actions

| Field | Value |
|---|---|
| Task ID | STORE-P0-011-06 |
| Title | CI pipeline on GitHub Actions |
| Priority | P0 · launch gate |
| Type | DevOps |
| Status | APPROVED (uncommitted), local part. Developer 2; independent review PASS by Reviewer 2 (2026-12-26, 2 rounds). Owner steps open: open the PR, show red runs, add required checks. Secrets job comes with 001-05. Awaiting the owner's commit approval |
| Gate | Yes |
| Approval | — |

### Problem description

Nothing builds or tests the code automatically. A broken build, a failing test or a committed secret is found only when someone happens to run things locally. The stash shows that tests can go unrun for months: 129 of them never ran.

### Current implementation

- ✅ **No CI.** There is no `.github/` directory. The remote `origin` is on GitHub, and `main` equals `origin/main` at `91741dc`.
- ✅ **Backend.** `.NET 10` (`net10.0` in the test projects). The solution is [StoreBackend/StoreBackend.slnx](../../../StoreBackend/StoreBackend.slnx).
- ✅ **Frontend.**
  - Angular `^21.2.0` and Vitest `^4.0.8`.
  - Scripts `build` and `test` ([package.json:4-10](../../../Store-frontend/package.json#L4-L10)).
  - `packageManager` is `npm@11.8.0`, and no Node version is pinned.
- ✅ **Dockerfiles** exist for the backend ([StoreBackend/Dockerfile](../../../StoreBackend/Dockerfile)) and are used by the compose file. The backend Dockerfile changed in `91741dc` (the Kerberos library swap), so building it in CI catches breakage early.

### Required changes

Add `.github/workflows/ci.yml` (new), triggered on `pull_request` to `main` and `push` to `main`, with these jobs:

1. **backend:**
   - `actions/setup-dotnet` (10.0.x)
   - `dotnet restore StoreBackend/StoreBackend.slnx`
   - `dotnet build -c Release --no-restore`
   - `dotnet test -c Release --no-build --logger trx`
   - Upload the trx results. Testcontainers uses the runner's Docker.
2. **frontend:**
   - `actions/setup-node` with the pinned Node version and npm cache
   - `npm ci`
   - `npm run lint` (011-05)
   - the tests in single-run mode: `ng test --watch=false`; 🔶 confirm the exact flag for `@angular/build:unit-test`
   - `npm run build`
3. **secrets:** the gitleaks scan of the pull request diff and history, from 001-05. 🔶 `gitleaks-action` needs a free licence key for organisation-owned repositories but not for personal ones. Check which applies, or run the gitleaks binary directly.
4. **images** (recommended): `docker build` of the backend and frontend images, without pushing, so that Dockerfile changes are checked.

Also:

- Pin the Node version in `Store-frontend/.nvmrc` and/or `engines`, for both local work and CI.
- Publish coverage (coverlet is already referenced) as an artifact only, not as a gate (see the parent's risks).
- Give the job names stable values, so that 002-04 can mark them as required checks.

### Detailed implementation steps

1. Pick the Node LTS version that Angular 21 supports (🔶 check the Angular version-compatibility table), and write it to `.nvmrc`.
2. Write `ci.yml` with the four jobs.
   - Use `concurrency` to cancel superseded runs on the same branch.
   - Use `permissions: contents: read`.
3. Start with the tests that exist. Each later P0 task adds its tests, and CI picks them up without workflow changes.
4. Open a pull request with the workflow, and confirm that each job runs.
   - Push a throwaway commit that breaks one backend test, then one frontend test, and confirm that CI goes red.
   - Drop the throwaway commits before merging.
5. Hand the job names to 002-04 for branch protection.
6. Note in the README how to reproduce each job locally.

### Affected files or modules

- New (proposed): `.github/workflows/ci.yml` and `Store-frontend/.nvmrc`.
- [Store-frontend/package.json](../../../Store-frontend/package.json) (`engines`, optional).

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none. CI can start with today's tests.
- **Soft:**
  - 011-03, so that test projects are wired and CI is meaningful.
  - 011-05, for the lint step; add the step when lint lands.
  - 001-05, for the scan configuration.
- **Decisions:** none.
- **Downstream:** 002-04 (required checks), and every task's "green in CI".

### Acceptance criteria

- [ ] Every pull request to `main` runs all the jobs and shows their status. Owner step: the workflow has not run on GitHub yet.
- [ ] A failing test, a lint error or a detected secret turns the pull request red. Shown locally: a broken backend test, a broken frontend spec, a lint error and a type error each make the exact CI command exit non-zero (Reviewer 2). The remote demonstration is the owner's; the secret part comes with 001-05.
- [x] CI uses no repository secrets for tests. All 192 backend tests pass without any appsettings file.
- [ ] A typical run takes under 15 minutes; if it does not, record the time and the plan. Local estimate about 5 minutes with the jobs in parallel; not yet measured on GitHub. Each job has a 15-minute timeout, so a slower job fails instead of being recorded.

### Test scenarios

- **Success:** a clean pull request is green on all jobs.
- **Failure:**
  - A broken backend test makes the backend job fail.
  - A broken frontend spec makes the frontend job fail.
  - A fake credential added in a test branch makes the secrets job fail.
- **Edge:**
  - A docs-only pull request: either all jobs run, or path filters skip the code jobs, with the required checks still reporting. Path-filtered required checks can block merges; decide deliberately.
  - A pull request from a fork has no access to secrets, and none are needed.
- **Security:**
  - The workflow uses `permissions: contents: read`.
  - The third-party actions are pinned to a version or commit SHA.

### Definition of Done

- [ ] The workflow is merged and runs on `main`. Owner step.
- [ ] Each failure path was demonstrated once. Locally yes (backend test, frontend spec, lint, build); on GitHub it is the owner's step; the secret path comes with 001-05.
- [x] The job names were handed to 002-04: `backend`, `frontend`, `images`, later `secrets`.
- [x] Local reproduction steps are documented ("Reproduce CI locally" in the root `README.md`).

### Risks and notes

- **Testcontainers on CI pulls `postgres:15` on each run.** That is acceptable, and it can be cached later if it is slow.
- **This is the first outward-facing automation.** It runs on GitHub's infrastructure using the repository's code. No production credentials are involved.
- **Implemented (2026-12-26, Developer 2; Reviewer 2 PASS in round 2).**
  - New `.github/workflows/ci.yml`. It runs on pull requests to `main` and pushes to `main`, with `permissions: contents: read` and checkouts without persisted credentials. Jobs `backend` (restore, Release build, tests with trx and coverage uploaded even on failure), `frontend` (`npm ci`, lint, `npm test -- --watch=false`, build) and `images` (Docker builds of both images, no push, no login). 15-minute timeouts, no path filters.
  - Actions pinned to commit SHAs checked with `git ls-remote`: checkout v7.0.1, setup-dotnet v6.1.0, setup-node v7.2.0, upload-artifact v7.0.2.
  - Concurrency: a newer push to a pull request cancels the older run. Every push to `main` gets its own group (the commit SHA), because GitHub replaces a pending run in a shared group, which would leave a commit with no result.
  - New `Store-frontend/.nvmrc` (24.13.1, within the engines ranges of Angular 21.2, Vitest and ESLint). `package.json` has no `engines` field, because adding one would rewrite the lockfile.
  - "Reproduce CI locally" section added to the root `README.md`.
- **Open:** the secrets job (001-05). The owner opens the pull request, shows a red run, and adds the required checks (002-04). The images job was checked only statically, because Docker is not running here. The frontend image uses `node:22-alpine` while `.nvmrc` says 24; align them in 001-05 or later.
- **Sequencing:** land 001-03 part A before, or together with, the merge of this workflow. Until then a failing ErrorHandling test could print the real Cloudinary key or database password into the job log and the uploaded test results.

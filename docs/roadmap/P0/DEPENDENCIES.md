# P0 dependencies

This file answers five questions about the P0 tasks:

1. Which tasks can start now?
2. Which tasks wait on others, and why?
3. Which tasks can run in parallel?
4. Which tasks gate the launch?
5. How do P0.3, P0.4, P0.5, P0.9 and P0.11 fit together?

Task titles and statuses are in [README.md](README.md). Short IDs such as `003-02` stand for `STORE-P0-003-02`.

## Rules used

- **Hard dependency.** The task cannot be built or cannot be correct until the other task is done. Every hard dependency below states its reason.
- **Soft dependency.** An ordering preference, not a blocker. It is usually there because two tasks edit the same method or file, and doing them in sequence avoids a painful merge. A soft dependency can be ignored if two people coordinate.
- **Decision.** The owner must answer a question first (D1–D14 in the README). A task that is waiting on a decision is not waiting on code.
- **No artificial dependencies.** A test task never blocks starting the feature it tests. It blocks only calling that feature done. The section [Dependencies deliberately not added](#dependencies-deliberately-not-added) lists the links that look natural but were left out.

## Tasks that can start now

These 28 child tasks have no hard dependency and no blocking decision.

| Area | Tasks |
|---|---|
| Secrets | 001-01 |
| Git | 002-01 (what is left of it: the work is committed as `91741dc`; a build and test check and D9 remain), 002-02, 002-04 (branch clean-up; the required checks wait for CI) |
| Checkout and stock | 003-01, 003-04, 004-01, 004-02 (check existing data first) |
| Auth | 007-01, 007-02, 007-03, 007-04, 007-05, 007-06, 007-07, 007-08, 007-09, 007-10 |
| Admin orders | 008-01 (the list page uses the existing `GET /api/orders`) |
| Production | 010-03, 010-04, 010-05, 010-07 |
| Tests and CI | 011-01, 011-02, 011-03, 011-05, 011-06 |

Two items are urgent even though they are short. 001-01 followed by 001-02 (rotation) protects the leaked credentials. 002-02 protects the 6,735 stashed lines, the only work still outside a commit.

## Tasks waiting on a decision

| Decision | Waiting directly | Waiting through another task |
|---|---|---|
| D1 currency | 012-01 | 012-02, 012-03, 012-04; the display part of 005-05 |
| D2 shipping pricing | 005-01 | 005-02, 005-03, 005-04, 005-05 |
| D3, D4 identity | 006-01 | 006-02, 006-03, 006-04 |
| D5 lifecycle | 009-01 | 009-03, 009-04, 009-05, 008-02, 008-03, 008-04 |
| D6 returns | 009-05 | — |
| D7 reserved quantity | 004-03 | — |
| D8 payments work | 002-03 | — |
| D9 `docs.rar` | part of 002-01 | — |
| D10 history purge | 001-06 | — |
| D11 hosting | 010-02, 010-06, 010-08 | — |
| D12 first admin | 006-05 | — |
| D13 single session | scope of 007-02 | — |
| D14 rotation timing | 001-02 | — |

D13 does not stop 007-02 from starting. The recommended default, which keeps one session per user, needs no change to that part.

## Every hard and soft dependency

Child tasks not listed here have none.

| Task | Hard | Soft | Why |
|---|---|---|---|
| 001-02 Rotate credentials | 001-01 | — | You cannot rotate what you have not listed. |
| 001-03 Move secrets out of config | 001-01 | — | Needs the list of keys to move. It can run alongside 001-02. When deploying, put the new values in the environment before removing the old ones from the files. |
| 001-04 Fail fast on config | 001-03 | — | It validates the keys in their new location and under their names (`Jwt:SecretKey`, not the stray `Jwt:Key`). |
| 001-05 Images and scanning | 001-03 | 011-06 | An image stops carrying secrets only once the files stop holding them. The scanner can run locally before CI exists. |
| 001-06 History purge | 001-02, 002-02 | — | A purge without rotation protects nothing. Rewriting history while the stash points at old commits risks losing that work. |
| 002-03 Fate of payments work | 002-02 | — | Decide only once the work is safe on a named branch. |
| 002-04 Branches and protection | — | 011-06 | Deleting merged branches needs nothing. "Require status checks" needs the CI checks to exist. Deleting the local `PaymentsMethods` branch does not endanger the stash, because the stash is its own ref. |
| 003-02 Checkout in one transaction | 003-01, 004-01 | — | Needs the transaction port. It also needs the atomic reserve, because a transaction alone does not stop two checkouts reading the same stock. See the focus section. |
| 003-03 Serialize per cart | 003-02 | — | The cart lock is taken inside the checkout transaction. |
| 003-05 Failure-injection tests | 003-02, 003-03, 011-02 | — | Tests the transaction, on real PostgreSQL. |
| 004-04 Deletion and settle guards | 004-01 | — | The settle guard lives inside the new atomic settle method. |
| 004-05 20 against 10 | 004-01, 003-02, 011-02 | — | See the focus section. Both fixes are needed to pass. |
| 005-02 Governorate field | 005-01 | — | The list of valid governorates is part of D2. |
| 005-03 Rates and fee | 005-01 | — | The rates are D2. |
| 005-04 Fee at checkout | 005-02, 005-03 | 003-02 | Needs the field and the rates. Soft on 003-02 because both rewrite `OrderService.Checkout`. |
| 005-05 Quote on checkout page | 005-04 | 012-02 | Needs the quote API. The currency display follows D1. |
| 006-02 User model | 006-01 | — | Fields and unique keys follow D3. |
| 006-03 Register endpoint | 006-02, 007-05, 007-07 | 007-06 | A public anonymous endpoint must not ship while the rate limiter counts every client as the nginx proxy, or while two requests can create the same username. It uses the role constant from 007-06 if that exists; otherwise it hard-codes `"User"`. |
| 006-04 Register page | 006-03 | — | Needs the endpoint. |
| 006-05 First admin | D12 | 007-06 | Uses the role constant if it exists. |
| 007-05 Rate limit behind nginx | — | 010-01 | The code change needs nothing. But the "cannot be spoofed" criterion holds only once the backend port (published as `8080:8080` today) is closed, which 010-01 does, or nginx gets a pinned IP that `KnownProxies` names. A client that reaches the backend directly through the published port appears to come from the Docker gateway, inside the Docker network range. (The earlier soft dependency on 002-01 is met: the nginx proxy was committed in `91741dc`.) |
| 007-09 Session across tabs | — | 007-02 | They touch the same frontend auth files. |
| 008-02 Allowed next statuses | 009-01 | 009-02 | It exposes the confirmed rules. |
| 008-03 Admin details and actions | 008-02 | 008-01 | Buttons come from the API, not from rules copied into the UI. |
| 008-04 Tracking entry | 008-03 | 009-04 | It is a section of the details page. Whether that section may also change the shipment status depends on 009-04 (who owns the shipment state). The tracking number itself does not. |
| 009-02 Atomic transitions | 003-01, 004-01 | — | Needs the transaction port and the atomic release and settle. |
| 009-03 Payment guards | 009-01 | 009-02 | The rules are D5. It edits the same method as 009-02. |
| 009-04 Shipment sync | 009-01 | 009-02 | Same reason. |
| 009-05 Returns | 009-01, 009-04 | — | Builds on the decision about who owns the shipment state. |
| 009-06 Transition tests | 009-02, 011-02 | — | Grows as 009-03, 009-04 and 009-05 land. |
| 010-01 Production profile | 001-03 | — | The profile reads secrets from the environment, which needs 001-03. |
| 010-06 nginx edge | D11 | 007-05 | Forwarded headers must agree on both sides. |
| 010-08 Backups | D11 | 010-01 | — |
| 011-04 Critical-path tests | 011-02, 011-03 | — | Needs the harness and `Domain.Test` wired to `Domain`. |
| 011-05 Frontend lint and review | — | 011-01 | The review uses the audit's method. |
| 011-06 CI | — | 011-03 | CI can start with the tests that exist today. Fixing the wiring makes it meaningful. |
| 012-02 Frontend currency | 012-01 | — | — |
| 012-03 Backend precision | 012-01 | — | — |
| 012-04 Convert prices | 012-01, 012-03 | — | Converts data into the new precision. |

## Focus: how P0.3, P0.4, P0.5, P0.9 and P0.11 relate

```mermaid
flowchart LR
  T004_01["004-01<br/>Atomic stock operations"]
  T003_01["003-01<br/>Transaction port"]
  T003_02["003-02<br/>Checkout in one transaction"]
  T003_03["003-03<br/>Serialize per cart"]
  T004_05["004-05<br/>20 checkouts vs 10 units"]
  T003_05["003-05<br/>Failure-injection tests"]
  T005_04["005-04<br/>Server fee at checkout"]
  T009_02["009-02<br/>Atomic transitions"]
  T009_06["009-06<br/>Transition tests"]
  T011_02["011-02<br/>PostgreSQL test harness"]
  D2(["D2 shipping pricing"])
  D5(["D5 lifecycle"])

  T004_01 --> T003_02
  T003_01 --> T003_02
  T003_02 --> T003_03
  T003_02 --> T004_05
  T004_01 --> T004_05
  T011_02 --> T004_05
  T003_03 --> T003_05
  T011_02 --> T003_05
  T003_01 --> T009_02
  T004_01 --> T009_02
  T009_02 --> T009_06
  T011_02 --> T009_06
  D2 --> T005_04
  T003_02 -. soft .-> T005_04
  D5 --> T009_03["009-03 / 009-04<br/>Payment and shipment rules"]
  T009_02 -. soft .-> T009_03
```

**P0.4 and P0.3 must land together to pass the 20-against-10 test.** Each fix alone fails it:

- **004-01 without 003-02.** `TryReserve` becomes atomic, so exactly 10 reservations succeed. But `Checkout` creates the order and its items before it reserves stock ([OrderService.cs:111-154](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L111-L154)), each step committed on its own. The 10 losing attempts would leave 10 orders without a reservation. The test counts 20 orders, not 10.
- **003-02 without 004-01.** The checkout becomes all-or-nothing, but the reservation is still a read-modify-write ([OrderService.cs:386-396](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L386-L396)). Under PostgreSQL's default READ COMMITTED isolation, two transactions can read the same `ReservedQuantity` and both write `+1`. More than 10 orders succeed, and the reserved count ends up wrong.
- **Both together.** The conditional `UPDATE … WHERE quantity - reserved_quantity >= @q` refuses the 11th unit, the refusal rolls the whole transaction back, and nothing is left behind.

So 004-01 is the root of the chain. Start it on day one, alongside 003-01, which does not depend on it. 003-02 joins the two.

**P0.5 is independent in logic but shares a method.** The shipping fee (005-03) is a separate calculation with its own data, blocked only by D2. Only 005-04 touches the checkout total in `OrderService.Checkout` (`TotalAmount = subtotal - discount + checkoutParams.ShippingAmount`, [OrderService.cs:124-125](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L124-L125)). It is soft-dependent on 003-02 so that the transaction rewrite of that method lands first. Do not make P0.5 wait for P0.3 any further than that.

**P0.9 reuses P0.3's port and P0.4's operations.** `Transition` releases or settles stock, updates the order and syncs payment and shipment as separate commits ([OrderService.cs:275-332](../../../StoreBackend/Domain/Orders/Services/OrderService.cs#L275-L332)). 009-02 wraps that in the transaction port (003-01) and switches to the atomic release and settle (004-01). It adds a compare-and-set on the status so that two concurrent cancels cannot release the same reservation twice. 009-02 does not wait for 003-02: checkout and transitions are different methods. The payment and shipment rules (009-03, 009-04) wait on D5, not on code.

**P0.11 gates "done", not "start".** The EF Core InMemory provider already referenced by `RestApi.Test` cannot run transactions, row locks or `ExecuteUpdateAsync`. So the 20-against-10 test, the failure-injection tests and the concurrent-cancel test can only be meaningful on real PostgreSQL. That makes 011-02, the Testcontainers harness (the `Testcontainers.PostgreSql` package is already referenced but not used), a hard dependency of 003-05, 004-05 and 009-06. No P0.3, P0.4 or P0.9 implementation task waits for it. Start 011-02 in wave 1 so that it is ready when 003-02 is.

## Parallel tracks

With several people, these tracks can run side by side. Arrows are hard dependencies inside a track. The `↔` points are where tracks meet.

| Track | Sequence | Meets other tracks at |
|---|---|---|
| A. Orders core (backend) | 004-01 and 003-01 (parallel) → 003-02 → 003-03; then 009-02 → 009-03 / 009-04 → 009-05; 004-03 and 004-04 alongside | ↔ 011-02 for the proof tests; ↔ 005-04 after 003-02 |
| B. Auth (backend and frontend) | 007-01, 007-02 with 007-08, 007-03, 007-04, 007-06, 007-07, 007-10 (all parallel) → 007-05, 007-09 → 006-02 → 006-03 → 006-04; 006-05 | ↔ D3, D12 |
| C. Ops | 001-01 → 001-02 and 001-03 → 001-04, 001-05, 010-01; 010-03, 010-04, 010-05, 010-07; 010-02, 010-06, 010-08 after D11; 002-01, 002-02 at once | ↔ 011-06 for scanning and branch protection |
| D. Frontend features | 008-01 → (after 008-02) 008-03 → 008-04; 005-05; 012-02; 006-04 | ↔ backend APIs from tracks A and B |
| E. Tests and CI | 011-01, 011-02, 011-03, 011-06 (parallel) → 011-04, 011-05; then 003-05, 004-05, 009-06 as their features land | ↔ every track |

## Launch gates

All 12 parent tasks gate a public launch. At child level, every task marked "Gate: Yes" in the README must be done. The non-gating children are:

- 001-06: the history purge. Rotation is the gate.
- 002-02, 002-03 and 002-04.
- 007-03, 007-08, 007-09 and 007-10.
- 008-04.

Gates that are easy to miss:

1. **001-02, rotation.** Removing secrets from the files is not enough. Values committed since `5d19dc9` (2026-04-22) must be treated as public.
2. **004-05 green in CI.** It is the only test that proves overselling is fixed.
3. **007-05, rate limiting behind nginx.** Once the nginx proxy committed in `91741dc` is deployed, every client shares the proxy's IP. The auth limiter (5 per minute per IP) would then become 5 logins per minute for the whole site.
4. **010-02, migrations and seeding.** They run on every start today ([Program.cs:104-105](../../../StoreBackend/RestApi/Program.cs#L104-L105)), including `CatalogSeeder` on a production database.
5. **006-05, the first admin.** A new production database has no administrator, and no API path creates one.

## Dependencies deliberately not added

These links look natural, but adding them would only slow the work.

- **P0.8 does not wait for P0.9 to start.** The admin list page (008-01) uses the existing `GET /api/orders`. Only the action buttons wait for the rules.
- **P0.7 does not wait for P0.6.** The auth fixes protect the existing admin and user accounts today.
- **P0.11 does not block starting any feature.** Tests block "done".
- **P0.5 does not wait for P0.3**, beyond the soft order of the one shared method.
- **P0.12 frontend (012-02) does not wait for backend precision (012-03).** Both wait for D1 only.
- **002-04 (branch clean-up) does not wait for 002-02.** The stash does not depend on the `PaymentsMethods` branch; both branches are already merged into `main`.
- **010-03, 010-04, 010-05 and 010-07 do not wait for 001.** They change no secret handling.
- **006-05 (first admin) does not wait for registration (006-03).** It is a separate, server-side path.

## Parent-level view

```mermaid
flowchart TD
  P01["P0.1 Secrets"]
  P02["P0.2 Git"]
  P03["P0.3 Atomic checkout"]
  P04["P0.4 Inventory concurrency"]
  P05["P0.5 Server shipping"]
  P06["P0.6 Registration"]
  P07["P0.7 Auth security"]
  P08["P0.8 Admin orders"]
  P09["P0.9 State transitions"]
  P10["P0.10 Production hardening"]
  P11["P0.11 Tests and CI"]
  P12["P0.12 Currency"]

  P04 --> P03
  P03 -. soft .-> P05
  P03 --> P09
  P04 --> P09
  P09 --> P08
  P07 --> P06
  P01 --> P10
  P02 --> P01
  P11 -. proves .-> P03
  P11 -. proves .-> P04
  P11 -. proves .-> P09
```

The `P0.2 → P0.1` edge applies only to the optional history purge (001-06). Rotation and the config clean-up do not wait for P0.2.

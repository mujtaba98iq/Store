# P0 roadmap: critical tasks

This folder breaks the 12 P0 items from the project audit into tasks a developer can pick up and finish. P0 means the store must not take real orders from real customers until the item is done.

These documents are a plan only. Writing them changed no application code, configuration, database or git history.

- **Basis.** `main` at `91741dc` (the same as `origin/main`), inspected on 2026-12-26. `91741dc` is the owner's commit of the 55 files that were staged when this breakdown began, so the line numbers match that commit. They drift as approved tasks change the code: a "Current implementation" bullet describes the code as it was at `91741dc`, and each finished task has an "Implemented" note. Before a task is assigned, its own section is re-checked against the working tree.
- **Source.** The project audit ("Store e-commerce system — project audit", a Claude Doc). Every finding the tasks depend on was re-checked in the code for this breakdown.
- **Dependency detail.** [DEPENDENCIES.md](DEPENDENCIES.md).
- **Live status.** [TRACKER.md](TRACKER.md): status definitions, who is working on what, review rounds, the READY queue, every blocker and the questions for the owner.
- **Implementation report.** [REPORT.md](REPORT.md): what was approved, how it was checked, what blocks the rest and the owner's next steps (2026-12-26).

## How to read the task files

Each `P0-NN-*.md` file holds one parent task and all of its child tasks. Every task, parent or child, has the same 16 fields:

1. Task ID
2. Title
3. Priority
4. Type
5. Problem description
6. Current implementation
7. Required changes
8. Detailed implementation steps
9. Affected files or modules
10. API changes
11. Database changes
12. Dependencies
13. Acceptance criteria
14. Test scenarios
15. Definition of Done
16. Risks and notes

Each task also carries a Status and an Approval line.

These markers appear throughout:

| Marker | Meaning |
|---|---|
| ✅ Confirmed | Read in the code. The file and line are given. |
| 🔶 Assumption | Inferred, or not checked against running code or real data. Verify it before relying on it. |
| ⚠ Decision | A business or owner decision. The task must not go ahead on a guess. |
| 🔒 Approval | A destructive or outward-facing action that needs the owner's explicit go-ahead: rotating a live credential, applying a migration to shared data, deleting a branch on the remote, force-pushing, dropping the stash, deleting a project. |

Task IDs use `STORE-P0-NNN` for a parent and `STORE-P0-NNN-MM` for a child. "Gate" means the item must be done before the store goes live with real customers.

## Totals

| | Count |
|---|---|
| Parent tasks | 12 |
| Child tasks | 68 |
| Decisions waiting on the owner | 14 (listed [below](#decisions-waiting-on-the-owner)) |
| Child tasks that could start when this plan was written (no hard dependency, no blocking decision) | 28 |
| Child tasks waiting on a decision when this plan was written, directly or through another task | 27 |
| Live counts | See [TRACKER.md](TRACKER.md) |

## Parent tasks

| ID | File | Title | Type | Children | Status | Starts after |
|---|---|---|---|---|---|---|
| STORE-P0-001 | [P0-01-secrets.md](P0-01-secrets.md) | Remove committed secrets and rotate exposed credentials | Security | 6 | IN PROGRESS | Nothing |
| STORE-P0-002 | [P0-02-git-and-unmerged-work.md](P0-02-git-and-unmerged-work.md) | Secure the uncommitted and unmerged work | DevOps | 4 | BLOCKED | Nothing |
| STORE-P0-003 | [P0-03-atomic-checkout.md](P0-03-atomic-checkout.md) | Make checkout atomic | Backend | 5 | IN PROGRESS | 003-01 can start now; 003-02 needs 004-01 |
| STORE-P0-004 | [P0-04-inventory-concurrency.md](P0-04-inventory-concurrency.md) | Prevent overselling under concurrent checkouts | Backend, Database | 5 | BLOCKED | Nothing |
| STORE-P0-005 | [P0-05-server-side-shipping.md](P0-05-server-side-shipping.md) | Compute the shipping fee on the server | Backend | 5 | BLOCKED | ⚠ D2 shipping pricing |
| STORE-P0-006 | [P0-06-customer-registration.md](P0-06-customer-registration.md) | Let customers register, and bootstrap the first admin | Backend, Frontend | 5 | BLOCKED | ⚠ D3 identity model; 007-05 and 007-07 |
| STORE-P0-007 | [P0-07-authentication-security.md](P0-07-authentication-security.md) | Fix authentication and session security | Security | 10 | IN PROGRESS | Nothing |
| STORE-P0-008 | [P0-08-admin-order-management.md](P0-08-admin-order-management.md) | Give staff an order management screen | Frontend | 4 | IN PROGRESS | 008-01 can start now; actions need 009-01 |
| STORE-P0-009 | [P0-09-order-state-transitions.md](P0-09-order-state-transitions.md) | Keep order, payment and shipment states consistent | Backend | 6 | BLOCKED | ⚠ D5 lifecycle; 003-01 and 004-01 |
| STORE-P0-010 | [P0-10-production-hardening.md](P0-10-production-hardening.md) | Harden the production deployment | DevOps | 8 | IN PROGRESS | 001-03 for 010-01; ⚠ D11 for hosting items |
| STORE-P0-011 | [P0-11-tests-and-ci.md](P0-11-tests-and-ci.md) | Build a test suite that can be trusted, and CI | Testing | 6 | IN PROGRESS | Nothing |
| STORE-P0-012 | [P0-12-currency.md](P0-12-currency.md) | Settle the store currency | Frontend, Backend | 4 | BLOCKED | ⚠ D1 currency |

All 12 parents are P0 and all 12 gate the launch. The child table below shows which individual children gate it.

## Child tasks

"Hard" dependencies must be finished first. "Soft" dependencies are an ordering preference, usually because two tasks edit the same code; DEPENDENCIES.md explains each one.

### STORE-P0-001: Secrets

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-001-01 | Inventory the exposed secrets and where they leaked | Security | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-001-02 | Rotate every exposed credential | Security | BLOCKED: D14, rotation deferred | 001-01 | Yes | 🔒 live credentials; ⚠ D14 |
| STORE-P0-001-03 | Move secrets out of tracked configuration | Backend, DevOps | APPROVED part A (uncommitted); part B BLOCKED | 001-01 | Yes | — |
| STORE-P0-001-04 | Fail fast on missing or weak configuration | Backend | APPROVED (uncommitted) | 001-03 | Yes | — |
| STORE-P0-001-05 | Keep secrets out of images and scan for leaks | DevOps | NOT STARTED: after 001-03; image part needs Q11 | 001-03 | Yes | — |
| STORE-P0-001-06 | Decide whether to purge secrets from git history | Security | BLOCKED: closed by D10 (no history rewrite) | 001-02, 002-02 | No | ⚠ D10; 🔒 force-push |

### STORE-P0-002: Git and unmerged work

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-002-01 | Review and commit the staged work | DevOps | BLOCKED: D9 docs.rar (Q12); commit done in `91741dc` | — | Yes | ⚠ D9 docs.rar |
| STORE-P0-002-02 | Preserve the payments stash as a named branch | DevOps | BLOCKED: D8, ignore the stash | — | No | 🔒 the stash must not be dropped |
| STORE-P0-002-03 | Decide what happens to the online-payments work | Documentation | BLOCKED: D8, deferred | 002-02 | No | ⚠ D8 |
| STORE-P0-002-04 | Remove merged branches and protect main | DevOps | BLOCKED: GitHub settings and remote branch deletion | — (soft: 011-06) | No | 🔒 deleting a remote branch |

### STORE-P0-003: Atomic checkout

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-003-01 | Add a transaction port in Domain, implemented in Data | Backend | BLOCKED: Q1 Docker | — | Yes | — |
| STORE-P0-003-02 | Run checkout in one database transaction | Backend | BLOCKED: after 003-01, 004-01 | 003-01, 004-01 | Yes | — |
| STORE-P0-003-03 | Serialize concurrent checkouts of the same cart | Backend | BLOCKED: after 003-02 | 003-02 | Yes | — |
| STORE-P0-003-04 | Return 409, not 500, for database conflicts | Backend | APPROVED (owner-approved, committed `31e0ada`) | — | Yes | — |
| STORE-P0-003-05 | Checkout failure-injection tests on PostgreSQL | Testing | BLOCKED: after 003-02, 003-03, 011-02 | 003-02, 003-03, 011-02 | Yes | — |

### STORE-P0-004: Inventory concurrency

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-004-01 | Add atomic, conditional stock operations | Backend | BLOCKED: Q1 Docker | — | Yes | — |
| STORE-P0-004-02 | Enforce the stock rules with CHECK constraints | Database | BLOCKED: Q2 migration | — | Yes | 🔒 migration on shared data |
| STORE-P0-004-03 | Make admin inventory edits safe against checkouts | Backend, Database, Frontend | BLOCKED: Q1 Docker (D7 answered) | ⚠ D7 | Yes | ⚠ D7 |
| STORE-P0-004-04 | Guard inventory deletion and settlement of missing rows | Backend | BLOCKED: after 004-01 | 004-01 | Yes | — |
| STORE-P0-004-05 | Prove it: 20 parallel checkouts against 10 units | Testing | BLOCKED: after 004-01, 003-02, 011-02 | 004-01, 003-02, 011-02 | Yes | — |

### STORE-P0-005: Server-side shipping

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-005-01 | Confirm the shipping pricing rules | Documentation | BLOCKED: D2 threshold, Q13 | — | Yes | ⚠ D2 |
| STORE-P0-005-02 | Add the governorate to the shipping address | Backend, Database | BLOCKED: after 005-01; Q2 migration | 005-01 | Yes | 🔒 migration |
| STORE-P0-005-03 | Store shipping rates and compute the fee on the server | Backend, Database | BLOCKED: after 005-01; Q2 migration | 005-01 | Yes | 🔒 migration |
| STORE-P0-005-04 | Charge the server-computed fee at checkout | Backend | BLOCKED: after 005-02, 005-03 | 005-02, 005-03 (soft: 003-02) | Yes | — |
| STORE-P0-005-05 | Show the server's shipping quote at checkout | Frontend | BLOCKED: after 005-04 | 005-04 (soft: 012-02) | Yes | — |

### STORE-P0-006: Customer registration

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-006-01 | Decide the customer identity model | Documentation | BLOCKED: D3 verification, Q3, Q4 | — | Yes | ⚠ D3, D4 |
| STORE-P0-006-02 | Extend the user model for customers | Database | BLOCKED: after 006-01; Q2 migration | 006-01 | Yes | 🔒 migration |
| STORE-P0-006-03 | Add a public registration endpoint | Backend | BLOCKED: after 006-02, 007-05, 007-07 | 006-02, 007-05, 007-07 | Yes | — |
| STORE-P0-006-04 | Add the registration page | Frontend | BLOCKED: after 006-03 | 006-03 | Yes | — |
| STORE-P0-006-05 | Bootstrap the first administrator safely | Security | BLOCKED: D12 mechanism | ⚠ D12 (soft: 007-06) | Yes | ⚠ D12 |

### STORE-P0-007: Authentication security

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-007-01 | Fix the inverted logout revocation | Security | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-007-02 | Fix the refresh-token request contract | Backend, Frontend | BLOCKED: D13 needs a sessions table; Q2 migration | — | Yes | ⚠ D13 |
| STORE-P0-007-03 | Use UTC for every token timestamp | Backend | APPROVED (uncommitted) | — | No | — |
| STORE-P0-007-04 | Remove the login timing difference | Security | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-007-05 | Make auth rate limiting work behind nginx | Security, DevOps | APPROVED code part (uncommitted); compose part BLOCKED (Q11) | — (soft: 010-01) | Yes | — |
| STORE-P0-007-06 | Restrict roles to a fixed set | Security | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-007-07 | Enforce unique usernames in the database | Database | BLOCKED: Q2 migration | — | Yes | 🔒 migration |
| STORE-P0-007-08 | Remove dead auth code and the duplicated token issuing | Backend | APPROVED (uncommitted) | — | No | — |
| STORE-P0-007-09 | Keep the frontend session consistent across tabs | Frontend | APPROVED (uncommitted) | — (soft: 007-02) | No | — |
| STORE-P0-007-10 | Fix the coupon-preview authorization | Backend | APPROVED (uncommitted) | — | No | — |

### STORE-P0-008: Admin order management

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-008-01 | Admin orders list page | Frontend | APPROVED (owner-approved, committed `31e0ada`) | — | Yes | — |
| STORE-P0-008-02 | Return the allowed next statuses with each order | Backend | BLOCKED: D5 open parts | 009-01 | Yes | — |
| STORE-P0-008-03 | Admin order details with status actions | Frontend | BLOCKED: after 008-02 | 008-02 | Yes | — |
| STORE-P0-008-04 | Enter shipment tracking from the order screen | Frontend | BLOCKED: after 008-03 | 008-03 (soft: 009-04) | No | — |

### STORE-P0-009: Order state transitions

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-009-01 | Confirm the order lifecycle rules | Documentation | BLOCKED: D5, D6 open parts (Q5–Q8) | — | Yes | ⚠ D5 |
| STORE-P0-009-02 | Make order transitions atomic and race-safe | Backend | BLOCKED: after 003-01, 004-01 | 003-01, 004-01 | Yes | — |
| STORE-P0-009-03 | Check the payment state before moving an order | Backend | BLOCKED: after 009-01 | 009-01 (soft: 009-02) | Yes | — |
| STORE-P0-009-04 | Keep the shipment in step with the order | Backend | BLOCKED: after 009-01 | 009-01 (soft: 009-02) | Yes | — |
| STORE-P0-009-05 | Handle returned and refused shipments | Backend | BLOCKED: after 009-01, 009-04; D6 | 009-01, 009-04 | Yes | ⚠ D6 |
| STORE-P0-009-06 | Transition-matrix tests | Testing | BLOCKED: after 009-02, 011-02 | 009-02, 011-02 | Yes | — |

### STORE-P0-010: Production hardening

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-010-01 | Production profile for the deployment | DevOps | BLOCKED: Q11 deployment; after 001-03 | 001-03 | Yes | — |
| STORE-P0-010-02 | Run migrations and seeding as explicit steps | Backend, DevOps | BLOCKED: D11 deferred | ⚠ D11 | Yes | ⚠ D11 |
| STORE-P0-010-03 | Hide the API documentation in production | Backend | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-010-04 | Enforce request limits: page size and upload size | Backend, DevOps | APPROVED code part (uncommitted); nginx part BLOCKED on Q11 | — | Yes | — |
| STORE-P0-010-05 | Harden the backend container image | DevOps | BLOCKED: Q11 deployment | — | Yes | — |
| STORE-P0-010-06 | Harden the nginx edge: TLS and security headers | DevOps | BLOCKED: D11 deferred | ⚠ D11 (soft: 007-05) | Yes | ⚠ D11 |
| STORE-P0-010-07 | Remove debug statements from the frontend | Frontend | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-010-08 | Database backups and a tested restore | DevOps | BLOCKED: D11 deferred | ⚠ D11 (soft: 010-01) | Yes | ⚠ D11 |

### STORE-P0-011: Tests and CI

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-011-01 | Audit what the existing tests actually assert | Testing | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-011-02 | PostgreSQL integration-test harness | Testing | BLOCKED: Q1 Docker | — | Yes | — |
| STORE-P0-011-03 | Fix the test project wiring | Testing | APPROVED (uncommitted) | — | Yes | 🔒 only if a project is deleted |
| STORE-P0-011-04 | Tests for the existing critical paths | Testing | BLOCKED: after 011-02 | 011-02, 011-03 | Yes | — |
| STORE-P0-011-05 | Frontend lint and test review | Testing, Frontend | APPROVED (uncommitted) | — (soft: 011-01) | Yes | — |
| STORE-P0-011-06 | CI pipeline on GitHub Actions | DevOps | APPROVED (uncommitted) | — (soft: 011-03) | Yes | — |

### STORE-P0-012: Currency

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-012-01 | Confirm the store currency and rounding | Documentation | BLOCKED: D1 rounding, Q9, Q10 | — | Yes | ⚠ D1 |
| STORE-P0-012-02 | Centralize the currency display in the frontend | Frontend | BLOCKED: after 012-01 | 012-01 | Yes | — |
| STORE-P0-012-03 | Apply currency precision and rounding in the backend | Backend, Database | BLOCKED: after 012-01; Q2 migration | 012-01 | Yes | 🔒 migration |
| STORE-P0-012-04 | Convert existing prices and seed data | Database | BLOCKED: after 012-01, 012-03 | 012-01, 012-03 | Yes | 🔒 data change |

## Decisions waiting on the owner

No task in this list may go ahead on a guess. Each child task that needs one of these decisions states the options and a recommendation.

### Owner's answers (2026-12-26)

The owner answered most of these on 2026-12-26. The task files still describe the options, and each task text is updated to the chosen answer when the task is picked up. The Status columns show the live status, with BLOCKED rows naming the open decision; see [TRACKER.md](TRACKER.md).

| ID | Answer | Still open |
|---|---|---|
| D1 | Iraqi dinar (IQD). | The rounding rule. |
| D2 | Baghdad: 5,000 IQD. Every other Iraqi governorate: 10,000 IQD. | Free-shipping threshold (none stated). |
| D3 | Customers log in with a phone number and a password. They must be logged in and have given all required information before ordering. | Whether the phone number must be verified. |
| D4 | Guest checkout is not allowed. | — |
| D5 | Customers can cancel in every status except Shipped (4) and Delivered (5). Coupon usage is restored when an order is cancelled or returned. Cancelling an online-paid order creates a Refund record; the actual money transfer comes later. | Whether prepaid methods must be Paid before confirmation; who drives the shipment status. |
| D6 | A new Returned order status, which restores stock (and coupon usage, per D5). | The payment effect for cash-on-delivery returns. |
| D7 | Admins may edit reserved stock quantities by hand. | — |
| D8 | Ignore the online-payment code in the stash for now. | — |
| D9 | Not answered. | Whether `docs.rar` stays. |
| D10 | Do not rewrite git history. | — |
| D11 | Production HTTPS, backups and the migration strategy are deferred. | All of D11. |
| D12 | The first admin is created through an API protected by the Admin permission, with a secure initial bootstrap. | The bootstrap mechanism itself. |
| D13 | Multiple active sessions per user are allowed. 007-02 therefore needs per-session refresh tokens, not one on the user row. | — |
| D14 | Rotation is deferred during development, but exposed credentials must not be used in production. | When rotation happens before launch. |
| Q16 | API documentation (OpenAPI document and Scalar UI) is served in Development and Staging and disabled in Production (010-03). | — |
| I11 | The old example account name used as a test username stays as it is; no cleanup. | — |

| ID | Decision | Task | Blocks |
|---|---|---|---|
| D1 | Store currency: Iraqi dinar (IQD) or US dollar (USD), and the rounding rule. The UI shows USD today; the seed prices (24–84) are on a USD scale. | 012-01 | 012-02, 012-03, 012-04; the display part of 005-05 |
| D2 | Shipping pricing: a flat fee per governorate (proposed), the rates, any free-shipping threshold, and whether orders outside Iraq are accepted. | 005-01 | 005-02 to 005-05 |
| D3 | Customer identity: log in with a phone number, an email or a username; whether it must be verified; which fields are required. | 006-01 | 006-02 to 006-04 |
| D4 | Guest checkout: in P0 or later. Recommended: later. | 006-01 | Scope of P0-06 |
| D5 | Order lifecycle: until when a customer may cancel; whether prepaid methods must be Paid before an order is confirmed; whether the order or staff drive the shipment status; whether a cancelled order gives its coupon use back. | 009-01 | 009-03, 009-04, 009-05, 008-02 |
| D6 | Returned or refused shipments: what happens to the order status, the stock and the payment. | 009-05 | 009-05 |
| D7 | Whether admins may still set ReservedQuantity by hand. | 004-03 | 004-03 |
| D8 | The online-payments stash (72 files, 129 test methods, based 19 commits behind `main`): integrate it in P0, park it on a branch for P1, or drop it. | 002-03 | 002-03 |
| D9 | Whether `docs.rar` stays in the repository. It was committed and pushed in `91741dc`, and its file list shows a copy of the `docs/api` Markdown files. Recommended: remove it in a follow-up commit. | 002-01 | 002-01 |
| D10 | Whether to rewrite git history to purge the secrets. That needs a force-push and every clone re-cloned. | 001-06 | 001-06 |
| D11 | Hosting: how migrations run in production, where TLS ends, how backups are taken. | 010-02, 010-06, 010-08 | Those three |
| D12 | How the first administrator account is created on a new database. There is no seed for it and no API path to it today. | 006-05 | 006-05 |
| D13 | Whether one session per user (one refresh token on the user row) is acceptable for P0. A second login signs out the first device. | 007-02 | Scope of 007-02 |
| D14 | Who rotates the credentials and when. Rotating the JWT key signs every user out. | 001-02 | 001-02 |

## Recommended order

The order comes from the dependencies, not from file numbers. Tasks inside a wave can run in parallel. DEPENDENCIES.md shows the tracks.

**Wave 0: now, before any code (urgent, mostly no code)**
- 001-01, then 001-02: inventory and rotate the leaked credentials. Rotation is the only thing that protects the leaked values. Cleaning the files does not.
- 002-01 is mostly done: the owner committed and pushed the staged work as `91741dc`. What remains is a build and test check of that commit, and D9.
- 002-02: preserve the stash on a named branch. Its 6,735 lines are the only work still outside a commit.
- The owner answers the decisions, starting with D1, D2, D3, D5 and D11, because they block the most tasks.

**Wave 1: foundations (parallel)**
- 001-03, then 001-04.
- 004-01, 003-01 and 003-04.
- 004-02 (check existing data first).
- 007-01, 007-02 with 007-08, 007-03, 007-04, 007-06, 007-07 and 007-10.
- 010-03, 010-04, 010-05 and 010-07.
- 011-01, 011-02, 011-03 and 011-06.
- 008-01.

**Wave 2: the core flows**
- 003-02, then 003-03.
- 004-03 and 004-04.
- 009-02.
- 007-05 and 007-09.
- 001-05, 010-01 and 010-02.
- 005-02 and 005-03, once D2 is answered.
- 006-02, once D3 is answered.
- 012-02 and 012-03, once D1 is answered.

**Wave 3: dependent features**
- 005-04, then 005-05.
- 009-03 and 009-04, then 009-05.
- 008-02, then 008-03, then 008-04.
- 006-03, then 006-04, and 006-05.
- 012-04.
- 010-06 and 010-08.

**Wave 4: proof and closing**
- 003-05, 004-05, 009-06, 011-04 and 011-05 all green in CI.
- 002-04: branch protection with the CI checks required.
- 001-06, only if D10 says yes.

## P0 completion checklist

The P0 roadmap is done when every box is ticked. Each item points to the task that proves it.

**Secrets and repository**
- [ ] Every credential that was ever committed has been rotated, and the old values no longer work. (001-02)
- [ ] No tracked file holds a secret, and the secret scanner passes in CI. (001-03, 001-05)
- [ ] The app refuses to start with a missing or weak JWT key, database connection or Cloudinary setting. (001-04)
- [ ] All staged work is committed; the stash is preserved on a named branch; a decision on the payments work is recorded. (002-01, 002-02, 002-03)

**Orders and stock**
- [ ] A checkout either completes in full (order, items, reservation, coupon use, payment, shipment, cart cleared) or leaves no trace. (003-02, 003-05)
- [ ] 20 parallel checkouts against 10 available units produce exactly 10 orders, 10 clean 409 refusals, `ReservedQuantity = 10`, and no orphan rows. (004-05)
- [ ] The database rejects negative stock and reservations above quantity. (004-02)
- [ ] Order transitions are atomic; two concurrent cancels release stock once. (009-02, 009-06)
- [ ] Payment and shipment states follow the confirmed lifecycle, including returns. (009-03, 009-04, 009-05)
- [ ] The shipping fee is computed by the server from confirmed rates; a client-sent fee is ignored or refused. (005-04)
- [ ] Staff can list, open and move orders from the admin UI. (008-01, 008-03)

**Accounts and security**
- [ ] Logout revokes the session; a wrong refresh token revokes nothing. (007-01)
- [ ] Refresh works for every user, whatever their username looks like. (007-02)
- [ ] Login rate limiting works per client behind nginx and cannot be bypassed with a spoofed header. (007-05)
- [ ] Roles are a fixed set, and usernames are unique in the database. (007-06, 007-07)
- [ ] Customers can register; registration can never create an admin; the first admin is created by the confirmed method. (006-03, 006-04, 006-05)

**Production and quality**
- [ ] The deployment runs with the Production profile, no database port open to the outside, no API docs, migrations and seeding run deliberately, and a tested restore. (010-01, 010-02, 010-03, 010-08)
- [ ] Page size is capped, and image uploads up to the backend limit pass through nginx. (010-04) *(Page size: done, 010-04 code part. Uploads through nginx: needs Q11.)*
- [ ] There are no `debugger;` statements and ESLint runs in CI. (010-07, 011-05)
- [ ] Prices display in the confirmed currency, with consistent rounding front and back. (012-02, 012-03)
- [ ] CI builds both apps and runs every test on each pull request; main is protected. (011-06, 002-04)
- [ ] The test audit is done: every P0 behaviour has a test whose assertions were reviewed, not just a test that passes. (011-01, 011-04)

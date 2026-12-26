# P0 live task tracker

The orchestrator keeps this file in step with the work. Every child task's status here matches the Status column in [README.md](README.md) and in its task file. Last updated: 2026-12-26.

## Statuses

| Status | Meaning |
|---|---|
| NOT STARTED | No decision is missing and no restriction applies, but a prerequisite task is not approved yet. |
| READY | Prerequisites are approved, no decision is missing and the work is inside the owner's restrictions. It can be assigned. |
| IN PROGRESS | A developer is working on it. |
| WAITING FOR REVIEW | The developer reported it complete. An independent reviewer has it. |
| NEEDS FIXES | A review found issues. The original developer is fixing them, and another review follows. |
| APPROVED | The independent review passed. "Owner-approved, committed" means the owner also approved it and it is in git. Every other APPROVED task is still **uncommitted** and waits for the owner's commit approval. |
| BLOCKED | An owner decision, an owner restriction or Docker is missing. The reason is given. |

A developer never reviews their own work. A task becomes APPROVED only after an independent review passes. A developer gets their next task only after their current task is APPROVED.

## Agents

| Agent | Model | Area | Current task |
|---|---|---|---|
| Developer 1 | Sonnet | Backend | idle: no READY backend task left |
| Developer 2 | Sonnet | Frontend, docs and CI | idle: no READY task left |
| Reviewer 1 | Opus | Reviews Developer 1's work | idle |
| Reviewer 2 | Opus | Reviews Developer 2's work | idle |

Two developers never work on the same files at the same time. Backend tasks run one after another on Developer 1, because most of them share `Domain/Auth/AuthService.cs` or `RestApi/Program.cs`.

## Queue of READY tasks

Gate tasks come first. Developer 1 takes the backend queue and Developer 2 takes the rest.

| Order | Task | Planned developer | Why this order |
|---|---|---|---|
| — | No READY task remains. Every other open task is BLOCKED by an owner decision, an owner restriction or Docker (see below), and 001-05 cannot start until 001-03 part B. | — | — |

## Task log

| Task | Status | Developer | Reviewer | Review rounds | Result | Open items |
|---|---|---|---|---|---|---|
| 003-04 | APPROVED (owner-approved, committed `31e0ada`) | Developer 1 | Reviewer 1 | 2 | 409 for database conflicts; 24 tests | — |
| 008-01 | APPROVED (owner-approved, committed `31e0ada`) | Developer 2 | Reviewer 2 | 3 | Admin orders list page | createdAt timezone display bug (separate task needed) |
| 011-03 | APPROVED (uncommitted) | Developer 1 | Reviewer 1 | 2 | Test projects wired; 7 new tests | — (the page-size cap tests came with 010-04) |
| 010-07 | APPROVED (uncommitted) | Developer 2 | Reviewer 2 | 1 | Debug statements removed; 1 new test | Header "Orders" link spec goes to 011-05 |
| 007-08 | APPROVED (uncommitted) | Developer 1 | Reviewer 1 | 2 | One token generator; dead auth code deleted; tokens identical | Unused `Jwt:Key` and `Jwt:DurationInMinutes` keys go to 001-03 |
| 011-01 | APPROVED (uncommitted) | Developer 2 | Reviewer 2 | 2 | [docs/testing/test-audit.md](../../testing/test-audit.md); 312 rows; 6 spec fixes | 3 backend mutations go to 011-04; credential literals go to 001-03 |
| 007-06 | APPROVED (uncommitted) | Developer 1 | Reviewer 1 | 2 | Roles fixed to `User` and `Admin`; 37 attributes use constants; endpoint access snapshot of 81 actions | Existing role values need the owner’s database access (Q14). The CHECK constraint needs Q2. |
| 007-01 | APPROVED (uncommitted) | Developer 1 | Reviewer 1 | 1 | Logout revokes on a match only and clears the token; 204 in every case; validator; own `LogoutLimiter`; limiter setup moved to `RateLimitingSetup.cs` | Step 4 waits for 007-02 (blocked); logout timing goes to 007-04 |
| 007-04 | APPROVED (uncommitted) | Developer 1 | Reviewer 1 | 2 (round 2 PASS) | One BCrypt check in every login and logout case; `IPasswordHasher` seam; logging without usernames; refresh branches now tested; timing within 1.2% | Refresh has a similar timing gap and logs usernames (007-02); re-login clearing a revocation needs a test (007-03) |
| 007-05 | APPROVED code part (uncommitted); compose part BLOCKED | Developer 1 | Reviewer 1 | 2 (round 2 PASS) | Trusted-proxy forwarded headers (none trusted by default); 10 per minute per IP for login and refresh; 5 per 15 minutes per username for login; neutral 429 with `Retry-After`; 26 new tests | Compose part needs Q11; until then production shares one bucket |
| 011-05 | APPROVED (uncommitted) | Developer 2 | Reviewer 2 | 2 | ESLint gate (no-debugger, no-console, accessibility, OnPush, control flow); 59 new specs (guards, auth store, session, header); the audit rows owned by 011-05 are done | Guards ignore token expiry (UX, not P0); Prettier warnings in 28 existing files |
| 001-01 | APPROVED (uncommitted) | Developer 2 | Reviewer 2 | 2 (round 2 PASS, no findings) | [docs/security/secrets-inventory.md](../../security/secrets-inventory.md): 6 secrets (S1–S6), names and locations only | S6: an example refresh token in `docs/api/auth.md` looks real. GitHub, hosting, Cloudinary and database checks need the owner. |
| 011-06 | APPROVED (uncommitted) | Developer 2 | Reviewer 2 | 2 (round 2 PASS) | `.github/workflows/ci.yml` (backend, frontend, images), `.nvmrc` 24.13.1, "Reproduce CI locally" in README; jobs pass locally (166 backend, 307 frontend tests) | Not run on GitHub yet: opening the PR and the red-run demonstrations are the owner's. Secrets job comes with 001-05. `npm ci` reports 62 vulnerabilities (separate task proposed). |
| 001-03 | APPROVED part A (uncommitted); part B BLOCKED | Developer 2 | Reviewer 2 | 2 (round 2 PASS) | Fake values in the two ErrorHandling test files; `.env` rules in `.gitignore`; placeholder token and `user@example.com` in `auth.md` and `users.md`; inventory updated | Email in two 007-05 test files after that review (I9); part B needs Q15 and Q11; `docs.rar` copy needs Q12 |
| 007-09 | APPROVED (uncommitted) | Developer 2 | Reviewer 2 | 3 (round 1 FAIL; round 2 PASS WITH MINOR COMMENTS, cross-account replay fixed; round 3 PASS) | Storage listener; refresh serialized across tabs with Web Locks and an in-tab fallback; session cleared only on 400/401; round 2 fixes: a token that names nobody is never replayed, 60 s refresh timeout, a token without `exp` is adopted; frontend tests 307 → 348 | Manual two-tab check on `localhost` is the owner's. Web Locks needs a secure context (I13 on plain HTTP). I14, I15 and I17 are follow-ups. Also met 007-02's frontend step 7. |
| 010-03 | APPROVED (uncommitted) | Developer 1 | Reviewer 1 | 3 (round 2 PASS WITH MINOR COMMENTS; round 3 PASS) | OpenAPI document and Scalar UI in Development and Staging only (allow-list); persistent authentication only in Development; 7 test cases; RestApi tests 158/158 | The deployment runs as Development until Q11 (I12), so the deployed API still serves the docs. Green CI waits for the first GitHub run (011-06). |
| 010-04 | APPROVED code part (uncommitted); nginx part BLOCKED | Developer 1 | Reviewer 1 | 2 (round 1 PASS with two low comments, both taken up plus one doc line; round 2 PASS) | Page size capped at 200 in `ListingOptions` and applied by one `Paginate` helper in all 13 repositories; clamped sizes logged by a global filter; I16 fixed (offset in `long`, capped); docs/api updated; RestApi tests 158 → 182, Sheard 1 → 17 | nginx upload-size part needs Q11, with the manual upload check through compose. Optional: mutation R7 and one README word (P0-10 notes). |
| 001-04 | APPROVED (uncommitted) | Developer 2 | Reviewer 2 | 2 (round 1 PASS with one low test gap, taken up: whitespace cases added; round 2 PASS) | JWT and Cloudinary settings validated at start-up (key of at least 32 bytes); empty connection string refused; validation runs before migrations; 22 new tests; existing test hosts unchanged | The 7 files are in the repo (byte-identical to the reviewed scratch copy plus the test additions). |
| 007-10 | APPROVED (uncommitted) | Developer 1 | Reviewer 1 | 2 (round 1 NEEDS FIXES, docs only; round 2 PASS) | Admin role moved onto the five staff actions; preview open to User and Admin; 20 previews per minute per user; rate limiter moved after authentication so it can tell users apart; 14 new tests | The pipeline move is outside the spec; Reviewer 1 checked it (login and logout limits hold, no global limiter). Not covered: a successful admin PATCH (EF InMemory has no `ExecuteUpdate`). A bare class-level `[Authorize]` was not added (Reviewer 1 advised against it; see I18). |
| 007-03 | APPROVED (uncommitted) | Developer 2 | Reviewer 2 | 1 (round 1 PASS, no findings) | One injected UTC clock for issue, expiry, check and revocation; M13 test (re-login clears a revocation); 8 new tests; local-time quirk removed from docs/api/auth.md | Moved from Developer 1. Built in a scratch copy while Reviewer 1 reviewed 007-10 in the repo, then applied; the 8 repo files are byte-identical to the reviewed copy. Includes the M13 test from the 007-04 review. Green CI waits for the first GitHub run (011-06). |

## BLOCKED tasks and what unblocks them

| Blocker | Tasks |
|---|---|
| **Q1. Docker is not running**, so the PostgreSQL integration tests (Testcontainers) cannot run. | 011-02, then 003-01, 003-02, 003-03, 003-05, 004-01, 004-03, 004-04, 004-05, 009-02, 009-06, 011-04 |
| **Q2. Schema migrations.** Any new migration auto-applies to the development database on the next backend start. | 004-02, 005-02, 005-03, 006-02, 007-02, 007-07, 012-03 (and the optional CHECK constraint in 007-06) |
| D1 rounding (Q9) and existing USD-scale prices (Q10) | 012-01, then 012-02, 012-03, 012-04 |
| D2 free-shipping threshold and the governorate list (Q13) | 005-01, then 005-02 to 005-05 |
| D3 phone verification, and registration fields and phone format (Q3, Q4) | 006-01, then 006-02, 006-03, 006-04 |
| D5 open parts: prepaid before confirmation, shipment ownership, refund record form (Q5, Q6, Q8) | 009-01, then 008-02, 008-03, 008-04, 009-03, 009-04 |
| D6 cash-on-delivery return payment, and whether Returned follows only Shipped or also Delivered (Q7) | 009-05 |
| D9 `docs.rar` (Q12) | 002-01 (the remaining part) |
| D11 deferred by the owner | 010-02, 010-06, 010-08 |
| D12 bootstrap mechanism | 006-05 |
| D13 answered "multiple sessions", so 007-02 needs a sessions table, which is a migration (Q2) | 007-02 |
| D14 rotation deferred by the owner | 001-02 |
| **Q15.** Emptying the secret values in `appsettings.json` changes the configuration every environment starts from | 001-03 part B, then 001-05. (001-04 needed only part A.) 001-05 cannot start its scanner early: its baseline may hold only rotated values (D14 defers rotation), so a baseline today would hide live secrets. Its `.dockerignore` part also needs Q11. Found in 001-04: compose gets the JWT and Cloudinary values only from the `appsettings.json` baked into the image, so part B must have compose supply them, or the API now refuses to start. |
| Owner restriction: deployment settings, the Dockerfile and compose (Q11) | 010-01, 010-05, the compose part of 007-05, the nginx part of 010-04 |
| Owner restriction: ignore the stash (D8) | 002-02, 002-03 |
| Owner restriction: GitHub settings and remote branch deletion | 002-04 |
| Closed by owner decision D10 (no history rewrite) | 001-06 |

## Questions for the owner

| # | Question | Unblocks |
|---|---|---|
| Q1 | May Docker Desktop be started so Testcontainers can run PostgreSQL for the integration tests? | 011-02 and the checkout, stock and transition work |
| Q2 | May schema migrations be added, given that they auto-apply to the development database on the next backend start? | Every 🔒 migration task |
| Q3 | Phone login: how do existing username-based staff accounts sign in? | 006-01 |
| Q4 | Registration: which fields are required, is SMS verification out of P0, and what Iraqi phone format is accepted? | 006-01 |
| Q5 | Restrict checkout to cash on delivery until online payments exist? | 009-01 |
| Q6 | Refund record: a new Refunds table, or the payment marked Refunded? | 009-01 |
| Q7 | Returned: only from Shipped, or also after Delivered? | 009-05 |
| Q8 | Shipment status: driven by the order, or editable by staff? | 009-01, 009-04 |
| Q9 | IQD display format and rounding step? | 012-01 |
| Q10 | Existing USD-scale prices: re-enter them or convert them? | 012-04 |
| Q11 | May `Store-deployment/docker-compose.yml`, the Dockerfile and `nginx.conf` change, or only the development side? | 001-03, 001-05, 007-05, 010-01, 010-04, 010-05 |
| Q12 | `docs.rar`: keep it or remove it? | 002-01 |
| Q13 | Governorate list: the 19 governorates including Halabja? | 005-01 |
| Q14 | May someone with database access run the read-only query `SELECT "Role", count(*) FROM "Users" GROUP BY 1` and share the result? | 007-06's data check |
| Q15 | 001-03 part B empties the secret values in `appsettings.json` and `appsettings.Development.json`, so the deployed backend and every developer machine must get them from user-secrets or `.env`. You would set those values yourself, because agents never handle them. Do it now, or together with the rotation later (D14)? | 001-03 part B, then 001-05 |
| Q16 | ~~Should a staging environment keep the API documentation?~~ **Answered by the owner (2026-12-26): yes.** Serve the API documentation (OpenAPI document and Scalar UI) in Development and Staging; keep it disabled in Production. | 010-03 (scope updated) |

## Issues found outside the plan

Found during the work and not fixed silently. Each one says where it goes.

| # | Issue | Found in | Impact | Recommendation |
|---|---|---|---|---|
| I1 | The example refresh token in `docs/api/auth.md` has the shape of a real token and sits next to an account email. It has been on GitHub since `91741dc`, and a copy is in `docs.rar`. | 001-01 | If it came from a real sign-in less than 7 days ago, anyone can use it to get a session for that account. | **Owner:** sign in again as that account, which replaces the token. The placeholder goes in 001-03 part A; the `docs.rar` copy waits for Q12. |
| I2 | `.dockerignore` does not exclude `appsettings.json`, so every backend image carries the database password, the JWT key and the Cloudinary keys. | 001-01 | Anyone with an image has the credentials. | Already covered by 001-03 part B and 001-05; no new task. |
| I3 | `npm ci` reports 62 vulnerabilities in the frontend dependencies (5 critical, 26 high). Not analysed. | 011-06 | Unknown until analysed. Many are usually in build tooling, not in the shipped bundle. | A separate task: triage `npm audit`, separate runtime from build-time packages, upgrade or record exceptions. P0 if a critical is in the shipped bundle, otherwise P1. |
| I4 | The frontend guards ignore token expiry, so an expired session still shows protected pages until the first API call fails. | 011-05 | UX only; the API still refuses the token. | P1. |
| I5 | The admin orders list shows `createdAt` in the wrong time zone. | 008-01 | Wrong times shown to staff. | A separate small task (P1). 007-03 covered only the auth code, so this stays open. |
| I6 | An admin on the customer order page sees a Cancel button that returns 404. | 008-01 | A confusing error for staff. | Fixed by 008-03 (blocked by D5). |
| I7 | Prettier reports formatting warnings in 28 existing frontend files. | 011-05 | Cosmetic. | Format in a separate commit when convenient. |
| I8 | The tests in the two ErrorHandling test files check that the error handler hides a real Cloudinary key and database password. If one of them failed, the assertion message could print the real value into CI logs and the uploaded test results. | 011-06 | Logs on a public repository would show the values. They are already in the repository itself, so the added exposure is small. | Resolved by 001-03 part A for these two files: a failing assertion can now print only fake values (Reviewer 2 checked the failure output). |
| I9 | The real account email used in the old `auth.md` examples also appears in `docs/api/users.md` (3) and in two backend tests, `LogoutEndpointTests.cs` (3) and `RateLimitingEndpointTests.cs` (1 exact, 3 more in other letter case). | 001-03 part A | Personal data in tracked files. | Replaced with `user@example.com`: `auth.md` and `users.md` in 001-03 part A; the two test files in 007-05 fix round 1. |
| I10 | The per-username login limit (5 per 15 minutes) counts successful sign-ins too, so a user who signs in five times within 15 minutes is refused. Counting only failures needs a hand-written reserve-then-refund counter: the fixed-window limiter cannot return a permit, and checking first is racy. | 007-05 review | Rare with refresh tokens, but possible. | P1: a reserve-then-refund counter, if real users hit it. |
| I11 | The name part of the old example email is still used as a test username: 15 occurrences in 11 files (Domain.Test, RestApi.Test) and one doc comment in `Domain/Exeptions/ResourceAlreadyExistsException.cs:11`, all present since `HEAD`. | 007-05 review | No secret. | **Closed by the owner (2026-12-26): leave it unchanged; no cleanup needed.** |
| I12 | `Store-deployment/docker-compose.yml` runs the backend with `ASPNETCORE_ENVIRONMENT` set to Development (a literal; the Dockerfile sets nothing, so the image alone would be Production). In the deployed API this serves the API docs with a persisted token, skips the HTTPS redirect, turns on EF Core sensitive data logging (SQL parameter values such as emails and token hashes can reach logs and exception messages), and puts the developer exception page outermost (an exception before the handler returns a stack trace). `appsettings.Development.json` is not in the image (`.dockerignore`). | 010-03 | Every Production-only safeguard is off in the deployment. | Part of Q11 (010-01 owns the compose file). Before switching to Production (or Staging, which also shows the docs per Q16), check that the environment has every setting it needs. |
| I13 | Without Web Locks (plain HTTP), two tabs refreshing at the same moment can both get 200, because the backend rotates the refresh token unconditionally. The tab may keep a token the server already replaced, and is signed out at its next refresh. | 007-09 review | Occasional sign-out on plain-HTTP deployments with several tabs. | Make rotation conditional on the hash just verified, in 007-02 (blocked). HTTPS (D11) avoids it, because Web Locks then serializes refreshes. |
| I14 | `cart-store` reloads only when `isSignedIn` changes, so if another tab switches from account A to account B, this tab keeps showing A's cart. | 007-09 review | Wrong cart contents shown until a reload. | P1: key the reload on the user id. |
| I15 | The auth interceptor catches errors after the replay, so a replayed write that fails with 400 or 409 shows up as the original 401, and a replayed GET that fails with 404 or 500 is retried anonymously. Present at `HEAD`; the 007-09 shortcut copies the pattern. | 007-09 review | Misleading error messages after a token refresh. | P1: catch only the refresh's error, not the replay's. |
| I16 | Every list repository computes the offset as `(page - 1) * pageSize` in plain `int`, and overflow checking is off, so a very large `page` wraps to a negative offset. PostgreSQL refuses a negative `OFFSET`, so the request probably ends in a 500. | 010-04 assignment (orchestrator) | A crafted request gets a 500, or a wrong page. No data exposure. | **Confirmed by Developer 1 (2026-12-26):** page 2147483647 with size 10 gives offset -20, which Npgsql sends as `OFFSET` (PostgreSQL then refuses it; not run, no database here); page 429496731 wraps to offset 4. Fixed in 010-04's shared paging helper (offset in `long`, capped); 010-04 approved. A page past the data returns an empty list. |
| I17 | `session.spec.ts:35-41` and `auth-interceptor.spec.ts:36-39` call `backend.verify()` in `afterEach` before the clean-up and without `try/finally`. When one test fails for real, the throw skips the clean-up and the TestBed reset, so the next test fails too. | 007-09 review (low) | A real failure shows up as two, which misleads whoever debugs it. Passing runs are unaffected. | Small spec fix (`try { verify } finally { clean up and reset }`) in the next task that touches these specs (007-02), or a P1 clean-up. |
| I18 | No global authorization fallback policy exists (only `AddAuthorization()` and `UserOwnerOrAdminPolicy`), so a new controller action without an `[Authorize]` attribute is public. `EndpointAccessSnapshotTests` fails on any new endpoint and prints its access, which forces a decision, but nothing fails closed. | 007-10 review | A forgotten attribute would expose an endpoint, caught only if someone reads the snapshot diff. | P1: a `FallbackPolicy` that requires an authenticated user, with `[AllowAnonymous]` on the three Auth actions and on public catalogue reads, and opt-outs for `/openapi` and `/scalar`. Needs a full endpoint audit, so a separate task. |
| I19 | `RestApi.Test` pulls in transitive packages with known advisories: `System.Security.Cryptography.Xml` 8.0.2, `System.Security.Cryptography.Pkcs` 8.0.1, `Microsoft.AspNetCore.Mvc.Core` and `.Formatters.Json` 2.3.0, `Microsoft.AspNetCore.WebUtilities` 2.3.0 and `SSH.NET` 2025.1.0 (high and moderate, NuGet warnings NU1902 and NU1903). `RestApi.Test.csproj` is unchanged since `HEAD`, so they are not new. `dotnet list package --vulnerable --include-transitive` finds none in `RestApi`, `Domain`, `Data` or `Sheard`. | Final gate run | Test-only: nothing vulnerable ships in the API image. The warnings are part of the 64 build warnings. | Add to I3's dependency task: find which test package brings them in and upgrade or pin. P1. |

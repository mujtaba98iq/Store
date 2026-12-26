# P0 implementation report

2026-12-26. This covers the work done under the orchestrator process: each task went from developer, to an independent review, and back to the developer for fixes until the review passed. Live status stays in [TRACKER.md](TRACKER.md); this report is a snapshot.

## Summary

- **20 of the 68 child tasks are approved.** 2 are in git (`31e0ada`, which you approved). The other 18 passed independent review and are **uncommitted**, waiting for your commit approval. Three of the 18 are partly done: their remaining part is blocked.
- **47 are BLOCKED** by a decision only you can make, by one of your restrictions, or by Docker not running. **1 is NOT STARTED** (001-05), and it cannot start until 001-03 part B, which waits on Q15.
- **No task is READY**, so the work has stopped. It continues when you answer the questions below or lift a restriction.
- **Every gate passes on the whole working tree** (final run, 2026-12-26, all re-run for this report):

| Gate | Result |
|---|---|
| Backend build (`-c Release`, full rebuild) | 0 errors, 64 warnings (the same 64 as before P0 work) |
| Backend tests (`-c Release`) | 301 passed, 0 failed: Sheard 17, Data 4, Domain 52, RestApi 228 |
| Frontend tests (`ng test`) | 348 passed in 30 files, 0 failed |
| Frontend build (`ng build`) | Succeeds; 4 existing style-size budget warnings |
| Frontend lint (`npm run lint`) | All files pass |

- **Your restrictions were kept.** Nothing was committed or pushed after `31e0ada`, history was not rewritten, the stash is untouched and its payment code ignored, no credential was rotated, no deployment or production setting changed, and no database data was changed.

| Status | Children |
|---|---|
| APPROVED, committed (`31e0ada`) | 2 |
| APPROVED, uncommitted | 18 (15 whole; 007-05 and 010-04 code part only; 001-03 part A only) |
| BLOCKED | 47 |
| NOT STARTED | 1 |
| **Total** | **68** |

## Approved tasks

Developer 1 (backend) and Developer 2 (frontend, docs and CI) built them. Reviewer 1 reviewed Developer 1's work and Reviewer 2 reviewed Developer 2's. A "round" is one review; a failed round went back to the same developer.

| Task | What changed | Rounds | Your follow-up |
|---|---|---|---|
| 003-04 ([P0-03](P0-03-atomic-checkout.md)) | Database conflicts return 409 instead of 500. **Committed.** | 2 | — |
| 008-01 ([P0-08](P0-08-admin-order-management.md)) | Admin orders list page. **Committed.** | 3 | — (time-zone display bug logged as I5) |
| 011-03 ([P0-11](P0-11-tests-and-ci.md)) | Test projects wired into the solution and runnable. | 2 | — |
| 010-07 ([P0-10](P0-10-production-hardening.md)) | Debug statements removed from the frontend. | 1 | — |
| 007-08 ([P0-07](P0-07-authentication-security.md)) | One JWT generator; dead auth code deleted (5 files); tokens unchanged byte for byte. | 2 | — |
| 011-01 ([P0-11](P0-11-tests-and-ci.md)) | Test audit, [docs/testing/test-audit.md](../../testing/test-audit.md) (312 rows); 6 weak specs fixed. | 2 | — |
| 007-06 ([P0-07](P0-07-authentication-security.md)) | Role names fixed to `User` and `Admin` as constants in 37 attributes; a snapshot test pins the access of all 81 endpoints. | 2 | Q14: a read-only role count from the database |
| 007-01 ([P0-07](P0-07-authentication-security.md)) | Logout revokes only a matching token, always returns 204, and has its own rate limit. | 1 | — |
| 007-04 ([P0-07](P0-07-authentication-security.md)) | Login and logout take the same time whether or not the user exists (one BCrypt check in every case); usernames removed from logs. | 2 | — |
| 007-05 code part ([P0-07](P0-07-authentication-security.md)) | Login and refresh rate limits per IP and per username, with a neutral 429 and `Retry-After`; forwarded headers trusted only from configured proxies. | 2 | Compose part needs Q11 |
| 011-05 ([P0-11](P0-11-tests-and-ci.md)) | ESLint gate (no debugger, no console, accessibility, OnPush); 59 new frontend specs. | 2 | — |
| 001-01 ([P0-01](P0-01-secrets.md)) | Secrets inventory, [docs/security/secrets-inventory.md](../../security/secrets-inventory.md): 6 secrets (S1–S6) by name and location only. | 2 | I1 below |
| 011-06 ([P0-11](P0-11-tests-and-ci.md)) | CI workflow `.github/workflows/ci.yml` (backend, frontend, Docker images), `.nvmrc`, "Reproduce CI locally" in the README. | 2 | Open the PR, show the red runs, set the required checks |
| 001-03 part A ([P0-01](P0-01-secrets.md)) | Fake values in tests, `.env` rules in `.gitignore`, placeholder token and `user@example.com` in the API docs. | 2 | Part B needs Q15 and Q11 |
| 007-09 ([P0-07](P0-07-authentication-security.md)) | Sessions stay in step across browser tabs; refresh serialized across tabs (Web Locks); sign-out only on 400 or 401; a refreshed token is never replayed for a different account. | 3 | Manual two-tab check on `localhost` |
| 010-03 ([P0-10](P0-10-production-hardening.md)) | API docs (OpenAPI and Scalar) served only in Development and Staging, per your answer to Q16. | 3 | — (see I12: the deployment still runs as Development) |
| 010-04 code part ([P0-10](P0-10-production-hardening.md)) | Page size capped at 200 in all 13 list endpoints; clamped requests logged; the page-offset overflow (I16) fixed. | 2 | nginx part needs Q11 |
| 001-04 ([P0-01](P0-01-secrets.md)) | The API refuses to start if JWT, Cloudinary or database settings are missing or weak (JWT key at least 32 bytes), before migrations run. | 2 | — |
| 007-10 ([P0-07](P0-07-authentication-security.md)) | Coupon management limited to Admin; coupon preview open to signed-in users, 20 per minute per user. | 2 | — |
| 007-03 ([P0-07](P0-07-authentication-security.md)) | All token timestamps use one injected UTC clock; signing in again clears a logout revocation. | 1 | — |

## How the work was checked

- **Independent review of every task.** The reviewer was never the developer. They read the diff against the task's acceptance criteria and ran the gates themselves. No task was approved on a developer's word.
- **Checks against false-positive tests.** Reviewers broke the code on purpose (mutation testing) to confirm that a test fails when the behaviour is wrong. For example, in 007-03 Reviewer 2 ran 14 mutations: 13 were caught, and the 14th changes no behaviour. Weak assertions found this way were sent back as findings.
- **Parallel work without conflicts.** When one developer's task would touch files under review, they built it in a scratch copy and applied it only after their own review passed. I then checked that the applied files were byte-identical to the reviewed ones (001-04, 007-03).
- **The plan's code links stay accurate.** Line-number links in the task files were remapped by content after each approval. The link check reports 800 links and 0 problems.

### Not checked yet

- **PostgreSQL integration tests.** They need Docker (Q1). Backend tests use EF Core InMemory, which cannot test some things; for example, 007-10's admin PATCH uses `ExecuteUpdate`, which InMemory does not support.
- **CI on GitHub.** It has never run there. The backend and frontend jobs pass locally. The images job was checked only by reading it, because Docker is not running; the frontend image uses Node 22 while `.nvmrc` says 24 (to align in 001-05 or later).
- **The Debug configuration.** Your Visual Studio debug session holds the Debug build files, so every gate ran in Release. I did not stop that session.
- **Manual checks**, such as the two-tab check for 007-09.
- **Nothing was deployed.**

## What blocks the remaining 47 tasks

A task can wait on more than one item. Full detail is in [TRACKER.md](TRACKER.md#blocked-tasks-and-what-unblocks-them).

| Answer or action needed | Tasks it unblocks |
|---|---|
| **Q1.** Start Docker so the PostgreSQL integration tests can run | 12: 011-02, then the checkout, stock and transition tests (003-01, 003-02, 003-03, 003-05, 004-01, 004-03, 004-04, 004-05, 009-02, 009-06, 011-04) |
| **Q2.** Allow schema migrations (they apply to the development database on the next backend start) | 7: 004-02, 005-02, 005-03, 006-02, 007-02, 007-07, 012-03 |
| **Q11.** Allow changes to the deployment's compose file, Dockerfile and nginx config | 010-01, 010-05, and the remaining parts of 007-05 and 010-04; also needed by 001-03 part B and 001-05 |
| **Q15.** Empty the secret values in `appsettings*.json` now (you set them in user-secrets or `.env`), or with the rotation later | 001-03 part B, then 001-05 |
| **Q5, Q6, Q8.** Cash on delivery only for now? A Refunds table or a payment status? Who drives shipment status? | 6: 009-01, then 008-02, 008-03, 008-04, 009-03, 009-04 |
| **Q13.** Free-shipping threshold and the governorate list | 5: 005-01 to 005-05 |
| **Q3, Q4.** How existing staff accounts sign in with phone login; registration fields and phone format | 4: 006-01 to 006-04 |
| **Q9, Q10.** IQD rounding and display; what to do with existing USD-scale prices | 4: 012-01 to 012-04 |
| **Q7.** Can an order be Returned after Delivered, or only after Shipped? | 009-05 |
| **Q12.** Keep or remove `docs.rar` | 002-01 |
| **D12.** How the first-Admin bootstrap works (the secure mechanism) | 006-05 |
| Deferred by you: D11 (HTTPS, backups, migration strategy) and D14 (credential rotation) | 010-02, 010-06, 010-08; 001-02 |
| Your restrictions: the stash (D8), GitHub settings and remote branches | 002-02, 002-03; 002-04 |
| Closed by D10 (no history rewrite) | 001-06 |

**Biggest impact first:** Q1 and Q2 unblock the most work, and most of the checkout and stock safety in P0 sits behind them. Q11 and Q15 finish the secrets and deployment work.

## Your next steps

1. **Decide on commits.** All 18 approved tasks are uncommitted. A suggested grouping is at the end of this report.
2. **Run CI on GitHub (011-06).** Push a branch and open a pull request, show that a failing change turns the run red, then make the jobs required checks (your GitHub settings, 002-04). Land 001-03 part A first or in the same merge: before it, a failing ErrorHandling test could print the real Cloudinary key or database password into the public job log.
3. **Replace the exposed example token (I1).** Sign in again as the account whose refresh token was in the old `docs/api/auth.md` example. That replaces the token on the server.
4. **Two-tab check (007-09).** Follow the manual steps in the 007-09 section of [P0-07](P0-07-authentication-security.md).
5. **Rerun the Debug gate** (`dotnet build` and `dotnet test` without `-c Release`) after you close the Visual Studio debug session.
6. **Answer the questions above,** starting with Q1, Q2, Q11 and Q15. Q14 also needs someone with database access to run one read-only query.
7. **Before any production use,** rotate S1–S5 (D14). The current credentials have been exposed and must not be used in production.

## Issues found outside the plan

None were fixed silently. Full text is in [TRACKER.md](TRACKER.md#issues-found-outside-the-plan).

| # | Issue | Status | Recommendation |
|---|---|---|---|
| I1 | A realistic example refresh token was published in `docs/api/auth.md` | Placeholder in place (001-03 A); `docs.rar` copy waits for Q12 | **You:** sign in again as that account |
| I2 | Backend images carry `appsettings.json` with its secrets | Open | Covered by 001-03 part B and 001-05 |
| I3 | `npm ci` reports 62 frontend vulnerabilities (5 critical, 26 high), not yet analysed | Open | **New task:** triage `npm audit`. P0 if a critical one ships in the bundle, otherwise P1 |
| I4 | Frontend guards ignore token expiry | Open | P1 (UX only) |
| I5 | Admin orders list shows `createdAt` in the wrong time zone | Open | **New small task**, P1 |
| I6 | Admin sees a Cancel button that returns 404 on the customer order page | Open | Fixed by 008-03 (blocked) |
| I7 | Prettier warnings in 28 frontend files | Open | Format in a separate commit |
| I8 | Error-handler tests could print real secrets on failure | Resolved (001-03 A) | — |
| I9 | Real account email in docs and two tests | Resolved (001-03 A, 007-05) | — |
| I10 | The per-username login limit also counts successful sign-ins | Open | P1, if users hit it |
| I11 | Old example name used as a test username | Closed by you | — |
| I12 | The deployment runs the API as Development: docs on, sensitive SQL logging, no HTTPS redirect, developer exception page | Open | Part of Q11 (010-01) |
| I13 | Without HTTPS, two tabs refreshing together can sign one out | Open | Fix in 007-02 (blocked); HTTPS (D11) avoids it |
| I14 | Cart does not reload when another tab switches account | Open | P1 |
| I15 | Errors after a token refresh show the wrong status | Open | P1 |
| I16 | Very large page numbers overflowed the offset | Resolved (010-04) | — |
| I17 | Two frontend specs skip clean-up when a test fails | Open | Fix in 007-02, or P1 |
| I18 | No fallback authorization policy: an action without `[Authorize]` is public | Open | **New task**, P1: fallback policy plus an endpoint audit |
| I19 | `RestApi.Test` pulls in packages with known advisories; the shipped projects have none | Open (test-only) | Add to the I3 task. P1 |

**Recommended new tasks:** I3 together with I19 (dependency audit), I5 (time zone) and I18 (fallback policy). The other open items are P1 or are already covered by a planned task.

## Process notes

- **Spend limits.** The reviewers hit the 5-hour spend limit twice. Each time the work waited for the reset and resumed with nothing lost.
- **Secret handling.** No agent opened `appsettings*.json` or the compose file; scripts printed only names, booleans, counts and line numbers. One slip: during the 001-01 review, Reviewer 2 printed one SHA-256 prefix of S1 (the database password) in its own tool output. That output is in the local session transcript only, not in any repository file. S1 is short and common, so the prefix effectively reveals it. S1 has also been in git history in plain text since before this work, so this adds no new exposure outside this machine, and rotation (D14) covers it. Every brief after that forbade hashes of secrets.
- **Your debug session.** Visual Studio and the running `RestApi.exe` were left alone, which is why the gates ran in Release.

## Working tree

- `HEAD` is `31e0ada`, the stash (1 entry) is untouched, and there is nothing to push.
- 145 changed paths: 104 modified, 5 deleted (dead auth code removed by 007-08) and 36 untracked (new tests, new setup classes, the CI workflow, and the tracker, this report, and the security and testing docs).

## Suggested commit grouping (needs your approval)

Several tasks changed the same files. `Domain/Auth/AuthService.cs` was changed by 007-01, 007-04, 007-08 and 007-03; `Program.cs` by 007-05, 010-03 and 001-04; `RateLimitingSetup.cs` by 007-01, 007-05 and 007-10; and the frontend specs by 011-01, 011-05 and 007-09. One commit per task would therefore need hunk-by-hunk staging. Grouping by area is simpler:

1. **Docs:** the P0 roadmap, tracker and this report; the secrets inventory; the test audit.
2. **Backend:** auth and API hardening (007-01, 007-03, 007-04, 007-05, 007-06, 007-08, 007-10, 010-03, 010-04, 001-04), test wiring (011-03), and the matching `docs/api` pages.
3. **Secrets part A (001-03):** the fake test values, `.gitignore`, and the placeholder token and email in `docs/api`. Some of these files are also in group 2, so merging groups 2 and 3 is reasonable.
4. **Frontend:** 010-07, 011-05, 011-01's spec fixes and 007-09.
5. **CI (011-06):** the workflow, `.nvmrc` and the root README section. It must not land before group 3 (see step 2 above).

I will not commit anything until you say so.

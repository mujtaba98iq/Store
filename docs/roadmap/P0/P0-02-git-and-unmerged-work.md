# P0-02: Secure the uncommitted and unmerged work

> **Parent:** STORE-P0-002 · **Children:** 4 · **Status:** BLOCKED · **Launch gate:** Yes
> Basis: `main` at `91741dc`, inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).
>
> **Status note.** The README was planned against 55 staged, uncommitted files. While this breakdown was being written, the owner committed them as `91741dc` ("[STR] Add Carts and inventories and checkout", 2026-12-26 00:47 +0300, 55 files, +7,993 / −8) and pushed it, so `main` = `origin/main` = `91741dc`. The commit part of 002-01 is therefore done, and only its review steps remain. The stash (002-02) is untouched and still at risk.

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-002-01 | Review and commit the staged work | DevOps | BLOCKED: D9 docs.rar (Q12); commit done in `91741dc` | — | Yes | ⚠ D9 docs.rar |
| STORE-P0-002-02 | Preserve the payments stash as a named branch | DevOps | BLOCKED: D8, ignore the stash | — | No | 🔒 the stash must not be dropped |
| STORE-P0-002-03 | Decide what happens to the online-payments work | Documentation | BLOCKED: D8, deferred | 002-02 | No | ⚠ D8 |
| STORE-P0-002-04 | Remove merged branches and protect main | DevOps | BLOCKED: GitHub settings and remote branch deletion | — (soft: 011-06) | No | 🔒 deleting a remote branch |

---

## STORE-P0-002: Secure the uncommitted and unmerged work

| Field | Value |
|---|---|
| Task ID | STORE-P0-002 |
| Title | Secure the uncommitted and unmerged work |
| Priority | P0 · launch gate |
| Type | DevOps |
| Status | BLOCKED |
| Approval | 🔒 pushing preserved branches, deleting a remote branch, and anything that could drop the stash; ⚠ D8, D9 |

### Problem description

Two large bodies of work lived only in one working copy:

1. **The checkout and orders work:** 55 files, about 8,000 lines. This is now committed and pushed.
2. **The online-payments work:** 72 files and 6,735 lines in `stash@{0}`.

A stash is a local ref. It is not pushed, and a `git stash drop` or `clear`, a fresh clone, a lost disk, or a history rewrite (001-06) loses it for good. There is also no branch protection or CI to stop an accidental force-push to `main`.

The launch depends on this item only through 002-01. A production build must come from committed, reviewed code.

### Current implementation

✅ Confirmed:

- **`main`:** `91741dc` = `origin/main`. The working tree is clean apart from this new `docs/roadmap/` folder.
- **`91741dc` contains:**
  - the frontend checkout module (6 files) and orders module (12 files)
  - core models and services (4)
  - a shared order-status component and page styles
  - changes to routes, header, cart, inventories, product-variants and products
  - the nginx `/api/` proxy ([nginx.conf:10-16](../../../Store-frontend/nginx.conf#L10-L16))
  - the Kerberos library swap ([Dockerfile:28](../../../StoreBackend/Dockerfile#L28))
  - the `appsettings.Development.json` port change (the file still holds the DB password; see P0-01)
  - 16 files under `docs/api/`
  - `docs.rar` (88,896 bytes)
- **`docs.rar`:** listing its file names, without extracting, shows a copy of `docs/api/` (the same 16 Markdown file names). The contents were not compared.
- **Debug code:** `91741dc` also brought in the `debugger;` statements at [header.ts:92](../../../Store-frontend/src/app/core/layout/header/header.ts#L92) and [product-variants.ts:61, 91](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts#L61), and the `console.log` at line 62. Removing them is 010-07.
- **`stash@{0}`:** "On PaymentsMethods: Checking out main…", created 2026-09-09 15:46 +0300.
  - Base `7bd314d`. 72 files, +6,735 / −1. The untracked-files part (`stash@{0}^3`) is empty.
  - `main` is now **19** commits ahead of the base.
  - The only file changed both in the stash and on `main` since the base is `StoreBackend/RestApi/Program.cs`. `Domain/Payments` is unchanged on `main` since the base.
  - It holds 129 `[Fact]`/`[Theory]` test methods, never run.
- **Branches:** local `PaymentsMethods` = `7bd314d` and `origin/docker-ignore` = `285e900` (2026-04-27). Both are ancestors of `main`, so both are fully merged.
- **CI:** none (`.github/` does not exist).

🔶 Not known: GitHub branch protection settings, and whether any other clone holds a copy of the stash.

### Required changes

1. Finish reviewing `91741dc`: build, run the tests, settle `docs.rar`, and add archive rules to `.gitignore` (002-01).
2. Put the stash's content on named branches without dropping the stash (002-02).
3. Record the owner's decision on the payments work (002-03).
4. Delete the two merged branches and protect `main` (002-04).

### Detailed implementation steps

1. Do 002-02 first. It is the only item where work can still be lost.
2. Do 002-01's review in parallel.
3. Ask the owner for D8 and D9.
4. Do 002-04's clean-up now. Add the required status checks once 011-06 exists.

### Affected files or modules

- Git refs: `refs/stash`, `PaymentsMethods`, `origin/docker-ignore`, and new branches proposed in 002-02.
- `docs.rar` and [.gitignore](../../../.gitignore).
- GitHub repository settings (branch protection).

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none to start. 002-03 needs 002-02.
- **Soft:** 002-04's required checks need 011-06.
- **Downstream:** 001-06 (history purge) needs 002-01 and 002-02 done.
- **Decisions:** D8 (payments work), D9 (`docs.rar`).

### Acceptance criteria

- [ ] `91741dc` builds (backend and frontend), and its existing tests pass. The result is recorded.
- [ ] The stash's content is reachable from a pushed branch, and `stash@{0}` still exists until the owner approves dropping it.
- [ ] D8 and D9 are answered and recorded.
- [ ] The merged branches are gone. `main` rejects force-pushes and direct deletion.

### Test scenarios

- **Success:** `git diff stash@{0} backup/payments-stash` is empty. `git stash list` still shows the stash.
- **Failure:** any command sequence that would drop the stash is refused in review.
- **Edge:** the stash applies on `7bd314d` without conflicts. A rebase onto `main` conflicts only in `Program.cs`, which is to be verified.
- **Security:** pushed branches carry no secret that is not already in history. The stash's `appsettings.json` copy holds the old, rotated values (P0-01).

### Definition of Done

- [ ] All four children are done or closed by decision.
- [ ] The owner has confirmed where the payments work lives.

### Risks and notes

- `git stash pop` and `git stash branch` both drop the stash on success. Use `git stash apply`.
- A history rewrite (001-06) does not carry `refs/stash` over. Preserve the stash before any rewrite.

---

## STORE-P0-002-01: Review and commit the staged work

| Field | Value |
|---|---|
| Task ID | STORE-P0-002-01 |
| Title | Review and commit the staged work |
| Priority | P0 · launch gate |
| Type | DevOps |
| Status | BLOCKED: D9 docs.rar (Q12); commit done in `91741dc` |
| Gate | Yes |
| Approval | ⚠ D9: whether `docs.rar` stays |

### Problem description

The checkout and orders feature, the nginx proxy and the API docs were staged but not committed. They are now committed as one pushed commit, without the logical split or the pre-commit checks this task planned. A production build must come from code that is known to build and pass its tests.

### Current implementation

- ✅ `91741dc` is on `origin/main`, with 55 files: +7,993 / −8.
- ✅ It includes `docs.rar` (88,896 bytes). By its file listing, it is an archive of the 16 `docs/api/*.md` files that the same commit also adds.
- ✅ The commit also carries the debug statements that 010-07 removes.
- 🔶 Whether `91741dc` builds and its tests pass has not been checked. Nothing was run during planning.

### Required changes

1. Verify that the commit builds and passes the existing tests.
2. Settle D9.
3. Add archive patterns to `.gitignore` so that the next archive is not committed by accident.

Splitting the commit is no longer worth it. It would need a force-push of `main` 🔒 and gains little.

### Detailed implementation steps

1. On a clean checkout of `91741dc`:
   - Backend: `dotnet build StoreBackend/StoreBackend.slnx`, then `dotnet test`.
   - Frontend: `npm ci`, `npx ng test --watch=false`, `npx ng build`.

   Record the results in this task.
2. Read the diff of `91741dc` once for anything that should not be public. The DB password in `appsettings.Development.json` is already known (P0-01).
3. ⚠ D9, the options for `docs.rar`:
   - **Remove it in a follow-up commit** (recommended). It duplicates `docs/api/`, archives do not diff, and it stays in history at a negligible 88 KB.
   - **Keep it.** That is only useful if someone outside the repository needs a single download.
4. Add `*.rar`, `*.zip` and `*.7z` to `.gitignore`, or only `*.rar` if the owner prefers.
5. Agree a commit-message and branch convention for P0 work, for example one branch per child task, `p0/003-02-checkout-transaction`.

### Affected files or modules

- `docs.rar` (removal, if D9 says so)
- [.gitignore](../../../.gitignore)
- No source change.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** none.
- **Decisions:** D9.

### Acceptance criteria

- [ ] The build and test results of `91741dc` are recorded: pass, or the failures are listed.
- [ ] D9 is answered. If the answer is removal, the follow-up commit is on `main`.
- [ ] `.gitignore` ignores the agreed archive types.

### Test scenarios

- **Success:** both apps build, and the existing tests (33 backend, about 226 frontend) pass on `91741dc`.
- **Failure:** a build or test failure becomes a bug ticket. Building on top of a red commit is not allowed.
- **Edge:** `git check-ignore -v test.rar` shows the new rule.
- **Security:** none beyond P0-01. The known DB password in `appsettings.Development.json` is handled by 001-03.

### Definition of Done

- [ ] Results recorded.
- [ ] D9 applied.
- [ ] Reviewed by a second person.

### Risks and notes

- Rewriting `91741dc` to split it or drop `docs.rar` would need a force-push of a shared branch. Do not do that without 🔒 approval, and only together with 001-06 if a rewrite happens at all.

---

## STORE-P0-002-02: Preserve the payments stash as a named branch

| Field | Value |
|---|---|
| Task ID | STORE-P0-002-02 |
| Title | Preserve the payments stash as a named branch |
| Priority | P0 · not a launch gate |
| Type | DevOps |
| Status | BLOCKED: D8, ignore the stash |
| Gate | No |
| Approval | 🔒 the stash must not be dropped; pushing the new branches is outward-facing |

### Problem description

The online-payments work exists only as `stash@{0}` in one local repository: 6,735 lines and 129 test methods. One wrong command, or one lost disk, deletes it.

### Current implementation

✅ `stash@{0}` is based on `7bd314d` (= the local `PaymentsMethods` branch). It contains:

- **The Integration project:** 25 files under `Integration/Payments`, plus `IntegrationSetup.cs` and `Integration.csproj`.
- **`Integration.Test`:** 8 files plus its csproj.
- **Domain:** `Domain/Payments` (6, including `IPaymentProvider.cs` and `IPaymentProviderResolver.cs`) and `Domain/Exeptions` (4).
- **RestApi:** `RestApi/Payments` (6), `RestApi/Setup` (3), `Program.cs`, and `ConfigurationKeys.cs`.
  - `RestApi.csproj` adds a `UserSecretsId` and a reference to Integration.
  - `appsettings.json` adds `Payments`, `ZainCash`, `Card` and `BankTransfer` sections. Their secret fields are empty, but the copy also carries the existing leaked values.
- **Tests:** `RestApi.Test/Payments` (5) and `Domain.Test/Payments` (3). The stash's `Domain.Test.csproj` adds the missing reference to `Domain` (compare 011-03).
- **Solutions:** both `.slnx` files.

Test files under `Integration.Test/Payments` declare `Secret` constants. 🔶 They are probably signature-test fixtures; confirm this in 001-01 before pushing.

### Required changes

Make the stash's exact content reachable from named branches, pushed to `origin`, while leaving `stash@{0}` in place.

### Detailed implementation steps

1. **Exact backup** (local, non-destructive):
   ```
   git branch backup/payments-stash stash@{0}
   ```
   This branch points at the stash commit itself, with its index and base parents.
2. **Working branch:**
   ```
   git switch -c feature/online-payments 7bd314d
   git stash apply --index stash@{0}
   ```
   Use **apply**, never `pop`. Never use `git stash branch`, which drops the stash on success.
3. On `feature/online-payments`, before committing, blank the leaked values in the stash's copy of `StoreBackend/RestApi/appsettings.json`: the DB connection string, `Jwt:SecretKey`, and the Cloudinary key and secret. Keep the new payment keys empty. Then commit with a message that names the stash and its date.
4. Verify:
   - `git diff stash@{0} backup/payments-stash` is empty.
   - `git diff stash@{0} feature/online-payments --stat` shows only the blanked config lines.
   - `git stash list` still shows `stash@{0}`.
5. 🔒 With the owner's approval, push `feature/online-payments`.

   About `backup/payments-stash`: it contains the leaked values exactly as the stash does. They are already public in `main`'s history, and rotated by 001-02. Push it too, or keep it local only, as the owner prefers. If 001-06 later rewrites history, include this branch.
6. Leave `stash@{0}` until the owner explicitly approves dropping it 🔒.

### Affected files or modules

- Git refs only: New (proposed) `backup/payments-stash` and `feature/online-payments`.
- In the new branch: `StoreBackend/RestApi/appsettings.json` (values blanked).

### API changes

None on `main`.

### Database changes

None. The stash may contain migrations; 002-03 checks this when integrating.

### Dependencies

- **Hard:** none.
- **Soft:** 001-01 (classify the test `Secret` constants before pushing).
- **Decisions:** none to preserve. D8 decides what happens next.

### Acceptance criteria

- [ ] `backup/payments-stash` exists, and its diff against `stash@{0}` is empty.
- [ ] `feature/online-payments` exists with one commit on `7bd314d`, and its tree matches the stash except for the blanked config values.
- [ ] After approval, the branch is on `origin`.
- [ ] `stash@{0}` still exists.

### Test scenarios

- **Success:** a fresh clone of `origin` can check out `feature/online-payments` and see all 72 files.
- **Failure:** `git stash apply --index` fails because the index cannot be restored. Then use `git stash apply` without `--index` and compare the trees by hand.
- **Edge:** binary or untracked files. The `^3` part is empty, so there are none.
- **Security:** `git show feature/online-payments:StoreBackend/RestApi/appsettings.json`, passed through a redacting filter, shows empty secret fields.

### Definition of Done

- [ ] Verified as above.
- [ ] The owner has confirmed the push, or the decision to keep it local is recorded.

### Risks and notes

- If someone has already dropped the stash elsewhere, this local copy is the only one. Act soon.
- `7bd314d` is 19 commits behind `main`. That is fine for preservation. Rebasing is 002-03's job.

---

## STORE-P0-002-03: Decide what happens to the online-payments work

| Field | Value |
|---|---|
| Task ID | STORE-P0-002-03 |
| Title | Decide what happens to the online-payments work |
| Priority | P0 · not a launch gate |
| Type | Documentation |
| Status | BLOCKED: D8, deferred |
| Gate | No |
| Approval | ⚠ D8 |

### Problem description

The stash holds a large, tested-but-never-run implementation of online payments: ZainCash, Card, BankTransfer and callbacks. It must not sit in limbo. Integrating it, parking it, or dropping it are all valid, and the choice is the owner's.

### Current implementation

- ✅ `main` supports cash on delivery only in practice. `PaymentMethod` lists Card, ZainCash, FastPay and BankTransfer, but there is no provider for them on `main`.
- ✅ The stash's textual overlap with `main` is only `Program.cs`.

Known gaps in the stash code, from reading it:

- Its `PaymentService` never updates the order status.
- `EnsureOrderCanTakeMoney` is called only in `Record`.
- `Initiate` overwrites `payment.TransactionId`.

These interact with the lifecycle rules being designed in P0-09.

### Required changes

A recorded D8 decision, and the follow-up that the decision implies.

⚠ **Options:**

- **A. Integrate in P0.** Rebase `feature/online-payments` onto `main`, resolve `Program.cs`, run the 129 test methods, fix the three gaps, and align with 003-02 and 009-03.
  - Cost: large.
  - Risk: it is built on top of the checkout and transition code that P0-03 and P0-09 are rewriting, so it would be reworked twice.
- **B. Park it for P1** (recommended). Keep the pushed branch and record the known gaps here. Revisit after 003-02 and 009-01 to 009-03 have landed, when the order and payment rules are stable. P0 launches with cash on delivery.
- **C. Drop it** 🔒. Delete the branches and the stash. The work is lost. Not recommended.

### Detailed implementation steps

1. Present options A, B and C to the owner, with the gaps listed above.
2. Record the answer in this file and in the README decision table.
3. For B: open a P1 ticket "Integrate online payments", linking `feature/online-payments`, the gaps, and the dependency on 009-03.
4. For A: create a child plan. Rebase, build, run the tests, then fix the gaps against the P0-09 rules. Treat it as blocked by 003-02 and 009-01.

### Affected files or modules

- This file and [README.md](README.md) (decision record).
- For A: the stash's 72 files.

### API changes

None for B or C. For A: new payment endpoints and a callback controller, to be documented in `docs/api/payments.md` when integrated.

### Database changes

None for B or C. For A: check the stash for migrations or entity changes before integrating.

### Dependencies

- **Hard:** 002-02 (decide only once the work is safe).
- **Soft:** 009-01 (the lifecycle rules shape how payments drive orders).
- **Decisions:** D8.

### Acceptance criteria

- [ ] D8 is recorded with its date.
- [ ] The follow-up for the chosen option exists: a P1 ticket, a child plan, or an approved deletion.

### Test scenarios

- **Success:** not applicable to a decision. For A, the 129 test methods run green after the rebase.
- **Failure:** for A, failing tests block the merge.
- **Edge:** for A, ZainCash sandbox tests that need real sandbox credentials are kept out of default CI runs.
- **Security:** for A, sandbox and merchant credentials go into user-secrets or the environment only (P0-01), never into `appsettings.json`.

### Definition of Done

- [ ] Decision recorded.
- [ ] The follow-up is created.

### Risks and notes

- Waiting is cheap only if 002-02 is done. An unpreserved stash is the real risk, not the delay.

---

## STORE-P0-002-04: Remove merged branches and protect main

| Field | Value |
|---|---|
| Task ID | STORE-P0-002-04 |
| Title | Remove merged branches and protect main |
| Priority | P0 · not a launch gate |
| Type | DevOps |
| Status | BLOCKED: GitHub settings and remote branch deletion |
| Gate | No |
| Approval | 🔒 deleting the remote branch `docker-ignore`; changing GitHub settings |

### Problem description

Stale branches confuse people about what is current. `main` has no recorded protection, so a mistaken force-push or deletion would rewrite or remove the shared history.

### Current implementation

- ✅ Local `PaymentsMethods` = `7bd314d` and `origin/docker-ignore` = `285e900`. Both are ancestors of `main` (checked with `git merge-base --is-ancestor`).
- ✅ There is no CI workflow.
- 🔶 The GitHub protection settings for `main` have not been checked (that needs owner access).

### Required changes

- Delete the two merged branches.
- Protect `main`: require a pull request, block force-push and deletion, and require the CI checks once 011-06 exists.

### Detailed implementation steps

1. Run `git branch -d PaymentsMethods`. `-d` refuses to delete unmerged work, so it is safe. Deleting it does not affect `stash@{0}`, which is its own ref.
2. 🔒 Run `git push origin --delete docker-ignore`.
3. On GitHub, add a rule (branch protection or ruleset) on `main`:
   - Require a pull request before merging.
   - Block force pushes.
   - Block deletion.
   - Optionally, require linear history.
4. Once 011-06 exists, add its jobs as required status checks. The job names in `.github/workflows/ci.yml` are `backend` (restore, build, test) and `frontend` (install, lint, test, build); `images` (Docker builds, no push) is recommended; `secrets` comes with 001-05. The workflow has no path filters, so every job reports on every pull request and a required check never waits forever.
5. If 001-06 option B is approved, sequence it before step 3, or lift the force-push block for that one operation 🔒.

### Affected files or modules

- Git refs: `PaymentsMethods` (local) and `origin/docker-ignore`.
- GitHub repository settings.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** 011-06 (required checks), 001-06 (a force-push must happen before protection, or as an exception).
- **Decisions:** none.

### Acceptance criteria

- [ ] `git branch -a` no longer lists `PaymentsMethods` or `origin/docker-ignore`.
- [ ] A direct push and a force-push to `main` are refused by GitHub.
- [ ] Once 011-06 exists, a pull request with a failing check cannot be merged.

### Test scenarios

- **Success:** a pull request with green checks merges.
- **Failure:** `git push --force origin main` from a test clone is rejected.
- **Edge:** an admin bypass, if enabled, is documented. Ideally it is off.
- **Security:** branch deletion through the GitHub UI is blocked for `main`.

### Definition of Done

- [ ] Branches deleted.
- [ ] Protection on, and checked with a refused test push.
- [ ] Required checks added once CI exists.

### Risks and notes

- Turning on "require pull request" changes the owner's habit of committing directly to `main`. Agree on it first.

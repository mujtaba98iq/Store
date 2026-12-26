# P0-01: Remove committed secrets and rotate exposed credentials

> **Parent:** STORE-P0-001 · **Children:** 6 · **Status:** IN PROGRESS · **Launch gate:** Yes
> Basis: `main` at `91741dc`, inspected 2026-12-26. `91741dc` is `adbec17` plus the 55 files that were staged during the audit; the owner committed and pushed it to `origin/main` on 2026-12-26, so the audit's line numbers still match. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).
>
> No secret value appears in this file. Keys are named; values never are.

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-001-01 | Inventory the exposed secrets and where they leaked | Security | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-001-02 | Rotate every exposed credential | Security | BLOCKED: D14, rotation deferred | 001-01 | Yes | 🔒 live credentials; ⚠ D14 |
| STORE-P0-001-03 | Move secrets out of tracked configuration | Backend, DevOps | APPROVED part A (uncommitted); part B BLOCKED | 001-01 | Yes | — |
| STORE-P0-001-04 | Fail fast on missing or weak configuration | Backend | APPROVED (uncommitted) | 001-03 | Yes | — |
| STORE-P0-001-05 | Keep secrets out of images and scan for leaks | DevOps | NOT STARTED: after 001-03; image part needs Q11 | 001-03 | Yes | — |
| STORE-P0-001-06 | Decide whether to purge secrets from git history | Security | BLOCKED: closed by D10 (no history rewrite) | 001-02, 002-02 | No | ⚠ D10; 🔒 force-push |

---

## STORE-P0-001: Remove committed secrets and rotate exposed credentials

| Field | Value |
|---|---|
| Task ID | STORE-P0-001 |
| Title | Remove committed secrets and rotate exposed credentials |
| Priority | P0 · launch gate |
| Type | Security |
| Status | IN PROGRESS |
| Approval | 🔒 rotating live credentials (001-02) and any history rewrite (001-06); ⚠ D10, D14 |

### Problem description

Real credentials sit in tracked files and have been in the GitHub history since the first commit. The owner's requirement for this item is:

> "Removing secrets from the current file is not enough. Previously exposed credentials must be rotated."

Anyone who has read the repository, a clone of it, or a Docker image built from it holds three things:

- **The JWT signing key.** With it, anyone can sign their own access token with `role: Admin` and call every admin endpoint. The API only checks the signature, issuer, audience and lifetime.
- **The PostgreSQL superuser password.** It is the same 5-character value in three configuration files and two test files. Wherever the database port is reachable (the deployment publishes it on all host interfaces), the password gives full database access.
- **The Cloudinary API key and secret.** They allow uploading, overwriting and deleting media in the store's Cloudinary account, and running up its usage.

### Current implementation

✅ Where the values are (keys only):

| File | Key (line) | A secret? | In history since |
|---|---|---|---|
| [appsettings.json](../../../StoreBackend/RestApi/appsettings.json) | `DB_CONNECTION_STRING` (L2) | **Yes**: the connection string contains a `Password=` field | `5d19dc9`, 2026-04-22 (initial commit) |
| same | `Jwt:SecretKey` (L11) | **Yes**: 32 characters, the live HS256 key | `5d19dc9` |
| same | `Jwt:Issuer` (L12), `Jwt:Audience` (L13) | No, settings | `5d19dc9` |
| same | `Cloudinary:CloudName` (L16) | No: an account identifier, visible in image URLs | `5a65a60`, 2026-08-28 |
| same | `Cloudinary:ApiKey` (L17), `Cloudinary:ApiSecret` (L18) | **Yes**: a credential pair | `5a65a60` |
| same | `Cloudinary:Folder` (L19) | No, a setting | `5a65a60` |
| [appsettings.Development.json](../../../StoreBackend/RestApi/appsettings.Development.json) | `DB_CONNECTION_STRING` (L2) | **Yes**: same password as above | `5d19dc9`; last changed in `91741dc` (port change, pushed) |
| same | `Jwt:Key` (L10) | Secret-shaped, 36 characters, different from `Jwt:SecretKey`. Only dead code reads it. | `5d19dc9` |
| [docker-compose.yml](../../../Store-deployment/docker-compose.yml) | `POSTGRES_PASSWORD` (L9); `DB_CONNECTION_STRING` env (L24) | **Yes**: same password again; the user is the `postgres` superuser (L8) | `5d19dc9` |
| [GlobalExceptionHandlerTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs) | Test data at L149, L155 (Cloudinary API key) and L205, L209 (`Password=` with the DB password) | **Yes**: the real Cloudinary API key and the real DB password, used as test input | `6785ea1`, 2026-09-12 |
| [ExceptionHandlingPipelineTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs) | Test data at L54, L105 (`Password=` with the DB password) | **Yes**: the real DB password | `6785ea1` |

✅ Other facts:

- The same 5-character database password appears in all three configuration files and, as a `Password=` value, in both test files. This was compared in the shell without printing it. A bare substring search for the password also matches two controllers, but only inside longer words, not as the credential.
- The two test files are not excluded by any scanner and are copied into every clone. A clean-up that edits only the configuration files leaves both values in the repository.
- Both appsettings files point at a loopback host on port 32300. The compose file publishes `32300:5432` on all interfaces ([docker-compose.yml:12](../../../Store-deployment/docker-compose.yml#L12)).
- The live code reads `Jwt:SecretKey` through `JwtSettings`: in [AuthConfigurations.cs:36-38](../../../StoreBackend/RestApi/Setup/Auth/AuthConfigurations.cs#L36-L38) to validate and in [JwtTokenGenerator.cs:28](../../../StoreBackend/RestApi/Setup/Auth/JwtTokenGenerator.cs#L28) to sign. Since 007-08 (uncommitted); at `91741dc` it was read from `IConfiguration` in `Domain/Auth/AuthService.cs:43` and `:112`.
- `Jwt:Key` and `Jwt:DurationInMinutes` are read by nothing. At `91741dc` only the unregistered `RestApi/Setup/Auth/AuthService.cs` read them; 007-08 deleted that class (uncommitted). Removing the two keys from `appsettings.Development.json` is left to 001-03, because that file holds real credentials.
- The connection string is read in [RestApi/Setup/DataSetup.cs:12-16](../../../StoreBackend/RestApi/Setup/DataSetup.cs#L12-L16). It threw only when the value was missing; since 001-04 an empty or blank value is refused too, with a message that names the key.
- Cloudinary was bound with no validation; since 001-04 it is validated at start-up ([CloudinarySetup.cs:10-15](../../../StoreBackend/RestApi/Setup/Cloudinary/CloudinarySetup.cs#L10-L15)). Its settings default to empty strings ([CloudinarySettings.cs:5-7](../../../StoreBackend/RestApi/Setup/Cloudinary/CloudinarySettings.cs#L5-L7)) and are used at [CloudinaryImageStorageService.cs:133](../../../StoreBackend/RestApi/Setup/Cloudinary/CloudinaryImageStorageService.cs#L133).
- [.dockerignore:24-26](../../../StoreBackend/.dockerignore#L24-L26) excludes `appsettings.Development.json` and `launchSettings.json`, but not `appsettings.json`. Every image built from [Dockerfile](../../../StoreBackend/Dockerfile) (`COPY . .` at L13) therefore ships the secrets.
- `RestApi.csproj` has no `UserSecretsId`, and `.gitignore` has no `.env` rule. Nothing scans for secrets, and there is no CI.
- Two files that look like candidates hold no secrets: `RestApi/Properties/launchSettings.json` (environment name and URLs only) and the scaffold project's `RestApi/Meddilewares/Meddilewares/appsettings*.json` (logging only).
- `stash@{0}` carries its own copy of `appsettings.json`, with the same existing values. Its new payment sections (ZainCash, Card, BankTransfer) have **empty** secret fields. The stash's `RestApi.csproj` adds a `UserSecretsId`.

🔶 Not verified:

- Whether the GitHub repository (`origin`) is public, and whether forks or other clones exist.
- Whether any image was pushed to a registry.
- Which environments, if any, use these exact credentials today.

### Required changes

1. List every exposed value and its blast radius (001-01).
2. Rotate each one at its provider and prove the old value no longer works (001-02).
3. Take the values out of tracked files: environment variables and user-secrets instead (001-03).
4. Make the app refuse to start without valid configuration (001-04).
5. Keep secrets out of images and stop new leaks with scanning (001-05).
6. Let the owner decide whether to rewrite history (001-06). That is optional; rotation is not.

### Detailed implementation steps

1. **Day 1:** do 001-01 and agree the rotation window with the owner (D14).
2. Put the new values into environment variables or the secret store first. ASP.NET Core lets environment variables override `appsettings.json` (`Jwt__SecretKey`, `Cloudinary__ApiKey`, `Cloudinary__ApiSecret`, `DB_CONNECTION_STRING`). Rotation therefore needs no code change and can happen before 001-03 is merged.
3. Rotate (001-02), then verify that the old values fail.
4. Merge 001-03 and 001-04 together, so that an emptied `appsettings.json` cannot start with blank keys.
5. Rebuild and replace every image (001-05). Turn on scanning.
6. Record the D10 decision. Run 001-06 only if the owner approves it in writing.

### Affected files or modules

- [StoreBackend/RestApi/appsettings.json](../../../StoreBackend/RestApi/appsettings.json): empty the secret values.
- [StoreBackend/RestApi/appsettings.Development.json](../../../StoreBackend/RestApi/appsettings.Development.json): remove the password and the dead `Jwt:Key`.
- [Store-deployment/docker-compose.yml](../../../Store-deployment/docker-compose.yml): read secrets from an env file.
- [StoreBackend/RestApi/RestApi.csproj](../../../StoreBackend/RestApi/RestApi.csproj): add a `UserSecretsId`.
- [GlobalExceptionHandlerTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs) and [ExceptionHandlingPipelineTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs): replace the real values with obviously fake fixtures.
- [StoreBackend/.dockerignore](../../../StoreBackend/.dockerignore) and [.gitignore](../../../.gitignore).
- [AuthConfigurations.cs](../../../StoreBackend/RestApi/Setup/Auth/AuthConfigurations.cs), [CloudinarySetup.cs](../../../StoreBackend/RestApi/Setup/Cloudinary/CloudinarySetup.cs) and [RestApi/Setup/DataSetup.cs](../../../StoreBackend/RestApi/Setup/DataSetup.cs): validation.
- New (proposed): `Store-deployment/.env.example`, `docs/security/secrets-inventory.md` (key names only), and a secret-scanning config.

### API changes

None to endpoints.

Operationally, rotating the JWT key invalidates every access token that has been issued. Clients get 401 and must refresh or sign in again.

### Database changes

No schema change. 🔒 The `postgres` role's password changes on every environment that uses the leaked value. 010-01 adds a dedicated least-privilege application role.

### Dependencies

- **Hard:** none to start. Inside the item: 001-02 and 001-03 need 001-01; 001-04 and 001-05 need 001-03; 001-06 needs 001-02 and 002-02.
- **Downstream:** 010-01 needs 001-03.
- **Decisions:** D14 (who rotates, and when), D10 (history purge).

### Acceptance criteria

- [ ] Every credential in the 001-01 inventory has been rotated, and a test with the old value fails at the provider (database, JWT, Cloudinary).
- [ ] No tracked file on `main` contains a secret value. The scanner reports no finding on the working tree.
- [ ] The app does not start when the JWT key, connection string or Cloudinary credentials are missing or too weak, and it says which key is wrong.
- [ ] No image in use or in a registry contains the old values.
- [ ] D10 is answered and recorded.

### Test scenarios

- **Success**
  - The app starts with the secrets supplied only through user-secrets (dev) or env vars (compose).
  - Login works with tokens signed by the new key.
  - An image upload works with the new Cloudinary pair.
- **Failure**
  - Start with `Jwt:SecretKey` missing: the process exits with a clear message.
  - The old DB password: `psql` authentication fails.
  - A JWT signed with the old key: 401.
  - The old Cloudinary pair: the provider rejects it.
- **Edge**
  - An old access token issued before rotation is refused even though it has not expired.
  - Changing `POSTGRES_PASSWORD` in compose does **not** change an existing database's password; see 001-02.
- **Security**
  - Sign a token with `role: Admin` using the old key and call `GET /api/users`: 401.
  - Scanning the repository and the new image finds no live secret.

### Definition of Done

- [ ] All six children are done, or explicitly closed by decision (001-06).
- [ ] The inventory lists a rotation date and a verification result for each credential, and no values.
- [ ] Code reviewed. Tests green in CI once 011-06 exists.
- [ ] Developer setup instructions describe user-secrets and `.env`.
- [ ] The owner has confirmed that the rotation is complete.

### Risks and notes

- Rotating the JWT key signs users out. With the refresh bug (007-02), most users will have to sign in again. Choose a quiet hour (D14).
- If 001-03 is merged before the new values are in the environment, the app fails to start. With 001-04 that failure is loud, which is intended.
- A history rewrite (001-06) is not a substitute for rotation. Clones, forks, caches and images keep the old values.
- The leaked JWT key could have been used to act as an admin with no trace except `CreatedById`/`UpdatedById` values on rows. 001-01 includes a look for unexpected changes.

---

## STORE-P0-001-01: Inventory the exposed secrets and where they leaked

| Field | Value |
|---|---|
| Task ID | STORE-P0-001-01 |
| Title | Inventory the exposed secrets and where they leaked |
| Priority | P0 · launch gate |
| Type | Security |
| Status | APPROVED (uncommitted), local scope (steps 1, 2, 8, 9). Developer 2; independent review PASS by Reviewer 2 (2026-12-26, 2 rounds, includes the second-person leak check). Steps 3–7 need the owner. Awaiting the owner's commit approval |
| Gate | Yes |
| Approval | — |

### Problem description

Rotation and clean-up need a complete list: every secret, every file and ref that holds it, every place it could have travelled (clones, forks, images, registries), and every environment that uses it. Without the list, one credential gets missed.

### Current implementation

✅ Confirmed so far (see the parent table): five secret values in tracked files, all present in pushed history:

- the DB password, in three configuration files and two test files
- `Jwt:SecretKey`
- the dead `Jwt:Key`
- `Cloudinary:ApiKey` (also copied into a test file) and `Cloudinary:ApiSecret`

The test copies were added in `6785ea1` (2026-09-12): [GlobalExceptionHandlerTests.cs:149, 155, 205, 209](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L149) and [ExceptionHandlingPipelineTests.cs:54, 105](../../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs#L54). They show why the search must cover every tracked file, not only configuration.

History, found with `git log -S<key name>`:

- `DB_CONNECTION_STRING`, `SecretKey` and `POSTGRES_PASSWORD` came in with `5d19dc9` (2026-04-22).
- Cloudinary `ApiKey` and `ApiSecret` came in with `5a65a60` (2026-08-28).
- The DB password is still present in the latest pushed commit `91741dc`.

Other refs:

- The stash `stash@{0}` holds a copy of `appsettings.json` with the same values.
- Test files in the stash (`Integration.Test/Payments/...`) declare `Secret` constants, 🔶 probably test fixtures.

🔶 Unknown: repository visibility, forks, registry pushes, deployed environments, and Cloudinary account activity.

### Required changes

Produce a written inventory that holds names and locations only, never values.

### Detailed implementation steps

1. List each secret as a row: key name, files and lines, first commit, refs that contain it (branches, the stash, tags), which system it opens, and who can rotate it.
2. Search all refs, not just `main`, for each key name:
   ```
   git log --all --oneline -S"ApiSecret"
   ```
   Include `refs/stash` and `origin/*`. Never print values. If you must compare values, compare them in the shell and print only "same" or "different".
3. On GitHub, record the repository's visibility, its fork count, open pull requests, and whether secret-scanning alerts exist. 🔶 This needs owner access.
4. Ask where images were built and pushed (Docker Hub, GHCR, a server's local cache). Every such image holds `appsettings.json` with the secrets.
5. List every environment that uses each credential: developers' machines, any server, the Cloudinary account.
6. On each deployed host, check whether port 32300 is reachable from outside. The compose file publishes it on all interfaces.
7. Look for misuse:
   - Cloudinary usage reports for unexpected uploads or deletions.
   - Unexpected `Admin` users, or rows changed by unknown `UpdatedById` values.
   - Database logs, if any exist.
8. Review the stash's test `Secret` constants and decide whether each is a fixture or a real sandbox secret. Do this before 002-02 pushes anything.
9. Save the inventory as New (proposed) `docs/security/secrets-inventory.md`, or in the owner's private tracker if the repository is public.

### Affected files or modules

- Read only: [appsettings.json](../../../StoreBackend/RestApi/appsettings.json), [appsettings.Development.json](../../../StoreBackend/RestApi/appsettings.Development.json), [docker-compose.yml](../../../Store-deployment/docker-compose.yml), [.dockerignore](../../../StoreBackend/.dockerignore), the two `RestApi.Test/ErrorHandling` test files named above, and `stash@{0}`.
- Search every tracked file, not only configuration, by comparing values in the shell and printing only file names (`git grep -l -F` with the value held in a shell variable).
- New (proposed): `docs/security/secrets-inventory.md`.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** none.
- **Decisions:** none. The owner must give GitHub and hosting access for steps 3–7.

### Acceptance criteria

- [ ] The inventory covers the 5 secret values, every file and ref that holds them, and every place each has travelled. **Met for git and the local machine** (6 secrets, S6 found during the work; all 2300 git objects, `docs.rar`, the working tree including ignored files). GitHub, registries, hosts and the database are open owner questions in the inventory (steps 3–7).
- [x] Each row names an owner for rotation: "the owner, to confirm" (D14 defers rotation).
- [x] The inventory contains no secret value. A search of it for any of the values returns nothing. Checked by Developer 2 and, independently, by Reviewer 2 (values and 6-character fragments: 0).
- [x] The stash's test `Secret` constants are classified: all are fixtures.

### Test scenarios

- **Success:** the inventory's list of keys matches a fresh `grep` for `Password=|SecretKey|ApiSecret|ApiKey|POSTGRES_PASSWORD|"Key"` across all refs.
- **Failure:** a secret found later that is not in the inventory means the task is reopened.
- **Edge:** values that exist only in the stash or in a branch on `origin`. Values in built images that are no longer in git.
- **Security:** the inventory itself is reviewed by a second person for leaked values before it is committed.

### Definition of Done

- [ ] The inventory is reviewed and stored where the owner chose. Reviewed (Reviewer 2, 2 rounds, including the second-person leak check). Stored at [docs/security/secrets-inventory.md](../../security/secrets-inventory.md), uncommitted; the owner confirms the location.
- [ ] Rotation owners are assigned, and 001-02 can start. Owners are "the owner, to confirm"; 001-02 stays blocked by D14.

### Risks and notes

- Public visibility (🔶) changes the urgency, not the work. The values must be treated as public either way.
- Do not paste values into tickets, chats or AI tools while doing this.
- **Implemented (2026-12-26, Developer 2; Reviewer 2 PASS in round 2).** Six secrets: S1 database password, S2 `Jwt:SecretKey`, S3 `Jwt:Key` (unused), S4 and S5 Cloudinary, and **S6, new: the example refresh token in `docs/api/auth.md`** has the shape of a real token (88-character base64 of 64 bytes), sits next to an account email, and has been pushed since `91741dc`; a copy is in `docs.rar`. The placeholder fix goes to 001-03, revocation to 001-02. Other facts: `.dockerignore` does not exclude `appsettings.json`, so backend images carry S1, S2, S4 and S5; ignored `bin/obj` folders hold copies; two unreachable local git objects hold copies (never pushed). Rule added for all later work: never print a hash or checksum of any secret value, because S1 is short enough that a hash reveals it.

---

## STORE-P0-001-02: Rotate every exposed credential

| Field | Value |
|---|---|
| Task ID | STORE-P0-001-02 |
| Title | Rotate every exposed credential |
| Priority | P0 · launch gate |
| Type | Security |
| Status | BLOCKED: D14, rotation deferred |
| Gate | Yes |
| Approval | 🔒 changes live credentials; ⚠ D14: who rotates, and when |

### Problem description

The old values are in pushed history and in images. Only new values at each provider stop someone who already has the old ones. This is the owner's explicit requirement.

### Current implementation

✅ All the leaked values are still the live configuration in the tracked files (parent table). No rotation has happened. The database user is the `postgres` superuser ([docker-compose.yml:8](../../../Store-deployment/docker-compose.yml#L8)), and its password is 5 characters long.

### Required changes

New, strong values for:

- the PostgreSQL password (on every environment that uses the leaked one)
- the JWT signing key
- the Cloudinary API key pair

Each new value is delivered only through environment variables or a secret store. After rotation, each old value is shown to fail.

### Detailed implementation steps

1. Agree a window with the owner (D14). Rotating the JWT key ends every current access token.
2. Generate the values on a trusted machine. For example:
   - JWT: `openssl rand -base64 64`, which gives 64 random bytes and comfortably exceeds HS256's 256-bit minimum.
   - DB: a random password of at least 24 characters.

   Store both in the secret store or password manager, never in git.
3. **PostgreSQL**, on each environment:
   - Connect as an admin and run `ALTER ROLE postgres WITH PASSWORD '<new>';`.
   - ⚠ Changing `POSTGRES_PASSWORD` in compose does **not** change an existing database. The image applies it only when the data volume is first created.
   - Then update `DB_CONNECTION_STRING` wherever it is set.
4. **JWT:** set `Jwt__SecretKey` in the backend's environment and restart.
   - Optional 🔒: revoke all refresh tokens (`UPDATE users SET refresh_token_revoke_at = now()`; check the column name in the migrations first) if the owner wants every session ended.
   - Refresh tokens are random values stored as BCrypt hashes and do not depend on the JWT key.
5. **Cloudinary:** in the Cloudinary console, create a new API key, set `Cloudinary__ApiKey` and `Cloudinary__ApiSecret`, restart, upload a test image, then disable or delete the old key. 🔶 Check the exact console steps against Cloudinary's current UI.
6. **Dead `Jwt:Key`:** nothing validates tokens with it, so no rotation is needed. Delete it in 001-03.
7. Verify that each old value fails:
   - `psql` with the old password is refused.
   - A token signed with the old key gets 401.
   - An API call with the old Cloudinary pair is rejected.
8. Record the date and the verification result in the inventory.

### Affected files or modules

- No tracked file gets the new values.
- Environment or secret-store entries: `DB_CONNECTION_STRING`, `Jwt__SecretKey`, `Cloudinary__ApiKey`, `Cloudinary__ApiSecret`.
- The compose `POSTGRES_PASSWORD` source; see 001-03.

### API changes

None to endpoints. Existing access tokens stop working: 401, then refresh or sign in again.

### Database changes

🔒 A password change on the `postgres` role in every affected environment. Optionally, a bulk revocation of refresh tokens.

### Dependencies

- **Hard:** 001-01 (the list).
- **Soft:** none. It can run before 001-03, because environment variables override `appsettings.json`.
- **Decisions:** D14.

### Acceptance criteria

- [ ] Each rotated credential has a dated verification that the old value fails.
- [ ] The app works with the new values: login, an admin call, an image upload, database reads and writes.
- [ ] No new value has been written to any tracked file, ticket or chat.

### Test scenarios

- **Success:** sign in, then call an admin endpoint with a fresh token. Upload a product image. Place a checkout.
- **Failure:**
  - The old DB password is refused.
  - A token signed with the old key gets 401.
  - The old Cloudinary pair is rejected.
- **Edge:**
  - An access token issued 5 minutes before rotation gets 401 at once.
  - A compose environment whose volume already exists keeps the old password until `ALTER ROLE` is run.
- **Security:** a forged `role: Admin` token signed with the old key is refused on `GET /api/users`.

### Definition of Done

- [ ] Every environment is rotated and verified.
- [ ] The inventory is updated.
- [ ] The owner has confirmed.

### Risks and notes

- If a developer's local database also used the leaked password and its port was published, rotate it too.
- Rotation without 001-03 means the next deploy from the files could bring the old values back. Merge 001-03 soon after.

---

## STORE-P0-001-03: Move secrets out of tracked configuration

| Field | Value |
|---|---|
| Task ID | STORE-P0-001-03 |
| Title | Move secrets out of tracked configuration |
| Priority | P0 · launch gate |
| Type | Backend, DevOps |
| Status | APPROVED part A (uncommitted). Developer 2; independent review PASS by Reviewer 2 (2026-12-26, 2 rounds). Part B (empty the values in appsettings, user-secrets, compose and .env) BLOCKED on Q15 and Q11. Awaiting the owner's commit approval for part A |
| Gate | Yes |
| Approval | — |

### Problem description

Secrets live in tracked JSON and YAML files. Every new commit of those files risks another leak, and every image carries them.

### Current implementation

- ✅ The secret values are in [appsettings.json:2, 11, 17-18](../../../StoreBackend/RestApi/appsettings.json#L2), [appsettings.Development.json:2, 10](../../../StoreBackend/RestApi/appsettings.Development.json#L2) and [docker-compose.yml:9, 24](../../../Store-deployment/docker-compose.yml#L9).
- ✅ `RestApi.csproj` has no `UserSecretsId`, and `.gitignore` has no `.env` rule.
- ✅ The keys are read under these names:
  - `DB_CONNECTION_STRING`, a flat key ([ConfigurationKeys.cs:5](../../../StoreBackend/RestApi/Configration/ConfigurationKeys.cs#L5))
  - `Jwt:SecretKey`, `Jwt:Issuer` and `Jwt:Audience`
  - the `Cloudinary` section ([ConfigurationKeys.cs:6](../../../StoreBackend/RestApi/Configration/ConfigurationKeys.cs#L6))
- ✅ The stash's `RestApi.csproj` already adds a `UserSecretsId`, and some of its tests refer to it.

### Required changes

- Tracked files keep the key names and non-secret settings. Secret values are empty.
- Development uses .NET user-secrets.
- Compose reads an untracked `.env` file.
- A tracked `.env.example` documents the variables, with placeholder text only.

### Detailed implementation steps

1. In `appsettings.json`, set `DB_CONNECTION_STRING`, `Jwt:SecretKey`, `Cloudinary:ApiKey` and `Cloudinary:ApiSecret` to `""`. Keep `Issuer`, `Audience`, `CloudName` and `Folder`, or move `CloudName` too if the owner prefers.
2. In `appsettings.Development.json`:
   - Remove the password from `DB_CONNECTION_STRING`, or the whole key.
   - Delete `Jwt:Key` and `Jwt:DurationInMinutes`. They are dead; their reader is removed in 007-08.
3. Run `dotnet user-secrets init` in `StoreBackend/RestApi`. If D8 keeps the payments work, reuse the stash's `UserSecretsId` value so that its tests keep working.
4. Document the developer setup: `dotnet user-secrets set "Jwt:SecretKey" "<value>"` and the same for each key.
5. In compose, replace literals with `${VAR}` references:
   - `POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}`
   - `DB_CONNECTION_STRING=${DB_CONNECTION_STRING}`
   - add `Jwt__SecretKey`, `Cloudinary__ApiKey` and `Cloudinary__ApiSecret`
   - use `env_file: .env` or compose's default `.env` lookup
6. Create New (proposed) `Store-deployment/.env.example`, with key names and descriptions only.
7. Add `.env`, `*.env` and `!.env.example` to `.gitignore`.
8. In [GlobalExceptionHandlerTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs) (L149, L155, L205, L209) and [ExceptionHandlingPipelineTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs) (L54, L105), replace the real Cloudinary key and DB password with obviously fake values such as `test-api-key` and `Password=not-a-real-password`. Keep what each test asserts: they check that the error handler hides these values, and that works with any value.
9. Check that `dotnet run` (dev, with user-secrets) and `docker compose up` (with `.env`) both start.

### Affected files or modules

- [StoreBackend/RestApi/appsettings.json](../../../StoreBackend/RestApi/appsettings.json)
- [StoreBackend/RestApi/appsettings.Development.json](../../../StoreBackend/RestApi/appsettings.Development.json)
- [StoreBackend/RestApi/RestApi.csproj](../../../StoreBackend/RestApi/RestApi.csproj)
- [Store-deployment/docker-compose.yml](../../../Store-deployment/docker-compose.yml)
- [.gitignore](../../../.gitignore)
- [RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs) and [ExceptionHandlingPipelineTests.cs](../../../StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs): fake fixtures in place of the real values
- New (proposed): `Store-deployment/.env.example`, and a setup section in [README.md](../../../README.md) or the docs.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** 001-01.
- **Soft:** run alongside 001-02, putting the new values in the environment before this lands. Merge together with 001-04.
- **Decisions:** D8 affects which `UserSecretsId` to reuse.

### Acceptance criteria

- [ ] `git grep` for each old and new value returns nothing in any tracked file, test files included. Part A removed them from the test files and `docs/api/auth.md` in the working tree; `appsettings.json`, `appsettings.Development.json` and the compose file still hold them (part B).
- [ ] A new developer can start the API by following the documented user-secrets steps.
- [ ] `docker compose up` works with a `.env` copied from `.env.example` and filled in.
- [x] `.env` is ignored by git (`.env`, `*.env`, `.env.*`, with `!.env.example` kept trackable; checked with `git check-ignore`).

### Test scenarios

- **Success:** dev start with user-secrets; compose start with `.env`.
- **Failure:** compose without `.env` fails to start the backend with a clear configuration error (via 001-04).
- **Edge:**
  - An environment variable overrides `appsettings.json` (`Jwt__SecretKey` beats an empty `Jwt:SecretKey`).
  - `DB_CONNECTION_STRING` is a flat key, with no `__`.
- **Security:** `git status` after creating `.env` shows it as ignored. A scan of the working tree is clean.

### Definition of Done

- [ ] Reviewed.
- [ ] Setup documentation updated.
- [ ] Tests green in CI once 011-06 exists.
- [ ] Deployed environments carry the values in their environment before the merge.

### Risks and notes

- Deploying this before the environment holds the values takes the site down. Sequence carefully.
- `.env` on a server must be readable only by the deploying user (`chmod 600`).
- **From the 011-01 test audit (2026-12-26, [test-audit.md](../../testing/test-audit.md)):** replace the real Cloudinary API key and the real database password used as literals in `GlobalExceptionHandlerTests.cs` and `ExceptionHandlingPipelineTests.cs` with fake values. Until then, 011-01's criterion "the real credential values are gone from the test files" stays open.
- **Split into two parts (orchestrator, 2026-12-26).**
  - **Part A, no configuration change (READY):** step 8 (fake values in the two test files, replaced by a script that never displays the real ones); step 7 (`.env` rules in `.gitignore`); and, from the 001-01 inventory, replace the S6 example refresh token in [docs/api/auth.md](../../api/auth.md) with an obvious placeholder, and the example account email with an address on the reserved `example.com` domain. The copy inside `docs.rar` waits for Q12.
  - **Part B, configuration (BLOCKED):** steps 1–6 and 9. Emptying the values in `appsettings.json` changes the configuration every environment starts from, so it needs the owner's answer to Q15 (now, or with the rotation in 001-02). The compose part also needs Q11.
  - Replacing the example token in the docs does not revoke it. Revoking it is the owner's step: sign in again as that account (001-02).
- **For part B (found in 001-04, 2026-12-26):** compose gets the JWT and Cloudinary values only from the `appsettings.json` baked into the image. Once part B empties them, compose must supply them, or the API refuses to start (001-04). Developers will also need Cloudinary values in their user-secrets; any non-empty placeholders let the API start.
- **Part A implemented (2026-12-26, Developer 2; Reviewer 2 PASS in round 2).**
  - The two ErrorHandling test files use `test-cloudinary-api-key` and `Password=not-a-real-password` on their six credential lines. Scripts made the replacement without displaying the real values. Each fake-value assertion still fails on its own when the handler leaks the message, and a failing assertion can now print only fake text.
  - `.gitignore` ignores `.env`, `*.env` and `.env.*`, and keeps `.env.example` trackable.
  - The example refresh token in `docs/api/auth.md` is `<refresh-token>`. The real example account email is `user@example.com` in `auth.md`, `users.md` and, through 007-05, two backend tests.
  - The truncated JWT example holds no personal data and was left as it is.
  - The 001-01 inventory is updated: the working tree no longer holds the values outside the three configuration files; `HEAD`, history and `docs.rar` still do.

---

## STORE-P0-001-04: Fail fast on missing or weak configuration

| Field | Value |
|---|---|
| Task ID | STORE-P0-001-04 |
| Title | Fail fast on missing or weak configuration |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | APPROVED (uncommitted). Developer 2; independent review PASS by Reviewer 2 (2026-12-26, 2 rounds). Awaiting the owner's commit approval |
| Gate | Yes |
| Approval | — |

### Problem description

Once the secrets come from the environment, a missing or mistyped variable must stop the app at start-up with a clear message. Today it would surface later, in confusing ways.

### Current implementation

Recorded when the task was planned, before 007-08 and this task changed the code (see "Implemented" below).

- ✅ A null JWT key makes `Encoding.UTF8.GetBytes(null)` throw `ArgumentNullException`, with no message naming the key (today at [AuthConfigurations.cs:36-38](../../../StoreBackend/RestApi/Setup/Auth/AuthConfigurations.cs#L36-L38)).
- 🔶 An empty or short key starts fine and fails only when the first token is signed. Microsoft.IdentityModel rejects HS256 keys under 256 bits.
- ✅ The connection string throws only when missing (today [DataSetup.cs:12-16](../../../StoreBackend/RestApi/Setup/DataSetup.cs#L12-L16)). An empty string passes.
- ✅ Cloudinary has no validation (today [CloudinarySetup.cs:10-15](../../../StoreBackend/RestApi/Setup/Cloudinary/CloudinarySetup.cs#L10-L15)). Empty defaults ([CloudinarySettings.cs:5-7](../../../StoreBackend/RestApi/Setup/Cloudinary/CloudinarySettings.cs#L5-L7)) fail only on the first upload.

### Required changes

Use the options pattern with `ValidateOnStart()` for the JWT, Cloudinary and database settings. The error must name the missing key without echoing its value.

### Detailed implementation steps

1. Bind a JWT options class to the `Jwt` section. Validate:
   - `SecretKey` is non-empty and `Encoding.UTF8.GetByteCount(SecretKey) >= 32`
   - `Issuer` and `Audience` are non-empty
   - call `.ValidateOnStart()`

   Coordinate with 007-08: it removes the dead `JwtSettings` (which has `Key`). Either rename that class's property to `SecretKey` and reuse it, or create a new class. Do not keep both.
2. `AddOptions<CloudinarySettings>().Bind(...).Validate(s => s.CloudName != "" && s.ApiKey != "" && s.ApiSecret != "", "Cloudinary:CloudName/ApiKey/ApiSecret must be set").ValidateOnStart()`.
3. Treat an empty `DB_CONNECTION_STRING` like a missing one (`string.IsNullOrWhiteSpace`).
4. Make `AuthConfigurations` read from the validated options instead of `builder.Configuration["Jwt:SecretKey"]`.
5. Keep the messages free of values: "Jwt:SecretKey is missing or shorter than 32 bytes."

### Affected files or modules

- [AuthConfigurations.cs](../../../StoreBackend/RestApi/Setup/Auth/AuthConfigurations.cs)
- [AuthSetup.cs](../../../StoreBackend/RestApi/Setup/Auth/AuthSetup.cs)
- [JwtSettings.cs](../../../StoreBackend/RestApi/Setup/Auth/JwtSettings.cs), with 007-08
- [CloudinarySetup.cs](../../../StoreBackend/RestApi/Setup/Cloudinary/CloudinarySetup.cs)
- [CloudinarySettings.cs](../../../StoreBackend/RestApi/Setup/Cloudinary/CloudinarySettings.cs)
- [RestApi/Setup/DataSetup.cs](../../../StoreBackend/RestApi/Setup/DataSetup.cs)

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** 001-03 (the keys are now read from their new location). Part A is enough: part B keeps the key names, and the validation applies whatever the source (appsettings, user-secrets or environment).
- **Soft:** 007-08 (the same files).
- **Decisions:** none.

### Acceptance criteria

- [x] With any required key missing or empty, the process exits non-zero within start-up, and the log names the key. *(The refusal goes to stderr, which a container captures as its log.)*
- [x] A JWT key under 32 bytes is refused at start-up.
- [x] With valid settings, start-up is unchanged.

### Test scenarios

- **Success:** valid settings start the app; the health endpoint returns 200.
- **Failure:**
  - Each of `Jwt:SecretKey`, `Jwt:Issuer`, `Jwt:Audience`, `Cloudinary:ApiKey`, `Cloudinary:ApiSecret` and `DB_CONNECTION_STRING`, set empty, stops start-up with its own message.
- **Edge:**
  - A 31-byte key fails and a 32-byte key passes.
  - Multi-byte UTF-8 characters are counted in bytes, not characters.
- **Security:** the failure log does not contain the configured value; assert on the captured log.

### Definition of Done

- [x] Reviewed (Reviewer 2, 2 rounds).
- [x] Unit tests for the validators, plus one host-start test. *(011-02 is blocked, so the host-start tests run the real entry point with an empty content root and an unreachable database.)*
- [ ] Green in CI. The 011-06 workflow runs these tests, but has not run on GitHub yet (owner step).

### Risks and notes

- Validating Cloudinary at start-up means a developer without Cloudinary credentials cannot run the API. If that matters, validate only outside Development. That is an implementation choice to agree in review. *(Agreed in review: validated in every environment. Every current configuration has the three keys, and any non-empty placeholder lets the API start; only uploads would fail.)*
- **Implemented (2026-12-26, uncommitted).** Developer 2; Reviewer 2; 2 review rounds.
  - `JwtSettings`, the one JWT settings class since 007-08, is validated with `ValidateOnStart()`: `Jwt:SecretKey` must be non-blank and at least 32 UTF-8 bytes; `Jwt:Issuer` and `Jwt:Audience` must be non-blank. Step 4 (read from validated options) was already met by 007-08.
  - `CloudinarySettings` is bound as options and validated the same way: `CloudName`, `ApiKey` and `ApiSecret` must be non-blank, in every environment. A script that printed only yes or no confirmed that local Development, `appsettings.json` alone and compose all have the three keys, and the JWT key is long enough in each.
  - An empty or blank `DB_CONNECTION_STRING` is refused like a missing one.
  - Each message names its key and never a value, for example "Jwt:SecretKey is missing or shorter than 32 bytes."
  - Beyond the plan: `Program.cs` runs the start-up validation right after `Build()`. `ValidateOnStart` alone runs when the host starts, which is after `EnableAutoMigration()` and `SeedCatalog()`, so a misconfigured app would have migrated and seeded the database before refusing.
  - Reviewer 2 ran the built API with made-up bad values: it exits non-zero, stderr names the key, no value is echoed, and no database connection is attempted. With valid made-up values it goes on to the migration as before.
  - `RestApi.Test/Configuration/StartupValidationTests.cs` has 29 cases, with in-memory values only: each key empty, blank or absent; keys of 31 and 32 bytes, also in two-byte characters; a valid start; and two runs of the real entry point that must refuse before touching the database. They are isolated from the machine's environment variables. The existing test hosts needed no change.
- **Not done (optional, from the review):** the early check's refusal reaches stderr through the runtime's unhandled-exception output, not through `ILogger`. Containers capture stderr, so the criterion holds.

---

## STORE-P0-001-05: Keep secrets out of images and scan for leaks

| Field | Value |
|---|---|
| Task ID | STORE-P0-001-05 |
| Title | Keep secrets out of images and scan for leaks |
| Priority | P0 · launch gate |
| Type | DevOps |
| Status | NOT STARTED: after 001-03; image part needs Q11 |
| Gate | Yes |
| Approval | — |

### Problem description

Images built until now contain `appsettings.json` with the old values. Nothing stops a developer from committing a new secret tomorrow.

### Current implementation

- ✅ [.dockerignore:24-26](../../../StoreBackend/.dockerignore#L24-L26) excludes only `appsettings.Development.json` and `launchSettings.json`.
- ✅ `COPY . .` ([Dockerfile:13](../../../StoreBackend/Dockerfile#L13)) and `dotnet publish` put `appsettings.json` into `/app`.
- ✅ There is no secret scanner, pre-commit hook or CI (`.github/` does not exist).

### Required changes

- Images contain only non-secret configuration.
- Old images are replaced and deleted.
- A scanner checks every push.

### Detailed implementation steps

1. After 001-03, `appsettings.json` has no secrets, so shipping it is fine. Add `**/.env`, `**/*.env` and `**/secrets*.json` to `.dockerignore` anyway, as a guard.
2. Rebuild the backend image, then inspect it:
   ```
   docker run --rm --entrypoint cat <image> /app/appsettings.json
   ```
   The secret keys must be empty.
3. Delete old images from every registry and host found in 001-01. Prune build caches on build machines.
4. Add [gitleaks](https://github.com/gitleaks/gitleaks), or an equivalent:
   - Locally: a documented pre-commit hook. Optional for developers.
   - In CI: a job in the 011-06 workflow that fails the build on findings.
5. Baseline: the history holds the old, now rotated, values. Either scan only new commits (`--log-opts` with a commit range), or record their fingerprints in a `.gitleaksignore` with a comment saying that they were rotated on a given date.
6. If the repository plan allows it, turn on GitHub secret scanning and push protection. 🔶 Availability depends on visibility and plan.

### Affected files or modules

- [StoreBackend/.dockerignore](../../../StoreBackend/.dockerignore)
- New (proposed): a gitleaks config (`.gitleaks.toml` or `.gitleaksignore`), and a CI step in the 011-06 workflow.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** 001-03 (an image is clean only once the file is clean).
- **Soft:** 011-06 (the CI job). The scanner can run locally first.
- **Decisions:** none.

### Acceptance criteria

- [ ] A freshly built image's `appsettings.json` has empty secret keys.
- [ ] No old image remains in a registry or on a host listed in 001-01.
- [ ] CI fails when a test commit adds a fake secret.

### Test scenarios

- **Success:** a clean branch passes the scan.
- **Failure:** a branch that adds a fake AWS-style key or a `Password=` connection string fails the scan.
- **Edge:** the rotated old values in history do not fail every build, thanks to the baseline. A new value in a `.json` under `docs/` is still caught.
- **Security:** `docker history` and image layer inspection show no secret in any layer.

### Definition of Done

- [ ] Reviewed.
- [ ] The scanner runs in CI.
- [ ] Old images are deleted, and the inventory is updated.

### Risks and notes

- The baseline must not hide new leaks. Keep it to exact fingerprints, not paths.

---

## STORE-P0-001-06: Decide whether to purge secrets from git history

| Field | Value |
|---|---|
| Task ID | STORE-P0-001-06 |
| Title | Decide whether to purge secrets from git history |
| Priority | P0 · not a launch gate |
| Type | Security |
| Status | BLOCKED: closed by D10 (no history rewrite) |
| Gate | No |
| Approval | ⚠ D10; 🔒 force-push to `origin`, which rewrites every commit hash |

### Problem description

The old values stay readable in history (`5d19dc9`, `5a65a60` and later commits, up to `91741dc`). After rotation they are useless to an attacker. The owner may still want them gone, for hygiene or because the repository is or becomes public.

### Current implementation

- ✅ The values are in commits on `main` and `origin/main`, and in `stash@{0}`.
- ✅ `origin` is `https://github.com/mujtaba98iq/Store.git`.
- 🔶 Visibility, forks and pull-request refs are unknown.

### Required changes

A recorded decision (D10). If the decision is yes, a controlled rewrite.

⚠ **Options:**

- **A. No rewrite** (recommended once 001-02 is verified). Rotation makes the old values worthless. No disruption.
- **B. Rewrite with `git filter-repo --replace-text`** across all refs, then force-push every branch and tag 🔒. Every clone must be re-cloned. Commit hashes change, so any doc or ticket citing `91741dc` and similar goes stale. GitHub keeps cached views, forks and pull-request refs; purging them needs a GitHub Support request.
- **C. Start a new repository** from a cleaned snapshot. The history is lost.

### Detailed implementation steps

Only for option B, and only after written approval.

1. Confirm that 001-02 is verified, that no work is left uncommitted (the staged work already is, in `91741dc`), and that the stash is preserved on a branch (002-02). `filter-repo` does not keep `refs/stash` or reflogs.
2. Announce a freeze. Make a mirror backup (`git clone --mirror`) kept offline.
3. Write a `replacements.txt` holding the old values, outside the repository, and delete it afterwards. Run `git filter-repo --replace-text replacements.txt` on a fresh mirror clone.
4. Check with `git log --all -S'<value>'` (run locally, never printed) that nothing remains.
5. 🔒 Force-push all refs. Lift branch protection temporarily if 002-04 has added it.
6. Ask GitHub Support to purge cached references. Ask every collaborator to re-clone.
7. Update the docs that cite old commit hashes.

### Affected files or modules

All history, all refs. No working-tree file changes beyond 001-03.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** 001-02 (a purge without rotation protects nothing), 002-02 (the stash preserved, because a rewrite would orphan it).
- **Soft:** 002-04. Branch protection must allow the one-off force-push, or be applied after it.
- **Decisions:** D10.

### Acceptance criteria

- [ ] D10 is recorded with its date and the owner's name.
- [ ] For B: no ref on `origin` contains any old value. All collaborators have re-cloned. The mirror backup is stored offline and then destroyed after an agreed period.

### Test scenarios

- **Success (B):** `git log --all -S` for each value on a fresh clone finds nothing.
- **Failure (B):** a forgotten branch still holds a value, so the job is not done.
- **Edge:** the preserved payments branch and backup ref are included in the rewrite. Tags too.
- **Security:** the replacements file never enters the repository or CI logs.

### Definition of Done

- [ ] The decision is recorded.
- [ ] For B: the rewrite is verified, collaborators are informed, and stale hashes in the docs are updated.

### Risks and notes

- A force-push to a shared `main` can lose other people's unpushed work. Freeze first.
- Option A is acceptable **only** after 001-02 is verified. The owner's requirement is rotation, not deletion.

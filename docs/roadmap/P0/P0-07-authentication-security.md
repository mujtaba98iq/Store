# P0-07: Fix authentication and session security

> **Parent:** STORE-P0-007 · **Children:** 10 · **Status:** Not started · **Launch gate:** Yes
> Basis: `main` at `91741dc` (= `origin/main`), inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-007-01 | Fix the inverted logout revocation | Security | Not started | — | Yes | — |
| STORE-P0-007-02 | Fix the refresh-token request contract | Backend, Frontend | Not started | — | Yes | ⚠ D13 |
| STORE-P0-007-03 | Use UTC for every token timestamp | Backend | Not started | — | No | — |
| STORE-P0-007-04 | Remove the login timing difference | Security | Not started | — | Yes | — |
| STORE-P0-007-05 | Make auth rate limiting work behind nginx | Security, DevOps | Not started | — (soft: 010-01) | Yes | — |
| STORE-P0-007-06 | Restrict roles to a fixed set | Security | Not started | — | Yes | — |
| STORE-P0-007-07 | Enforce unique usernames in the database | Database | Not started | — | Yes | 🔒 migration |
| STORE-P0-007-08 | Remove dead auth code and the duplicated token issuing | Backend | Not started | — | No | — |
| STORE-P0-007-09 | Keep the frontend session consistent across tabs | Frontend | Not started | — (soft: 007-02) | No | — |
| STORE-P0-007-10 | Fix the coupon-preview authorization | Backend | Not started | — | No | — |

Suggested order inside this file: 007-08 together with 007-02 and 007-03, because all three rewrite the same token code in `Domain/Auth/AuthService.cs`. Then 007-01 and 007-04 in the same file. 007-05, 007-06, 007-07 and 007-10 are independent of each other.

---

## STORE-P0-007: Fix authentication and session security

| Field | Value |
|---|---|
| Task ID | STORE-P0-007 |
| Title | Fix authentication and session security |
| Priority | P0 · launch gate |
| Type | Security |
| Status | Not started |
| Approval | 🔒 007-07 applies a migration with a unique index; ⚠ D13 (single session per user) shapes 007-02 |

### Problem description

The sign-in, refresh and sign-out flows have defects that each break security or availability on their own:

- **Logout is inverted.** A valid token is never revoked. Anyone who knows a username can revoke that user's session by sending a wrong token.
- **Refresh rejects most usernames.** The refresh request must carry the username in a field validated as an email address. Any username without `@` can never refresh, so the user is signed out when the 30-minute access token expires.
- **Rate limiting fails behind nginx.** Once the nginx `/api/` proxy added in `91741dc` is deployed, the limit (5 per minute per IP) applies to the proxy's single IP, so the whole site gets 5 sign-ins per minute.
- **Roles are free text, and usernames are not unique** in the database.
- **Login leaks whether a username exists** through response time. Logout leaks it through the status code.
- **Two token implementations exist, one of them dead.** The live one builds JWTs inside the Domain layer from `IConfiguration`, duplicated in two methods.

### Current implementation

- ✅ **Token issuing**
  - `Domain.Auth.AuthService` is the registered `IAuthService` ([AuthSetup.cs:15](../../../StoreBackend/RestApi/Setup/Auth/AuthSetup.cs#L15)).
  - It builds the claims, signing key and JWT twice: in `Login` ([AuthService.cs:28-53](../../../StoreBackend/Domain/Auth/AuthService.cs#L28-L53)) and in `GetRefreshTokken` ([AuthService.cs:104-122](../../../StoreBackend/Domain/Auth/AuthService.cs#L104-L122)).
  - Refresh tokens are 64 random bytes ([AuthService.cs:70-76](../../../StoreBackend/Domain/Auth/AuthService.cs#L70-L76)), stored as a BCrypt hash on the `User` row, so there is one session per user.
- ✅ **Logout** returns early when the token is valid and revokes when it is not ([AuthService.cs:142-155](../../../StoreBackend/Domain/Auth/AuthService.cs#L142-L155)). The endpoint has no `[Authorize]`, no validator and no rate limit ([AuthController.cs:65-74](../../../StoreBackend/RestApi/Auth/Controllers/AuthController.cs#L65-L74)).
- ✅ **Refresh lookup.** Refresh finds the user by `RefreshTokkenParams.Email`, which carries the username ([AuthService.cs:80](../../../StoreBackend/Domain/Auth/AuthService.cs#L80)). The validator requires that field to be an email address ([RefreshRequestValidator.cs:18-24](../../../StoreBackend/RestApi/Auth/Validators/RefreshRequestValidator.cs#L18-L24)).
- ✅ **Rate limiter.** `AuthLimiter` is a fixed window of 5 per minute, partitioned by `Connection.RemoteIpAddress` ([Program.cs:33-50](../../../StoreBackend/RestApi/Program.cs#L33-L50)). `UseForwardedHeaders` is never called. The nginx config committed in `91741dc` ([nginx.conf:10-15](../../../Store-frontend/nginx.conf#L10-L15)) proxies `/api/` and sets `X-Forwarded-For`.
- ✅ **Roles** appear in 37 `[Authorize(Roles = …)]` attributes: 22 `"Admin"` and 15 `"User,Admin"`. There is also one `IsInRole("Admin")` call ([UserOwnerOrAdminHandler.cs:11](../../../StoreBackend/RestApi/Users/Authorization/UserOwnerOrAdminHandler.cs#L11)). Neither validator restricts the value ([CreateUserRequestValidator.cs:26-29](../../../StoreBackend/RestApi/Users/Validators/CreateUserRequestValidator.cs#L26-L29); `UpdateUserRequestValidator.cs` has no `Role` rule).
- ✅ **Usernames.** `Users.Username` is required but has no index ([ApplicationDbContext.cs:415-429](../../../StoreBackend/Data/ApplicationDbContext.cs#L415-L429); the model snapshot's `Users` block has only the primary key).
- ✅ **Frontend.** `localStorage` key `STOR.session` holds `{accessToken, refreshToken}` ([auth-store.ts:5](../../../Store-frontend/src/app/core/services/common/auth-store.ts#L5)). Any refresh error clears the session ([session.ts:54-57](../../../Store-frontend/src/app/core/services/common/session.ts#L54-L57)).

### Required changes

1. Make logout revoke the presented session, give the same answer whatever the input, and be rate-limited (007-01).
2. Make refresh work for every user by looking the session up by a hash of its token, not by username (007-02).
3. Make token issuing UTC-only and remove it from the Domain layer (007-03, 007-08).
4. Give login the same cost for unknown users and wrong passwords (007-04).
5. Read the real client IP behind nginx, without making it spoofable (007-05).
6. Give roles a fixed set, validated on write (007-06).
7. Make usernames unique in the database (007-07).
8. Keep tabs consistent when one tab refreshes or signs out (007-09).
9. Let customers reach coupon preview with a rate limit, or record that it stays admin-only (007-10).

### Detailed implementation steps

Each child task gives its own steps. Across the parent:

1. Agree on the refresh and logout request shapes (007-02, 007-01) before frontend work starts. The frontend is the only known client.
2. Land the backend and frontend changes of 007-02 in one release. Old refresh tokens stop working once, and users sign in again.
3. Update [docs/api/auth.md](../../../docs/api/auth.md): its "Known quirks" section documents the current defects, and each fix removes one.

### Affected files or modules

- **Backend:** `StoreBackend/Domain/Auth/*`, `StoreBackend/RestApi/Auth/*`, `StoreBackend/RestApi/Setup/Auth/*`, `StoreBackend/RestApi/Program.cs`, `StoreBackend/Data/Users/UsersRepository.cs`, `StoreBackend/Data/ApplicationDbContext.cs`, `StoreBackend/Data/Auth/AuthRepository.cs`, `StoreBackend/Data/DataSetup.cs`, `StoreBackend/RestApi/Users/Validators/*`, `StoreBackend/RestApi/Coupons/Controllers/CouponsController.cs`.
- **Frontend:** `Store-frontend/src/app/core/services/common/{auth-store,session}.ts`, `Store-frontend/src/app/core/services/api/auth.ts`, `Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts`.
- **Deployment:** `Store-frontend/nginx.conf`, `Store-deployment/docker-compose.yml`.

### API changes

- `POST /api/auth/refresh`: the body becomes `{ refreshToken }`. The `email` field is dropped, which is a breaking change (007-02).
- `POST /api/auth/logout`: the body becomes `{ refreshToken }`, and the endpoint always answers 204 (007-01 with 007-02).
- `POST /api/users` and `PATCH /api/users/{id}`: `role` must be one of the fixed set, otherwise 400 (007-06).
- `POST /api/users` and `PATCH /api/users/{id}`: a duplicate username is answered 409 even under a race (007-07).
- `POST /api/coupons/preview` becomes reachable by the `User` role, with a rate limit (007-10).

### Database changes

- A unique, filtered index on usernames (007-07).
- An index on `Users.RefreshTokenHash` for the lookup (007-02).
- A possible data clean-up of existing role values (007-06).

### Dependencies

- **Hard:** none. Every child can start now.
- **Soft:** 007-05 after 002-01; the nginx proxy is now committed in `91741dc`, so this is satisfied. 007-09 after 007-02, because they touch the same files.
- **Decisions:** ⚠ D13, single session per user (007-02).
- **Downstream:** 006-03 (registration) waits on 007-05 and 007-07.

### Acceptance criteria

- [ ] After logout, the refresh token that was presented no longer works. A wrong or unknown token changes nothing, and the response is identical.
- [ ] Refresh works for a username without `@`.
- [ ] Two clients behind nginx have separate rate-limit buckets. A forged `X-Forwarded-For` from outside does not create a new bucket.
- [ ] A role outside the fixed set is refused. Two concurrent creates of the same username produce one 201 and one 409.
- [ ] Unknown-user and wrong-password logins take statistically similar time.
- [ ] Only one JWT-building implementation remains, and it lives outside Domain.

### Test scenarios

- **Success:** sign in, refresh, refresh again, sign out, then the refresh fails. Two tabs stay signed in across a refresh.
- **Failure:** wrong password, revoked token, expired token, a token that was already rotated.
- **Edge:** a user who never signed in (empty `RefreshTokenHash`) calls logout or refresh. A deleted user's refresh. Usernames that differ only in letter case.
- **Security:** logout with a wrong token for a victim's account; header spoofing; a role-escalation attempt through `PATCH /api/users`; timing comparison.

### Definition of Done

- [ ] All 10 children are done.
- [ ] [docs/api/auth.md](../../../docs/api/auth.md), [docs/api/users.md](../../../docs/api/users.md) and [docs/api/coupons.md](../../../docs/api/coupons.md) are updated, and the fixed "Known quirks" entries are removed.
- [ ] The integration tests on the 011-02 harness are green in CI (011-06).
- [ ] The migrations from 007-02 and 007-07 have a working `Down`.
- [ ] A security-minded second reviewer approved the PRs.

### Risks and notes

- 🔶 Whether real usernames contain `@` is unknown: there was no database access. The API docs use `hussen.iq` as an example username ([auth.md:33](../../../docs/api/auth.md)), and that value fails the email check.
- **Tokens in `localStorage` are readable by any injected script (XSS).** Moving to httpOnly cookies changes CSRF handling and the API contract, so it is recommended for P1, not P0.
- **Rotating the JWT signing key (001-02)** signs every user out. Coordinate it with the 007-02 release so that users sign in again only once.

---

## STORE-P0-007-01: Fix the inverted logout revocation

| Field | Value |
|---|---|
| Task ID | STORE-P0-007-01 |
| Title | Fix the inverted logout revocation |
| Priority | P0 · launch gate |
| Type | Security |
| Status | Not started |
| Gate | Yes |
| Approval | — |

### Problem description

Logout does the opposite of its job. A real sign-out never revokes the refresh token, so a stolen refresh token stays usable for up to 7 days after the user "signed out". Meanwhile anyone can post `{ "email": "<victim username>", "refreshToken": "x" }` and revoke the victim's session, because a non-matching token triggers the revocation. The endpoint is anonymous and has no rate limit.

The status code also reveals whether a username exists: an unknown username throws `UnauthorizedAccessException` (401), and a known one returns 200.

### Current implementation

- ✅ **Revocation logic.** [AuthService.cs:142-155](../../../StoreBackend/Domain/Auth/AuthService.cs#L142-L155):
  ```csharp
  bool refreshValid = BCrypt.Net.BCrypt.Verify(logoutParams.RefreshToken, user.RefreshTokenHash);
  if (refreshValid)
      return;
  user.RefreshTokenRevokeAt = DateTime.UtcNow;
  ```
- ✅ **Unknown username** gets 401 ([AuthService.cs:144-145](../../../StoreBackend/Domain/Auth/AuthService.cs#L144-L145)). `GlobalExceptionHandler` maps `UnauthorizedAccessException` to 401.
- ✅ **Endpoint.** [AuthController.cs:65-74](../../../StoreBackend/RestApi/Auth/Controllers/AuthController.cs#L65-L74) has no `[Authorize]`, no `[UseBodyValidator]` and no `[EnableRateLimiting]`. It returns 200 with `{ message }`.
- ✅ **Request DTO.** `LogoutRequest { Email, RefreshToken }` ([LogoutRequest.cs](../../../StoreBackend/RestApi/Auth/DTOs/Requests/LogoutRequest.cs)).
- ✅ **Frontend.** The frontend calls logout best-effort after clearing local state ([session.ts:29-39](../../../Store-frontend/src/app/core/services/common/session.ts#L29-L39)).
- 🔶 **Users who never signed in** have `RefreshTokenHash = string.Empty` ([UserService.cs:25](../../../StoreBackend/Domain/Users/Services/UserService.cs#L25)). `BCrypt.Verify(token, "")` is expected to throw a salt-parse exception, which would answer 500. Verify this in a test.

### Required changes

- Revoke when the presented token matches the stored hash. Otherwise change nothing.
- Return the same response, 204 with no body, for a match, a mismatch and an unknown user.
- Treat an empty stored hash as "no session". Never call `Verify` on it.
- Add a validator and the auth rate limit.
- Final shape, after 007-02: the body is `{ refreshToken }` only, and the session is found by token hash.

### Detailed implementation steps

1. In `Domain.Auth.AuthService.Logout`, change the logic as follows:
   - If the user is missing, the hash is empty, or `Verify` fails, return without writing.
   - Otherwise set `RefreshTokenRevokeAt = UtcNow`, and optionally clear `RefreshTokenHash` and `RefreshTokenExpiresAt`, then save.
2. Stop throwing for an unknown user. The method returns normally.
3. Controller: return `NoContent()`. Add `[EnableRateLimiting("AuthLimiter")]` (or a dedicated policy, see 007-05) and a new `LogoutRequestValidator`: refresh token not empty, at most 200 characters.
4. Once 007-02 lands, drop `Email` from `LogoutRequest` and `LogoutParams` and look the session up by token hash. Update the frontend call ([auth.ts:34-36](../../../Store-frontend/src/app/core/services/api/auth.ts#L34-L36)).
5. Do not add `[Authorize]`. The access token is often expired at sign-out time. Possession of the refresh token is the proof of the session.
6. Update the logout section and the quirks list in [docs/api/auth.md](../../../docs/api/auth.md).

### Affected files or modules

- [StoreBackend/Domain/Auth/AuthService.cs](../../../StoreBackend/Domain/Auth/AuthService.cs): `Logout`.
- [StoreBackend/RestApi/Auth/Controllers/AuthController.cs](../../../StoreBackend/RestApi/Auth/Controllers/AuthController.cs).
- [StoreBackend/RestApi/Auth/DTOs/Requests/LogoutRequest.cs](../../../StoreBackend/RestApi/Auth/DTOs/Requests/LogoutRequest.cs) and [StoreBackend/Domain/Auth/DTOs/LogoutParams.cs](../../../StoreBackend/Domain/Auth/DTOs/LogoutParams.cs).
- New (proposed): `StoreBackend/RestApi/Auth/Validators/LogoutRequestValidator.cs`.
- [Store-frontend/src/app/core/services/api/auth.ts](../../../Store-frontend/src/app/core/services/api/auth.ts) and [session.ts](../../../Store-frontend/src/app/core/services/common/session.ts), only for the body change after 007-02.
- [docs/api/auth.md](../../../docs/api/auth.md).

### API changes

- `POST /api/auth/logout` answers 204 with no body in every case except validation failure (400) and rate limiting (429). Today it answers 200 with a body, or 401.
- After 007-02, the body is `{ "refreshToken": "…" }`.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** 007-02. Do step 4 when 007-02 lands, and steps 1–3 can ship before it.
- **Decisions:** none.

### Acceptance criteria

- [ ] After a successful logout, refreshing with the same token returns 401.
- [ ] Logout with a wrong token leaves the victim's refresh token working.
- [ ] Logout with an unknown username or token gives the same status and body as a successful logout.
- [ ] Logout for a user with an empty `RefreshTokenHash` returns 204, not 500.
- [ ] The sixth logout from one client within a minute returns 429.

### Test scenarios

- **Success**
  - Sign in, sign out with the issued token: 204. Refresh with that token: 401.
- **Failure**
  - Sign out with a malformed token: 204, and nothing changes in the database (assert `RefreshTokenRevokeAt` is still null).
  - Empty body: 400.
- **Edge**
  - Sign out twice: both 204.
  - Sign out after the token expired: 204.
  - A user who never signed in: 204.
  - A soft-deleted user: 204, no write.
- **Security**
  - An attacker posts the victim's username with a random token: the victim's next refresh still succeeds.
  - Response time and body are identical for a known and an unknown username (assert equality of body and status).
  - Rate limit enforced.

### Definition of Done

- [ ] Code reviewed. Integration tests on the 011-02 harness assert the database state, not only the status code.
- [ ] The frontend still signs out cleanly (manual check plus a `session` unit test).
- [ ] [docs/api/auth.md](../../../docs/api/auth.md) is updated, and the logout quirk is removed.
- [ ] CI is green (once 011-06 exists).

### Risks and notes

- Returning 204 for unknown users removes the current 401-versus-200 username oracle. Keep it that way in later changes.
- Revoking only the presented token is moot while there is one session per user (D13). If multi-session arrives later, revoke by session, not by user.

---

## STORE-P0-007-02: Fix the refresh-token request contract

| Field | Value |
|---|---|
| Task ID | STORE-P0-007-02 |
| Title | Fix the refresh-token request contract |
| Priority | P0 · launch gate |
| Type | Backend, Frontend |
| Status | Not started |
| Gate | Yes |
| Approval | ⚠ D13: whether one session per user is acceptable for P0 |

### Problem description

Refresh needs two things: the refresh token, and the username sent in a field called `email` that must pass an email-format check. Any account whose username has no `@` gets a 400 on every refresh. The frontend then clears the session, so the user is signed out every 30 minutes. The field also exists only because the stored hash is BCrypt, which cannot be searched. That forces a username lookup, and the username leaks into logs as `{Email}`.

### Current implementation

- ✅ **Validator.** [RefreshRequestValidator.cs:18-24](../../../StoreBackend/RestApi/Auth/Validators/RefreshRequestValidator.cs#L18-L24) applies `.EmailAddress()` to `Email`.
- ✅ **Lookup.** `GetRefreshTokken` looks the user up with `FindByUsername(refreshTokkenParams.Email)` ([AuthService.cs:80](../../../StoreBackend/Domain/Auth/AuthService.cs#L80)). It then checks revocation (:84), expiry (:90) and the BCrypt match (:96), and rotates the token (:126-132).
- ✅ **Storage.** The token is 64 random bytes in Base64 ([AuthService.cs:70-76](../../../StoreBackend/Domain/Auth/AuthService.cs#L70-L76)), stored as `BCrypt.HashPassword(refreshToken)` ([AuthService.cs:57](../../../StoreBackend/Domain/Auth/AuthService.cs#L57), :128).
- ✅ **Frontend request.** The frontend sends `{ email, refreshToken }` ([auth.ts:26-32](../../../Store-frontend/src/app/core/services/api/auth.ts#L26-L32)). `email` is read from the `emailaddress` claim, which holds the username ([jwt.ts:8](../../../Store-frontend/src/app/core/utils/jwt.ts#L8), [auth-store.ts:46](../../../Store-frontend/src/app/core/services/common/auth-store.ts#L46)).
- ✅ **Frontend error handling.** Any refresh error clears the session ([session.ts:54-57](../../../Store-frontend/src/app/core/services/common/session.ts#L54-L57)).
- ✅ **Test data hides the defect.** The frontend test uses the username `a@b.c` ([auth-interceptor.spec.ts:79](../../../Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts#L79)), so it passes against a backend rule that real usernames may fail.

### Required changes

- Store the refresh token as a SHA-256 hash (hex). Look the user up by that hash.
  - BCrypt adds nothing for a 512-bit random value. Its cost only makes the lookup impossible without a second key.
- Remove `Email` from `RefreshRequest`, `RefreshTokkenParams`, `LogoutRequest` and `LogoutParams`.
- Compare hashes in constant time (`CryptographicOperations.FixedTimeEquals`). The lookup by hash already narrows to one row.
- Keep one session per user unless D13 says otherwise.

### Detailed implementation steps

1. Add `IUsersRepository.FindByRefreshTokenHash(string hash)`: AsNoTracking, `DeletedAt == null`.
2. In the token code (moved by 007-08), hash with `SHA256.HashData(Encoding.UTF8.GetBytes(token))`, then `Convert.ToHexString`.
3. Rewrite `GetRefreshTokken`:
   - Hash the token and find the user. Missing → 401.
   - Revoked → 401. Expired (UTC, see 007-03) → 401.
   - Rotate: store the new hash, expiry and `RevokeAt = null`.
4. Login stores the SHA-256 hash instead of BCrypt.
5. Validator: refresh token not empty, length at most 200. Delete the email rule.
6. Migration (see Database changes).
7. Frontend:
   - `ApiAuthService.refresh(refreshToken)` and `logout(refreshToken)`.
   - `SessionService.refresh` no longer reads `store.email()`.
   - In `catchError`, clear the session only for 400 and 401 responses from refresh, not for network errors or 5xx. This is a behaviour change: a dropped connection should not sign the user out.
8. Update the tests: `auth-interceptor.spec.ts` asserts the new body. Use a username without `@` in the test data.
9. Update the refresh and logout sections and the quirks list in [docs/api/auth.md](../../../docs/api/auth.md).
10. Release the backend and frontend together, and announce that every user must sign in once.

### Affected files or modules

- **Backend:**
  - [StoreBackend/Domain/Auth/AuthService.cs](../../../StoreBackend/Domain/Auth/AuthService.cs), [Domain/Auth/DTOs/RefreshTokkenParams.cs](../../../StoreBackend/Domain/Auth/DTOs/RefreshTokkenParams.cs) and [LogoutParams.cs](../../../StoreBackend/Domain/Auth/DTOs/LogoutParams.cs).
  - [RestApi/Auth/DTOs/Requests/RefreshRequest.cs](../../../StoreBackend/RestApi/Auth/DTOs/Requests/RefreshRequest.cs) and [LogoutRequest.cs](../../../StoreBackend/RestApi/Auth/DTOs/Requests/LogoutRequest.cs).
  - [RestApi/Auth/Validators/RefreshRequestValidator.cs](../../../StoreBackend/RestApi/Auth/Validators/RefreshRequestValidator.cs) and [RestApi/Auth/Controllers/AuthController.cs](../../../StoreBackend/RestApi/Auth/Controllers/AuthController.cs).
  - [Data/Users/UsersRepository.cs](../../../StoreBackend/Data/Users/UsersRepository.cs) and [Domain/Users/Data/IUsersRepository.cs](../../../StoreBackend/Domain/Users/Data/IUsersRepository.cs).
  - [Data/ApplicationDbContext.cs](../../../StoreBackend/Data/ApplicationDbContext.cs) and a new migration under `StoreBackend/Data/Migrations/`.
- **Frontend:** [core/services/api/auth.ts](../../../Store-frontend/src/app/core/services/api/auth.ts), [core/services/common/session.ts](../../../Store-frontend/src/app/core/services/common/session.ts) and [core/interceptors/auth-interceptor.spec.ts](../../../Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts).
- **Docs:** [docs/api/auth.md](../../../docs/api/auth.md).

### API changes

- **Breaking.** `POST /api/auth/refresh` takes `{ "refreshToken": "…" }`. The response is unchanged: `{ accessToken, refreshToken }`.
- `POST /api/auth/logout` takes `{ "refreshToken": "…" }` (with 007-01).
- Every refresh token issued before the release stops working once.

### Database changes

- New migration with an index on `Users.RefreshTokenHash`, filtered `WHERE "RefreshTokenHash" <> ''`.
  - Unique is optional. Collisions between 512-bit random values are not a practical concern, but a unique index documents the intent.
- Optional data step: set `RefreshTokenHash = ''` and `RefreshTokenExpiresAt = NULL` for all rows, so that old BCrypt values are not left looking valid.
- `Down` drops the index.

### Dependencies

- **Hard:** none.
- **Soft:** 007-08 and 007-03. Do them in the same PR, because they rewrite the same methods.
- **Decisions:** ⚠ D13. Recommended: keep one session per user for P0. Multi-device sessions need a `UserSessions` table, which is P1.

### Acceptance criteria

- [ ] A user named `hussen.iq` signs in and refreshes successfully.
- [ ] The refresh body has no username. The server does not log the username on refresh failures; it logs the user id if found.
- [ ] A rotated (old) token returns 401.
- [ ] A network error during refresh does not clear the frontend session. A 401 from refresh does.

### Test scenarios

- **Success**
  - Sign in, refresh with the token (200 with a new pair), then refresh with the new token (200).
- **Failure**
  - Refresh with the old token after rotation: 401.
  - Refresh with a revoked token: 401.
  - Refresh after `RefreshTokenExpiresAt`: 401.
  - Random string: 401.
  - Empty body: 400.
- **Edge**
  - A username with Arabic letters, spaces or no `@`.
  - A soft-deleted user's token: 401.
  - Two refreshes in parallel with the same token: exactly one succeeds. The second gets 401 or the same rotated pair; document whichever is chosen.
- **Security**
  - The token is never stored in clear text (assert that the column does not contain the token).
  - Timing does not depend on how many characters match. Comparing hashes for equality via the index is acceptable.

### Definition of Done

- [ ] Backend and frontend reviewed and merged together.
- [ ] Integration tests on the 011-02 harness pass, and the frontend specs updated.
- [ ] The migration `Up` and `Down` were tried on a copy of the data.
- [ ] [docs/api/auth.md](../../../docs/api/auth.md) is updated.
- [ ] Release note: everyone signs in again once.

### Risks and notes

- Doing this in the same release as JWT key rotation (001-02) means users sign in again only once.
- Reuse detection, revoking the whole session when an old token is replayed, needs the previous hash or a session table. That is P1.
- The access-token claim named "email" still carries the username ([AuthService.cs:35](../../../StoreBackend/Domain/Auth/AuthService.cs#L35)). Renaming it to `unique_name` or `ClaimTypes.Name` is cleaner but breaks [jwt.ts:8](../../../Store-frontend/src/app/core/utils/jwt.ts#L8). Leave it for P0 unless 006-01 introduces real emails.

---

## STORE-P0-007-03: Use UTC for every token timestamp

| Field | Value |
|---|---|
| Task ID | STORE-P0-007-03 |
| Title | Use UTC for every token timestamp |
| Priority | P0 · not a launch gate |
| Type | Backend |
| Status | Not started |
| Gate | No |
| Approval | — |

### Problem description

Expiry times are written with local time and checked against UTC. On a machine whose clock is not UTC, such as a developer laptop at UTC+3, refresh tokens live 3 hours longer than 7 days. The time handling also cannot be controlled in tests.

### Current implementation

- ✅ **Writes use local time.** `DateTime.Now.AddMinutes(30)` for the JWT ([AuthService.cs:51](../../../StoreBackend/Domain/Auth/AuthService.cs#L51), :120). `DateTime.Now.AddDays(7)` for refresh expiry (:58, :129).
- ✅ **Checks and revocation use UTC.** The check is `RefreshTokenExpiresAt <= DateTime.UtcNow` (:90). Revocation uses `DateTime.UtcNow` (:151).
- ✅ **Columns.** Npgsql legacy timestamp behaviour is on ([Data/DataSetup.cs:43](../../../StoreBackend/Data/DataSetup.cs#L43)), and the columns are `timestamp without time zone`. The `Kind` is lost when a value is read back.
- 🔶 **Containers.** They run in UTC (base image default), so production is probably unaffected today.
- ✅ **No `TimeProvider`** is used anywhere in the backend.

### Required changes

- Use one clock in UTC for issue, expiry, check and revoke.
- Inject `TimeProvider` (built into .NET 8 and later) so that tests can move time.

### Detailed implementation steps

1. Register `TimeProvider.System` as a singleton in the auth setup.
2. Inject it into the token service (007-08) and `AuthService`.
3. Replace every `DateTime.Now` and `DateTime.UtcNow` in `Domain/Auth/AuthService.cs` with `timeProvider.GetUtcNow().UtcDateTime`.
4. Leave the legacy timestamp switch alone. Changing it affects every table and is out of scope. Write UTC values consistently.
5. Search the auth code for any other `DateTime.Now`.

### Affected files or modules

- [StoreBackend/Domain/Auth/AuthService.cs](../../../StoreBackend/Domain/Auth/AuthService.cs).
- [StoreBackend/RestApi/Setup/Auth/AuthSetup.cs](../../../StoreBackend/RestApi/Setup/Auth/AuthSetup.cs) (registration).

### API changes

None.

### Database changes

None. Existing rows have local-time expiries, and they are overwritten on the next sign-in or refresh.

### Dependencies

- **Hard:** none.
- **Soft:** do it in the same PR as 007-02 and 007-08.
- **Decisions:** none.

### Acceptance criteria

- [ ] No `DateTime.Now` remains in the auth code.
- [ ] With a fake `TimeProvider`, a refresh token is valid at 7 days minus 1 second and refused at exactly 7 days.

### Test scenarios

- **Success:** refresh just before expiry succeeds (fake clock).
- **Failure:** refresh at or after expiry gives 401 (fake clock).
- **Edge:** the test host's time zone set to UTC+3 gives the same result.
- **Security:** none. This is a correctness fix; it shortens an over-long lifetime.

### Definition of Done

- [ ] Reviewed. Unit tests with a fake clock exist in `Domain.Test` (needs 011-03) or the integration harness.
- [ ] CI is green.

### Risks and notes

- Low risk. The JWT `exp` claim is already correct: `JwtSecurityToken` converts local times to UTC.

---

## STORE-P0-007-04: Remove the login timing difference

| Field | Value |
|---|---|
| Task ID | STORE-P0-007-04 |
| Title | Remove the login timing difference |
| Priority | P0 · launch gate |
| Type | Security |
| Status | Not started |
| Gate | Yes |
| Approval | — |

### Problem description

For an unknown username, login returns at once. For a known username with a wrong password, it runs a BCrypt verification first, which takes tens to hundreds of milliseconds. Response time therefore tells an attacker which usernames exist, even though the error message is the same.

### Current implementation

- ✅ **Unknown user** throws before any hashing ([AuthService.cs:16-17](../../../StoreBackend/Domain/Auth/AuthService.cs#L16-L17)).
- ✅ **Known user** runs `BCrypt.Verify` first (:19), then throws (:24).
- ✅ **Same message.** The message is identical in both cases, and a test checks that ([GlobalExceptionHandlerTests.cs:128-142](../../../StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs#L128-L142)). That test exercises only the exception handler, not `AuthService`, so it says nothing about timing.

### Required changes

When the user is not found, still run one `BCrypt.Verify` against a fixed dummy hash with the same work factor, then throw the same exception.

### Detailed implementation steps

1. Add a `static readonly string DummyHash = BCrypt.HashPassword("<random at startup>")` to the auth service. Compute it once with the same work factor as real hashes.
2. In `Login`, look the user up. If it is null, call `BCrypt.Verify(password, DummyHash)` and throw. Otherwise verify the real hash as today.
3. Keep the log line for a wrong password, but log the user id rather than the raw username.
4. Do not log submitted usernames for unknown accounts at Warning level: they are often mistyped passwords.

### Affected files or modules

- [StoreBackend/Domain/Auth/AuthService.cs](../../../StoreBackend/Domain/Auth/AuthService.cs): `Login`.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** in the same file as 007-02 and 007-08; coordinate.
- **Decisions:** none.

### Acceptance criteria

- [ ] Over 50 attempts each, the median response times for an unknown user and for a wrong password differ by less than 20% (measured locally; not a CI gate, because timing tests are flaky).
- [ ] The response bodies and statuses stay identical.

### Test scenarios

- **Success:** the right password still signs in.
- **Failure:** unknown user and wrong password both give 401 with the same body.
- **Edge:** a soft-deleted user is treated as unknown: 401, same timing.
- **Security:** the timing comparison above, run manually and recorded in the PR. A unit test asserts that `Verify` is called once for an unknown user (through a seam, or by measuring that the dummy path is taken).

### Definition of Done

- [ ] Reviewed. The timing measurement is attached to the PR.
- [ ] Integration test for equal responses.
- [ ] CI is green.

### Risks and notes

- This adds one BCrypt verification per unknown-user attempt. The rate limiter (007-05) bounds the cost.

---

## STORE-P0-007-05: Make auth rate limiting work behind nginx

| Field | Value |
|---|---|
| Task ID | STORE-P0-007-05 |
| Title | Make auth rate limiting work behind nginx |
| Priority | P0 · launch gate |
| Type | Security, DevOps |
| Status | Not started |
| Gate | Yes |
| Approval | — |

### Problem description

The auth limiter keys on the TCP peer address. Behind the nginx proxy (committed in `91741dc`), every request comes from nginx's container address, so every client shares one bucket: 5 sign-ins per minute for the whole store. That is an outage under normal traffic, and any one attacker can lock everyone out.

Turning on forwarded headers naively makes it spoofable instead. The backend's port 8080 is published on the host, so a client can bypass nginx and send any `X-Forwarded-For` value.

### Current implementation

- ✅ **Limiter partition.** The partition key is `httpContext.Connection.RemoteIpAddress` ([Program.cs:37-49](../../../StoreBackend/RestApi/Program.cs#L37-L49)): fixed window, 5 per minute, no queue.
- ✅ **Forwarded headers** are not configured: `UseForwardedHeaders` is never called ([Program.cs](../../../StoreBackend/RestApi/Program.cs)).
- ✅ **nginx.** The nginx config sets `X-Real-IP`, `X-Forwarded-For` and `X-Forwarded-Proto` ([nginx.conf:10-15](../../../Store-frontend/nginx.conf#L10-L15)).
- ✅ **Published port.** Compose publishes the backend on `8080:8080` ([docker-compose.yml:25-26](../../../Store-deployment/docker-compose.yml#L25-L26)) and defines no named network.
- ✅ **Rejection message.** A custom middleware writes "Too many login attempts…" for every 429 ([Program.cs:86-94](../../../StoreBackend/RestApi/Program.cs#L86-L94)). Any future limiter would reuse that message.

### Required changes

- Read the client address from `X-Forwarded-For`, but only when the request comes from the nginx proxy. Trust exactly one hop.
- Make sure clients cannot reach the backend without going through nginx, or that nginx has a fixed address the backend trusts.
- Partition sign-in attempts by client IP and also by username, so one IP cannot spray many accounts and many IPs cannot hammer one account.
- Give logout and registration (006-03) their own policies, and make the 429 message generic.

### Detailed implementation steps

1. In `Program.cs`:
   - Configure `ForwardedHeadersOptions`: `ForwardedHeaders = XForwardedFor | XForwardedProto`, `ForwardLimit = 1`.
   - Clear the default `KnownNetworks` and `KnownProxies`, then add nginx's address.
   - Call `app.UseForwardedHeaders()` before `UseRateLimiter`, `UseHttpsRedirection` and authentication.
2. Give nginx a stable address that the backend can trust. Pick one:
   - **(a) Recommended.** Declare a compose network with a fixed subnet and a static IP for the frontend container. Trust that single IP (`KnownProxies`), passed by configuration, for example `ForwardedHeaders__KnownProxies`.
   - **(b)** Trust the whole compose subnet (`KnownNetworks`). This is safe only if port 8080 is not published. Otherwise the Docker bridge gateway, which is inside the subnet, relays outside traffic as "trusted".
3. Stop publishing `8080:8080`, or bind it to `127.0.0.1` for local debugging only. This overlaps with 010-01; agree there who owns the compose edit.
4. Limiter:
   - Keep `AuthLimiter` per IP: for example 10 per minute.
   - Add a second partition keyed on the normalized username for login: for example 5 per 15 minutes per username, chained with `PartitionedRateLimiter.CreateChained`.
   - The username is in the body. Read it in a small action filter, or move the per-username check into `AuthService` with an in-memory counter. Choose in the PR. The numbers are proposals; confirm them in review.
5. Replace the 429 text with a neutral message, and add a `Retry-After` header (`options.OnRejected`).
6. Document the deployment requirement in the compose file comments.

### Affected files or modules

- [StoreBackend/RestApi/Program.cs](../../../StoreBackend/RestApi/Program.cs).
- [Store-deployment/docker-compose.yml](../../../Store-deployment/docker-compose.yml).
- [Store-frontend/nginx.conf](../../../Store-frontend/nginx.conf) (already sends the headers).
- [StoreBackend/RestApi/Auth/Controllers/AuthController.cs](../../../StoreBackend/RestApi/Auth/Controllers/AuthController.cs) (policies on actions).

### API changes

- 429 responses carry `Retry-After` and a neutral message.
- The limits themselves change (see step 4).

### Database changes

None.

### Dependencies

- **Hard:** none for the code. The anti-spoofing acceptance criterion holds only when port 8080 is unpublished or nginx has a pinned IP. Do step 3 here, or finish 010-01 first. That is why README lists 010-01 as a soft dependency.
- **Soft:** 010-01 (closes the published backend port). The earlier soft dependency on 002-01 is met: the nginx proxy was committed in `91741dc`.
- **Decisions:** none. The limit values are review-level choices.

### Acceptance criteria

- [ ] Two clients with different public IPs behind nginx each get their own 5-per-minute window.
- [ ] A request sent with a forged `X-Forwarded-For` header does not get a fresh bucket, whether it comes through nginx (only the last hop is used) or straight at the backend (unreachable or untrusted).
- [ ] Logs show the real client IP for requests through nginx.

### Test scenarios

- **Success:** an integration test sets `RemoteIpAddress` to the trusted proxy with `X-Forwarded-For: 203.0.113.5` and checks that the limiter partitions on `203.0.113.5`.
- **Failure:** the sixth attempt from the same client IP within the window gets 429 with `Retry-After`.
- **Edge:**
  - An `X-Forwarded-For` header with several entries (`spoofed, real`): only the right-most hop added by nginx is used.
  - No header from the trusted proxy: falls back to the proxy IP.
- **Security:**
  - A request from an untrusted IP that carries `X-Forwarded-For` is partitioned on its own IP.
  - Per-username lockout: many IPs against one username are refused after N attempts.

### Definition of Done

- [ ] Reviewed by someone who owns the deployment.
- [ ] The compose change is applied in the deployment.
- [ ] Integration tests green in CI.
- [ ] Manual check: two machines behind nginx get separate limits.

### Risks and notes

- Per-username throttling lets an attacker lock a known account out for a while. Keep that window short, and do not apply it to refresh.
- If hosting later adds another proxy or a CDN in front of nginx, `ForwardLimit` and the trusted addresses must change (010-06, D11).

---

## STORE-P0-007-06: Restrict roles to a fixed set

| Field | Value |
|---|---|
| Task ID | STORE-P0-007-06 |
| Title | Restrict roles to a fixed set |
| Priority | P0 · launch gate |
| Type | Security |
| Status | Not started |
| Gate | Yes |
| Approval | — (reading the existing role values needs database access; ask the owner) |

### Problem description

A user's role is whatever string an admin typed. `"admin"`, `"Admin "` or `"Administrator"` are accepted and silently grant nothing, because authorization compares exact strings. A typo can also leave an intended administrator locked out. The role strings are also repeated in 37 attributes, so any rename is error-prone.

### Current implementation

- ✅ **Create.** `CreateUserRequest.Role` is a required free string ([CreateUserRequest.cs:7](../../../StoreBackend/RestApi/Users/DTOs/Requests/CreateUserRequest.cs#L7)). It is validated only as "not empty" ([CreateUserRequestValidator.cs:26-29](../../../StoreBackend/RestApi/Users/Validators/CreateUserRequestValidator.cs#L26-L29)) and stored as given ([UserService.cs:22](../../../StoreBackend/Domain/Users/Services/UserService.cs#L22)).
- ✅ **Update.** `UpdateUserRequest.Role` is optional with no validation rule ([UpdateUserRequest.cs:7](../../../StoreBackend/RestApi/Users/DTOs/Requests/UpdateUserRequest.cs#L7); [UpdateUserRequestValidator.cs](../../../StoreBackend/RestApi/Users/Validators/UpdateUserRequestValidator.cs)). It is applied as given ([UserService.cs:67](../../../StoreBackend/Domain/Users/Services/UserService.cs#L67)).
- ✅ **Literals.** 22 `[Authorize(Roles = "Admin")]` and 15 `[Authorize(Roles = "User,Admin")]` across the controllers, plus `IsInRole("Admin")` at [UserOwnerOrAdminHandler.cs:11](../../../StoreBackend/RestApi/Users/Authorization/UserOwnerOrAdminHandler.cs#L11).
- ✅ **Frontend.** The frontend checks `roles.includes('Admin')` ([auth-store.ts:47](../../../Store-frontend/src/app/core/services/common/auth-store.ts#L47)).
- 🔶 **Existing values** in the `Users.Role` column are unknown.

### Required changes

- Define the roles once, for example `public static class Roles { public const string User = "User"; public const string Admin = "Admin"; public const string UserOrAdmin = "User,Admin"; }` in Domain.
- Validate `Role ∈ {User, Admin}` on create and update.
- Replace the string literals in attributes with the constants. Behaviour stays identical.
- Check and normalize the existing data.

### Detailed implementation steps

1. Add `Domain/Users/Roles.cs` (new, proposed), plus an `IsValid(string)` helper.
2. Validators: `RuleFor(x => x.Role).Must(Roles.IsValid)` on create; `.When(x => x.Role != null)` on update.
3. `UserService`: defend in depth by throwing a `DomainException` (400) if an invalid role reaches it.
4. Replace the 37 attribute literals and the `IsInRole` literal with the constants. This is a mechanical change; review it with a diff of the attributes.
5. Data:
   - Before any constraint, run the read-only query `SELECT "Role", count(*) FROM "Users" GROUP BY 1` on each environment (needs the owner's database access).
   - If there are stray values, write a data migration that maps the known variants (`admin` becomes `Admin`) and stop for a decision on anything unexpected.
6. Optional, recommended: add a CHECK constraint `"Role" IN ('User','Admin')` in a migration once the data is clean.

### Affected files or modules

- New (proposed): `StoreBackend/Domain/Users/Roles.cs`.
- [RestApi/Users/Validators/CreateUserRequestValidator.cs](../../../StoreBackend/RestApi/Users/Validators/CreateUserRequestValidator.cs) and [UpdateUserRequestValidator.cs](../../../StoreBackend/RestApi/Users/Validators/UpdateUserRequestValidator.cs).
- [Domain/Users/Services/UserService.cs](../../../StoreBackend/Domain/Users/Services/UserService.cs).
- Every controller under `StoreBackend/RestApi/*/Controllers/` with `[Authorize(Roles = …)]`: Carts, Categories, Coupons, Inventories, Orders, Payments, ProductImages, ProductVariants, Products, Reviews, Shipments, Users and Wishlists.
- [RestApi/Users/Authorization/UserOwnerOrAdminHandler.cs](../../../StoreBackend/RestApi/Users/Authorization/UserOwnerOrAdminHandler.cs).

### API changes

`POST /api/users` and `PATCH /api/users/{id}` return 400 for a role outside `User` and `Admin`. The match is case-sensitive; or normalize, and decide in review.

### Database changes

Optional CHECK constraint on `Users.Role` (🔒 migration on shared data), and a data clean-up only if the query finds stray values.

### Dependencies

- **Hard:** none.
- **Soft:** none. 006-03 and 006-05 use the constant if it exists.
- **Decisions:** none. Adding a new role such as "Staff" is a future decision, not part of this task.

### Acceptance criteria

- [ ] A create or update with `role: "admin"`, `"Admin "` or `"Owner"` returns 400.
- [ ] No string literal `"Admin"` or `"User,Admin"` remains in attributes. A grep in the PR shows zero.
- [ ] The existing role values were checked, and the result is recorded in the PR.

### Test scenarios

- **Success:** create with `User`; create with `Admin`; update `User` to `Admin` by an admin.
- **Failure:** invalid role strings give 400; an empty role on create gives 400.
- **Edge:** an update without `role` leaves the role unchanged.
- **Security:**
  - A `User` calling `PATCH /api/users/{self}` with `role: Admin` gets 403 (the endpoint is Admin-only; assert it).
  - A token whose `role` claim is `admin` (lower case) is refused on Admin endpoints.

### Definition of Done

- [ ] Reviewed. Validator tests exist, plus an integration test for the 403 case.
- [ ] [docs/api/users.md](../../../docs/api/users.md) lists the allowed roles.
- [ ] Any migration has a `Down`.
- [ ] CI is green.

### Risks and notes

- An admin account stored with a stray role value cannot reach Admin endpoints today. Clean the data before relying on any admin bootstrap (006-05).

---

## STORE-P0-007-07: Enforce unique usernames in the database

| Field | Value |
|---|---|
| Task ID | STORE-P0-007-07 |
| Title | Enforce unique usernames in the database |
| Priority | P0 · launch gate |
| Type | Database |
| Status | Not started |
| Gate | Yes |
| Approval | 🔒 migration with a unique index on shared data; it fails if duplicates exist |

### Problem description

Uniqueness is checked only in the application: "find, then insert". Two simultaneous creates of the same username both pass the check and both insert. Login uses `FirstOrDefault`, so one of the two accounts becomes unreachable, and which one is undefined. Public registration (006-03) makes this race easy to trigger.

### Current implementation

- ✅ **Create** checks with `FindByUsername` before the insert ([UserService.cs:10-13](../../../StoreBackend/Domain/Users/Services/UserService.cs#L10-L13)). **Update** checks the same way ([UserService.cs:57-63](../../../StoreBackend/Domain/Users/Services/UserService.cs#L57-L63)).
- ✅ **Lookup.** `FindByUsername` uses an exact, case-sensitive match with `DeletedAt == null` and `FirstOrDefaultAsync` ([UsersRepository.cs:96-100](../../../StoreBackend/Data/Users/UsersRepository.cs#L96-L100)).
- ✅ **No index.** `Username` is only `IsRequired()` ([ApplicationDbContext.cs:418-420](../../../StoreBackend/Data/ApplicationDbContext.cs#L418-L420)). The model snapshot's `Users` block has no `HasIndex`.
- ✅ **Error mapping.** `ResourceAlreadyExistsException` already maps to 409 ([DomainExceptionStatusMap.cs:24](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs#L24)).
- 🔶 **Duplicates.** Whether duplicates or case-variants already exist in any database is unknown.

### Required changes

- Add a unique index on usernames for non-deleted rows.
- Translate a unique violation from PostgreSQL (SQLSTATE `23505`) on that index into `ResourceAlreadyExistsException`, so the race also answers 409, not 500.
- Choose how letter case is handled (see the options below).

### Detailed implementation steps

1. Read-only pre-check on each environment, with the owner's database access:
   `SELECT lower("Username"), count(*) FROM "Users" WHERE "DeletedAt" IS NULL GROUP BY 1 HAVING count(*) > 1;`
   If it returns rows, stop and ask the owner how to merge or rename them.
2. Choose the case policy:
   - **(a) Recommended.** Case-insensitive: add a `NormalizedUsername` column (`Username.ToUpperInvariant()`, as ASP.NET Identity does), with a unique index `WHERE "DeletedAt" IS NULL`. Look up by the normalized value. `Hussen` and `hussen` can then never be two accounts.
   - **(b)** Case-sensitive, to keep today's behaviour: a unique index on `Username WHERE "DeletedAt" IS NULL`. Smaller change, but it allows look-alike names.
3. EF mapping: `HasIndex(...).IsUnique().HasFilter("\"DeletedAt\" IS NULL")`. Generate the migration. For (a), backfill the column in `Up` before creating the index.
4. Repository `Create` and `Update`: catch `DbUpdateException` whose inner `PostgresException.SqlState == "23505"` and whose constraint name matches, and rethrow `ResourceAlreadyExistsException`.
   - Keep the pre-check in `UserService` for a friendly message.
   - This can share the mapper from 003-04 if that lands first.
5. Do not apply the migration to any shared database without 🔒 approval.

### Affected files or modules

- [StoreBackend/Data/ApplicationDbContext.cs](../../../StoreBackend/Data/ApplicationDbContext.cs) and a new migration in `StoreBackend/Data/Migrations/`.
- [StoreBackend/Data/Users/UsersRepository.cs](../../../StoreBackend/Data/Users/UsersRepository.cs).
- [StoreBackend/Domain/Users/Data/User.cs](../../../StoreBackend/Domain/Users/Data/User.cs) and [StoreBackend/Domain/Users/Services/UserService.cs](../../../StoreBackend/Domain/Users/Services/UserService.cs), for option (a).
- [StoreBackend/Domain/Auth/AuthService.cs](../../../StoreBackend/Domain/Auth/AuthService.cs), for option (a): lookups by the normalized value.

### API changes

None to the shapes. Under a race, a duplicate now answers 409 instead of creating a second account. With option (a), sign-in becomes case-insensitive for the username.

### Database changes

- (a) A new column `NormalizedUsername text NOT NULL`, backfilled, plus a unique index `IX_Users_NormalizedUsername` filtered on `"DeletedAt" IS NULL`.
- (b) A unique index `IX_Users_Username` filtered on `"DeletedAt" IS NULL`.
- `Down` drops the index (and the column for a).

### Dependencies

- **Hard:** none.
- **Soft:** 003-04 (shared conflict mapping), if it lands first.
- **Decisions:** the case policy is a technical choice with a visible effect: sign-in becomes case-insensitive. Mention it to the owner when approving the migration.
- **Downstream:** 006-03 must not ship before this.

### Acceptance criteria

- [ ] Two parallel `POST /api/users` with the same username produce exactly one 201 and one 409. The database holds one row.
- [ ] A soft-deleted user's username can be taken again. This is intended; confirm it.
- [ ] The duplicate pre-check was run on every environment and its result recorded.

### Test scenarios

- **Success:** create `alice`; create `bob`.
- **Failure:** create `alice` twice in sequence: 409.
- **Edge:**
  - With (a), `Alice` after `alice` gives 409, and sign-in as `ALICE` works.
  - Reuse after a soft delete works.
  - Renaming via `PATCH` onto a taken name gives 409.
- **Security:** 20 parallel creates of the same name on the PostgreSQL harness give exactly one success, with no 500s.

### Definition of Done

- [ ] Reviewed. The migration `Up` and `Down` were tried on a copy of the data.
- [ ] The concurrency test is green on the 011-02 harness.
- [ ] [docs/api/users.md](../../../docs/api/users.md) notes the uniqueness and case rules.
- [ ] CI is green.

### Risks and notes

- 🔒 The migration fails on any environment that already has duplicates. The pre-check is mandatory.

---

## STORE-P0-007-08: Remove dead auth code and the duplicated token issuing

| Field | Value |
|---|---|
| Task ID | STORE-P0-007-08 |
| Title | Remove dead auth code and the duplicated token issuing |
| Priority | P0 · not a launch gate |
| Type | Backend |
| Status | Not started |
| Gate | No |
| Approval | — |

### Problem description

Two JWT implementations exist. The live one, in Domain, reads `IConfiguration` and builds tokens twice. The dead one, in RestApi, reads different configuration keys (`Jwt:Key`, `Jwt:DurationInMinutes`) and emits different claim types. The dead one explains why `appsettings.Development.json` defines `Jwt:Key` although the live code reads `Jwt:SecretKey`. Someone "fixing" configuration against the dead class would break sign-in.

The Domain layer already declares the right port, `IJwtTokenGenerator`, but nothing uses it. There is also an empty `IAuthRepository` registered in DI.

### Current implementation

- ✅ **Live implementation.** `Domain.Auth.AuthService(IUsersRepository, IConfiguration, ILogger)` ([AuthService.cs:12](../../../StoreBackend/Domain/Auth/AuthService.cs#L12)). Token building is duplicated at :28-53 and :104-122.
- ✅ **Dead implementation.**
  - `RestApi.Setup.AuthService : RestApi.Setup.IAuthService` ([RestApi/Setup/Auth/AuthService.cs](../../../StoreBackend/RestApi/Setup/Auth/AuthService.cs)). Its interface is declared as `RestApi.Setup.IAuthService : IJwtTokenGenerator` in [IJwtService.cs:5](../../../StoreBackend/RestApi/Setup/Auth/IJwtService.cs#L5).
  - It reads `Jwt:Key` (:20) and `Jwt:DurationInMinutes` (:27), and emits `ClaimTypes.Name` and `ClaimTypes.Role`.
  - It is never registered; [AuthSetup.cs:15](../../../StoreBackend/RestApi/Setup/Auth/AuthSetup.cs#L15) registers only the Domain one.
- ✅ **Unused settings.** `JwtSettings` binds `Jwt` ([AuthSetup.cs:12](../../../StoreBackend/RestApi/Setup/Auth/AuthSetup.cs#L12), [JwtSettings.cs](../../../StoreBackend/RestApi/Setup/Auth/JwtSettings.cs)), but nothing injects `IOptions<JwtSettings>`.
- ✅ **Unused port.** `Domain.Auth.IJwtTokenGenerator.GenerateToken(userId, username, role)` exists ([IJwtTokenGenerator.cs](../../../StoreBackend/Domain/Auth/IJwtTokenGenerator.cs)), and nothing in Domain uses it.
- ✅ **Empty repository.** `IAuthRepository` is empty ([IAuthRepository.cs](../../../StoreBackend/Domain/Auth/IAuthRepository.cs)). `Data.Auth.AuthRepository` has an unused `FindByUsername` ([AuthRepository.cs](../../../StoreBackend/Data/Auth/AuthRepository.cs)). It is registered at [Data/DataSetup.cs:60](../../../StoreBackend/Data/DataSetup.cs#L60) and injected nowhere.
- ✅ **Documented.** [docs/api/auth.md:21](../../../docs/api/auth.md) already calls the RestApi class dead code.

### Required changes

- Make `IJwtTokenGenerator` the only way Domain gets an access token. Implement it once in RestApi, reading `Jwt:SecretKey`, `Jwt:Issuer` and `Jwt:Audience` through a validated options class (001-04 adds start-up validation).
- Keep the claims the frontend reads exactly as today: `ClaimTypes.NameIdentifier`, `ClaimTypes.Email` carrying the username, and `"role"`. [jwt.ts:7-9](../../../Store-frontend/src/app/core/utils/jwt.ts#L7-L9) depends on them.
- Delete the dead class, its interface, the stray `JwtSettings` binding (or repurpose it), `IAuthRepository` and `AuthRepository`.
- Remove `IConfiguration` from `Domain.Auth.AuthService`.

### Detailed implementation steps

1. Rewrite `RestApi/Setup/Auth/AuthService.cs` as `JwtTokenGenerator : Domain.Auth.IJwtTokenGenerator`:
   - Inject `IOptions<JwtSettings>` and `TimeProvider` (007-03).
   - Emit the three claims listed above, with `expires: utcNow + 30 min`.
   - Move the 30 minutes into `JwtSettings.AccessTokenMinutes`, with the default 30.
2. Fix `JwtSettings`: rename `Key` to `SecretKey` so that it binds `Jwt:SecretKey`. Keep `Issuer` and `Audience`.
3. Register `IJwtTokenGenerator` → `JwtTokenGenerator` in `AuthSetup`. Delete `IJwtService.cs` (`RestApi.Setup.IAuthService`).
4. In `Domain.Auth.AuthService`, inject `IJwtTokenGenerator`, replace both inline token blocks with one call, and drop `IConfiguration` from the constructor.
5. Remove the `Jwt:Key` and `Jwt:DurationInMinutes` entries from `appsettings.Development.json`. Coordinate with 001-03, which moves secrets out of that file.
6. Delete `Domain/Auth/IAuthRepository.cs` and `Data/Auth/AuthRepository.cs`, and the registration at `Data/DataSetup.cs:60`.
7. Have `AuthConfigurations` read the same options object, so that validation and issuing cannot drift apart.

### Affected files or modules

- [StoreBackend/Domain/Auth/AuthService.cs](../../../StoreBackend/Domain/Auth/AuthService.cs) and [Domain/Auth/IJwtTokenGenerator.cs](../../../StoreBackend/Domain/Auth/IJwtTokenGenerator.cs).
- [Domain/Auth/IAuthRepository.cs](../../../StoreBackend/Domain/Auth/IAuthRepository.cs) (delete).
- [RestApi/Setup/Auth/AuthService.cs](../../../StoreBackend/RestApi/Setup/Auth/AuthService.cs) (rewrite) and [IJwtService.cs](../../../StoreBackend/RestApi/Setup/Auth/IJwtService.cs) (delete).
- [JwtSettings.cs](../../../StoreBackend/RestApi/Setup/Auth/JwtSettings.cs), [AuthSetup.cs](../../../StoreBackend/RestApi/Setup/Auth/AuthSetup.cs) and [AuthConfigurations.cs](../../../StoreBackend/RestApi/Setup/Auth/AuthConfigurations.cs).
- [Data/Auth/AuthRepository.cs](../../../StoreBackend/Data/Auth/AuthRepository.cs) (delete) and [Data/DataSetup.cs](../../../StoreBackend/Data/DataSetup.cs).
- `StoreBackend/RestApi/appsettings.Development.json` (key names only, with 001-03).

### API changes

None. The token claims stay identical.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** same PR as 007-02 and 007-03. Coordinate the configuration file edits with 001-03 and 001-04.
- **Decisions:** none.

### Acceptance criteria

- [ ] `grep -r "IConfiguration" StoreBackend/Domain/Auth` returns nothing.
- [ ] Exactly one class creates a `JwtSecurityToken`.
- [ ] A token issued after the change decodes to the same three claim names as before (snapshot-compare the claim *names*).
- [ ] `IAuthRepository` and `AuthRepository` are gone, and the solution builds.

### Test scenarios

- **Success:** login and refresh issue tokens that the bearer handler accepts, and the frontend reads `email` and `role` from them.
- **Failure:** a token signed with a different key is rejected (401).
- **Edge:** setting `AccessTokenMinutes` changes the `exp` claim.
- **Security:** none new. This is a refactor; the existing claims and validation stay the same.

### Definition of Done

- [ ] Reviewed. The integration tests for login and refresh pass.
- [ ] The dead-code note is removed from [docs/api/auth.md](../../../docs/api/auth.md).
- [ ] CI is green.

### Risks and notes

- Changing a claim name would sign out every user and break `isAdmin` in the frontend. The claim-name snapshot test guards against that.

---

## STORE-P0-007-09: Keep the frontend session consistent across tabs

| Field | Value |
|---|---|
| Task ID | STORE-P0-007-09 |
| Title | Keep the frontend session consistent across tabs |
| Priority | P0 · not a launch gate |
| Type | Frontend |
| Status | Not started |
| Gate | No |
| Approval | — |

### Problem description

Each tab keeps its own in-memory copy of the session and writes it to `localStorage`, but no tab listens for changes made by another tab. When tab A refreshes, the server rotates the refresh token. Tab B still holds the old one, so its next refresh gets 401, and tab B clears `localStorage`, signing tab A out too. Signing out in one tab also leaves the other tabs looking signed in until their next request fails.

### Current implementation

- ✅ **Session state.** `AuthStore` reads `localStorage` once, at construction ([auth-store.ts:35](../../../Store-frontend/src/app/core/services/common/auth-store.ts#L35)), and writes on `set` and `clear` (:49-69). There is no `storage` event listener.
- ✅ **Refresh.** `SessionService.refresh` is single-flight within one tab only ([session.ts:41-65](../../../Store-frontend/src/app/core/services/common/session.ts#L41-L65)). On any error it calls `store.clear()` (:54-57).
- ✅ **Interceptor.** It refreshes once on a 401 and replays the request ([auth-interceptor.ts:31-48](../../../Store-frontend/src/app/core/interceptors/auth-interceptor.ts#L31-L48)).
- ✅ **No tests.** `auth-store.ts` and `session.ts` have no spec files. Only `auth-interceptor.spec.ts` (6 tests) covers the refresh path.

### Required changes

- Listen for the `storage` event on `STOR.session` and update the in-memory signal: a new session is adopted, and a removed key signs the tab out.
- Before a tab refreshes, re-read `localStorage`. If another tab already stored a newer refresh token, use it instead of calling the API.
- Serialize refreshes across tabs with the Web Locks API (`navigator.locks.request('stor-refresh', …)`), falling back to the in-tab single-flight where it is unsupported.
- Clear the session only when the refresh is rejected (400 or 401), not on network errors (shared with 007-02 step 7).

### Detailed implementation steps

1. In `AuthStore`:
   - Add a private `window.addEventListener('storage', …)` registered once, filtered on `event.key === STORAGE_KEY`. It sets the signal from `readStoredSession()` without writing back.
   - Remove the listener with `DestroyRef`. It is a root service, so this is mostly for tests.
2. In `SessionService.refresh`:
   - Inside the lock, compare the stored refresh token with the one this tab holds. If they differ and the stored session is valid, adopt it and return it.
   - Otherwise call the API.
3. Keep the `AuthStore` API unchanged for consumers. Follow the frontend conventions: signals, `inject()` and `providedIn: 'root'` ([Store-frontend/.claude/CLAUDE.md](../../../Store-frontend/.claude/CLAUDE.md)).
4. Add `auth-store.spec.ts` and `session.spec.ts`, dispatching synthetic `StorageEvent`s.

### Affected files or modules

- [Store-frontend/src/app/core/services/common/auth-store.ts](../../../Store-frontend/src/app/core/services/common/auth-store.ts).
- [Store-frontend/src/app/core/services/common/session.ts](../../../Store-frontend/src/app/core/services/common/session.ts).
- New (proposed): `Store-frontend/src/app/core/services/common/auth-store.spec.ts` and `session.spec.ts`.

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** 007-02 (same files, and the new refresh body).
- **Decisions:** none.

### Acceptance criteria

- [ ] With two tabs open, a refresh in tab A does not sign out tab B, and tab B's next request uses the new token.
- [ ] Signing out in tab A signs out tab B immediately (the header shows signed-out without a reload).
- [ ] Losing the network during a refresh does not sign the user out.

### Test scenarios

- **Success:** a synthetic `StorageEvent` with a new session updates `accessToken()` in the store.
- **Failure:** a synthetic `StorageEvent` with the key removed sets `isSignedIn()` to false.
- **Edge:**
  - Corrupt JSON in storage: the store treats it as signed out (existing `readStoredSession` behaviour).
  - Web Locks is unavailable: the code falls back.
  - Two refreshes are triggered at once in two simulated tabs: one API call.
- **Security:** a stale refresh token is never sent after a newer one exists in storage (assert the request body).

### Definition of Done

- [ ] Reviewed. The new spec files are green. Manual check in two real tabs.
- [ ] AXE and WCAG are unaffected (no UI change).
- [ ] CI is green.

### Risks and notes

- `localStorage` stays readable by script (XSS). See the parent's P1 note.

---

## STORE-P0-007-10: Fix the coupon-preview authorization

| Field | Value |
|---|---|
| Task ID | STORE-P0-007-10 |
| Title | Fix the coupon-preview authorization |
| Priority | P0 · not a launch gate |
| Type | Backend |
| Status | Not started |
| Gate | No |
| Approval | — |

### Problem description

The coupon preview endpoint is meant for customers: "quote a code against the caller's cart". ASP.NET Core requires both the controller-level and the action-level `[Authorize]` to pass, so only Admins can call it. Customers get 403.

The frontend does not call preview today: checkout sends `couponCode: null`. Opening it as-is would also give anyone a free coupon-code guessing oracle, since the docs invite calling it "on every keystroke".

### Current implementation

- ✅ **Attributes.** Class-level `[Authorize(Roles = "Admin")]` ([CouponsController.cs:17](../../../StoreBackend/RestApi/Coupons/Controllers/CouponsController.cs#L17)). Action-level `[Authorize(Roles = "User,Admin")]` on `POST preview` ([CouponsController.cs:133-134](../../../StoreBackend/RestApi/Coupons/Controllers/CouponsController.cs#L133-L134)).
- ✅ **Documented.** [docs/api/coupons.md:14](../../../docs/api/coupons.md) records "Admin only (see quirk)".
- ✅ **The correct pattern already exists.** `UsersController` puts roles on the actions on purpose, to avoid this AND trap ([UsersController.cs:14-18](../../../StoreBackend/RestApi/Users/Controllers/UsersController.cs#L14-L18)).
- ✅ **Unused by the frontend.** No frontend code calls coupon preview (grep for `preview` in `Store-frontend/src/app` finds no coupon call).

### Required changes

- Move `[Authorize(Roles = "Admin")]` from the class onto each admin action: GET list, POST, GET `{id}`, GET `code/{code}` and PATCH. Leave preview with `User,Admin`.
- Add a rate limit to preview, for example 20 per minute per user id, to blunt code guessing.

### Detailed implementation steps

1. Edit `CouponsController`: remove the class-level role, and add it to the five admin actions (lines 29, 41, 63, 79 and 99 carry their HTTP attributes).
2. Add a `CouponPreviewLimiter` policy in `Program.cs`, partitioned by the `NameIdentifier` claim, and apply it to the preview action.
3. Add an authorization test matrix for the controller: User gets 403 on every admin action and 200 or 404 on preview; Admin gets 200 everywhere.
4. Update [docs/api/coupons.md](../../../docs/api/coupons.md) and remove the quirk.

### Affected files or modules

- [StoreBackend/RestApi/Coupons/Controllers/CouponsController.cs](../../../StoreBackend/RestApi/Coupons/Controllers/CouponsController.cs).
- [StoreBackend/RestApi/Program.cs](../../../StoreBackend/RestApi/Program.cs) (limiter policy).
- [docs/api/coupons.md](../../../docs/api/coupons.md).

### API changes

- `POST /api/coupons/preview` becomes reachable by the `User` role, with 429 when over the limit.
- The other coupon routes are unchanged (Admin only).

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** 007-06, to use the role constants if present.
- **Decisions:** none. If the owner does not want customer-facing coupons at launch, this task can be closed as "stays Admin-only", with the quirk documented as intended.

### Acceptance criteria

- [ ] A `User` token gets 200 or 404 (not 403) on preview, and 403 on every other coupon route.
- [ ] More than the limit of previews per minute from one user gets 429.

### Test scenarios

- **Success:** a User previews a valid code against their cart and gets the discount.
- **Failure:** a User previews an unknown code and gets 404; an expired code gives the documented error.
- **Edge:** a User with an empty cart previews: the documented behaviour (check coupons.md).
- **Security:**
  - A User calls `GET /api/coupons/code/{code}`: 403. This must stay closed, because it leaks a coupon's details.
  - Brute-force: the 21st preview within a minute gets 429.

### Definition of Done

- [ ] Reviewed. The authorization matrix test is green.
- [ ] [docs/api/coupons.md](../../../docs/api/coupons.md) is updated.
- [ ] CI is green.

### Risks and notes

- Moving the role down to the actions risks forgetting one. The matrix test catches that.

# Auth

Signing in, renewing an expired access token, and signing out. Customers and staff use these endpoints alike. There is no self-registration: accounts are created by an admin through [`POST /api/Users`](users.md).

**Base path:** `/api/Auth`

| Method | Path | Access | Summary |
|---|---|---|---|
| POST | `/api/Auth/login` | Public (rate-limited) | Exchange username and password for an access token and a refresh token |
| POST | `/api/Auth/refresh` | Public (rate-limited) | Exchange a refresh token for a new access token and a new refresh token |
| POST | `/api/Auth/logout` | Public | Meant to revoke the refresh token. See [Known quirks](#known-quirks): a valid token is **not** revoked |

None of these endpoints reads the `Authorization` header. Refresh and logout identify the account from the `email` field in the body, which holds the **username**.

## Models

### Tokens

#### Access token (JWT)

Issued by `Domain.Auth.AuthService`, the only `IAuthService` registered (`RestApi/Setup/Auth/AuthSetup.cs`). `RestApi/Setup/Auth/AuthService.cs` (a separate `GenerateToken` class that reads `Jwt:Key` / `Jwt:DurationInMinutes` and emits `ClaimTypes.Role`) is **never registered, so it is dead code**. Ignore it.

- **Algorithm:** HS256, signed with `Jwt:SecretKey`.
- **Lifetime:** **30 minutes**, hard-coded (`DateTime.Now.AddMinutes(30)`). The `Jwt:DurationInMinutes` setting (60 in `appsettings.Development.json`) is bound to `JwtSettings` but **not read** by anything that runs.
- **Validation** (`RestApi/Setup/Auth/AuthConfigurations.cs`): issuer, audience, lifetime and signature are all checked. The clock skew is the ASP.NET default of 5 minutes, so the server accepts a token for up to ~35 minutes after issue. An expired, tampered or wrong-issuer token gets 401 with an empty body.
- **Settings actually used:** `Jwt:SecretKey`, `Jwt:Issuer`, `Jwt:Audience`. They are read the same way when signing and validating. `appsettings.json` has Issuer `StoreApi`, Audience `StoreApiUsers`. `appsettings.Development.json` overrides these with `StoreApp` / `StoreUiUsers`. `Jwt:Key` and `Jwt:DurationInMinutes` are unused.

**Decoded payload.** The token is built with `new JwtSecurityToken(claims: ...)`. That constructor writes claim types **as given**, without the short-name outbound mapping, so two of the keys are full XML-schema URIs:

```json
{
  "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier": "3f2a6c1e-8a57-4c1b-9d7e-1b2f0c9a4e11",
  "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress": "hussen.iq",
  "role": "Admin",
  "exp": 1790253000,
  "iss": "StoreApp",
  "aud": "StoreUiUsers"
}
```

| Claim key | Value | Notes |
|---|---|---|
| `http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier` | User id (lowercase GUID text) | The server reads the caller's id from this claim (`ControllerExtensions.GetUserId`, `UserOwnerOrAdminHandler`) |
| `http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress` | The **username** | Called "email" but it is the username, whatever its format. The client sends this value as `email` to refresh and logout |
| `role` | `"User"` or `"Admin"` (whatever is stored on the user) | Matches `RoleClaimType = "role"`. `MapInboundClaims = false` keeps the key unchanged on the way in, so `[Authorize(Roles = ...)]` and `IsInRole` work. The comparison is **case-sensitive**, so a user stored with role `"admin"` is not an Admin |
| `exp` | Unix seconds | Issue time + 30 min |
| `iss`, `aud` | From config | |

There is no `sub`, `name`, `iat`, `nbf` or `jti` claim. `User.Identity.Name` is `null` on the server, because no claim matches the default name claim type.

#### Refresh token

- An opaque string: 64 random bytes, **Base64**-encoded (88 characters, may contain `+`, `/`, `=`). It is not a JWT.
- Only a BCrypt hash is stored, on the user row (`RefreshTokenHash`). **One refresh token per user**: each login or refresh replaces it. Signing in on a second device invalidates the first device's refresh token.
- Lifetime: 7 days from issue (`RefreshTokenExpiresAt`). See the quirk about local time.
- **Rotation:** every successful refresh returns a new refresh token and invalidates the old one. Two refreshes in parallel with the same token: the first wins, the second gets 401. Refreshes must be single-flight.
- Revocation (`RefreshTokenRevokeAt`) is set only by logout (see quirks). The next successful login clears it.
- A soft-deleted user can neither log in nor refresh (the lookup skips deleted rows). An access token already issued stays valid until it expires.

### LoginResponse / RefreshResponse

Both endpoints return the same shape.

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `accessToken` | string | no | JWT, see [Access token](#access-token-jwt) |
| `refreshToken` | string | no | Opaque Base64 string, see [Refresh token](#refresh-token). (`RefreshResponse.RefreshToken` is not `required` in C#, but it is always set) |

### LogoutResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `message` | string | no | Always `"Logged out successfully."` |

### Enums

None.

## Endpoints

### POST /api/Auth/login

Looks up a **non-deleted** user by exact, case-sensitive username and checks the password against its BCrypt hash. On success it issues a new access token and a new refresh token, stores the refresh token's hash, sets its expiry to 7 days, and clears any earlier revocation. An unknown username and a wrong password get the same 401 reply.

**Access:** Public. Rate-limited by `AuthLimiter`: 5 requests per minute per client IP, **shared with `/refresh`** (see [Rate limiting](README.md#rate-limiting) and the quirk about the 429 body).

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `username` | string | yes | Must be present in the JSON (C# `required`) and not `null` |
| `password` | string | yes | Same |

```json
{ "username": "hussen.iq", "password": "secret123" }
```

**Validation** (`LoginRequestValidator`, returned as a bare array, see [Errors](README.md#errors) shape 1). Every failing rule adds its message, so one field can produce several:

| Field | Rule | Message |
|---|---|---|
| `username` | not empty/whitespace (FluentValidation default) | `'Username' must not be empty.` |
| `username` | not whitespace | `Username cannot be empty or whitespace.` |
| `username` | length ≥ 3 | `Username must be at least 3 characters long.` |
| `password` | not empty/whitespace (FluentValidation default) | `'Password' must not be empty.` |
| `password` | not whitespace | `Password cannot be empty or whitespace.` |
| `password` | length ≥ 6 | `Password must be at least 6 characters long.` |

Verified: `{"username":"","password":""}` returns all six messages in the order above. `{"username":"ab","password":"12345"}` returns `["Username must be at least 3 characters long.","Password must be at least 6 characters long."]`.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Credentials valid | `LoginResponse` |
| 400 | Validator failed | Bare array of the messages above |
| 400 | A property is missing from the JSON, e.g. `{}` | ProblemDetails. `errors` has `"$": ["JSON deserialization for type 'RestApi.Auth.LoginRequest' was missing required properties including: 'username', 'password'."]` and `"request": ["The request field is required."]` |
| 400 | A property is explicitly `null` | ProblemDetails, e.g. `errors: { "Username": ["The Username field is required."] }` |
| 400 | Malformed JSON | ProblemDetails |
| 401 | Unknown or soft-deleted username, or wrong password | `{ "message": "Invalid username or password." }` |
| 415 | No `Content-Type: application/json` | ProblemDetails |
| 429 | More than 5 login + refresh calls this minute from this IP | **Empty body** (`Content-Length: 0`), see quirks |
| 500 | Unexpected failure | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` header |

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJodHRwOi8v...",
  "refreshToken": "q8Vd2m1c0bq7yI0H6pQ0mJ3w0gk2f7Y6Wk1x2N1q9s0m4aR8bT3eQ5uV7yZ1cD2fG4hJ6kL8nP0rS2tU4wX6yA=="
}
```

### POST /api/Auth/refresh

Finds the **non-deleted** user whose username equals `email`, then checks in this order: not revoked, not expired, and the token matches the stored hash. On success it issues a fresh access token **and** a fresh refresh token (the old one stops working), resets the expiry to 7 days, and clears revocation.

**Access:** Public. Rate-limited by `AuthLimiter`, sharing the same 5-per-minute-per-IP budget as `/login`.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `refreshToken` | string | yes | The last refresh token received. Must be present (C# `required`) |
| `email` | string | yes | The account's **username** (the `emailaddress` claim of the access token). Must also pass an email-format check, see quirks |

```json
{ "refreshToken": "q8Vd2m1c0bq7yI0H6pQ0mJ3w0gk2f7Y6Wk1x2N1q9s0m4aR8bT3eQ5uV7yZ1cD2fG4hJ6kL8nP0rS2tU4wX6yA==", "email": "hussen@store.iq" }
```

**Validation** (`RefreshRequestValidator`, bare array):

| Field | Rule | Message |
|---|---|---|
| `refreshToken` | not empty/whitespace (default) | `'Refresh Token' must not be empty.` |
| `refreshToken` | not whitespace | `Refresh token cannot be empty or whitespace.` |
| `refreshToken` | length ≥ 10 | `Refresh token must be at least 10 characters long.` |
| `email` | not empty/whitespace (default) | `'Email' must not be empty.` |
| `email` | not whitespace | `Email cannot be empty or whitespace.` |
| `email` | email format (FluentValidation `EmailAddress()`: contains an `@` that is neither first nor last) | `Invalid email format.` |

Verified: `{"refreshToken":"short","email":"notanemail"}` returns `["Refresh token must be at least 10 characters long.","Invalid email format."]`.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Token valid | `RefreshResponse` (same shape as `LoginResponse`) |
| 400 | Validator failed, **including any username without an `@`** | Bare array |
| 400 | `refreshToken` missing from the JSON | ProblemDetails (`"$"`: "JSON deserialization ... missing required properties including: 'refreshToken'.") |
| 400 | `email` missing or `null` | ProblemDetails, `errors: { "Email": ["The Email field is required."] }` |
| 401 | No such (non-deleted) username, revoked, expired, never logged in, or token doesn't match (including a token already rotated away) | `{ "message": "Invalid username or password." }`. The server's own messages ("Invalid refresh token.", "Refresh token has been revoked.", "Refresh token has expired.") go to the log only. The handler replaces every `UnauthorizedAccessException` message |
| 415 | Wrong/missing content type | ProblemDetails |
| 429 | Rate limit | Empty body |
| 500 | Unexpected failure | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` |

Example success response: same shape as login.

### POST /api/Auth/logout

Looks up the non-deleted user whose username equals `email` and compares `refreshToken` with the stored hash. **As coded, it revokes the user's refresh token only when the supplied token does *not* match.** When it matches, it returns without changing anything. Either way the reply is 200. See [Known quirks](#known-quirks). The endpoint has no validator, no rate limit, and doesn't read the access token.

**Access:** Public.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `email` | string | yes | Username. Missing or `null` gives ProblemDetails 400 |
| `refreshToken` | string | yes | Missing or `null` gives ProblemDetails 400 |

```json
{ "email": "hussen@store.iq", "refreshToken": "q8Vd2m1c0bq7yI0H6pQ0mJ3w0gk2f7Y6Wk1x2N1q9s0m4aR8bT3eQ5uV7yZ1cD2fG4hJ6kL8nP0rS2tU4wX6yA==" }
```

**Validation:** No validator. Empty strings are accepted (an empty `email` gets 401 because no user matches).

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | User found (whether or not anything was revoked) | `{ "message": "Logged out successfully." }` |
| 400 | `email` / `refreshToken` missing or `null` (verified with `{}`) | ProblemDetails: `errors: { "Email": ["The Email field is required."], "RefreshToken": ["The RefreshToken field is required."] }` |
| 400 | Malformed JSON | ProblemDetails |
| 401 | No non-deleted user with that username | `{ "message": "Invalid username or password." }` |
| 415 | No JSON content type / no body | ProblemDetails |
| 500 | The user has never logged in (stored hash is the empty string, so BCrypt throws) | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` |

```json
{ "message": "Logged out successfully." }
```

## Known quirks

- **Logout doesn't revoke a valid refresh token.** `AuthService.Logout` returns early `if (refreshValid)` and sets `RefreshTokenRevokeAt` only when the token is wrong. After a normal sign-out the refresh token keeps working for its full 7 days. The client must throw its copy away. Anyone who knows a username can also revoke that user's refresh ability by posting any wrong token. The user then gets 401 on every refresh until they sign in again.
- **Refresh accepts only usernames that look like email addresses.** The account is looked up by username, but `RefreshRequestValidator` applies `EmailAddress()` to that same field. A user whose username has no `@` (usernames are free text, min 3 chars) can never refresh. They get 400 `["Invalid email format."]` and must sign in again every 30 minutes.
- **429 has an empty body.** The inline middleware in `Program.cs` that writes "Too many login attempts. Please try again later." is registered *after* `UseRateLimiter`. A rejected request never reaches it, so the 429 arrives with `Content-Length: 0` (observed), as [Rate limiting](README.md#rate-limiting) describes. The client must supply its own message.
- **One rate-limit budget for login and refresh.** Both use the `AuthLimiter` policy partitioned by IP, so 5 calls per minute **in total** across the two endpoints. Users behind one NAT/proxy share it too.
- **Every 401 says "Invalid username or password."**, even for an expired or revoked refresh token. The client can't tell those cases apart. Any 401 from `/refresh` means "sign in again".
- **Refresh-token expiry is stored in server local time** (`DateTime.Now.AddDays(7)`) but checked against `DateTime.UtcNow`. On a server east of UTC the token lives 7 days plus the UTC offset (on this dev machine, UTC+3: 7 days 3 hours). West of UTC it lives less. It is exactly 7 days only when the server runs in UTC.
- **Access-token lifetime ignores configuration.** It is hard-coded to 30 minutes. `Jwt:DurationInMinutes` and `Jwt:Key` are read only by the unregistered `RestApi.Setup.AuthService`.
- **Claim keys are long URIs** (`.../nameidentifier`, `.../emailaddress`) instead of `nameid`/`email`, because the token is built with the `JwtSecurityToken` constructor, which skips outbound claim mapping. The frontend must read those exact keys when decoding the payload.
- **Roles are case-sensitive free text.** Nothing checks that a stored role is exactly `User` or `Admin` (see [users.md](users.md)), and authorization compares ordinally.
- A JWT signing key is committed in plain text in `StoreBackend/RestApi/appsettings.json` (`Jwt:SecretKey`).
- `[ProducesResponseType(404)]` on login and refresh is never produced. The `<summary>` on `Refresh` is a copy of Login's.

# Auth

Signing in, renewing an expired access token, and signing out. Customers and staff use these endpoints alike. There is no self-registration: accounts are created by an admin through [`POST /api/Users`](users.md).

**Base path:** `/api/Auth`

| Method | Path | Access | Summary |
|---|---|---|---|
| POST | `/api/Auth/login` | Public (rate-limited) | Exchange username and password for an access token and a refresh token |
| POST | `/api/Auth/refresh` | Public (rate-limited) | Exchange a refresh token for a new access token and a new refresh token |
| POST | `/api/Auth/logout` | Public (rate-limited) | Revoke the refresh token. Always 204 for a valid request |

None of these endpoints reads the `Authorization` header. Refresh and logout identify the account from the `email` field in the body, which holds the **username**.

## Models

### Tokens

#### Access token (JWT)

Issued on login and refresh by `Domain.Auth.AuthService`, through `IJwtTokenGenerator` (implemented by `RestApi/Setup/Auth/JwtTokenGenerator.cs`, registered in `AuthSetup.cs`).

- **Algorithm:** HS256, signed with `Jwt:SecretKey`.
- **Lifetime:** `Jwt:AccessTokenMinutes`, **30 minutes** by default.
- **Validation** (`RestApi/Setup/Auth/AuthConfigurations.cs`): issuer, audience, lifetime and signature are all checked. The clock skew is the ASP.NET default of 5 minutes, so the server accepts a token for up to ~35 minutes after issue. An expired, tampered or wrong-issuer token gets 401 with an empty body.
- **Settings actually used:** `Jwt:SecretKey`, `Jwt:Issuer`, `Jwt:Audience`, and the optional `Jwt:AccessTokenMinutes`. Signing and validating read them from the same `JwtSettings` object. `appsettings.json` has Issuer `StoreApi`, Audience `StoreApiUsers`. `appsettings.Development.json` overrides these with `StoreApp` / `StoreUiUsers`. `Jwt:Key` and `Jwt:DurationInMinutes` in the Development file are still there but unused, until STORE-P0-001-03 removes them.
- **Required at start-up:** the API refuses to start, naming the key, if `Jwt:SecretKey` is missing or under 32 bytes (UTF-8), or `Jwt:Issuer`, `Jwt:Audience`, `Cloudinary:CloudName`, `Cloudinary:ApiKey`, `Cloudinary:ApiSecret` or `DB_CONNECTION_STRING` is missing or empty.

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
- Lifetime: 7 days from issue (`RefreshTokenExpiresAt`, stored in UTC); at exactly 7 days it is refused.
- **Rotation:** every successful refresh returns a new refresh token and invalidates the old one. Two refreshes in parallel with the same token: the first wins, the second gets 401. Refreshes must be single-flight.
- Revocation (`RefreshTokenRevokeAt`) is set only by logout, which also clears the stored hash and expiry. The next successful login clears it.
- A soft-deleted user can neither log in nor refresh (the lookup skips deleted rows). An access token already issued stays valid until it expires.

### LoginResponse / RefreshResponse

Both endpoints return the same shape.

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `accessToken` | string | no | JWT, see [Access token](#access-token-jwt) |
| `refreshToken` | string | no | Opaque Base64 string, see [Refresh token](#refresh-token). (`RefreshResponse.RefreshToken` is not `required` in C#, but it is always set) |

### Enums

None.

## Endpoints

### POST /api/Auth/login

Looks up a **non-deleted** user by exact, case-sensitive username and checks the password against its BCrypt hash. On success it issues a new access token and a new refresh token, stores the refresh token's hash, sets its expiry to 7 days, and clears any earlier revocation. An unknown username and a wrong password get the same 401 reply and take the same time: an unknown one is checked against a stand-in BCrypt hash of the same work factor.

**Access:** Public. Two limits, both in [Rate limiting](README.md#rate-limiting): `AuthLimiter`, 10 requests per minute per client IP; and 5 attempts per 15 minutes per username, from any address.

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
| 429 | More than 10 login calls this minute from this IP, or more than 5 sign-in attempts for this username in 15 minutes | `{ "message": "Too many requests. Please try again later." }` + `Retry-After` header |
| 500 | Unexpected failure | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` header |

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJodHRwOi8v...",
  "refreshToken": "<refresh-token>"
}
```

### POST /api/Auth/refresh

Finds the **non-deleted** user whose username equals `email`, then checks in this order: not revoked, not expired, and the token matches the stored hash. On success it issues a fresh access token **and** a fresh refresh token (the old one stops working), resets the expiry to 7 days, and clears revocation.

**Access:** Public. Rate-limited by `RefreshLimiter`: 30 requests per minute per client IP, a budget of its own (see [Rate limiting](README.md#rate-limiting)). The per-username limit does not apply here.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `refreshToken` | string | yes | The last refresh token received. Must be present (C# `required`) |
| `email` | string | yes | The account's **username** (the `emailaddress` claim of the access token). Must also pass an email-format check, see quirks |

```json
{ "refreshToken": "<refresh-token>", "email": "user@example.com" }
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
| 429 | More than 30 refresh calls this minute from this IP | `{ "message": "Too many requests. Please try again later." }` + `Retry-After` header |
| 500 | Unexpected failure | `{ "message": "An unexpected error occurred." }` + `X-Trace-Id` |

Example success response: same shape as login.

### POST /api/Auth/logout

Ends the session the refresh token belongs to. It looks up the non-deleted user whose username equals `email` and checks `refreshToken` against the stored hash. If it matches, the token is revoked and its hash and expiry are cleared, so it can never refresh again. Otherwise nothing is written. The reply is the same either way, and every call runs one BCrypt verification, so neither the body nor the timing says whether the username or the token exists. An expired token can still be signed out. The access token is not read, and one already issued stays valid until it expires.

**Access:** Public. Rate-limited by `LogoutLimiter`: 5 requests per minute per client IP, a budget of its own that login and refresh don't share.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `email` | string | yes | Username, in any shape. Not empty, at most 256 characters |
| `refreshToken` | string | yes | Not empty, at most 200 characters |

```json
{ "email": "user@example.com", "refreshToken": "<refresh-token>" }
```

**Validation** (`LogoutRequestValidator`, bare array):

| Field | Rule | Message |
|---|---|---|
| `refreshToken` | not empty/whitespace | `Refresh token cannot be empty or whitespace.` |
| `refreshToken` | length ≤ 200 | `Refresh token must be at most 200 characters long.` |
| `email` | not empty/whitespace | `Email cannot be empty or whitespace.` |
| `email` | length ≤ 256 | `Email must be at most 256 characters long.` |

**Responses:**

| Status | When | Body |
|---|---|---|
| 204 | Always for a valid request: signed out, wrong token, unknown or deleted user, or nobody signed in | Empty |
| 400 | Validator failed | Bare array |
| 400 | `email` / `refreshToken` missing or `null`, malformed JSON, empty JSON body | ProblemDetails |
| 415 | No JSON content type | ProblemDetails |
| 429 | More than 5 logout calls this minute from this IP | `{ "message": "Too many requests. Please try again later." }` + `Retry-After` header |

## Known quirks

- **Refresh accepts only usernames that look like email addresses.** The account is looked up by username, but `RefreshRequestValidator` applies `EmailAddress()` to that same field. A user whose username has no `@` (usernames are free text, min 3 chars) can never refresh. They get 400 `["Invalid email format."]` and must sign in again every 30 minutes.
- **Per-IP budgets are shared by everyone behind one address.** Carrier NAT, or a proxy the API has not been told about, puts many customers on one IP. Login (10 per minute), refresh (30) and logout (5) each have their own budget.
- **A username can be locked out by someone else.** Five attempts at a name, right or wrong, block sign-in to it for up to 15 minutes, even with the right password. Refresh is not affected, so a signed-in session keeps working.
- **Refresh timing still differs.** Only an account with a live session and a wrong token runs a BCrypt comparison, so that reply is slower than the one for an unknown username. Login and logout don't have this difference.
- **Every 401 says "Invalid username or password."**, even for an expired or revoked refresh token. The client can't tell those cases apart. Any 401 from `/refresh` means "sign in again".
- **Claim keys are long URIs** (`.../nameidentifier`, `.../emailaddress`) instead of `nameid`/`email`, because the token is built with the `JwtSecurityToken` constructor, which skips outbound claim mapping. The frontend must read those exact keys when decoding the payload.
- **Roles are matched case-sensitively.** Creating and updating users accepts only `User` or `Admin` (see [users.md](users.md)), but stored rows are not checked, and authorization compares ordinally.
- A JWT signing key is committed in plain text in `StoreBackend/RestApi/appsettings.json` (`Jwt:SecretKey`).
- `[ProducesResponseType(404)]` on login and refresh is never produced. The `<summary>` on `Refresh` is a copy of Login's.

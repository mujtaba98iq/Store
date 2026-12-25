# Health

Two diagnostic endpoints: a liveness check, and a check that a bearer token is accepted. They are meant for deployment checks and debugging, not for app features.

**Base path:** `/api/Health`, `/api/AuthTest`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Health` | Public | Liveness probe. Always answers `Healthy` |
| GET | `/api/AuthTest/test-auth` | Any signed-in user | Answers `Auth works` if the bearer token is valid |

## Models

Both endpoints return a bare string, not a JSON object.

MVC ignores the `Accept` header whenever it contains `*/*`. Browsers and Angular's `HttpClient` default (`application/json, text/plain, */*`) both do. In that case the string goes out as **`text/plain`**: `Healthy`. A client that sends only `Accept: application/json` gets the JSON string `"Healthy"` instead. In Angular, call these with `responseType: 'text'`.

### Enums

None.

## Endpoints

### GET /api/Health

Returns 200 with the text `Healthy`. It doesn't touch the database or any other dependency, so it only shows that the process is up and routing requests.

**Access:** Public.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always | `Healthy` (`text/plain; charset=utf-8`, verified) |

### GET /api/AuthTest/test-auth

Returns 200 with the text `Auth works` when the request carries a valid access token. It uses a bare `[Authorize]`, so any role (or no `role` claim at all) is fine.

**Access:** Any signed-in user.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Valid token | `Auth works` (`text/plain`) |
| 401 | No token, or an expired/invalid one | Empty, with `WWW-Authenticate: Bearer` (verified) |

## Known quirks

- **`/api/Health` doesn't check dependencies.** It answers `Healthy` even when PostgreSQL or Cloudinary is unreachable, so it proves only that the process is up.
- **The content type depends on `Accept`.** The same string comes back as `text/plain` or as a JSON string (see [Models](#models)). Call it with `responseType: 'text'`.

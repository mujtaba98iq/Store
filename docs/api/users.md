# Users

Accounts that can sign in: customers (`User`) and staff (`Admin`). Only admins manage accounts. There is no public sign-up. A signed-in user may read their own record by id. Deletion is a soft delete.

**Base path:** `/api/Users`

| Method | Path | Access | Summary |
|---|---|---|---|
| GET | `/api/Users` | Admin only | List users (paged, filterable, sortable) |
| POST | `/api/Users` | Admin only | Create a user |
| GET | `/api/Users/{id}` | Owner or Admin | One user by id. A `User` may read only their own record |
| PATCH | `/api/Users/{userId}` | Admin only | Change username, password and/or role |
| DELETE | `/api/Users/{userId}` | Admin only | Soft-delete a user (not yourself) |

The controller has **no** class-level `[Authorize]`. Each action carries its own role, so the Access column is exactly the action attribute. Authorization runs before body validation: a caller without the right token gets 401/403 before any 400.

## Models

### UserResponse

| Field | Type | Nullable | Notes |
|---|---|---|---|
| `id` | string (uuid) | no | Typed `string` in C#, lowercase GUID text |
| `username` | string | no | Case-sensitive. Login matches it exactly |
| `role` | string | no | `"User"` or `"Admin"`. Create and update accept nothing else; a row written before that rule may still hold another value. See quirks |
| `createdAt` | string (date-time, UTC) | no | See [Dates and times](README.md#dates-and-times) for when a `Z` is present |
| `updatedAt` | string (date-time, UTC) | yes | Set by PATCH only. Login, refresh and delete don't touch it |
| `createdById` | string | no | Id of the admin who created the account (uuid text). The service falls back to `"1"` when no creator is given, which can't happen through this API |
| `updatedById` | string | yes | Id of the admin who last PATCHed the account |

Never returned: password hash, refresh-token fields, `deletedAt`, `deletedById`.

### UserListResponse

`{ totalCount: number, data: UserResponse[] }`, see [Paging](README.md#paging-sorting-filtering).

### Enums

**UserOrderBy** (query string only, so the name or the number works)

| Name | Value | Meaning |
|---|---|---|
| `CreatedAt` | 1 | Sort by creation time (default) |
| `Username` | 2 | Sort by username (PostgreSQL `ORDER BY` on the raw column, using the database collation) |

**Roles** (strings, not an enum)

| Value | Meaning |
|---|---|
| `"User"` | Customer |
| `"Admin"` | Staff, full access |

### Ownership check: `UserOwnerOrAdminPolicy`

`RestApi/Users/Authorization/UserOwnerOrAdminHandler.cs`, registered in `RestApi/Setup/UsersSetup.cs` as the policy `UserOwnerOrAdminPolicy`. The Users, Carts, Orders, Payments, Shipments, Reviews and Wishlist controllers call it imperatively (`authorizationService.AuthorizeAsync(User, ownerId, "UserOwnerOrAdminPolicy")`), with the owning user's id as the resource.

- Succeeds if the caller has the `role` claim `Admin` (exact, case-sensitive).
- Otherwise succeeds if the caller's `http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier` claim equals `ownerId.ToString()` (exact string comparison. Both sides are lowercase GUID text for tokens this API issues).
- Otherwise it fails. Most controllers then return `Forbid()`: **403, empty body**. Two report **404** instead, so a stranger can't learn that the row exists: `GET /api/Wishlist/{id}` ([wishlist.md](wishlist.md)) and `GET /api/Reviews/{id}` for an unapproved review ([reviews.md](reviews.md)).

## Endpoints

### GET /api/Users

Lists **non-deleted** users matching the filters, one page at a time.

**Access:** Admin only.

**Query params** (`UserFilters`):

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `username` | string | no | — | Case-insensitive **contains** match (`LIKE '%value%'` on the lowercased username). `%` and `_` in the value act as wildcards (not escaped). Empty is ignored |
| `userId` | string (uuid) | no | — | Exact id. A non-GUID value gets 400 ProblemDetails |
| `role` | string | no | — | Case-insensitive **contains** match, same as `username`. `role=user` matches `User`. `role=min` matches `Admin` |
| `orderBy` | `UserOrderBy` | no | `CreatedAt` (1) | `CreatedAt`/`1` or `Username`/`2` |
| `orderByDirection` | `Asc`/`Desc` or `0`/`1` | no | `Desc` | |
| `page` | number | no | `1` | 1-based. `<= 0` is treated as `1` |
| `pageSize` | number | no | `10` | `<= 0` is treated as `10`. Maximum 200; larger values are clamped |

`totalCount` applies the same filters (excluding deleted users) without paging.

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Always, for an admin | `UserListResponse` (empty `data` when nothing matches) |
| 400 | Unbindable query value (`userId=abc`, `page=x`, unknown `orderBy` name) | ProblemDetails |
| 401 | No/invalid token | Empty |
| 403 | Not an Admin | Empty |

```json
{
  "totalCount": 2,
  "data": [
    {
      "id": "3f2a6c1e-8a57-4c1b-9d7e-1b2f0c9a4e11",
      "username": "user@example.com",
      "role": "User",
      "createdAt": "2026-09-20T08:12:44.512311",
      "updatedAt": null,
      "createdById": "b7d1c0a2-5e4f-4a3b-8c9d-0e1f2a3b4c5d",
      "updatedById": null
    },
    {
      "id": "b7d1c0a2-5e4f-4a3b-8c9d-0e1f2a3b4c5d",
      "username": "admin@store.iq",
      "role": "Admin",
      "createdAt": "2026-09-01T10:00:00.000000",
      "updatedAt": "2026-09-10T09:30:00.120000",
      "createdById": "1",
      "updatedById": "b7d1c0a2-5e4f-4a3b-8c9d-0e1f2a3b4c5d"
    }
  ]
}
```

### POST /api/Users

Creates an account. The password is stored as a BCrypt hash. `createdById` is the calling admin's id. The username must not belong to another **non-deleted** user: exact, case-sensitive comparison, so `Ali` and `ali` can coexist, and a soft-deleted user's name can be reused. There is no unique index in the database, so two simultaneous creates with the same name can both succeed. The role must be exactly `"User"` or `"Admin"`.

**Access:** Admin only.

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `username` | string | yes | Min 3 chars. If this user needs to use `/api/Auth/refresh`, it must look like an email address (see [auth.md quirks](auth.md#known-quirks)) |
| `password` | string | yes | Min 6 chars |
| `role` | string | yes | Exactly `"User"` or `"Admin"`, case-sensitive |

```json
{ "username": "user@example.com", "password": "secret123", "role": "User" }
```

**Validation** (`CreateUserRequestValidator`, bare array. Every failing rule adds its message):

| Field | Rule | Message |
|---|---|---|
| `username` | not empty/whitespace (default) | `'Username' must not be empty.` |
| `username` | not whitespace | `Username cannot be empty or whitespace.` |
| `username` | length ≥ 3 | `Username must be at least 3 characters long.` |
| `password` | not empty/whitespace (default) | `'Password' must not be empty.` |
| `password` | not whitespace | `Password cannot be empty or whitespace.` |
| `password` | length ≥ 6 | `Password must be at least 6 characters long.` |
| `role` | not empty/whitespace | `Role cannot be empty.` |
| `role` | exactly `User` or `Admin` | `Role must be User or Admin.` |

A property that is missing from the JSON, or explicitly `null`, fails model binding first. That gives ProblemDetails 400 (`"$": ["JSON deserialization ... missing required properties ..."]` or `"<Field>": ["The <Field> field is required."]`), not the array.

**Responses:**

| Status | When | Body |
|---|---|---|
| 201 | Created | `UserResponse`. `Location: /api/Users/{id}` |
| 400 | Validator failed | Bare array |
| 400 | Missing/`null` property, malformed JSON | ProblemDetails |
| 401 | No/invalid token | Empty |
| 403 | Not an Admin | Empty |
| 409 | Username held by a non-deleted user | `{ "message": "User with username {username} already exists" }` (no trailing period) |
| 415 | Not JSON | ProblemDetails |

```json
{
  "id": "3f2a6c1e-8a57-4c1b-9d7e-1b2f0c9a4e11",
  "username": "user@example.com",
  "role": "User",
  "createdAt": "2026-09-24T14:10:03.2718451Z",
  "updatedAt": null,
  "createdById": "b7d1c0a2-5e4f-4a3b-8c9d-0e1f2a3b4c5d",
  "updatedById": null
}
```

### GET /api/Users/{id}

Returns one user. An Admin can read anyone. A `User` can read only their own record: another id gets **403 even if no such user exists**, so a non-admin can't probe which ids exist. **Soft-deleted users are returned too** (the lookup is a plain primary-key find), and nothing in the response marks them as deleted.

**Access:** Owner or Admin (`[Authorize(Roles = "User,Admin")]` + `UserOwnerOrAdminPolicy`).

**Path params:**

| Name | Type | Required | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | No `:guid` route constraint, so a non-GUID gets 400 ProblemDetails (for a caller who passed authentication) |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Found and allowed | `UserResponse` |
| 400 | `id` not a GUID | ProblemDetails |
| 401 | No/invalid token | Empty |
| 403 | Role neither `User` nor `Admin`, or a `User` asking for another id | Empty |
| 404 | Admin (or owner) and no row with that id | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` ([Errors](README.md#errors) shape 4) |

Example: same shape as the POST response (read from the database, so `createdAt` has no `Z`).

### PATCH /api/Users/{userId}

Partially updates a user. Every field is optional: **omitted or `null` means "leave unchanged"**. None of the fields can be cleared to `null`. Changing the password re-hashes it. It doesn't touch the refresh token or end existing sessions, and access tokens already issued keep the old role until they expire (up to 30 min). A new username must not belong to a different non-deleted user. It is checked only when it differs from the current one (exact, case-sensitive). `updatedAt` and `updatedById` are stamped on every successful call, even if nothing changed.

**Access:** Admin only.

**Path params:**

| Name | Type | Required | Notes |
|---|---|---|---|
| `userId` | string (uuid) | yes | No `:guid` constraint. A non-GUID gets 400 ProblemDetails |

**Request body:**

| Field | Type | Required | Notes |
|---|---|---|---|
| `username` | string \| null | no | Min 3 chars when non-empty. See quirks: `""` is accepted and **sets an empty username** |
| `password` | string \| null | no | Min 6 chars when non-empty. `""` is accepted and **sets the password to empty**, which then can't sign in, because login requires ≥ 6 chars |
| `role` | string \| null | no | Exactly `"User"` or `"Admin"`, case-sensitive. `""` is refused |

```json
{ "role": "Admin" }
```

**Validation** (`UpdateUserRequestValidator`, bare array):

| Field | Rule | Message |
|---|---|---|
| `username` | length ≥ 3, only when not null/empty | `Username must be at least 3 characters long.` |
| `password` | length ≥ 6, only when not null/empty | `Password must be at least 6 characters long.` |
| `role` | exactly `User` or `Admin`, only when not null | `Role must be User or Admin.` |

**Responses:**

| Status | When | Body |
|---|---|---|
| 200 | Updated | `UserResponse` (the updated user) |
| 400 | Validator failed | Bare array |
| 400 | `userId` not a GUID, malformed JSON | ProblemDetails |
| 401 | No/invalid token | Empty |
| 403 | Not an Admin | Empty |
| 404 | No row with that id | `{ "message": "User with ID {userId} not found" }` (no trailing period) |
| 409 | New username held by another non-deleted user | `{ "message": "User with username {username} already exists" }` |
| 415 | Not JSON / no body | ProblemDetails |

Example: `UserResponse` with `updatedAt` / `updatedById` filled.

### DELETE /api/Users/{userId}

Soft-deletes a user: sets `deletedAt` / `deletedById`. The user disappears from the list, can't log in or refresh, and the name becomes free for a new account. Rows that reference the user are kept. An admin can't delete the account they are signed in with. Deleting an already-deleted user gets 404. Access tokens already issued to the deleted user stay valid until they expire.

**Access:** Admin only.

**Path params:**

| Name | Type | Required | Notes |
|---|---|---|---|
| `userId` | string (uuid) | yes | No `:guid` constraint. A non-GUID gets 400 ProblemDetails |

**Responses:**

| Status | When | Body |
|---|---|---|
| 204 | Deleted | Empty |
| 400 | `userId` is the caller's own id | `{ "message": "You cannot delete the account you are signed in with." }` |
| 400 | `userId` not a GUID | ProblemDetails |
| 401 | No/invalid token | Empty |
| 403 | Not an Admin | Empty |
| 404 | No such user, or already deleted | ProblemDetails `{ type, title: "Not Found", status: 404, traceId }`, no `message` (shape 4) |

## Known quirks

- **GET by id and PATCH reach soft-deleted users.** `UsersRepository.FindById` uses `FindAsync` without the `DeletedAt == null` filter. `GET /api/Users/{id}` returns a deleted user with 200, and the response has no field that says so. PATCH edits one successfully, and its username clash check ignores deleted users. The list endpoint and DELETE do skip them.
- **PATCH with empty strings writes empty values.** The validator skips empty strings, but the service treats anything non-`null` as a change. `{"username": ""}` sets an empty username. `{"password": ""}` sets the password to the BCrypt hash of `""`, and nobody can sign in with it because login demands ≥ 6 chars. (`role` is the exception: `""` gets 400.) The frontend should send `null` or omit fields it isn't changing, and never send `""`.
- **Stored roles are not guaranteed.** Create and update accept only `User` and `Admin`, but there is no database constraint and older rows have not been checked. An account with another value (say `admin`) can sign in but fails every role check, because matching is exact and case-sensitive.
- **Username uniqueness is case-sensitive and not enforced by the database.** `Ali` and `ali` are different accounts, and concurrent creates can duplicate a name.
- **Usernames without `@` can't refresh tokens** (see [auth.md](auth.md#known-quirks)). Nothing on create warns about this.
- `username` / `role` list filters don't escape `%` and `_`.
- A `User` asking for another user's id gets 403 before existence is considered. An Admin gets 404 for an unknown id.

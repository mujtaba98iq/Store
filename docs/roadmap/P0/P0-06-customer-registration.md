# P0-06: Let customers register, and bootstrap the first admin

> **Parent:** STORE-P0-006 · **Children:** 5 · **Status:** BLOCKED · **Launch gate:** Yes
> Basis: `main` at `91741dc` (= `origin/main`), inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-006-01 | Decide the customer identity model | Documentation | BLOCKED: D3 verification, Q3, Q4 | — | Yes | ⚠ D3, D4 |
| STORE-P0-006-02 | Extend the user model for customers | Database | BLOCKED: after 006-01; Q2 migration | 006-01 | Yes | 🔒 migration |
| STORE-P0-006-03 | Add a public registration endpoint | Backend | BLOCKED: after 006-02, 007-05, 007-07 | 006-02, 007-05, 007-07 | Yes | — |
| STORE-P0-006-04 | Add the registration page | Frontend | BLOCKED: after 006-03 | 006-03 | Yes | — |
| STORE-P0-006-05 | Bootstrap the first administrator safely | Security | BLOCKED: D12 mechanism | ⚠ D12 (soft: 007-06) | Yes | ⚠ D12 |

---

## STORE-P0-006: Let customers register, and bootstrap the first admin

| Field | Value |
|---|---|
| Task ID | STORE-P0-006 |
| Title | Let customers register, and bootstrap the first admin |
| Priority | P0 · launch gate |
| Type | Backend, Frontend |
| Status | BLOCKED |
| Approval | ⚠ D3 identity model, ⚠ D4 guest checkout, ⚠ D12 first-admin method; 🔒 the 006-02 migration |

### Problem description

The store has a cart, checkout and order history, but a customer cannot create an account:

- **No customer accounts.** Only an Admin can create users, so every shopper would need staff to make an account for them by hand.
- **No first admin.** A new database contains no administrator at all, and no API call can create the first one.
- **Nothing to contact a customer by.** The user record holds no name, phone number or email, so the store has no way to reach a customer outside an order's shipping address.

### Current implementation

- ✅ **No registration endpoint.**
  - [AuthController.cs](../../../StoreBackend/RestApi/Auth/Controllers/AuthController.cs) has only `login`, `refresh` and `logout`.
  - The only way to create a user is `POST /api/users`, which is Admin-only ([UsersController.cs:32-37](../../../StoreBackend/RestApi/Users/Controllers/UsersController.cs#L32-L37)).
- ✅ **No contact fields.** `User` has `Id`, `Username`, `Password`, `Role`, the refresh-token fields and audit fields. There is no name, phone or email ([User.cs:5-21](../../../StoreBackend/Domain/Users/Data/User.cs#L5-L21)).
- ✅ **How `UserService.Create` works** ([UserService.cs:8-32](../../../StoreBackend/Domain/Users/Services/UserService.cs#L8-L32)):
  - It checks username uniqueness in the application only.
  - It hashes the password with BCrypt.
  - It stores `Role` as given.
  - It sets `RefreshTokenHash = string.Empty`.
  - It falls back to `CreatedById ?? "1"`. `"1"` is not a valid user id; ids are GUIDs.
- ✅ **Validation is weak.** Username needs 3 characters, password 6, and role must not be empty ([CreateUserRequestValidator.cs:10-29](../../../StoreBackend/RestApi/Users/Validators/CreateUserRequestValidator.cs#L10-L29)).
- ✅ **No first admin.** No `HasData`, no migration and no seeder creates a user. A search for `"Admin"` and `HasData(` under `StoreBackend/Data` finds nothing; `CatalogSeeder` seeds only catalogue data.
- ✅ **Frontend.**
  - There is a sign-in page only: route `login` ([app.routes.ts:12-16](../../../Store-frontend/src/app/app.routes.ts#L12-L16)), page [modules/auth/pages/login/](../../../Store-frontend/src/app/modules/auth/pages/login/login.ts).
  - There is no `register` route.
  - The header shows a "Sign in" link ([header.html:71](../../../Store-frontend/src/app/core/layout/header/header.html#L71)).

### Required changes

1. The owner decides how customers identify themselves (006-01).
2. Add the fields that decision needs, with database-enforced uniqueness (006-02).
3. Add an anonymous, rate-limited registration endpoint that can only ever create the `User` role (006-03).
4. Add a registration page (006-04).
5. Provide a safe, one-time way to create the first administrator (006-05).

### Detailed implementation steps

The child tasks give the detailed steps. In order:

1. Record D3 and D4 in 006-01.
2. Write the migration (006-02).
3. Build the endpoint (006-03) once 007-05 and 007-07 are merged.
4. Build the page (006-04).
5. Build 006-05 alongside, independent of steps 2–4.

### Affected files or modules

- **Backend:**
  - `StoreBackend/Domain/Users/*`
  - `StoreBackend/RestApi/Auth/*`
  - `StoreBackend/RestApi/Users/{Validators,Formatters,DTOs}/*`
  - `StoreBackend/Data/ApplicationDbContext.cs` and a new migration
  - `StoreBackend/RestApi/Program.cs` (limiter policy and the bootstrap hook)
- **Frontend:**
  - `Store-frontend/src/app/app.routes.ts`
  - `Store-frontend/src/app/modules/auth/pages/*`
  - `Store-frontend/src/app/core/services/{api/auth.ts,common/session.ts}`
- **Docs:** [docs/api/auth.md](../../../docs/api/auth.md) and [docs/api/users.md](../../../docs/api/users.md).

### API changes

- New `POST /api/auth/register` (anonymous). The fields depend on D3.
- `GET /api/users` and `GET /api/users/{id}` responses gain the new profile fields.

### Database changes

New nullable profile columns on `Users`, with unique indexes. The exact columns depend on D3 (see 006-02).

### Dependencies

- **Hard:** 007-05, because the rate limiter must work behind nginx before an anonymous endpoint goes public. 007-07, because usernames must be unique in the database.
- **Soft:** 007-06 (role constants).
- **Decisions:** ⚠ D3, D4 and D12.

### Acceptance criteria

- [ ] A visitor can create an account from the storefront, is signed in, and can check out.
- [ ] No input to the registration endpoint can create an `Admin`.
- [ ] Two simultaneous registrations with the same identifier produce one account.
- [ ] A new production database can get its first admin through the documented method. That method cannot be used a second time to create more admins silently.

### Test scenarios

- **Success:** register, then add to cart, check out and view the order.
- **Failure:** duplicate identifier gives 409; weak password gives 400; too many attempts give 429.
- **Edge:** identifiers with Arabic letters or leading and trailing spaces; registering again after the account was soft-deleted.
- **Security:** a `role` field in the body is ignored; mass assignment is blocked; enumeration is bounded by the rate limit; the bootstrap is refused when an admin already exists.

### Definition of Done

- [ ] All five children are done.
- [ ] The docs are updated.
- [ ] The registration flow is covered end to end on the 011-02 harness.
- [ ] CI is green.
- [ ] The owner has confirmed the decisions in writing in 006-01 and 006-05.

### Risks and notes

- ⚠ **D4 (guest checkout).** Recommended: not in P0. Guest orders need a different ownership model, because `Order.UserId` is a required GUID today, and they need order lookup without an account.
- **Password recovery is not in P0.** With username-only accounts, a forgotten password means staff must reset it through `PATCH /api/users/{id}`. A phone or email identifier makes self-service recovery possible later.

---

## STORE-P0-006-01: Decide the customer identity model

| Field | Value |
|---|---|
| Task ID | STORE-P0-006-01 |
| Title | Decide the customer identity model |
| Priority | P0 · launch gate |
| Type | Documentation |
| Status | BLOCKED: D3 verification, Q3, Q4 |
| Gate | Yes |
| Approval | ⚠ D3 (identifier, verification, required fields) and ⚠ D4 (guest checkout) |

### Problem description

The registration form, the database fields, the uniqueness rules, password recovery and the anti-enumeration design all depend on what a customer signs in with. The code cannot decide that; it is a business choice.

### Current implementation

- ✅ **Sign-in key.** Accounts sign in with `Username` ([LoginRequest.cs](../../../StoreBackend/RestApi/Auth/DTOs/Requests/LoginRequest.cs); [AuthService.cs:33](../../../StoreBackend/Domain/Auth/AuthService.cs#L33)).
- ✅ **Phone at checkout.**
  - The checkout address already requires a phone number of 7–20 characters, with no format check ([docs/api/orders.md:255](../../../docs/api/orders.md)).
  - The address form defaults the country to Iraq ([address-form.ts:19](../../../Store-frontend/src/app/modules/checkout/components/address-form/address-form.ts#L19)).
  - The storefront sends only cash on delivery at checkout.
- ✅ **No verification provider.** No SMS or email provider is integrated anywhere in the backend.

### Required changes

The owner answers these questions, recorded in this file or in the PR that starts 006-02.

1. **Identifier (D3).**
   - **(a) Username and password.** No model change beyond what exists, but no recovery path and no contact channel.
   - **(b) Mobile phone number and password.** This matches cash-on-delivery commerce in Iraq and the phone the checkout already asks for. Recovery by SMS becomes possible later.
   - **(c) Email and password.** Needs an email provider for verification and recovery.
   - **Recommendation:** (b). Normalize the number to one format (for example `+9647XXXXXXXXX`) before storing it.
2. **Verification at launch (D3).**
   - **(i)** None: the account is active immediately.
   - **(ii)** Verify by one-time code before the first order. This needs an SMS or email provider, a contract and a cost.
   - **Recommendation:** (i) for P0. Add a nullable `PhoneVerifiedAt` so that (ii) can be added in P1 without another migration.
3. **Required profile fields (D3).**
   - **Recommendation:** full name (required); phone (required if (b)); email (optional).
4. **Guest checkout (D4).**
   - **Recommendation:** not in P0 (see the parent's risks).
5. **Where the phone is stored, if (b).**
   - **(b1)** Store the normalized phone in `Username`. Sign-in code is unchanged, and admin accounts keep plain usernames.
   - **(b2)** Separate `PhoneNumber` column, and sign-in accepts either a username or a phone.
   - **Recommendation:** (b1) for P0, plus a `PhoneNumber` column copy for display and search.

### Detailed implementation steps

1. Present these options to the owner.
2. Record the answers and the date under "Decision record" below.
3. Update 006-02, 006-03 and 006-04 with the concrete field list. The person doing this step may change those task files.

**Decision record:** *(empty until the owner answers)*

### Affected files or modules

This file, and the task text of 006-02, 006-03 and 006-04.

### API changes

None by itself. It determines the 006-03 contract.

### Database changes

None by itself. It determines the 006-02 schema.

### Dependencies

- **Hard:** none.
- **Soft:** none.
- **Decisions:** this task *is* D3 and D4.

### Acceptance criteria

- [ ] Every question 1–5 has a recorded answer, with the name of the person who decided and the date.
- [ ] 006-02 to 006-04 are updated to match.

### Test scenarios

- **Success:** none. This is a decision task; the tests live in 006-02 to 006-04.
- **Failure:** none, for the same reason.
- **Edge:** list the identifier formats the decision must cover: Iraqi numbers written as `07…`, `+9647…`, `009647…` and with spaces. 006-03 tests each of them.
- **Security:** the decision must state how enumeration is handled (see 006-03).

### Definition of Done

- [ ] The decision record is filled in and reviewed by the owner.

### Risks and notes

- Changing the identifier after launch means migrating every customer account. Decide once.

---

## STORE-P0-006-02: Extend the user model for customers

| Field | Value |
|---|---|
| Task ID | STORE-P0-006-02 |
| Title | Extend the user model for customers |
| Priority | P0 · launch gate |
| Type | Database |
| Status | BLOCKED: after 006-01; Q2 migration |
| Gate | Yes |
| Approval | 🔒 migration on shared data |

### Problem description

A customer account needs fields the `User` entity does not have, and those fields need uniqueness that the database enforces, not just the application.

### Current implementation

- ✅ **Entity.** `User` fields are listed in [User.cs:5-21](../../../StoreBackend/Domain/Users/Data/User.cs#L5-L21).
- ✅ **Mapping.** Only `Username`, `Password` and `Role` are marked required, and there are no indexes ([ApplicationDbContext.cs:415-429](../../../StoreBackend/Data/ApplicationDbContext.cs#L415-L429)).
- ✅ **Response.** `UserResponseFormatter` builds the user response ([RestApi/Users/Formatters/UserResponseFormatter.cs](../../../StoreBackend/RestApi/Users/Formatters/UserResponseFormatter.cs)).
- ✅ **Latest migration.** `20260912122443_FilterInventoryVariantIndexOnDeletedAt` (`StoreBackend/Data/Migrations/`).

### Required changes

The recommended set below assumes D3 = (b1). Adjust it to the recorded decision.

- `FullName` (text, nullable in the database, required by the registration validator).
- `PhoneNumber` (text, nullable, normalized).
- `Email` (text, nullable).
- `PhoneVerifiedAt` (timestamp, nullable; P1 uses it).
- Unique filtered indexes on `PhoneNumber` and `Email`: `WHERE ... IS NOT NULL AND "DeletedAt" IS NULL`.
- The username index itself comes from 007-07.
- Expose the new fields in the user response.

### Detailed implementation steps

1. Add the properties to `User`.
2. Map them in `ApplicationDbContext`, with indexes, filters and max lengths. Proposal: name 100, phone 20, email 254.
3. Generate the migration. All columns are nullable, so existing admin rows need no backfill.
4. Add the fields to `UserResponse` and `UserResponseFormatter`. Admins see them in `GET /api/users`.
5. Do not add the fields to `CreateUserRequest` or `UpdateUserRequest` (admin) unless the owner asks for it. Keep the admin API stable.
6. Try `Up` and `Down` on a copy of a real database before 🔒 applying it anywhere shared.

### Affected files or modules

- [StoreBackend/Domain/Users/Data/User.cs](../../../StoreBackend/Domain/Users/Data/User.cs).
- [StoreBackend/Data/ApplicationDbContext.cs](../../../StoreBackend/Data/ApplicationDbContext.cs).
- New migration in `StoreBackend/Data/Migrations/`.
- [StoreBackend/RestApi/Users/Formatters/UserResponseFormatter.cs](../../../StoreBackend/RestApi/Users/Formatters/UserResponseFormatter.cs) and the response DTO in `StoreBackend/RestApi/Users/DTOs/Responses/`.

### API changes

Additive only: user responses gain `fullName`, `phoneNumber`, `email` and `phoneVerifiedAt`, which are null for existing accounts.

### Database changes

- Four nullable columns on `Users`.
- Two unique filtered indexes.
- `Down` drops them.

### Dependencies

- **Hard:** 006-01, because the field list depends on the decision.
- **Soft:** 007-07 (the username index). Ship it first or in the same release.
- **Decisions:** D3, through 006-01.

### Acceptance criteria

- [ ] The migration applies to a copy of the database with existing users and leaves them untouched.
- [ ] Inserting two non-deleted users with the same phone fails at the database.
- [ ] `GET /api/users` returns the new fields.

### Test scenarios

- **Success:** create a user with a phone and an email; read it back.
- **Failure:** a second user with the same phone fails with a unique violation, mapped to 409 by 006-03.
- **Edge:**
  - Two users with a null phone are allowed.
  - A soft-deleted user's phone can be reused.
  - The `Down` migration on a database that has data.
- **Security:** none new at the data level. The response must not include `Password` or `RefreshTokenHash`; assert this in the formatter test.

### Definition of Done

- [ ] Reviewed. The migration was tried both ways.
- [ ] The formatter test was updated.
- [ ] [docs/api/users.md](../../../docs/api/users.md) is updated.
- [ ] CI is green.

### Risks and notes

- Phone normalization must be the same in registration, sign-in and any admin search. Put it in one Domain helper (006-03).

---

## STORE-P0-006-03: Add a public registration endpoint

| Field | Value |
|---|---|
| Task ID | STORE-P0-006-03 |
| Title | Add a public registration endpoint |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | BLOCKED: after 006-02, 007-05, 007-07 |
| Gate | Yes |
| Approval | — |

### Problem description

Customers need an anonymous way to create an account that can never produce an administrator. It must hold up against scripted sign-up floods and races on the same identifier.

### Current implementation

- ✅ **Nothing to reuse safely.** No anonymous endpoint creates a user. `UserService.Create` takes the role from its caller ([UserService.cs:22](../../../StoreBackend/Domain/Users/Services/UserService.cs#L22)) and falls back to `CreatedById = "1"` ([UserService.cs:30](../../../StoreBackend/Domain/Users/Services/UserService.cs#L30)).
- ✅ **Error mapping.** `ResourceAlreadyExistsException` maps to 409 ([DomainExceptionStatusMap.cs:24](../../../StoreBackend/RestApi/ErrorHandling/DomainExceptionStatusMap.cs#L24)).
- ✅ **Validation pattern.** Validators plug in through `[UseBodyValidator]` (see [AuthController.cs:20](../../../StoreBackend/RestApi/Auth/Controllers/AuthController.cs#L20)).
- ✅ **Limiter.** The rate-limit policies are `AuthLimiter`, `RefreshLimiter` and `LogoutLimiter` ([RateLimitingSetup.cs:63-67](../../../StoreBackend/RestApi/Setup/RateLimitingSetup.cs#L63-L67)). Registration needs its own policy. Behind nginx they key on the client only once the deployment names the trusted proxy (007-05).

### Required changes

- `POST /api/auth/register`, anonymous.
- A request DTO with only the fields from 006-01. **No `role` property.** Mass assignment is then impossible by construction.
- A domain method `UserService.Register(RegisterParams)` that:
  - sets `Role = Roles.User` (007-06) or `"User"`;
  - sets `CreatedById` to the new user's own id;
  - normalizes the identifier;
  - hashes the password.
- Password policy. Recommendation, to confirm in review:
  - At least 8 characters.
  - Refuse more than 72 UTF-8 bytes, because BCrypt ignores bytes beyond 72.
  - No composition rules.
- Response: recommended to return the same body as login (`{ accessToken, refreshToken }`) with 201, so that the visitor is signed in at once. Alternative: 201 with no tokens, and the client calls login.
- A dedicated `RegisterLimiter`, keyed by real client IP after 007-05. Proposal: 5 per 10 minutes.
- Race safety from the unique indexes (007-07, 006-02), mapped to 409.

### Detailed implementation steps

1. Add `RegisterRequest` and `RegisterRequestValidator` in `StoreBackend/RestApi/Auth/`:
   - Trim and normalize the identifier.
   - Full name: 2–100 characters.
   - Password policy as above.
2. Add `RegisterParams` and `IUserService.Register` in `Domain/Users`. Reuse the hashing and uniqueness check from `Create`. Do not call `Create` with a role argument.
3. Fix `Create` and `Update` so that they no longer fall back to `"1"`: make `CreatedById` and `UpdatedById` required parameters. Every existing caller passes `this.GetUserId()` already ([UsersController.cs:44](../../../StoreBackend/RestApi/Users/Controllers/UsersController.cs#L44)).
4. After the user is created, issue tokens through the same path as login. Put a shared private method on `AuthService`, or a `SignInAsync(User)` on the token service from 007-08.
5. Add `AuthController.Register` with `[AllowAnonymous]`, `[UseBodyValidator]` and `[EnableRateLimiting("RegisterLimiter")]`, returning `201` with the tokens.
6. Catch the unique violation from the 007-07 mapping and return 409 with a neutral message, for example "An account with these details already exists."
7. Document the endpoint in [docs/api/auth.md](../../../docs/api/auth.md).

### Affected files or modules

- [StoreBackend/RestApi/Auth/Controllers/AuthController.cs](../../../StoreBackend/RestApi/Auth/Controllers/AuthController.cs).
- New (proposed): `StoreBackend/RestApi/Auth/DTOs/Requests/RegisterRequest.cs`, `StoreBackend/RestApi/Auth/Validators/RegisterRequestValidator.cs` and `StoreBackend/Domain/Users/DTOs/RegisterParams.cs`.
- [StoreBackend/Domain/Users/Services/IUserService.cs](../../../StoreBackend/Domain/Users/Services/IUserService.cs) and [UserService.cs](../../../StoreBackend/Domain/Users/Services/UserService.cs).
- [StoreBackend/Domain/Auth/AuthService.cs](../../../StoreBackend/Domain/Auth/AuthService.cs) (shared token issuing).
- [StoreBackend/RestApi/Program.cs](../../../StoreBackend/RestApi/Program.cs) (`RegisterLimiter`).

### API changes

New endpoint, `POST /api/auth/register`:

- **Request** (example, assuming D3 = b1):
  ```json
  { "phoneNumber": "07701234567", "fullName": "…", "email": null, "password": "…" }
  ```
- **201:** `{ accessToken, refreshToken }`.
- **400:** validation failure.
- **409:** the identifier is already in use.
- **429:** rate limited.

### Database changes

None beyond 006-02 and 007-07.

### Dependencies

- **Hard:**
  - 006-02, for the fields.
  - 007-05: an anonymous endpoint behind nginx must not share one bucket or be spoofable.
  - 007-07: without the unique index, two parallel sign-ups create duplicates.
- **Soft:** 007-06 (role constant); 007-08 (shared token issuing).
- **Decisions:** D3, through 006-01. The password policy and the auto-sign-in choice are review-level choices; mention them to the owner.

### Acceptance criteria

- [ ] A valid registration returns 201 with working tokens, and the stored role is `User`.
- [ ] A body containing `"role": "Admin"` still creates a `User`. The property is not bound.
- [ ] 20 parallel registrations with the same identifier produce exactly one 201. The rest get 409; none get 500.
- [ ] The sixth registration within the window from one client gets 429.
- [ ] `CreatedById` of the new row equals its own `Id`.

### Test scenarios

- **Success:**
  - Register, then call `GET /api/users/{id}` with the issued token: 200 with own data.
  - Register, then check out.
- **Failure:**
  - Short password: 400.
  - Password over 72 bytes: 400.
  - Missing name: 400.
  - Duplicate identifier: 409.
- **Edge:**
  - `07701234567`, `+9647701234567` and `009647701234567` normalize to one identifier, so the second registration gets 409.
  - Leading and trailing spaces are trimmed.
  - Registration after a soft delete of the same identifier succeeds.
- **Security:**
  - Mass assignment (`role`, `id`, `createdById` in the body) is ignored.
  - Rate limit enforced per real client IP.
  - **Enumeration trade-off.** A 409 reveals that the identifier exists. That is unavoidable while verification is off (006-01 question 2 (i)). It is bounded by the rate limit. With verification on, a generic "we sent you a code" response can replace the 409.
  - The response never echoes the password.

### Definition of Done

- [ ] Reviewed. Integration tests on the 011-02 harness cover every scenario above.
- [ ] [docs/api/auth.md](../../../docs/api/auth.md) is updated.
- [ ] CI is green.

### Risks and notes

- **Bulk fake accounts.** Without verification, fake accounts can be created in bulk. The rate limit slows this down. A CAPTCHA or verification is the real fix, in P1.

---

## STORE-P0-006-04: Add the registration page

| Field | Value |
|---|---|
| Task ID | STORE-P0-006-04 |
| Title | Add the registration page |
| Priority | P0 · launch gate |
| Type | Frontend |
| Status | BLOCKED: after 006-03 |
| Gate | Yes |
| Approval | — |

### Problem description

Customers need a page to create an account, reachable from the sign-in page and the header, that leaves them signed in and back where they were.

### Current implementation

- ✅ **Sign-in page.** `Login` is lazy-loaded at `login` ([app.routes.ts:12-16](../../../Store-frontend/src/app/app.routes.ts#L12-L16)). It uses `NonNullableFormBuilder` and `ReactiveFormsModule` with the `BusyButton` directive, and returns to `returnUrl` after sign-in ([login.ts:2-44](../../../Store-frontend/src/app/modules/auth/pages/login/login.ts)).
- ✅ **Session store.** `SessionService.signIn` stores the session and shows a toast ([session.ts:51-60](../../../Store-frontend/src/app/core/services/common/session.ts#L51-L60)).
- ✅ **Field errors.** API validation errors can be mapped to fields: the checkout page shows "PhoneNumber is not a real number." beside the field ([checkout.spec.ts:201-219](../../../Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts#L201-L219)). The helper is [core/utils/api-error.ts](../../../Store-frontend/src/app/core/utils/api-error.ts).
- ✅ **Conventions.** Frontend rules: standalone, signals, OnPush, reactive forms, `inject()`, lazy routes, AXE and WCAG AA ([Store-frontend/.claude/CLAUDE.md](../../../Store-frontend/.claude/CLAUDE.md)).

### Required changes

- New route `register`, lazy-loaded, with the title "STOR — Create Account". Open to anonymous visitors; redirect signed-in users to `/products`.
- New page `modules/auth/pages/register/` with fields per 006-01. Client-side validation mirrors the backend rules; server errors appear beside the fields.
- `ApiAuthService.register(body)` and `SessionService.register(body)`, which store the returned session the same way `signIn` does.
- Links: "Create an account" on the sign-in page; "Already have an account? Sign in" on the registration page. Both carry `returnUrl` through.

### Detailed implementation steps

1. Add `register(...)` to [core/services/api/auth.ts](../../../Store-frontend/src/app/core/services/api/auth.ts) with the `silent()` context. Errors show under the form, not as toasts.
2. Add `register(...)` to [core/services/common/session.ts](../../../Store-frontend/src/app/core/services/common/session.ts), mirroring `signIn`.
3. Create the `Register` component (TS, HTML and SCSS, OnPush), using `NonNullableFormBuilder` and validators. Add a show-password toggle with an accessible label.
4. Map 400 field errors using `api-error.ts`. A 409 shows a form-level message with a link to sign in. A 429 shows "Too many attempts, try again later."
5. Add the route in [app.routes.ts](../../../Store-frontend/src/app/app.routes.ts), and the links in [login.html](../../../Store-frontend/src/app/modules/auth/pages/login/login.html).
6. Write `register.spec.ts` using `HttpTestingController`, in the style of `checkout.spec.ts`. Assert the exact request body and the navigation.

### Affected files or modules

- [Store-frontend/src/app/app.routes.ts](../../../Store-frontend/src/app/app.routes.ts).
- [Store-frontend/src/app/core/services/api/auth.ts](../../../Store-frontend/src/app/core/services/api/auth.ts) and [core/services/common/session.ts](../../../Store-frontend/src/app/core/services/common/session.ts).
- [Store-frontend/src/app/modules/auth/pages/login/login.html](../../../Store-frontend/src/app/modules/auth/pages/login/login.html).
- New (proposed): `Store-frontend/src/app/modules/auth/pages/register/register.{ts,html,scss,spec.ts}`.

### API changes

None. It consumes 006-03.

### Database changes

None.

### Dependencies

- **Hard:** 006-03, for the endpoint.
- **Soft:** 007-02 and 007-09 touch `session.ts`; rebase on them.
- **Decisions:** D3, through 006-01.

### Acceptance criteria

- [ ] A visitor reaches the page from the sign-in page, registers, lands on `returnUrl` (or `/products`) signed in, and the header shows the signed-in state.
- [ ] Each server validation error appears beside its field. A 409 offers a link to sign in.
- [ ] The page passes an AXE check: labels, error association through `aria-describedby`, focus moves to the first invalid field on submit.

### Test scenarios

- **Success:** fill in a valid form; assert the exact POST body; flush 201; assert the session is stored and the navigation happened.
- **Failure:** flush 400 with field errors and assert them beside the fields; flush 409 and assert the sign-in link; flush 429 and assert the message.
- **Edge:**
  - Submitting while busy does not send twice (`BusyButton`).
  - A signed-in user opening `/register` is redirected.
  - `returnUrl` is carried through.
- **Security:**
  - The password is never put in the URL or logged.
  - The request body never contains `role`; assert the absence in the spec.

### Definition of Done

- [ ] Reviewed. The spec is green, and an AXE check was run with the result in the PR.
- [ ] Manual run against the real backend.
- [ ] CI is green.

### Risks and notes

- If D3 picks a phone identifier, use `inputmode="tel"` and `autocomplete="tel"`, and show the accepted formats.

---

## STORE-P0-006-05: Bootstrap the first administrator safely

| Field | Value |
|---|---|
| Task ID | STORE-P0-006-05 |
| Title | Bootstrap the first administrator safely |
| Priority | P0 · launch gate |
| Type | Security |
| Status | BLOCKED: D12 mechanism |
| Gate | Yes |
| Approval | ⚠ D12: which bootstrap method |

### Problem description

On a new database there is no user at all. Every admin screen and `POST /api/users` require an Admin token, and registration (006-03) must never create one. Without a defined method, someone will insert an admin by hand with an unknown password hash, or add a seeder with a password committed in the repository. Both are worse than a designed method.

### Current implementation

- ✅ **No user seed.** No seed, migration or `HasData` creates a user. A search for `"Admin"` and `HasData(` in `StoreBackend/Data` finds nothing; `CatalogSeeder` seeds catalogue data only.
- ✅ **Start-up hooks.** Start-up runs `EnableAutoMigration()` and `SeedCatalog()` unconditionally ([Program.cs:44-45](../../../StoreBackend/RestApi/Program.cs#L44-L45)). 010-02 changes that.
- ✅ **Admin-only creation.** `POST /api/users` is Admin-only ([UsersController.cs:32-37](../../../StoreBackend/RestApi/Users/Controllers/UsersController.cs#L32-L37)).
- 🔶 **How existing environments got their admin is unknown.** Probably a manual insert. There was no database access to check.

### Required changes

The owner picks one method (D12):

- **(a) One-off command in the API host.** For example `dotnet RestApi.dll bootstrap-admin --username <name>`, which reads the password from stdin or an environment variable, never from an argument. It creates an Admin only if there are zero non-deleted Admins, then exits.
  - **Recommended.** It is explicit, it is auditable in the deployment log, and it leaves no standing secret.
- **(b) Start-up bootstrap from environment variables** (`BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_PASSWORD`). It runs only when zero Admins exist and the variables are set; it refuses weak passwords and logs a warning to remove the variables.
  - Simpler to operate, but the password sits in the environment until someone removes it.
- **(c) Documented manual SQL insert**, with a BCrypt hash generated locally.
  - No code, but error-prone, and it bypasses validation.

Whichever is picked:

- It can only ever create an Admin when none exists.
- It never prints the password.
- It uses the same hashing and validation as normal user creation.

### Detailed implementation steps

The steps assume (a).

1. In `Program.cs`, before `app.Run()`: if `args` contains `bootstrap-admin`, resolve `IUserService` in a scope and run the bootstrap, then return with exit code 0 or 1. The web server does not start.
2. Add `IUserService.BootstrapAdmin(username, password)`:
   - Count non-deleted users with `Role == Roles.Admin`. If the count is above zero, throw ("An administrator already exists").
   - Otherwise validate with the same rules as `CreateUserRequestValidator`, plus the 006-03 password policy.
   - Create the user with `Role = Admin` and `CreatedById = <own id>`.
3. The password comes from the `BOOTSTRAP_ADMIN_PASSWORD` environment variable or stdin. Refuse it as a command-line argument, because arguments appear in process listings and shell history.
4. Make sure migrations have run first. Either run them in the same command, or document "run migrations, then bootstrap" (coordinate with 010-02).
5. Document it in the deployment README or the compose comments: `docker compose run --rm backend bootstrap-admin --username …`.

### Affected files or modules

- [StoreBackend/RestApi/Program.cs](../../../StoreBackend/RestApi/Program.cs).
- [StoreBackend/Domain/Users/Services/IUserService.cs](../../../StoreBackend/Domain/Users/Services/IUserService.cs) and [UserService.cs](../../../StoreBackend/Domain/Users/Services/UserService.cs).
- [StoreBackend/Domain/Users/Data/IUsersRepository.cs](../../../StoreBackend/Domain/Users/Data/IUsersRepository.cs) and [StoreBackend/Data/Users/UsersRepository.cs](../../../StoreBackend/Data/Users/UsersRepository.cs) (count admins).
- [Store-deployment/docker-compose.yml](../../../Store-deployment/docker-compose.yml) (documentation comment only).

### API changes

None. It is not an HTTP endpoint, on purpose.

### Database changes

None (one row inserted at run time).

### Dependencies

- **Hard:** ⚠ D12.
- **Soft:** 007-06 (role constant). 007-07 (uniqueness). 010-02, so that migrations run before the bootstrap.
- **Decisions:** D12.

### Acceptance criteria

- [ ] On an empty database, the command creates one Admin, who can sign in and reach `/api/users`.
- [ ] Running it again exits non-zero and creates nothing.
- [ ] The password never appears in logs, console output or process arguments.

### Test scenarios

- **Success:** an empty database plus the command gives one Admin. Sign in, then `GET /api/users` returns 200.
- **Failure:**
  - With an Admin already present: non-zero exit, row count unchanged.
  - Weak password: refused.
  - Password passed as an argument: refused.
- **Edge:**
  - Only a soft-deleted Admin exists: the command is allowed, and the new Admin is created.
  - The username is taken by a `User`: refused with a clear message.
- **Security:**
  - A captured log of the run contains no password (assert it in the test).
  - The method cannot be reached over HTTP.

### Definition of Done

- [ ] Reviewed by the owner. Tests on the 011-02 harness.
- [ ] The deployment documentation is updated.
- [ ] Tried once on a staging database.
- [ ] CI is green.

### Risks and notes

- Option (b) leaves a privileged password in the environment. If it is chosen, add a start-up warning while the variables are present.

# P0-10: Harden the production deployment

> **Parent:** STORE-P0-010 · **Children:** 8 · **Status:** IN PROGRESS · **Launch gate:** Yes
> Basis: `main` at `91741dc` (the formerly staged changes, committed and pushed on 2026-12-26 on top of `adbec17`; line numbers unchanged), inspected 2026-12-26. Markers: ✅ Confirmed · 🔶 Assumption · ⚠ Decision · 🔒 Approval (see [README](README.md)).

## Child tasks at a glance

| ID | Title | Type | Status | Hard dependencies | Gate | Approval |
|---|---|---|---|---|---|---|
| STORE-P0-010-01 | Production profile for the deployment | DevOps | BLOCKED: Q11 deployment; after 001-03 | 001-03 | Yes | — |
| STORE-P0-010-02 | Run migrations and seeding as explicit steps | Backend, DevOps | BLOCKED: D11 deferred | ⚠ D11 | Yes | ⚠ D11 |
| STORE-P0-010-03 | Hide the API documentation in production | Backend | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-010-04 | Enforce request limits: page size and upload size | Backend, DevOps | APPROVED code part (uncommitted); nginx part BLOCKED on Q11 | — | Yes | — |
| STORE-P0-010-05 | Harden the backend container image | DevOps | BLOCKED: Q11 deployment | — | Yes | — |
| STORE-P0-010-06 | Harden the nginx edge: TLS and security headers | DevOps | BLOCKED: D11 deferred | ⚠ D11 (soft: 007-05) | Yes | ⚠ D11 |
| STORE-P0-010-07 | Remove debug statements from the frontend | Frontend | APPROVED (uncommitted) | — | Yes | — |
| STORE-P0-010-08 | Database backups and a tested restore | DevOps | BLOCKED: D11 deferred | ⚠ D11 (soft: 010-01) | Yes | ⚠ D11 |

---

## STORE-P0-010: Harden the production deployment

| Field | Value |
|---|---|
| Task ID | STORE-P0-010 |
| Title | Harden the production deployment |
| Priority | P0 · launch gate |
| Type | DevOps |
| Status | IN PROGRESS |
| Approval | ⚠ D11 (how migrations run, where TLS ends, how backups are taken) |

### Problem description

The only deployment definition runs the API as a **Development** application. It publishes the database to the network, starts every boot by migrating the schema and inserting demo products, serves the interactive API reference to anyone, has no TLS, no backups and no health checks, and the edge rejects normal image uploads.

None of this is visible in local testing. All of it matters the first day real customers arrive.

### Current implementation

✅ Confirmed:

- **[docker-compose.yml](../../../Store-deployment/docker-compose.yml)**
  - `ASPNETCORE_ENVIRONMENT=Development` (L23).
  - Postgres published as `32300:5432` (L12), using the `postgres` superuser (L8) and a database named `store-dev` (L10).
  - Passwords are inline (L9, L24; P0-01).
  - `version: '3.8'` (L1).
  - `restart: unless-stopped` is present (L15, L29, L40).
  - No `healthcheck`. `depends_on` has no readiness condition (L27-28, L38-39). No backup service; the data lives only in the `postgres_data` volume (L13-14, L42-43).
- **Development mode turns on sensitive EF logging.** [Data/DataSetup.cs:38](../../../StoreBackend/Data/DataSetup.cs#L38) enables `EnableSensitiveDataLogging(isDevelopment)`, so in the deployment parameter values are logged.
- **[Program.cs](../../../StoreBackend/RestApi/Program.cs)**
  - `MapApiReference()` (L75) and `MapOpenApi()` (L102) ran in every environment, and the Scalar UI persisted the bearer token in the browser. **Fixed by 010-03:** both are now mapped only in Development and Staging, and the token is kept only in Development ([OpenApiSetup.cs:61-82](../../../StoreBackend/RestApi/Setup/OpenApiSetup.cs#L61-L82)).
  - `EnableAutoMigration()` and `SeedCatalog()` run unconditionally (L104-105).
  - HTTPS redirection runs only outside Development (L77-80).
  - CORS allows only two localhost origins (L54-62). The production SPA is served from the same origin through nginx, so CORS does not apply to it.
- **The seeder** ([CatalogSeeder.cs:59-120](../../../StoreBackend/Data/Seeding/CatalogSeeder.cs#L59-L120)) is idempotent per row, by fixed IDs, with no environment check. It inserts demo categories and products at USD-scale prices (for example 67m at L32) into whatever database it is pointed at.
- **The image** ([Dockerfile](../../../StoreBackend/Dockerfile)) has no `USER` and no `HEALTHCHECK`. It builds the project twice (`build` at L15, then `publish` at L19 from the same stage). `EXPOSE 8081` (L25) is unused.
- **The health endpoint** is [HealthController.cs](../../../StoreBackend/RestApi/Test/HealthController.cs). `GET /api/health` is anonymous and returns `"Healthy"` without touching the database. It lives in a `Test` folder, in namespace `RestApi.Test`.
- **[nginx.conf](../../../Store-frontend/nginx.conf)**
  - It proxies `/api/` (L10-16) with no `client_max_body_size`, so nginx's default of 1 MB applies.
  - The API accepts images up to 5 MB, with a request limit of 5.5 MB ([FormFileExtensions.cs:10-16](../../../StoreBackend/RestApi/Extensions/FormFileExtensions.cs#L10-L16); [ProductImagesController.cs:24](../../../StoreBackend/RestApi/ProductImages/Controllers/ProductImagesController.cs#L24) and [:60](../../../StoreBackend/RestApi/ProductImages/Controllers/ProductImagesController.cs#L60)).
  - No TLS. No security headers. No `server_tokens off`.
- **Page size:** `ListingOptions.PageSize` defaulted to 10 with no upper bound, and the repositories only replaced values `<= 0`. **Changed by 010-04:** the size is capped at 200 in one place ([ListingOptions.cs:6-25](../../../StoreBackend/Sheard/Type/ListingOptions.cs#L6-L25)), and all 13 repositories apply it through `Paginate` ([ListingQueryExtensions.cs:6-7](../../../StoreBackend/Sheard/Type/ListingQueryExtensions.cs#L6-L7)).
- **Frontend debug code**, now pushed in `91741dc`:
  - `debugger;` at [header.ts:92](../../../Store-frontend/src/app/core/layout/header/header.ts#L92) and [product-variants.ts:61](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts#L61) and [:91](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts#L91)
  - `console.log` at [:62](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts#L62)
- **Already fine:** unhandled errors return a generic message without exception details ([GlobalExceptionHandler.cs:31](../../../StoreBackend/RestApi/ErrorHandling/GlobalExceptionHandler.cs#L31), [:120-121](../../../StoreBackend/RestApi/ErrorHandling/GlobalExceptionHandler.cs#L120-L121)).

🔶 Not known: the hosting target (a single VPS, a PaaS, or a managed database), and whether TLS is already provided in front of the stack.

### Required changes

The eight children:

1. a Production compose profile (010-01)
2. deliberate migrations and seeding (010-02)
3. no API docs in Production (010-03)
4. request limits (010-04)
5. a hardened image with a real health check (010-05)
6. a TLS edge with security headers (010-06)
7. no debug statements (010-07)
8. tested backups (010-08)

Mapping database exceptions to HTTP codes is **003-04**, and forwarded headers and rate limiting are **007-05**. They are referenced here, not repeated.

### Detailed implementation steps

1. Ask the owner for D11 early. It decides 010-02, 010-06 and 010-08.
2. In parallel, do the items that need no decision: 010-03, 010-04, 010-05 and 010-07.
3. After 001-03, build 010-01 on top of the env-file approach.
4. Apply D11 in 010-02, 010-06 and 010-08.
5. Rehearse a full deployment on a staging host before launch: fresh database, migrations, start, smoke test, backup, then restore.

### Affected files or modules

- [Store-deployment/docker-compose.yml](../../../Store-deployment/docker-compose.yml)
- [StoreBackend/Dockerfile](../../../StoreBackend/Dockerfile) and [StoreBackend/.dockerignore](../../../StoreBackend/.dockerignore)
- [Store-frontend/nginx.conf](../../../Store-frontend/nginx.conf) and [Store-frontend/Dockerfile](../../../Store-frontend/Dockerfile)
- [StoreBackend/RestApi/Program.cs](../../../StoreBackend/RestApi/Program.cs), [RestApi/Setup/DataSetup.cs](../../../StoreBackend/RestApi/Setup/DataSetup.cs) and [RestApi/Setup/OpenApiSetup.cs](../../../StoreBackend/RestApi/Setup/OpenApiSetup.cs)
- [RestApi/Test/HealthController.cs](../../../StoreBackend/RestApi/Test/HealthController.cs)
- [Sheard/Type/ListingOptions.cs](../../../StoreBackend/Sheard/Type/ListingOptions.cs)
- [header.ts](../../../Store-frontend/src/app/core/layout/header/header.ts) and [product-variants.ts](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts)
- New (proposed): a production compose file or override, a migration step, and backup scripts.

### API changes

- In Production, `/openapi/*` and the Scalar UI are no longer served (010-03).
- `pageSize` above the cap is clamped or refused (010-04).
- A new readiness endpoint may be added (010-05).

### Database changes

No schema change.

- 🔒 A dedicated application role with limited rights (010-01).
- 🔒 Migrations applied by an explicit step instead of at start-up (010-02).

### Dependencies

- **Hard:** 001-03 for 010-01.
- **Soft:** 007-05 (forwarded headers, shared with 010-06), 003-04 (error mapping), 011-06 (CI runs the lint from 010-07 and 011-05).
- **Decisions:** D11.

### Acceptance criteria

- [ ] The production stack runs with `ASPNETCORE_ENVIRONMENT=Production`, secrets from the environment, and no database port reachable from outside the host.
- [ ] A restart does not migrate or seed. Migrations run only through the agreed step, and the demo catalogue is not seeded in Production unless the owner asks.
- [ ] `/openapi/v1.json` and the Scalar UI return 404 in Production.
- [ ] A 4.9 MB image upload through nginx succeeds. A 6 MB one is refused with 413. `pageSize=100000` cannot return more than the cap.
- [ ] Containers run as non-root, with health checks that include the database.
- [ ] The site is served over HTTPS with the agreed security headers.
- [ ] No `debugger;` or stray `console.log` ships in the bundle.
- [ ] A backup has been restored successfully into a scratch database, and the steps are documented.

### Test scenarios

- **Success:** a fresh staging deploy, following the documented runbook, reaches a healthy state and passes a smoke test (browse, sign in, add to cart, check out, admin view).
- **Failure:**
  - Database down: the readiness check fails and the backend shows as unhealthy.
  - A missing secret: the start fails loudly (001-04).
- **Edge:**
  - A restart with pending migrations does not apply them; the operator does.
  - An upload of exactly 5 MB passes.
- **Security:**
  - A port scan of the host from outside shows only 80 and 443.
  - The response headers include `X-Content-Type-Options` and the others agreed in 010-06.
  - `/scalar` returns 404.

### Definition of Done

- [ ] All children are done.
- [ ] A deployment runbook (New, proposed) covers deploy, migrate, roll back, back up and restore.
- [ ] Rehearsed once on staging.

### Risks and notes

- Turning off auto-migration without a replacement leaves a new release running on an old schema. 010-02 must land with its runbook.
- Switching to Production enables HTTPS redirection ([ApiPipelineSetup.cs:51-54](../../../StoreBackend/RestApi/Setup/ApiPipelineSetup.cs#L51-L54)). Behind a TLS-terminating proxy, it needs forwarded headers (007-05), or it can loop or warn.

---

## STORE-P0-010-01: Production profile for the deployment

| Field | Value |
|---|---|
| Task ID | STORE-P0-010-01 |
| Title | Production profile for the deployment |
| Priority | P0 · launch gate |
| Type | DevOps |
| Status | BLOCKED: Q11 deployment; after 001-03 |
| Gate | Yes |
| Approval | 🔒 creating the application database role on a shared database |

### Problem description

The deployment compose file describes a development stack: the Development environment, a published superuser database, and a database named `store-dev`. Running it in production would log sensitive data, expose the database, and give the app superuser rights.

### Current implementation

✅ [docker-compose.yml](../../../Store-deployment/docker-compose.yml):

- `ASPNETCORE_ENVIRONMENT=Development` (L23)
- ports `32300:5432` (L12), `8080:8080` (L26) and `4200:80` (L37)
- user `postgres` (L8), database `store-dev` (L10)
- inline passwords (L9, L24)
- no healthchecks
- unpinned `postgres:15` (L5)
- the frontend uses `node:22-alpine` and `nginx:alpine` ([Store-frontend/Dockerfile:1](../../../Store-frontend/Dockerfile#L1), [:11](../../../Store-frontend/Dockerfile#L11))

### Required changes

A production profile with these properties:

- `ASPNETCORE_ENVIRONMENT=Production`
- secrets from `.env` (001-03)
- no published database port
- only the edge port published
- a non-superuser application role
- healthchecks, with `depends_on: condition: service_healthy`
- pinned image versions

### Detailed implementation steps

1. Choose the layout: either keep `docker-compose.yml` for development and add New (proposed) `Store-deployment/docker-compose.prod.yml`, or use a `compose.override.yml` for development. Recommended: a separate prod file, so that development keeps its convenience ports.
2. In the prod file:
   - Remove `ports` from `db`, or bind it to `127.0.0.1:5432:5432` if the operator needs local access.
   - Remove `8080:8080` from `backend`, since nginx reaches it on the compose network.
   - Publish only the edge (80 and 443, per 010-06).
3. Set `ASPNETCORE_ENVIRONMENT=Production`. Read every secret from `.env` (001-03).
4. Name the database `store` (or the owner's choice), not `store-dev`.
5. 🔒 Create an application role: `CREATE ROLE store_app LOGIN PASSWORD ...;` then grant `CONNECT`, plus `USAGE` and DML on the schema's tables and sequences.
   - Migrations run as a separate owner role (010-02).
   - `DB_CONNECTION_STRING` uses `store_app`.
6. Healthchecks:
   - `db`: `pg_isready -U <user> -d <db>`.
   - `backend`: the readiness endpoint from 010-05.
   - `frontend`: an HTTP check on `/`.

   Then use `depends_on: { db: { condition: service_healthy } }`.
7. Pin images (for example `postgres:15.x-bookworm` and a specific `nginx:<version>-alpine`) and drop `version:`.
8. Document `docker compose -f docker-compose.prod.yml --env-file .env up -d` in the runbook.

### Affected files or modules

- [Store-deployment/docker-compose.yml](../../../Store-deployment/docker-compose.yml)
- New (proposed): `Store-deployment/docker-compose.prod.yml`, and a runbook section.
- [Store-frontend/Dockerfile](../../../Store-frontend/Dockerfile) (pinned base images).

### API changes

None.

### Database changes

🔒 A new login role `store_app` with DML rights only. No schema change.

### Dependencies

- **Hard:** 001-03 (env-file secrets).
- **Soft:** 010-05 (the readiness endpoint for the healthcheck), 010-02 (the migration role).
- **Decisions:** none. Hosting details from D11 may change the ports.

### Acceptance criteria

- [ ] `docker compose -f docker-compose.prod.yml config` shows no inline secret and no published database port.
- [ ] The backend logs show the `Production` environment. EF sensitive data logging is off.
- [ ] The app connects as `store_app`, which cannot `DROP TABLE` or `CREATE ROLE`.
- [ ] `docker compose ps` shows all services healthy.

### Test scenarios

- **Success:** the prod stack starts. Browse, sign in and check out work through nginx.
- **Failure:** with `db` stopped, the backend becomes unhealthy and recovers when `db` returns (`restart: unless-stopped`).
- **Edge:** first boot on an empty volume. The application role exists before the backend connects (init script or runbook step).
- **Security:**
  - `nmap` from another machine shows no 5432 or 32300, and no 8080.
  - Connecting as `store_app` and running `DROP TABLE` fails.

### Definition of Done

- [ ] Reviewed.
- [ ] Staging rehearsal done.
- [ ] Runbook updated.

### Risks and notes

- Switching to Production also changes HTTPS redirection and developer-only behaviour. Check the proxy setup with 007-05 and 010-06.
- An existing volume created with `POSTGRES_USER=postgres` keeps its users. The role change is a manual step.

---

## STORE-P0-010-02: Run migrations and seeding as explicit steps

| Field | Value |
|---|---|
| Task ID | STORE-P0-010-02 |
| Title | Run migrations and seeding as explicit steps |
| Priority | P0 · launch gate |
| Type | Backend, DevOps |
| Status | BLOCKED: D11 deferred |
| Gate | Yes |
| Approval | ⚠ D11: how migrations run in production |

### Problem description

Every start of the API migrates the database and runs the catalogue seeder.

- A bad migration therefore runs automatically on deploy.
- Two replicas would race each other.
- The app needs schema-owner rights.
- A production database gets the demo catalogue at USD-scale prices.

### Current implementation

✅ Confirmed:

- [Program.cs:44-45](../../../StoreBackend/RestApi/Program.cs#L44-L45) calls `EnableAutoMigration()` and `SeedCatalog()` unconditionally.
- [DataSetup.cs:22-27](../../../StoreBackend/RestApi/Setup/DataSetup.cs#L22-L27) calls `Database.Migrate()`.
- [DataSetup.cs:29-38](../../../StoreBackend/RestApi/Setup/DataSetup.cs#L29-L38) runs `CatalogSeeder.SeedAsync`, documented as "safe to run on every start".
- The seeder ([CatalogSeeder.cs:59-120](../../../StoreBackend/Data/Seeding/CatalogSeeder.cs#L59-L120)) inserts any missing seeded category or product by fixed ID. There is no global soft-delete filter, so soft-deleted seeded rows are not re-inserted.

### Required changes

1. Gate both calls behind configuration that defaults to off outside Development.
2. Apply migrations through the step chosen in D11.
3. Do not seed demo data in Production unless the owner wants it.

⚠ **D11 options for migrations:**

- **A. An EF migration bundle**, run once per deploy as a one-off container or job, with the owner role (recommended). `dotnet ef migrations bundle` gives a self-contained executable, and the app never needs DDL rights.
- **B. An idempotent SQL script** (`dotnet ef migrations script --idempotent`), applied by the operator with `psql`. Reviewable, but manual.
- **C. Keep auto-migrate, behind a flag.** Simplest, but it keeps DDL rights in the app and is unsafe with more than one replica.

### Detailed implementation steps

1. Add New (proposed) configuration keys `Database:ApplyMigrationsOnStartup` and `Database:SeedCatalogOnStartup`. Both are `true` in `appsettings.Development.json` and `false` by default.
2. Wrap [Program.cs:44-45](../../../StoreBackend/RestApi/Program.cs#L44-L45) in checks of those flags.
3. Implement the chosen option:
   - **A:** a build stage or CI job that produces `efbundle`, plus a compose service or runbook command that runs it with the owner connection string before the backend starts.
   - **B:** a CI artifact `migrations.sql` and a runbook step.
4. Seeding: ⚠ ask the owner whether production should start with the demo catalogue. Recommended: no. The USD-scale prices also conflict with D1 if IQD is chosen.
5. Document a rollback: migrate down to the previous migration, with each migration's `Down` tested on staging.

### Affected files or modules

- [StoreBackend/RestApi/Program.cs](../../../StoreBackend/RestApi/Program.cs)
- [StoreBackend/RestApi/Setup/DataSetup.cs](../../../StoreBackend/RestApi/Setup/DataSetup.cs)
- [appsettings.json](../../../StoreBackend/RestApi/appsettings.json) and [appsettings.Development.json](../../../StoreBackend/RestApi/appsettings.Development.json) (flags)
- [Data/Seeding/CatalogSeeder.cs](../../../StoreBackend/Data/Seeding/CatalogSeeder.cs) (unchanged; it is only gated)
- New (proposed): a migration bundle stage or script, and a runbook.

### API changes

None.

### Database changes

No schema change. The migration application moves out of the app process. 🔒 Each production migration run is an approved operator action.

### Dependencies

- **Hard:** D11.
- **Soft:** 010-01 (the owner role versus the app role), 011-06 (CI builds the bundle or script).
- **Decisions:** D11; seeding in Production (part of D11, with D1 for prices).

### Acceptance criteria

- [ ] With default configuration, a start logs no migration and inserts no seed rows.
- [ ] The chosen migration step applies all pending migrations on staging, and a second run is a no-op.
- [ ] Development keeps today's convenience (auto-migrate and seed) through its own settings.

### Test scenarios

- **Success:** a staging deploy runs the migration step, then the backend starts on an up-to-date schema.
- **Failure:** a deliberately broken migration fails the migration step, and the old backend keeps running.
- **Edge:**
  - The backend starts before migrations; readiness reports it, or it fails clearly on a missing column.
  - An empty database on first deploy.
- **Security:** the app's runtime role cannot run DDL (010-01). The migration role's credentials are not in the backend's environment.

### Definition of Done

- [ ] Reviewed.
- [ ] Runbook updated with migrate and rollback steps.
- [ ] Staging rehearsal done.

### Risks and notes

- Forgetting the migration step after this change gives runtime errors on new columns. Make the step part of the deploy script, not a memory exercise.

---

## STORE-P0-010-03: Hide the API documentation in production

| Field | Value |
|---|---|
| Task ID | STORE-P0-010-03 |
| Title | Hide the API documentation in production |
| Priority | P0 · launch gate |
| Type | Backend |
| Status | APPROVED (uncommitted). Developer 1; independent review PASS by Reviewer 1 (2026-12-26, 3 rounds). Production 404 is met in code; the deployment runs as Development until Q11 (I12). Awaiting the owner's commit approval |
| Gate | Yes |
| Approval | — |

### Problem description

The full OpenAPI document and the interactive Scalar UI are public in every environment. They map the whole API surface, including admin routes, for anyone. The UI also stores the bearer token in the browser between visits.

### Current implementation

✅ Confirmed:

- Before this task, `Program.cs` called `app.MapApiReference()`, which used `MapScalarApiReference` with `.EnablePersistentAuthentication()`, and `app.MapOpenApi()`, both in every environment.
- Since 010-03, both are mapped by `MapApiDocs()` ([OpenApiSetup.cs:61-82](../../../StoreBackend/RestApi/Setup/OpenApiSetup.cs#L61-L82)), which [Program.cs:40](../../../StoreBackend/RestApi/Program.cs#L40) calls.

🔶 Default routes are `/openapi/v1.json` and `/scalar`. Confirm them on a running instance.

### Required changes

Map both only in Development, or behind a configuration flag that is off by default. Drop persistent authentication outside Development.

### Detailed implementation steps

1. Wrap L75 and L102 in `if (app.Environment.IsDevelopment())`. Alternatively, use a New (proposed) flag `ApiDocs:Enabled`, false by default, if staging should keep them.
2. Keep `EnablePersistentAuthentication()` only in the Development branch.
3. Make sure nothing in the frontend fetches `/openapi/*` at run time.
4. Keep `docs/api/*.md` as the public reference if one is needed.

### Affected files or modules

- [StoreBackend/RestApi/Program.cs](../../../StoreBackend/RestApi/Program.cs)
- [StoreBackend/RestApi/Setup/OpenApiSetup.cs](../../../StoreBackend/RestApi/Setup/OpenApiSetup.cs)

### API changes

In Production, the OpenAPI document and the Scalar UI return 404.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** none.
- **Decisions:** whether staging keeps the docs. **Answered by the owner (Q16, 2026-12-26):** serve them in Development and Staging, keep them disabled in Production. Chosen by environment, so no `ApiDocs:Enabled` flag.

### Acceptance criteria

- [x] In Production, `GET /openapi/v1.json` and `GET /scalar` return 404. *(Met in code and tests. The deployment still runs as Development until Q11, so the deployed API keeps serving them until then; see I12 in the tracker.)*
- [x] In Development, both work as today.
- [x] In Staging, both are served, without persistent authentication (owner decision Q16; the edge case below).

### Test scenarios

- **Success:** Development serves both.
- **Failure:** none expected.
- **Edge:** in Staging the docs show without persistent authentication (Q16: by environment, no flag).
- **Security:** an integration test with the environment set to Production asserts 404 on both routes.

### Definition of Done

- [x] Reviewed (Reviewer 1, 3 rounds).
- [x] A test covers both environments, and also Staging and two unlisted environment names.
- [ ] Green in CI. The 011-06 workflow runs `RestApi.Test`, but has not run on GitHub yet (owner step).

### Risks and notes

- Hiding the docs is not access control. Endpoint authorization (P0-07) is still what protects the API.
- **Implemented (2026-12-26, uncommitted).** Developer 1; Reviewer 1; 3 review rounds.
  - `MapApiDocs()` in `OpenApiSetup.cs` maps the OpenAPI document and the Scalar UI only when the environment is Development or Staging. It is an allow-list, so an environment name nobody planned for gets no docs. `Program.cs` calls it in place of the separate `MapApiReference()` and `MapOpenApi()` calls.
  - Persistent authentication is turned on only in Development. Bearer is the preferred security scheme in both environments.
  - `RestApi.Test/ApiDocsTests.cs` has 7 cases. Production, Testing and Prod: `/openapi/v1.json` and `/scalar` return 404, the API's own routes are still mapped, and no route outside `api/` exists. Development and Staging: both are served and the document lists the login route. The Scalar page keeps the token in Development only and names Bearer in both.
  - Reviewer 1 checked that the tests fail when the allow-list, the persistent-authentication check, the preferred scheme or the controller mapping is broken. RestApi tests: 158 of 158 pass.
  - `docs/api/README.md` says where the docs exist, and that a staging deployment must set `ASPNETCORE_ENVIRONMENT=Staging`.
  - The deployment still runs as Development (I12), so this takes effect in the deployed API only after Q11 (010-01).

---

## STORE-P0-010-04: Enforce request limits: page size and upload size

| Field | Value |
|---|---|
| Task ID | STORE-P0-010-04 |
| Title | Enforce request limits: page size and upload size |
| Priority | P0 · launch gate |
| Type | Backend, DevOps |
| Status | APPROVED code part (uncommitted). Developer 1; independent review PASS by Reviewer 1 (2026-12-26, 2 rounds). nginx upload-size part BLOCKED on Q11. Awaiting the owner's commit approval for the code part |
| Gate | Yes |
| Approval | — |

### Problem description

Two limits disagree with reality:

1. Any client can request `pageSize=1000000` on any list endpoint and make the API load and serialise huge result sets.
2. nginx's default 1 MB body limit refuses image uploads that the API itself accepts (up to 5 MB). Admins get a 413 from nginx for normal photos.

### Current implementation

✅ Confirmed:

- **Page size:**
  - `ListingOptions.PageSize { get; init; } = 10`, with no maximum (the property is now at [ListingOptions.cs:12](../../../StoreBackend/Sheard/Type/ListingOptions.cs#L12)).
  - All 12 repositories use `pageSize <= 0 ? 10 : pageSize`, with no upper bound. *(There were 13: `WishlistItemsRepository` is the 13th. 010-04 replaced every copy with `query.Paginate(...)`, for example at [OrdersRepository.cs:24](../../../StoreBackend/Data/Orders/OrdersRepository.cs#L24) and [ProductsRepository.cs:29](../../../StoreBackend/Data/Products/ProductsRepository.cs#L29).)*
  - The frontend itself asks for up to **200** in lookups: `LOOKUP_PAGE_SIZE = 200` in [inventories/api/product-variants.ts:11](../../../Store-frontend/src/app/modules/inventories/api/product-variants.ts#L11) and [product-variants/api/products.ts:11](../../../Store-frontend/src/app/modules/product-variants/api/products.ts#L11), and 100 in [core/services/api/categories.ts:18](../../../Store-frontend/src/app/core/services/api/categories.ts#L18).
- **Upload size:**
  - [FormFileExtensions.cs:10-16](../../../StoreBackend/RestApi/Extensions/FormFileExtensions.cs#L10-L16): 5 MB per image, and `MaxImageRequestSizeInBytes` = 5 MB + 512 KB, applied with `[RequestSizeLimit]` at [ProductImagesController.cs:24](../../../StoreBackend/RestApi/ProductImages/Controllers/ProductImagesController.cs#L24) and [:60](../../../StoreBackend/RestApi/ProductImages/Controllers/ProductImagesController.cs#L60).
  - [nginx.conf:10-16](../../../Store-frontend/nginx.conf#L10-L16) sets no `client_max_body_size`.

### Required changes

1. A single maximum page size, applied centrally: clamp, or refuse with 400.
2. nginx allows bodies at least as large as the API's image request limit on `/api/`.

### Detailed implementation steps

1. Choose the cap. It must be at least 200, or the admin lookups break. Two options:
   - Cap at **200** now (recommended for P0).
   - Cap at 100 and change the two 200 lookups to paged or searchable requests.
2. Implement the cap once:
   - Either in `ListingOptions` (`init => field = Math.Clamp(value, 1, MaxPageSize)`, or a computed property the repositories use),
   - or as a shared FluentValidation rule on every listing request (`InclusiveBetween(1, MaxPageSize)`, which gives 400).

   Recommended: clamp in one place, and log when a value is clamped. Replace the 12 copies of `<= 0 ? 10 :` with the shared value.
3. In `nginx.conf`, inside `location /api/`, set `client_max_body_size 6m;`. That is just above 5.5 MB. Add a comment pointing at `FormFileExtensions.MaxImageRequestSizeInBytes` so the two stay in step.
4. Optionally, set `proxy_read_timeout` and `proxy_send_timeout` explicitly (for example 60s) and lower the global body limit elsewhere (`client_max_body_size 1m` at server level).
5. Update `docs/api/README.md` with the page-size limit.

### Affected files or modules

- [StoreBackend/Sheard/Type/ListingOptions.cs](../../../StoreBackend/Sheard/Type/ListingOptions.cs)
- The 12 repositories under [StoreBackend/Data/](../../../StoreBackend/Data/) that compute `pageSize` (for example [OrdersRepository.cs](../../../StoreBackend/Data/Orders/OrdersRepository.cs))
- [Store-frontend/nginx.conf](../../../Store-frontend/nginx.conf)
- [docs/api/README.md](../../api/README.md)

### API changes

`pageSize` greater than the cap is clamped (or refused with 400, if the validator option is chosen). Responses report the effective page size, if the pagination result includes it.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** 010-06 (the same nginx file, so coordinate the edits).
- **Decisions:** the cap value (200 recommended). It is technical, not a business decision.

### Acceptance criteria

- [x] `GET /api/products?pageSize=100000` returns at most the cap. *(Covered by the HTTP test on categories, the direct `ProductsRepository` case and `ProductService` passing the filters through unchanged.)*
- [x] The admin lookup screens that use 200 still work. *(The cap is 200; the frontend's largest request is 200.)*
- [ ] Through nginx, a 4.9 MB JPEG upload succeeds, and a 6.5 MB one gets 413. *(nginx part; needs Q11.)*

### Test scenarios

- **Success:** `pageSize=200` returns up to 200. A 5 MB image uploads through the proxy.
- **Failure:** a 6.5 MB upload gets 413 from nginx. A 5.4 MB image is refused by the API's own validation with its normal error.
- **Edge:**
  - `pageSize=0` and negative values fall back to the default.
  - `pageSize=201` is clamped to 200.
  - An upload of exactly 5 MB passes.
- **Security:** a request with `pageSize=2147483647` neither times out nor allocates a huge list. Measure the response time in the integration test.

### Definition of Done

- [x] Reviewed (code part: Reviewer 1, 2 rounds).
- [x] A unit test for the clamp, and an integration test for the list endpoints.
- [ ] A manual upload test through the compose stack. *(nginx part; needs Q11.)*
- [x] Docs updated.

### Risks and notes

- Clamping hides client bugs, while refusing breaks them loudly. Clamping is safer for launch. Revisit once clients are known.
- **From the 011-01 test audit (2026-12-26, [test-audit.md](../../testing/test-audit.md)):** the oversized-file spec never submits. Make it submit and assert that nothing is uploaded once the server-side limit exists.
- **Implemented, code part (2026-12-26, uncommitted).** Developer 1; Reviewer 1; 2 review rounds.
  - `ListingOptions` holds `DefaultPageSize = 10` and `MaxPageSize = 200`. `EffectivePageSize()` serves the default for 0 or less and never more than 200; larger values are clamped, not refused. A value that is not a valid integer still gets the usual 400.
  - `Offset()` works in `long` and is capped. This fixes I16: a huge page number used to wrap to a negative offset, which PostgreSQL refuses (a 500), or to another page. A page past the data now returns an empty list with the real `totalCount`.
  - All 13 repositories (the plan said 12) call one helper, `query.Paginate(options)`, in place of their own copies.
  - A global action filter logs one Information line when a size is clamped, with the requested and served sizes only.
  - Tests: `Sheard.Test` 1 → 17 and `RestApi.Test` 158 → 182. They cover every size and page case, page 2 and pages past the end over HTTP, the log line, and each of the 13 repositories: at most 200 rows, and exactly 1 row on page 2 of 201. Reviewer 1 ran 25 mutations; the two that survived are noted below.
  - The response-time scenario is covered by row counts instead of a timing assertion, which would flake. Reviewer 1 agreed.
  - `docs/api/README.md` documents the limit, how to compute the page count, and pages past the end. The 12 module pages no longer say there is no upper limit.
- **Left for later (optional, from the review):**
  - The per-repository page-2 case asks with size 200, so a repository that skipped by the requested size but took the served size would pass (Reviewer 1's mutation R7). The shared `Offset()` is pinned by unit tests. Asking page 2 with `int.MaxValue` closes it.
  - Removing `Math.Max(Page, 1)` is caught only by the unit tests, because EF InMemory treats a negative `Skip` as 0. The PostgreSQL integration tests (011-02) would cover it.
  - In `docs/api/README.md:203`, "or nothing" could be read as an empty value (`pageSize=` gets a 400). "Or left it out" is clearer.
- **Still open:** the nginx upload limit and the manual upload check through compose (Q11).

---

## STORE-P0-010-05: Harden the backend container image

| Field | Value |
|---|---|
| Task ID | STORE-P0-010-05 |
| Title | Harden the backend container image |
| Priority | P0 · launch gate |
| Type | DevOps |
| Status | BLOCKED: Q11 deployment |
| Gate | Yes |
| Approval | — |

### Problem description

The image runs the API as root, has no health check, builds the project twice, and exposes an unused port. The only health endpoint never touches the database, so a "healthy" API can be unable to serve a single request.

### Current implementation

✅ Confirmed:

- **[Dockerfile](../../../StoreBackend/Dockerfile):**
  - SDK build stage (L2-15).
  - A `publish` stage derived from `build` (L18-19), which compiles again.
  - Runtime `aspnet:10.0` (L22).
  - `EXPOSE 8080` and `8081` (L24-25).
  - `apt-get install libgssapi-krb5-2` (L28).
  - No `USER`, no `HEALTHCHECK`.
- **[HealthController.cs:4-15](../../../StoreBackend/RestApi/Test/HealthController.cs#L4-L15):**
  - `GET /api/health` returns `Ok("Healthy")`.
  - It is anonymous: no `[Authorize]` and no fallback policy.
  - It lives in folder `Test`, namespace `RestApi.Test`, which is easy to confuse with the `RestApi.Test` project.

🔶 To verify:

- That the `aspnet:10.0` image ships the non-root `app` user and the `APP_UID` variable, as .NET 8 and later images do.
- That the runtime image has no `curl` or `wget` for a `HEALTHCHECK` command.

### Required changes

- Run as non-root.
- Publish once.
- Add a readiness check that includes the database.
- Remove the unused `EXPOSE`.
- Move the health controller out of the `Test` folder.

### Detailed implementation steps

1. Restructure the Dockerfile:
   - restore (as today, L6-10)
   - `COPY . .`
   - `RUN dotnet publish -c Release -o /app/publish /p:UseAppHost=false`
   - runtime stage
2. In the runtime stage, add `USER $APP_UID` after the `apt-get` layer, which must still run as root.
3. Remove `EXPOSE 8081` unless HTTPS inside the container is planned. It is not; TLS is at the edge (010-06).
4. Health:
   - Add `builder.Services.AddHealthChecks().AddDbContextCheck<ApplicationDbContext>()`. It needs the `Microsoft.Extensions.Diagnostics.HealthChecks.EntityFrameworkCore` package.
   - Map readiness at `/api/health/ready`.
   - Keep `GET /api/health` as liveness, or replace it with `MapHealthChecks("/api/health/live")`.
   - Move `HealthController` to a `Health` folder and namespace if it is kept.
5. Container health check, one of:
   - an orchestrator or compose HTTP check from outside, if available;
   - install `curl` in the runtime image (adds about 1 MB) and use `HEALTHCHECK CMD curl -fsS http://localhost:8080/api/health/ready || exit 1`.

   Recommended: the compose `healthcheck` from 010-01, using whichever tool exists.
6. Keep `libgssapi-krb5-2`, which Npgsql loads. Pin the base images by version tag, or by digest if the owner wants reproducible builds.

### Affected files or modules

- [StoreBackend/Dockerfile](../../../StoreBackend/Dockerfile)
- [StoreBackend/RestApi/Test/HealthController.cs](../../../StoreBackend/RestApi/Test/HealthController.cs) (move or replace)
- [StoreBackend/RestApi/Program.cs](../../../StoreBackend/RestApi/Program.cs) (health check mapping)
- [StoreBackend/RestApi/RestApi.csproj](../../../StoreBackend/RestApi/RestApi.csproj) (health check package)

### API changes

New (proposed) `GET /api/health/ready`: 200 when the database is reachable, 503 otherwise. `GET /api/health` stays, or becomes `/api/health/live`; document whichever is chosen in `docs/api/health.md`.

### Database changes

None. The readiness check runs a trivial query.

### Dependencies

- **Hard:** none.
- **Soft:** 010-01 (the compose healthcheck uses this endpoint).
- **Decisions:** none.

### Acceptance criteria

- [ ] `docker run --rm --entrypoint id <image>` shows a non-zero UID.
- [ ] The image builds with a single compile. The build log shows one `dotnet publish` and no `dotnet build`.
- [ ] With the database stopped, `/api/health/ready` returns 503. With it running, 200.

### Test scenarios

- **Success:** the container starts as non-root and serves requests. Readiness returns 200.
- **Failure:** the database is unavailable, so readiness returns 503 and compose marks the container unhealthy.
- **Edge:** a non-root user cannot write to `/app`. Confirm the app does not write there (logs go to stdout).
- **Security:** the readiness response contains no connection details or exception text.

### Definition of Done

- [ ] Reviewed.
- [ ] Image built and inspected.
- [ ] `docs/api/health.md` updated.
- [ ] Green in CI once 011-06 exists.

### Risks and notes

- If any code writes files under `/app` at run time, the non-root switch breaks it. None was found, but test it on staging.

---

## STORE-P0-010-06: Harden the nginx edge: TLS and security headers

| Field | Value |
|---|---|
| Task ID | STORE-P0-010-06 |
| Title | Harden the nginx edge: TLS and security headers |
| Priority | P0 · launch gate |
| Type | DevOps |
| Status | BLOCKED: D11 deferred |
| Gate | Yes |
| Approval | ⚠ D11: where TLS ends |

### Problem description

The site would be served over plain HTTP. Passwords, tokens, addresses and phone numbers would cross the network in clear text. There are also no browser security headers and no caching policy.

### Current implementation

✅ [nginx.conf](../../../Store-frontend/nginx.conf):

- `listen 80` (L2), `server_name localhost` (L3).
- The `/api/` proxy (L10-16) sets `X-Forwarded-For $proxy_add_x_forwarded_for`. That appends to whatever the client sent.
- The SPA fallback (L18-20) and gzip (L22-23).
- No TLS, no `add_header`, no `server_tokens off`, no cache rules.

✅ Product images are served from Cloudinary: `res.cloudinary.com`, per [image-delivery.ts:11](../../../Store-frontend/src/app/core/utils/image-delivery.ts#L11). The seed products use local `/product-images/*.svg`.

### Required changes

TLS at the edge chosen in D11, plus security headers and sensible caching. Forwarded headers must be set consistently with 007-05.

⚠ **D11 options for TLS:**

- **A. A host-level reverse proxy** (Caddy, with automatic Let's Encrypt, or nginx plus certbot) in front of the compose stack (recommended for a single VPS). The frontend nginx stays internal.
- **B. Terminate TLS in the frontend nginx container**, with mounted certificates and renewal.
- **C. A managed edge** (a load balancer or CDN) provided by the host.

### Detailed implementation steps

1. Apply the D11 choice. Redirect 80 to 443 at the edge.
2. Add headers in the frontend nginx `server` block, or at the edge:
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `X-Frame-Options: DENY`, or `Content-Security-Policy: frame-ancestors 'none'`
   - `Permissions-Policy` with unused features disabled
   - `server_tokens off;`
3. Add a Content-Security-Policy, starting in `Content-Security-Policy-Report-Only`:
   - `default-src 'self'`
   - `img-src 'self' https://res.cloudinary.com data:`
   - `connect-src 'self'`
   - `style-src 'self' 'unsafe-inline'` (Angular inline styles; 🔶 verify)
   - `script-src 'self'`

   Switch it to enforcing after one clean week.
4. Add `Strict-Transport-Security: max-age=31536000` only after HTTPS works everywhere. Start with a short `max-age`.
5. Caching:
   - long cache with `immutable` for hashed assets (`*.js`, `*.css`, fonts)
   - `Cache-Control: no-cache` for `index.html`
6. Forwarded headers: if this nginx is the first proxy, set `X-Forwarded-For $remote_addr` (replace, not append), or let the edge proxy do it. Agree it with 007-05 so that the API trusts only this hop.

### Affected files or modules

- [Store-frontend/nginx.conf](../../../Store-frontend/nginx.conf)
- [Store-frontend/Dockerfile](../../../Store-frontend/Dockerfile) (certificates, if option B)
- [Store-deployment/docker-compose.yml](../../../Store-deployment/docker-compose.yml), or the prod file (an edge service, if option A)

### API changes

None to endpoints. All traffic moves to HTTPS.

### Database changes

None.

### Dependencies

- **Hard:** D11.
- **Soft:** 007-05 (forwarded headers and trusted proxy), 010-01 (prod compose), 010-04 (the same nginx file).
- **Decisions:** D11.

### Acceptance criteria

- [ ] `http://` redirects to `https://`. The certificate is valid and renews automatically.
- [ ] The response headers include the agreed set. The CSP runs in report-only mode with no violations in normal use, then is enforced.
- [ ] `index.html` is not cached long-term. Hashed assets are.

### Test scenarios

- **Success:** a full shopping flow over HTTPS, with no mixed-content warnings.
- **Failure:** an expired or missing certificate is caught by monitoring or the renewal check before users see it.
- **Edge:**
  - Product images from Cloudinary load under the CSP.
  - Seed SVGs from `/product-images/` load.
- **Security:**
  - A securityheaders.com-style check passes the agreed headers.
  - A client-sent `X-Forwarded-For` does not change the IP that the API's rate limiter sees (with 007-05).

### Definition of Done

- [ ] Reviewed.
- [ ] Staging verified with a real certificate.
- [ ] Runbook covers renewal.

### Risks and notes

- A strict CSP can break the app silently. Use report-only first.
- HSTS with a long `max-age` is hard to undo. Raise it gradually.

---

## STORE-P0-010-07: Remove debug statements from the frontend

| Field | Value |
|---|---|
| Task ID | STORE-P0-010-07 |
| Title | Remove debug statements from the frontend |
| Priority | P0 · launch gate |
| Type | Frontend |
| Status | APPROVED (uncommitted). Developer 2; independent review PASS WITH MINOR COMMENTS by Reviewer 2 (2026-12-26, 1 round, nothing to fix). Awaiting the owner's commit approval |
| Gate | Yes |
| Approval | — |

### Problem description

`debugger;` statements pause the app for anyone with DevTools open, including staff using admin screens. A `console.log` prints search input. All of them were pushed in `91741dc`.

### Current implementation

✅ Confirmed:

- [header.ts:92](../../../Store-frontend/src/app/core/layout/header/header.ts#L92): `debugger;`
- [product-variants.ts:61](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts#L61) and [:91](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts#L91): `debugger;`
- [product-variants.ts:62](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts#L62): `console.log('search', …)`

A search of `src/**/*.ts`, excluding specs, found no others. No ESLint configuration exists.

### Required changes

Remove the four statements. Prevent regressions with lint rules (`no-debugger`, `no-console`), which are set up in 011-05.

### Detailed implementation steps

1. Delete the three `debugger;` lines and the `console.log`. Keep the surrounding logic intact, and read each function after the edit.
2. Check that the header and the product-variants search still behave the same, through the existing specs or a manual run.
3. Optionally, configure the production build to strip `console.*` (for example with esbuild's `drop`). That is not required if ESLint enforces `no-console`.
4. Link to 011-05, where ESLint with `no-debugger: error` and `no-console: warn` runs in CI.

### Affected files or modules

- [Store-frontend/src/app/core/layout/header/header.ts](../../../Store-frontend/src/app/core/layout/header/header.ts)
- [Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts](../../../Store-frontend/src/app/modules/product-variants/pages/product-variants/product-variants.ts)

### API changes

None.

### Database changes

None.

### Dependencies

- **Hard:** none.
- **Soft:** 011-05 (the lint rule that keeps them out).
- **Decisions:** none.

### Acceptance criteria

- [x] Searching `Store-frontend/src` for `debugger;` finds nothing outside spec files.
- [x] Searching for `console.log` finds nothing outside spec files, or only lines the reviewer accepted.
- [x] The production bundle (`ng build`) contains no `debugger` statement.

### Test scenarios

- **Success:** the existing specs for the header and product-variants pass.
- **Failure:** none expected.
- **Edge:** the search box still triggers the search after the `console.log` line is removed (line 62 sits in the input handler).
- **Security:** none: no data handling changes. The removed log printed only search text.

### Definition of Done

- [x] Reviewed.
- [x] Specs green.
- [ ] Lint in CI once 011-05 and 011-06 exist.

### Risks and notes

- This is trivial. Do it early, in wave 1, to keep noise out of later diffs.
- **Implemented (2026-12-26, uncommitted).**
  - The `debugger;` lines in `header.ts` and `product-variants.ts`, and the `console.log`, are removed. No other logic changed.
  - `product-variants.spec.ts` gained a test that clicking "Try again" reloads the list.
  - Frontend tests went from 247 to 248, all passing; `ng build` succeeds with the 4 existing SCSS budget warnings.
  - The reviewer's fresh build has no `debugger` in `dist/`. Its only `console.log` is in Angular's own `Console` service.
- **Accepted by the reviewer:** `main.ts:5` keeps `console.error(err)` from the Angular CLI bootstrap template. It reports bootstrap failures and is not a `console.log`.
- **Found in review, outside this task:** no spec checks that a signed-out visitor does not see the header's "Orders" link. Removing the signed-in check from `navItems` left all 248 tests passing. This is handed to 011-05, which reviews the frontend specs and adds the missing auth tests.

---

## STORE-P0-010-08: Database backups and a tested restore

| Field | Value |
|---|---|
| Task ID | STORE-P0-010-08 |
| Title | Database backups and a tested restore |
| Priority | P0 · launch gate |
| Type | DevOps |
| Status | BLOCKED: D11 deferred |
| Gate | Yes |
| Approval | ⚠ D11: how backups are taken; 🔒 restore drills touch real backup data |

### Problem description

All orders, customers and stock live in one Docker volume on one host. A disk failure, a bad migration or an accidental `docker compose down -v` loses the business's records with no way back.

### Current implementation

✅ [docker-compose.yml:13-14](../../../Store-deployment/docker-compose.yml#L13-L14) and [:42-43](../../../Store-deployment/docker-compose.yml#L42-L43) define a single named volume `postgres_data`. There is no backup service, script or documentation in the repository.

🔶 Whether the host provides snapshots is unknown.

### Required changes

Automated, off-host, retained backups, plus a documented restore that has been tested.

⚠ **D11 options:**

- **A. A managed PostgreSQL** with automated backups and point-in-time recovery (recommended if the host offers it). It changes 010-01: the `db` service moves out of compose.
- **B. A scheduled `pg_dump`** (a cron job on the host, or a small sidecar container) writing compressed and encrypted dumps to off-host storage, with retention (for example 7 daily, 4 weekly, 3 monthly).
- **C. Volume or host snapshots** from the provider. Simple, but restores are coarse, and consistency depends on the provider.

The owner also states the acceptable data loss (RPO) and downtime (RTO). For example: lose at most 24 hours of data, be back within 4 hours.

### Detailed implementation steps

1. Record D11 and the RPO/RTO.
2. For B:
   - Write a backup script: `pg_dump -Fc` as a read-only backup role, then encrypt (for example with `age` or `gpg`), then upload off-host.
   - Schedule it.
   - Alert on failure: at minimum, a dead-man's-switch email.
3. Write the restore procedure: create a scratch database, `pg_restore`, run a smoke query (count orders, check the latest order), and time it.
4. 🔒 Run a restore drill on staging from a real backup. Record its duration against the RTO.
5. Add the backup and restore steps to the runbook. Schedule a quarterly drill.

### Affected files or modules

- New (proposed): `Store-deployment/backup/` (script and schedule) and a runbook section.
- [Store-deployment/docker-compose.yml](../../../Store-deployment/docker-compose.yml), or the prod file (a sidecar, if option B; `db` removed, if option A).

### API changes

None.

### Database changes

No schema change. 🔒 A read-only backup role, for option B.

### Dependencies

- **Hard:** D11.
- **Soft:** 010-01 (the prod compose layout).
- **Decisions:** D11; RPO and RTO.

### Acceptance criteria

- [ ] Backups run automatically, are stored off-host, are encrypted, and follow the agreed retention.
- [ ] A failed backup raises an alert.
- [ ] A restore drill succeeded within the RTO, and its date and duration are recorded.

### Test scenarios

- **Success:** a nightly backup appears off-host. A restore into a scratch database shows the expected latest orders.
- **Failure:** with the storage credentials removed, the backup job fails and the alert fires.
- **Edge:** a backup taken during active checkouts restores to a consistent state (`pg_dump` uses a consistent snapshot).
- **Security:** backup files are encrypted at rest. The backup role cannot write. The storage credentials live only in the environment (P0-01).

### Definition of Done

- [ ] Reviewed.
- [ ] The first drill is done and recorded.
- [ ] Runbook updated.

### Risks and notes

- A backup that has never been restored is not a backup. The drill is the deliverable.
- `docker compose down -v` deletes the volume. Warn about it in the runbook.

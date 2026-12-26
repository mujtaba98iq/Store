# Secrets inventory (STORE-P0-001-01)

Names and locations only. **No secret value, or part of one, may be added to this file.**

- Snapshot: `main` at `31e0ada` (= `origin/main`) plus the uncommitted working tree, 2026-12-26.
- Refs searched: `main`, `origin/main`, `origin/docker-ignore`, `PaymentsMethods` (local only), `stash@{0}` (`4f10b87`, local only), every commit reachable from any ref or reflog, `docs.rar`, and the working tree including ignored files. There are no tags and one stash.
- Rotation is deferred during development (D14). The exposed values **must not be used in production**. History is not rewritten (D10), so every value below stays readable in history and must be treated as public if the repository is or was public.
- **Updated 2026-12-26 for 001-03 Part A (uncommitted).** It changed the working tree only: fake values in the two `ErrorHandling` test files, a placeholder token and an `example.com` address in `docs/api/auth.md`, the same address in `docs/api/users.md`, and new `.gitignore` rules. `HEAD`, the history and `docs.rar` still hold what they held. The configuration files are unchanged.

## 1. Secrets

| # | Key name | Opens | First commit | Still at HEAD | In a built backend image | Rotation owner |
|---|---|---|---|---|---|---|
| S1 | PostgreSQL password: `DB_CONNECTION_STRING` (`Password=` field), `POSTGRES_PASSWORD` | The database, as the `postgres` superuser | `5d19dc9` (2026-04-22) | Yes | **Yes** (`appsettings.json`) | The owner, to confirm |
| S2 | `Jwt:SecretKey` | Signing of access tokens: anyone holding it can mint an Admin token | `5d19dc9` (2026-04-22) | Yes | **Yes** | The owner, to confirm |
| S3 | `Jwt:Key` (dead: no code reads it) | Nothing today | `5d19dc9` (2026-04-22) | Yes | No (only in `appsettings.Development.json`) | The owner, to confirm (removal: 001-03) |
| S4 | `Cloudinary:ApiKey` | The store's Cloudinary account (with S5) | `5a65a60` (2026-08-28) | Yes | **Yes** | The owner, to confirm |
| S5 | `Cloudinary:ApiSecret` | The store's Cloudinary account (with S4) | `5a65a60` (2026-08-28) | Yes | **Yes** | The owner, to confirm |
| S6 | **Candidate:** a refresh token written as the example value in `docs/api/auth.md` | Possibly a live session of a real account, if it was copied from a login or refresh response (the database stores only a bcrypt hash, so it cannot have come from there). **Not verified.** Bounds and pairing: see the note below the table | `91741dc` (2026-12-26) | Yes | No (outside the build context) | The owner, to confirm (revocation: 001-02; placeholder: 001-03) |

The same S1 value is used by every configuration file; `POSTGRES_PASSWORD` is not a separate secret. Each of S1 to S5 has had one value only throughout history, so there is no older value that exists only in history.

**S6, if it is real:**

- Each account has one refresh token at a time, valid for 7 days from issue; the account's next login replaces it.
- Rotating S2 (the JWT signing key) does **not** revoke it.
- The same example lines (L146 and L191 at `31e0ada`) pair it with an account email on a non-reserved domain. The two together are everything `/api/auth/refresh` needs.
- Follow-ups: 001-03 replaces the token with a placeholder, moves the example to a reserved domain (`example.com`) and deals with the `docs.rar` copy; 001-02 covers revocation as an owner action.
- Done in the working tree (001-03 Part A): the token is a placeholder in `docs/api/auth.md`, and the email is replaced in `docs/api/auth.md` and `docs/api/users.md`. **Still pending:** the email in `StoreBackend/RestApi.Test/Auth/LogoutEndpointTests.cs` and `RateLimitingEndpointTests.cs` (both untracked, part of 007-05); the `docs.rar` copy; revocation.

## 2. Where each value is

Line numbers are those at `31e0ada`, which match the working tree unless said otherwise. "Removed from the working tree" means the value is still at `HEAD` and in history.

| # | File and lines | Refs that hold it in that file |
|---|---|---|
| S1 | `StoreBackend/RestApi/appsettings.json` L2 | `main`, `origin/main`, `origin/docker-ignore`, `PaymentsMethods`, `stash@{0}` |
| S1 | `StoreBackend/RestApi/appsettings.Development.json` L2 | same five |
| S1 | `Store-deployment/docker-compose.yml` L9, L24 | same five |
| S1 | `StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs` L205, L209 (since `6785ea1`, 2026-09-12); **removed from the working tree** (001-03 Part A) | `main`, `origin/main` |
| S1 | `StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs` L54, L105 (since `6785ea1`); **removed from the working tree** (001-03 Part A) | `main`, `origin/main` |
| S2 | `StoreBackend/RestApi/appsettings.json` L11 | `main`, `origin/main`, `origin/docker-ignore`, `PaymentsMethods`, `stash@{0}` |
| S3 | `StoreBackend/RestApi/appsettings.Development.json` L10 | `main`, `origin/main`, `origin/docker-ignore`, `PaymentsMethods`, `stash@{0}` |
| S4 | `StoreBackend/RestApi/appsettings.json` L17 | `main`, `origin/main`, `PaymentsMethods`, `stash@{0}` |
| S4 | `StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs` L149, L155 (since `6785ea1`); **removed from the working tree** (001-03 Part A) | `main`, `origin/main` |
| S5 | `StoreBackend/RestApi/appsettings.json` L18 | `main`, `origin/main`, `PaymentsMethods`, `stash@{0}` |
| S6 | `docs/api/auth.md` L128, L146, L191 (working tree: **removed**, 001-03 Part A; the placeholder is at L122, L140, L185) | `main`, `origin/main` |
| S6 | `docs.rar` (committed in `91741dc`), entry `docs/api/auth.md` | `main`, `origin/main` |

`docs.rar`: all 16 files in it were read; none holds S1 to S5.

### Untracked copies on this machine (ignored by git)

| File | Holds |
|---|---|
| `StoreBackend/RestApi/bin/Debug/net10.0/appsettings.json` | S1, S2, S4, S5 |
| `StoreBackend/RestApi/bin/Debug/net10.0/appsettings.Development.json` | S1, S3 |
| `StoreBackend/RestApi.Test/bin/Debug/net10.0/appsettings.json` | S1, S2, S4, S5 |
| `StoreBackend/RestApi.Test/bin/Debug/net10.0/appsettings.Development.json` | S1, S3 |
| `StoreBackend/RestApi.Test/bin/Debug/net10.0/RestApi.Test.dll` and the same under `obj/` | No real value since the rebuild after Part A (count-only scan, last build 2026-12-26 14:41 UTC); they held S1 and S4 before it |

The test binaries were scanned before Part A. A build made after it compiles the fake values instead; older copies keep the real ones until rebuilt or cleaned.

### `.gitignore` (001-03 Part A, uncommitted)

The root `.gitignore` now has `.env`, `*.env`, `.env.*` and `!.env.example`. There were no env rules before.

Not scanned: five Visual Studio index files under `StoreBackend/.vs/` (locked by the IDE; ignored by git and excluded from the image), `.git` internals other than reachable and reflog objects, and `node_modules`.

Two dangling blobs (`67ee2c9`, `93f8804`), not reachable from any ref or reflog, hold copies of `appsettings.json` with S1, S2, S4 and S5. These are the same values, held locally only; a push does not send unreachable objects. No git action is taken now.

### Image build

`StoreBackend/Dockerfile` runs `COPY . .` and publishes. `StoreBackend/.dockerignore` excludes `**/appsettings.Development.json`, `**/launchSettings.json`, test projects, `bin/` and `obj/`, but **not** `appsettings.json`. A backend image built from `main`, `origin/main`, `PaymentsMethods` or the stash therefore contains S1, S2, S4 and S5. `origin/docker-ignore` has the same ignore rules, but its `appsettings.json` has no Cloudinary keys, so an image built from it holds only S1 and S2. `docker-compose.yml` builds the backend from that Dockerfile; its environment values (L9, L24) are applied at run time and are not part of the image. The frontend environment files hold no secret.

## 3. Stash test constants (step 8)

`stash@{0}` only. None equals any value above. None has the form of a bcrypt hash, a hex key or a random base64 key: each is made of ordinary words or short plain text. Judged by shape and markers, not by asking the provider.

| Location (under `StoreBackend/`) | Name | Provider | Classification |
|---|---|---|---|
| `Integration.Test/Payments/EndToEndPaymentFlowTests.cs` L34; `ZainCash/ZainCashCallbackTests.cs` L20; `ZainCash/ZainCashPaymentProviderTests.cs` L22 (one shared value) | `Secret` | ZainCash | Fixture |
| `Integration.Test/Payments/ZainCash/ZainCashCallbackTests.cs` L22 | `OtherSecret` | ZainCash | Fixture (a deliberately different key) |
| `Integration.Test/Payments/ZainCash/ZainCashPaymentProviderTests.cs` L138 | `ClientSecret` | ZainCash | Fixture |
| `RestApi.Test/Payments/ZainCashConfigurationTests.cs` L31, L57 | `ClientSecret`, `Secret` | ZainCash | Fixture |
| `Integration.Test/Payments/Card/CardPaymentProviderTests.cs` L250 | `ApiKey` | Card | Fixture |
| `Integration.Test/Payments/BankTransfer/BankTransferPaymentProviderTests.cs` L195 | `ApiKey` | Bank transfer | Fixture |
| `Integration.Test/Payments/EndToEndPaymentFlowTests.cs` L195; `Domain.Test/Payments/PaymentCallbackHandlingTests.cs` L20 | `token` | Payment callbacks | Fixture |
| Other word-like literals: `RestApi.Test/Payments/PaymentCallbacksControllerTests.cs` L40, 66, 71, 94, 119, 146, 168, 208; `Integration.Test/Payments/ZainCash/ZainCashCallbackTests.cs` L109; `ZainCash/ZainCashPaymentProviderTests.cs` L68, 69, 74; `Card/CardPaymentProviderTests.cs` L140 (same value as `Integration/Payments/Card/CardClient.cs` L34); `RestApi.Test/Payments/ZainCashConfigurationTests.cs` L42 (as L31), L56 (as L57) | tokens and other test strings | ZainCash, Card, callbacks | Fixture |

Identifiers in the same tests (`ClientId`, `MerchantId`, a 13-digit `Msisdn` wallet number) are not keys. Whether the wallet number is the provider's published sandbox number: unknown, owner to confirm.

The stash's copy of `appsettings.json` has **empty** `ZainCash` credentials (`ClientId`, `ClientSecret`, `Msisdn`), `Card:ApiKey`, `Card:MerchantId` and `BankTransfer:ApiKey`. The stash's sandbox tests read real values from .NET user-secrets (`UserSecretsId`), which live outside the repository.

## 4. Open items for the owner

Nothing here was checked or guessed.

1. Is `github.com/mujtaba98iq/Store` public, or was it ever? How many forks and clones exist? Which pull requests are open? Are there GitHub secret-scanning alerts?
2. Was any backend image built and pushed to a registry, or copied to a server? Which machines hold local images? (The Docker daemon was not running here, so local images were not checked.)
3. Which environments use S1, S2, S4 and S5 today: developer machines, servers, the Cloudinary account? Is S1 reused for anything outside this project?
4. Is port 32300 reachable from outside on any host? `docker-compose.yml` L12 publishes it on all interfaces.
5. Does the Cloudinary usage report show unexpected uploads or deletions?
6. Are there unexpected `Admin` users, or rows with an unknown `UpdatedById`/`CreatedById`?
7. Are database logs kept, and do they show unexpected connections?
8. S6: was the example refresh token taken from a real login or refresh response? If so, revoke it (001-02).
9. Does the local user-secrets store on this machine hold real ZainCash sandbox credentials? It was not opened. Are any such credentials shared elsewhere?
10. Who rotates each credential (D14)?

## 5. How this was produced

A temporary script (deleted afterwards) read the values from every version of the configuration files into memory. It searched all reachable and reflog blobs, the `docs.rar` entries (read with the Windows `tar`) and the working tree, comparing in memory. No value was put on a command line, printed or written to disk.

- S1 was counted only where it is used as a credential: after `Password=` or `Pwd=`, as `POSTGRES_PASSWORD`, a JSON `"Password"` value, or in a `user:password@` URL. Matches outside a credential context were reviewed by context flags and excluded.
- S2 to S6 were counted as plain substrings.
- No complete JWT is present in history, so no committed token is signed with S2 or S3. There is one truncated, unsigned example: `docs/api/auth.md` L127 at `31e0ada` (L121 in the working tree), a standard HS256 header, the start of a payload, then `...`.
- The key-name sweep used `Password=|SecretKey|ApiSecret|ApiKey|POSTGRES_PASSWORD|"Key"|Secret|Token` (case-sensitive) on every blob. **The sweep (section 6) covers git objects only**, not the untracked files in the working tree; those are covered by the note below.
- Untracked files not ignored by git (33 at the time of the check: the new auth tests and `JwtTokenGenerator.cs`, the 011-05 specs, `docs/testing/test-audit.md`, this file and others): 20 match the key-name pattern and **none holds S1 to S6**. Their long literals are fixtures: a test signing key in each of four test files, one word-like test string, and WS-Federation claim URIs.

**Before committing:** a second person must review this file for leaked values. If the repository is public, the owner may prefer to keep it in a private tracker instead (step 9).

## 6. Key-name sweep

Classification: **real** = the file holds one of S1 to S5; **candidate** = S6; **fixture** = a made-up literal in a test or an example; **non-secret** = names, types, variables or placeholders only. "Only in" marks files that are not on `main`.

113 files match. real 5, candidate 1, fixture 14, non-secret 93.

The classes describe `HEAD` and history. In the working tree since 001-03 Part A, the two `ErrorHandling` test files are fixtures and `docs/api/auth.md` holds placeholders only.

| File | Key names matched | Class |
|---|---|---|
| `Store-deployment/docker-compose.yml` | `POSTGRES_PASSWORD` `Password=` | **real** (S1) |
| `Store-frontend/src/app/core/auth/auth-api.ts` (only in history) | `Token` | non-secret |
| `Store-frontend/src/app/core/auth/auth-interceptor.spec.ts` (only in history) | `Token` | fixture |
| `Store-frontend/src/app/core/auth/auth-interceptor.ts` (only in history) | `Token` | non-secret |
| `Store-frontend/src/app/core/auth/auth-store.ts` (only in history) | `Token` | non-secret |
| `Store-frontend/src/app/core/auth/jwt.ts` (only in history) | `Token` | non-secret |
| `Store-frontend/src/app/core/auth/session.ts` (only in history) | `Token` | non-secret |
| `Store-frontend/src/app/core/interceptors/auth-interceptor.spec.ts` | `Token` | fixture |
| `Store-frontend/src/app/core/interceptors/auth-interceptor.ts` | `Token` | non-secret |
| `Store-frontend/src/app/core/interceptors/error-interceptor.spec.ts` | `Password=` `Token` | fixture |
| `Store-frontend/src/app/core/models/interfaces/auth-session.ts` | `Token` | non-secret |
| `Store-frontend/src/app/core/services/api/auth.ts` | `Token` | non-secret |
| `Store-frontend/src/app/core/services/common/auth-store.ts` | `Token` | non-secret |
| `Store-frontend/src/app/core/services/common/session.ts` | `Token` | non-secret |
| `Store-frontend/src/app/core/utils/error-notification.ts` | `Token` | non-secret |
| `Store-frontend/src/app/core/utils/jwt.ts` | `Token` | non-secret |
| `Store-frontend/src/app/modules/admin-orders/admin-orders-access.spec.ts` | `Token` | fixture |
| `Store-frontend/src/app/modules/cart/pages/cart/cart.spec.ts` | `Token` | fixture |
| `Store-frontend/src/app/modules/checkout/pages/checkout/checkout.spec.ts` | `Token` | fixture |
| `Store-frontend/src/app/modules/orders/pages/my-orders/my-orders.spec.ts` | `Token` | fixture |
| `Store-frontend/src/app/modules/orders/pages/order-details/order-details.spec.ts` | `Token` | fixture |
| `Store-frontend/src/app/modules/products/pages/product-details/product-details.spec.ts` | `Token` | fixture |
| `StoreBackend/.dockerignore` | `Secret` | non-secret |
| `StoreBackend/Data/Migrations/20260430121122_AddRefreshTokenFialds.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260430121122_AddRefreshTokenFialds.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260502142427_AddCategoriesTable.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260827212148_AddProductVariantsTable.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260827214238_AddProductImagesTable.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260827223708_AddProductImagePublicId.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260828195829_AddInventoriesTable.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260829113542_AddCartsTable.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260904221847_AddOrdersTable.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260905111250_AddOrderItemProductSnapshot.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260905113926_AddOrderShippingAddressesTable.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260905131821_AddPaymentsAndShipmentsTables.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260909125645_AddReviewsTable.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260909134311_AddWishlistItemsTable.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260909144908_AddCouponsTable.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/20260912122443_FilterInventoryVariantIndexOnDeletedAt.Designer.cs` | `Token` | non-secret |
| `StoreBackend/Data/Migrations/ApplicationDbContextModelSnapshot.cs` | `Token` | non-secret |
| `StoreBackend/Data/Seeding/CatalogSeeder.cs` | `Token` | non-secret |
| `StoreBackend/Domain.Test/Payments/PaymentCallbackHandlingTests.cs` (only in stash) | `Token` | non-secret |
| `StoreBackend/Domain.Test/Payments/PaymentServiceProviderOperationsTests.cs` (only in stash) | `Token` | non-secret |
| `StoreBackend/Domain/Auth/AuthResult.cs` | `Token` | non-secret |
| `StoreBackend/Domain/Auth/AuthService.cs` | `Token` `SecretKey` | non-secret |
| `StoreBackend/Domain/Auth/DTOs/LogoutParams.cs` | `Token` | non-secret |
| `StoreBackend/Domain/Auth/DTOs/RefreshTokkenParams.cs` | `Token` | non-secret |
| `StoreBackend/Domain/Auth/IJwtTokenGenerator.cs` | `Token` | non-secret |
| `StoreBackend/Domain/Domain.csproj` | `Token` | non-secret |
| `StoreBackend/Domain/Payments/IPaymentProvider.cs` (only in stash) | `Token` | non-secret |
| `StoreBackend/Domain/Users/Data/User.cs` | `Token` | non-secret |
| `StoreBackend/Domain/Users/Services/UserService.cs` | `Token` | non-secret |
| `StoreBackend/Integration.Test/FakeHttpMessageHandler.cs` (only in stash) | `Token` | non-secret |
| `StoreBackend/Integration.Test/Integration.Test.csproj` (only in stash) | `Secret` | non-secret |
| `StoreBackend/Integration.Test/Payments/BankTransfer/BankTransferPaymentProviderTests.cs` (only in stash) | `ApiKey` | fixture |
| `StoreBackend/Integration.Test/Payments/Card/CardPaymentProviderTests.cs` (only in stash) | `ApiKey` | fixture |
| `StoreBackend/Integration.Test/Payments/EndToEndPaymentFlowTests.cs` (only in stash) | `Token` `Secret` | fixture |
| `StoreBackend/Integration.Test/Payments/PaymentProviderResolverTests.cs` (only in stash) | `Token` | non-secret |
| `StoreBackend/Integration.Test/Payments/ZainCash/ZainCashCallbackTests.cs` (only in stash) | `Token` `Secret` | fixture |
| `StoreBackend/Integration.Test/Payments/ZainCash/ZainCashEndpointProbe.cs` (only in stash) | `Secret` | non-secret |
| `StoreBackend/Integration.Test/Payments/ZainCash/ZainCashPaymentProviderTests.cs` (only in stash) | `Token` `Secret` | fixture |
| `StoreBackend/Integration.Test/Payments/ZainCash/ZainCashSandboxSmokeTests.cs` (only in stash) | `Secret` | non-secret |
| `StoreBackend/Integration/Integration.csproj` (only in stash) | `Token` | non-secret |
| `StoreBackend/Integration/Payments/BankTransfer/BankClient.cs` (only in stash) | `ApiKey` `Token` | non-secret |
| `StoreBackend/Integration/Payments/BankTransfer/BankTransferOptions.cs` (only in stash) | `ApiKey` | non-secret |
| `StoreBackend/Integration/Payments/BankTransfer/BankTransferPaymentProvider.cs` (only in stash) | `Token` | non-secret |
| `StoreBackend/Integration/Payments/Card/CardClient.cs` (only in stash) | `Token` `ApiKey` | non-secret |
| `StoreBackend/Integration/Payments/Card/CardOptions.cs` (only in stash) | `ApiKey` | non-secret |
| `StoreBackend/Integration/Payments/Card/CardPaymentProvider.cs` (only in stash) | `Token` | non-secret |
| `StoreBackend/Integration/Payments/ZainCash/ZainCashClient.cs` (only in stash) | `Token` `Secret` | non-secret |
| `StoreBackend/Integration/Payments/ZainCash/ZainCashOptions.cs` (only in stash) | `Secret` `Token` | non-secret |
| `StoreBackend/Integration/Payments/ZainCash/ZainCashPaymentProvider.cs` (only in stash) | `Token` | non-secret |
| `StoreBackend/RestApi.Test/ErrorHandling/DatabaseConflictHandlingTests.cs` | `Token` | non-secret |
| `StoreBackend/RestApi.Test/ErrorHandling/ExceptionHandlingPipelineTests.cs` | `Password=` | **real** (S1) |
| `StoreBackend/RestApi.Test/ErrorHandling/GlobalExceptionHandlerTests.cs` | `Token` `Password=` | **real** (S1, S4) |
| `StoreBackend/RestApi.Test/Payments/ZainCashConfigurationTests.cs` (only in stash) | `Secret` | non-secret |
| `StoreBackend/RestApi.Test/RestApi.Test.csproj` | `Token` | non-secret |
| `StoreBackend/RestApi/Auth/Controllers/AuthController.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/Auth/DTOs/Requests/LogoutRequest.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/Auth/DTOs/Requests/RefreshRequest.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/Auth/DTOs/Responses/LoginResponse.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/Auth/DTOs/Responses/RefreshResponse.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/Auth/Validators/RefreshRequestValidator.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/ErrorHandling/GlobalExceptionHandler.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/RestApi.csproj` | `Secret` | non-secret |
| `StoreBackend/RestApi/Setup/Auth/AuthConfigurations.cs` | `Token` `SecretKey` | non-secret |
| `StoreBackend/RestApi/Setup/Auth/AuthService.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/Setup/Auth/AuthSetup.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/Setup/Auth/IJwtService.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/Setup/Auth/RefreshToken.cs` | `Token` | non-secret |
| `StoreBackend/RestApi/Setup/Cloudinary/CloudinaryImageStorageService.cs` | `ApiKey` `ApiSecret` | non-secret |
| `StoreBackend/RestApi/Setup/Cloudinary/CloudinarySettings.cs` | `ApiKey` `ApiSecret` | non-secret |
| `StoreBackend/RestApi/appsettings.Development.json` | `Password=` `"Key"` | **real** (S1, S3) |
| `StoreBackend/RestApi/appsettings.json` | `Password=` `SecretKey` `ApiKey` `ApiSecret` `Secret` `Token` | **real** (S1, S2, S4, S5) |
| `docs/api/README.md` | `Token` | non-secret |
| `docs/api/auth.md` | `Token` `SecretKey` | **candidate** (S6) |
| `docs/api/carts.md` | `Token` | non-secret |
| `docs/api/categories.md` | `Token` | non-secret |
| `docs/api/inventories.md` | `Token` | non-secret |
| `docs/api/orders.md` | `Token` | non-secret |
| `docs/api/payments.md` | `Token` | non-secret |
| `docs/api/product-images.md` | `Token` | non-secret |
| `docs/api/product-variants.md` | `Token` | non-secret |
| `docs/api/products.md` | `Token` | non-secret |
| `docs/api/shipments.md` | `Token` | non-secret |
| `docs/roadmap/P0/DEPENDENCIES.md` | `Secret` `SecretKey` | non-secret |
| `docs/roadmap/P0/P0-01-secrets.md` | `Password=` `SecretKey` `ApiKey` `ApiSecret` `Secret` `POSTGRES_PASSWORD` `"Key"` | non-secret |
| `docs/roadmap/P0/P0-02-git-and-unmerged-work.md` | `Secret` `SecretKey` | non-secret |
| `docs/roadmap/P0/P0-03-atomic-checkout.md` | `Token` | non-secret |
| `docs/roadmap/P0/P0-06-customer-registration.md` | `Token` | non-secret |
| `docs/roadmap/P0/P0-07-authentication-security.md` | `Token` `SecretKey` | non-secret |
| `docs/roadmap/P0/P0-11-tests-and-ci.md` | `ApiKey` `Password=` `Token` `SecretKey` | non-secret |
| `docs/roadmap/P0/README.md` | `Secret` | non-secret |

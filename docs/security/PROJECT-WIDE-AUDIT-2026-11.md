# Zuri OS / Open Pay Global — Project-wide implementation audit

**Audit date:** 29 November 2026  
**Repository:** https://github.com/openpayglobal/zurios  
**Working branch:** `feat/mac-secrets-user-workflow-v2`  
**Pull request:** [#18](https://github.com/openpayglobal/zurios/pull/18)  
**Audit status:** Rolling audit — source remediation in progress; Production acceptance not established.

## 1. Audit rules

This audit separates four different states:

1. **Implemented:** code and configuration exist in the repository.
2. **CI verified:** the exact commit passed the relevant automated checks.
3. **Deployment verified:** the hosting provider completed a deployment for that commit.
4. **Runtime / Production accepted:** health, authentication, authorization, database access, secret delivery, user journeys, recovery and operational controls were exercised against the deployed environment.

A green build or deployment status is not runtime acceptance. No external resource, credential, billing tier or production setting is treated as provisioned unless a tool result proves it.

## 2. Verified remediation in this audit pass

| Area | Change | Evidence / status |
|---|---|---|
| Vercel workload identity | Corrected the MAC runtime-config verifier and AWS secret-vault verifier to use the recorded Vercel team owner ID (removed an erroneous trailing character). | Commits `c7bc9ee`, `03a2d9e`; CI passed on `03a2d9e`. |
| MeBuMIP workload identity | Removed dependence on caller-supplied OIDC identity; the API mints its own Vercel OIDC token. | Existing source hardening retained. |
| MAC identity requests | Pinned the MAC endpoint to its approved HTTPS host/path and rejects redirects; requests use `cache: no-store`. | Existing source tests retained. |
| Runtime CORS / CSRF | MAC-approved origins now update both the CORS allowlist and the cookie-authenticated CSRF origin list. CORS refresh waits for the refresh result before deciding whether to allow the requesting origin. | Commit `e2e227a`; CI run completed successfully before subsequent additions. |
| Secret envelope key selection | Decryption now rejects an envelope whose KMS key ARN differs from the configured MAC KMS key; added a regression test for substituted and missing key ARNs. | Commits `6f913c6`, `83103b9`; included in the later passing source CI run. |
| MeBuMIP API hosting | Added a Vercel catch-all serverless handler and routing configuration. Fastify no longer opens a long-lived listener during serverless module import. Local development now starts through a dedicated `src/dev.ts` entrypoint. | Commits `06bd33d` through `66c75d9`; exact source commit `66c75d9` passed lint, typecheck, tests and build. |
| MeBuMIP database readiness | MongoDB connection, replica-set validation and index initialization are lazy and retried after failure. Liveness stays independent; readiness reports 503 until the database is ready. | Included in passing source CI. |
| Frontend runtime-origin isolation | Both frontends validate exact HTTPS API origins and require the current browser origin to be MAC-approved before applying a Production API origin. Runtime bootstrap requests have a five-second timeout. Local development stays on localhost; Preview builds require an explicit Preview API origin and fail closed rather than falling back to Production. | Source CI passed on `4e7ce48`. |
| Public MAC runtime-config contract | Fixed a producer/consumer mismatch: the public runtime-config response now includes `allowedOrigins` alongside `apiOrigins`, while its projection explicitly excludes private settings. Added a regression test proving approved origins are returned and private values are not. | Source commit `b57aee7` passed both push and PR CI. |
| Zod security remediation | Upgraded all three direct Zod consumers (`apps/api`, `apps/mebumip-api`, `packages/core-platform`) to Zod 4.6.7; upgraded `@vercel/oidc` to 5.0.0; migrated one-argument record schemas; preserved nested audit-export defaults; bounded caller-controlled membership, policy, feature-flag and break-glass arrays; added regression tests. | `pnpm audit --audit-level=high`, lint, typecheck and tests passed on source commit `11d3dd3`. |
| Dependency reproducibility | Generated and committed root `pnpm-lock.yaml`; CI now resolves the workspace, immediately verifies with `--frozen-lockfile`, uploads the generated lockfile, and commits it on the working branch after validation. | Lockfile commit `194161b`; exact-commit workflow-dispatch run `46349299034` passed all 16 CI steps including frozen install, audit, lint, typecheck, tests and build. |
| Supply-chain controls | Pinned CI actions and MongoDB test image by immutable commit/digest; added weekly Dependabot updates for GitHub Actions and all six workspace directories; added CodeQL JavaScript/TypeScript analysis using `security-extended`; added owner CODEOWNERS. | CodeQL run `46349170033` passed; CI exact-head verification passed. CODEOWNERS is not enforced until branch protection is enabled. |
| CI coverage | Added workspace lint to CI and configured Turbo so dependent workspace packages build before lint. | `pnpm lint` now passes on the source commit. |

## 3. Audit coverage and current assessment

| Domain | Current assessment |
|---|---|
| Monorepo and workspace boundaries | Five application/package workspaces are present: Zuri API, core platform, MeBuMIP API, MeBuMIP web and Zuri web. Root `pnpm-lock.yaml` is committed; CI verifies both dependency resolution and a frozen install. |
| Identity and sessions | Login, password hashing, session lifecycle, refresh rotation, MFA, recovery and workspace/membership flows have source and automated test coverage. Production credentials, live mail delivery and deployed acceptance remain outstanding. |
| Tenant isolation | Membership-derived scope, role assignment, tenant-aware queries and cross-tenant integration tests are present. Production data and runtime acceptance remain outstanding. |
| RBAC / ABAC | Equality-only ABAC evaluator is deny-overrides and default-deny; unsupported operators do not grant access. Tenant and platform permission checks are enforced server-side. Continue reviewing every route and new permission as the API surface grows. |
| Approvals / break-glass | Approval state transitions, separation of requester and approver, bounded emergency permissions, scoped grants and transactional execution are present. Production operator runbooks and incident exercises remain outstanding. |
| Audit integrity | Audit signing, hash-chain/backfill and archive verification code/tests exist. Immutable external archive storage, retention/legal-hold policy and restore/recovery evidence are not established. |
| MAC secrets | Envelope encryption, KMS-wrapped data keys, AES-256-GCM, authenticated context, fixed service allowlists, metadata-only listing, version history, revocation and audited mutations exist in source. AWS OIDC/STS/KMS resources and live decryption remain unprovisioned/unverified. |
| MAC runtime configuration | Versioned runtime configuration, origin allowlists and workload-scoped secret delivery exist in source. The runtime fetch updates application process configuration; it does not mutate Vercel's native environment-variable store. Bootstrap dependencies remain outside the runtime store to avoid circular startup. |
| MeBuMIP API | Fastify API, auth/MFA, tenant membership, onboarding, infrastructure inventory, audit and runtime-secret consumption exist in source. Vercel serverless adapter has now been added; deployed runtime acceptance is still pending. |
| MeBuMIP web | The frontend contains dashboard, objectives, tenant/admin/session/security/infrastructure and customer-workspace surfaces. Meta connection and advertising/WhatsApp capabilities are intentionally deferred pending provider prerequisites. |
| Zuri OS web/API | Application shell, API, platform identity, session/workspace and administration foundation exist. Full business-product catalogue and MVP workflows are not complete merely because the platform foundation builds. |
| MAC / MAD boundary | Backend route families distinguish privileged MAC controls from read-only MAD overview. The MeBuMIP UI currently presents these as sections in a shared frontend shell; separate deployable UI boundaries have not been demonstrated. |
| OpenAPI / docs | Both OpenAPI contracts validate; route drift and MeBuMIP documentation mirror checks pass. Documentation is substantial but must continue to track actual implementation and production evidence. |
| CI / release | CI includes lockfile verification, high/critical dependency audit, MongoDB replica-set setup, both OpenAPI validations, route-drift, docs mirrors, lint, typecheck, tests and build. CodeQL runs separately. Browser-level end-to-end tests and enforced branch protection remain gaps. |


### MongoDB Atlas infrastructure snapshot — read-only audit

- Atlas project `6afe0c7872e93f70bd89c214` contains one cluster, `Cluster0`, on the **FREE** tier, AWS `EU_WEST_3`, MongoDB `8.0.39`, state `IDLE`. This is not a Production-capable dedicated cluster.
- The current database inventory is `zuri_demo`, `sample_mflix`, `admin` and `local`. Neither `zuri_os` nor `zuri_mebumip` exists in the verified inventory; application Production databases are therefore not established.
- The synthetic `zuri_demo` database has 3 users, 3 memberships, 2 tenants, 0 sessions and 1 demo-seed run. Key indexes were present on users, sessions, memberships, idempotency records, audit events, outbox events and auth rate limits. No user records, password hashes or secret values were read.
- Atlas reported 0 open project alerts at the time of this audit.
- Network access currently includes `0.0.0.0/0` (access from anywhere) and `41.210.144.10/32`. Database users include an `atlasAdmin` principal, runtime read/write principals scoped to `zuri_os`, two Preview read/write principals also scoped to `zuri_os`, and a demo read/write principal scoped to `zuri_demo`.
- **No network rule or database user was changed.** Removing `0.0.0.0/0` before confirming Vercel egress/private connectivity could disconnect every deployment. The two Preview users and broad admin principal require credential-owner inventory and planned rotation before revocation.

## 4. Open findings and release blockers

### P0 — Do not claim Production readiness

1. **AWS secret-vault infrastructure is not provisioned.** AWS OIDC provider, exact-subject IAM role, KMS key and least-privilege policies still need to be created and verified. The code path has not completed a live STS/KMS round trip.
2. **Production MongoDB is not established.** The known Atlas cluster is a FREE cluster; the `zuri_os` production database was not present in the last verified inventory. Do not promote the demo database or free cluster to Production.
3. **Production runtime configuration is not verified.** Vercel environment-variable inventory and runtime-log access returned 403 Forbidden. No secrets were read or changed. Vercel deployment checks can be observed through GitHub statuses, but the deployed application's health and authenticated paths cannot be accepted without runtime access.
4. **MeBuMIP Production secret readiness is incomplete.** Mail delivery, MFA encryption and audit signing must be provisioned in MAC and verified through the deployed readiness endpoint. The platform-owner bootstrap must be performed once through the protected operational process.
5. **Database network exposure needs remediation.** The last verified Atlas network inventory included `0.0.0.0/0`. Restrict this only after the actual Vercel egress/private-network strategy is verified, so a premature allowlist change does not break service.
6. **Backup and restore are not accepted.** A documented backup policy is not evidence of a successful restore exercise.

### P1 — Engineering and governance gaps

1. **Branch protection is disabled.** GitHub reports `main`, the PR base branch and the working branch as unprotected. A CODEOWNERS file now requests `@openpayglobal` review, but it is not enforceable until required-review and required-status-check rules are enabled by repository administration.
2. **Runtime acceptance evidence is missing.** Test `/health/live`, `/health/ready`, sign-in, MFA, invitation acceptance, workspace selection/switch, session revocation, audit verification and MAC runtime-secret refresh against the exact deployment. Vercel runtime logs, firewall configuration and Security Review findings currently return 403 through the connected account.
3. **No browser-level end-to-end suite is wired into CI.** Add deterministic browser tests for the highest-risk user journeys and authorization boundaries.
4. **MAC/MAD UI separation requires an explicit acceptance decision.** Backend authorization separates privileged MAC from read-only MAD; the current frontend is a shared shell with distinct sections. If separate applications/deployments are required, implement and test that boundary.
5. **Preview API origins are not yet first-class MAC configuration.** Preview frontends fail closed unless an explicit Preview API origin is configured, preventing accidental calls into Production. To make MAC authoritative across Preview too, add environment-scoped `previewApiOrigins` to MAC's versioned schema, admin UI and public runtime response, then remove the Preview-only Vercel override.
6. **Vercel-native environment synchronization is not implemented.** Current MAC delivery is a server-side runtime-config/secret-consumption pattern. It avoids redeployment for declared runtime-safe application settings, but does not write Vercel project environment variables. Do not describe the two mechanisms as equivalent.
7. **Meta provider integration remains deferred.** No live Meta credentials, verified business portfolio, app review, webhooks or provider acceptance are established. Objectives A–E remain in the approved scope; their live provider work must not be marked complete.
8. **External audit archive storage is not configured.** Select and test immutable storage, retention, legal hold, access controls and independent restore/verification.
9. **Security findings visibility is incomplete.** Dependabot and CodeQL automation are configured, but GitHub code-scanning alert details and Vercel Security Review findings could not be retrieved through the current connected access. Review the alerts in the owner account and remediate any findings; a successful CodeQL workflow is not proof of zero alerts.
### P2 — Operational completeness

- Verify production CORS origins and custom domains.
- Verify trusted proxy CIDRs and rate-limit source attribution.
- Run concurrency/replay tests for secret versioning, invitations, idempotency and refresh-token rotation under production-like MongoDB.
- Test graceful shutdown, cold starts, database recovery and index migration.
- Establish alerts, incident response, key rotation, credential revocation and operator access reviews.
- Verify demo seeding remains restricted to the synthetic `zuri_demo` database and is disabled outside approved preview use.
- Reconcile UI status labels with actual server evidence so planned or blocked modules are never presented as operational.

## 5. CI, security and deployment evidence at this checkpoint

- Source integration commit `11d3dd3d203669e0350be41b50f3540c350a3ad3`: push CI run `46349169972` and PR CI run `46349175285` passed the dependency audit, OpenAPI validation, route drift, docs mirror, lint, typecheck, tests and build. CodeQL run `46349170033` passed.
- Lockfile commit `194161b9bcb8bdf5327d7af2136cc769153e6b62` is on the PR branch. Exact-commit workflow-dispatch run `46349299034` passed all 16 CI steps, including a frozen install, high/critical dependency audit, lint, typecheck, tests and build.
- Latest PR head at this audit update is `9bb0790558af7c385161426fec353eac06769fd1`, which adds the owner CODEOWNERS file. Its push CI and CodeQL runs are still running; the immediately preceding exact code/lockfile checkpoint is green.
- Vercel checks on the latest PR head report `build-rate-limit` for all four projects. The last four-project deployment success remains the earlier `d30c414c2d3a6480ac41dc237374dcf05e671ed2` checkpoint; no newer deployment is claimed.
- Vercel runtime logs, project environment inventory, firewall configuration and Security Review findings returned 403 Forbidden. No runtime health, authenticated journey or live secret delivery is accepted.
- PR #18 remains open, draft and unmerged. No Production release is claimed.

## 6. Next execution order

1. Complete route-by-route authorization and tenant-scope review across both APIs, including the public runtime-config contract and newly bounded Zod request schemas.
2. Obtain owner-level GitHub administration to enable required reviews, CODEOWNERS and required CI/CodeQL checks on `main` and the integration branch.
3. Inspect the deployed MeBuMIP API and validate health/readiness and authenticated flows through an authorized runtime channel; current Vercel access returns 403.
4. Provision AWS OIDC/STS/KMS and a dedicated Production MongoDB cluster through authorized infrastructure access; test end-to-end secret delivery.
5. Design a verified Vercel egress/private-network path, then remove Atlas `0.0.0.0/0` and rotate stale Preview/admin database credentials without interrupting service.
6. Configure environment-scoped Preview API origins in MAC, immutable audit archive storage, backup/restore, browser E2E and operational acceptance.
7. Obtain owner approval before any Production promotion, paid infrastructure change or live Meta provider action.

**Original report created at `b4a413cd2031e5c388488df193a636b4d9b4f7ed`; infrastructure and execution-order evidence last revised at `38f40f22ca00cc171f6542240753b956b53940a7`. This is a rolling audit checkpoint, not a declaration that every planned Zuri OS product or every Production control is complete.**


## 30 November 2026 — follow-up whole-project audit

### Surfaces re-reviewed

Repository tree: 237 tracked files at this checkpoint. Focused review included:
- Zuri OS API authentication, global identity, workspace selection/switching, tenant membership validity and platform administration.
- MAC infrastructure inventory, runtime configuration, secret-vault delivery and secret metadata UI.
- MeBuMIP authentication/MFA, audit service, tenant invitations, customer onboarding, Meta OAuth and provider asset services.
- Core-platform ABAC, membership, audit, idempotency/outbox, session and tenant services.
- Zuri OS and MeBuMIP web surfaces, API view models and navigation.
- OpenAPI contracts, MongoDB indexes, CI workflows, integration tests and ecosystem documentation.

### Findings fixed in the candidate branch

| Finding | Correction | Verification still required |
|---|---|---|
| Replica-set CI advertised a Docker-only hostname | CI explicitly initiates the replica set with `localhost:27017` | Exact-head integration run |
| MeBuMIP integration suite used the wrong environment variable and could be skipped | Tests use `MONGODB_TEST_URI` with `MONGODB_URI` fallback | Confirm tests execute and pass on exact head |
| Custom global rate-limit logic was not obvious from individual route handlers | Added global MongoDB-backed limiter hooks and stricter route policies; tested 429 and concurrent counter creation | Exact-head CI; inline CodeQL review |
| Meta configuration was captured at route registration | Resolve provider services per request after MAC runtime-secret refresh; test configuration changes after route registration | Exact-head tests and live MAC rotation smoke test |
| OAuth callback query strings could appear in Fastify default request logs | Disable default request logging; retain explicit route-template-only response logging | Code review and deployed log inspection |
| Meta OAuth/asset foundation was missing from PR #18's integration snapshot | Ported Meta transport, OAuth state, token vault, connections, asset discovery, routes, tests, indexes and OpenAPI | Exact-head CI and provider integration acceptance |
| Customer workspace Meta control was a placeholder | UI now performs MFA step-up, OAuth start, connection listing, asset discovery and disconnect | Browser E2E and live Meta app prerequisites |
| MAC frontend API response models used unsafe `any` | Added explicit infrastructure/runtime and row view models | Exact-head typecheck |
| Tenant connection summaries returned wrong scope/timestamp fields | Project `grantedScopes` and connection creation timestamp | API integration tests |
| MeBuMIP route code imported audit helpers from the wrong module after audit-service separation | Added transaction-coupled audit helper to `audit-service.ts`; moved verification imports there | Exact-head typecheck/tests |

### Security reasoning recorded

- Platform workspace selection is a client choice only; the server independently rechecks active platform grants and active global identity before creating a platform session.
- A Meta provider denial query parameter is fail-closed: the one-time OAuth state is consumed and no connection/token is created.
- OAuth state is generated from 32 cryptographically random bytes (256 bits); the database lookup value is a domain-separated HMAC-SHA-256 keyed by the provider-managed state-hash secret. Raw OAuth state is not persisted. This is a keyed lookup digest, not a password hash.
- The custom rate limiter is deliberately MongoDB-backed to enforce shared budgets across horizontally scaled Vercel instances. It is not equivalent to a per-process in-memory limiter.

### Residual risks and release blockers

- PR #13, PR #14, PR #15 and PR #18 branch history remains divergent. Porting Meta modules reduces a feature gap but does not replace full semantic merge/reconciliation. Audit-chain continuity, CSRF/origin enforcement, MFA recovery, membership validity, platform-admin checks and core-platform services require combined regression acceptance.
- Exact-head CI and CodeQL were still running at the audit checkpoint. Older failures must not be reported as fixed until the latest commit's runs pass.
- No latest-SHA Vercel preview, production health check, alias/domain validation or runtime-secret rotation test is established. Production API module resolution and deployment access/rate-limit issues remain unresolved.
- Production KMS/OIDC and HSM custody, external immutable audit archive, email delivery, backup/restore, threat model, independent tenant-isolation review and disaster-recovery acceptance remain open.
- Meta OAuth and Page/Instagram asset discovery are a foundation only. No real Meta app/portfolio credentials or App Review approvals have been confirmed. Webhooks, publishing, inbox/comments, insights, ads, WhatsApp and third-party integrations remain unimplemented or gated.

**Conclusion:** this checkpoint records implementation and remediation work, not a passed security audit. No compliance certification, production readiness or completion claim is made.


## 30 November 2026 — infrastructure and regression follow-up

### Repository and CI

- Recursive tree inspection completed without truncation: 237 tracked files, including 130 TypeScript/TSX source files, 46 test files and 45 documentation files.
- Current work remains on `feat/mac-secrets-user-workflow-v2`; PR #18 is still draft and unmerged. The current change set has not been accepted as release-ready.
- The earlier MeBuMIP OAuth provider factory type error was corrected by making the state-hash secret provider-managed rather than caller-supplied. The customer OAuth callback assertion was aligned with the active customer-workspace route.
- OAuth state integration expectations now match the domain-separated keyed HMAC implementation; the tests no longer expect an unkeyed SHA-256 digest.
- The separate MeBuMIP Phase 1 workflow now pins checkout, pnpm setup, Node setup and the MongoDB image digest; checkout credentials are disabled and permissions are read-only.
- Platform admin integration coverage now enrolls MFA and performs session-bound step-up before testing privileged platform mutations. The prior test attempted the mutation after disabling MFA, while the route correctly denied the operation.
- MeBuMIP TOTP step-up still requires exact-head confirmation. The integration test now verifies that the persisted encrypted secret round-trips to the enrollment secret, checks cookie-session identity and uses a fresh TOTP time step. The latest CI run must confirm whether this resolves the 403.
- A previous Vercel API build on commit `7fda965` failed because the auth integration test redeclared `platformLogin`; the later source revision uses distinct variable names. No deployment for the latest candidate SHA has yet been verified.

### Vercel account inventory (read-only)

- Four linked projects are present: `zurios`, `zurios-api`, `zuri-mebumip` and `zuri-mebumip-api`. The retired duplicate `web` and `web-ojqo` projects were not found in this project inventory.
- The verified Zuri OS domains `zurios.vercel.app` and `zurios-api.vercel.app` are attached to their respective projects.
- Latest deployment metadata is Preview/non-Production. The Zuri OS frontend's latest deployment was READY on an earlier commit; the API's latest deployment was ERROR on an earlier commit. The latest MeBuMIP frontend/API deployment records were CANCELED; an earlier MeBuMIP API Preview was READY.
- No deployment for the latest candidate commit was found across the four projects at the time of inspection. No Production promotion or live health acceptance is claimed.
- Zuri OS project environment variables were scoped to Preview for the feature branch. No Production environment values were present. MeBuMIP frontend/API projects had no environment variables in the inspected inventory.
- Zuri OS project SSO protection is enabled with `all_except_custom_domains`; MeBuMIP project SSO protection is enabled for Preview. Do not change these access policies without explicit owner approval and a tested access plan.

### MongoDB Atlas inventory (read-only)

- The only Atlas project is `Project 0`, containing one unpaused Free cluster, `Cluster0`, on AWS `EU_WEST_3`, running MongoDB 8.0.39.
- The cluster has no open Atlas alerts. It is not a Production-grade backup/restore acceptance environment; Free tier does not establish the required Production backup/PITR guarantees.
- The Atlas network access list includes `0.0.0.0/0` (“Access from anywhere”). This is a critical exposure to remove after a verified Vercel static-egress/private-network path is in place; removing it before that could disconnect the application, so no change was made.
- Database inventory includes `zuri_demo` with 26 collections, `sample_mflix`, `admin` and `local`. The `zuri_os` database currently has no collections. No separate populated Production Zuri OS database was found.
- Database users include a broad `atlasAdmin` account, scoped `readWrite` runtime/Preview users for `zuri_os`, and a `readWrite` demo runtime user for `zuri_demo`. Rotate/restrict administrative access only after confirming the account owner and operational dependencies.

### Updated release blockers

1. Complete exact-head CI, including the TOTP and platform-admin regression tests, and CodeQL.
2. Obtain independent review and configure required branch protections on `main` and the integration branch; all inspected branches were unprotected.
3. Provision an approved paid/production MongoDB topology with backups/PITR, restrict Atlas ingress after Vercel egress is verified, and remove unused elevated database access.
4. Configure Production environment/secret delivery and verify MAC runtime fetch using workload identity; Preview-only Vercel variables are not Production acceptance.
5. Produce successful deployments for the latest candidate SHA and verify API readiness, frontend-to-API calls, custom-domain aliases and authenticated multi-workspace journeys.
6. Complete independent security acceptance, immutable external audit archive, backup/restore drill, browser E2E and operational monitoring.
7. Complete Meta prerequisites (portfolio, app credentials, App Review, webhooks) before claiming any of objectives A–E operational.

**This follow-up is a read-only infrastructure snapshot plus source/test remediation record. No Production data was modified, no Atlas network policy was changed, no Vercel environment secrets were read or altered, and no deployment was promoted.**


## 30 November 2026 — final regression corrections for this pass

- Found and fixed a real MeBuMIP MFA recovery-code defect: the MongoDB aggregation `$filter` referenced the variable as `$recoveryHash` instead of `$$recoveryHash`. This caused a valid recovery code to remain in the array and the route to report `MFA_CODE_INVALID`. The update now removes the matched hash and the integration test exercises one-time use/replay denial.
- The Zuri OS platform-admin integration test now respects the TOTP anti-replay invariant: enrollment consumes its TOTP step, login uses a fresh step, and privileged step-up uses a one-time recovery code. It no longer reuses an already-consumed TOTP value.
- MongoDB aggregation-expression review across the 26 non-test MeBuMIP API source files and 48 non-test Zuri OS API/core-platform source files found no other `$filter`, `$map` or `$reduce` expression sites.
- CI now installs strictly from the committed lockfile with `pnpm install --frozen-lockfile`; the previous automatic lockfile-write job and its `contents:write`/`actions:write` permissions were removed. CI and CodeQL now cancel superseded branch runs to reduce duplicate push/PR analysis.
- Exact-head validation for the latest workflow and MFA corrections is still running. The preceding run confirmed the MeBuMIP recovery-code regression was corrected, but the Zuri OS platform MFA anti-replay fixture still needed the final adjustment above. Do not treat the candidate as green until the latest run completes.


## 30 November 2026 — end-to-end audit continuation and MAC bootstrap correction

### Source and regression corrections

- Corrected Meta environment validators that had double-escaped digit and version regexes. Valid Meta App IDs and explicit `vN.N` Graph/Marketing API versions now pass parsing.
- Corrected MeBuMIP's strict platform-admin registration rate budget. A broader eight-attempt authentication policy had shadowed the intended stricter three-attempt policy; registration now reaches its strict policy.
- Corrected the MeBuMIP MFA recovery-code MongoDB pipeline: the `$filter` expression now references the aggregation variable as `$$recoveryHash`. The prior `$recoveryHash` referenced a document field and failed to remove the consumed code.
- OAuth state is now stored as a domain-separated HMAC using the Meta app secret, not an unkeyed SHA-256 digest. The raw state remains one-time, random and absent from logs/database records.
- Workspace-selection tests now request a fresh one-time challenge before choosing a second workspace. Platform MFA tests use distinct one-time recovery codes for login and privileged step-up, preserving the anti-replay control.
- The platform-admin authorization test now expects two denial audit events because it exercises two distinct denied membership mutations; the test does not suppress the audit requirement.
- MeBuMIP infrastructure status text now renders the actual backend lifecycle state instead of hardcoding every KMS item as “Provisioned”.

### Documentation integrity

- Re-audited the full documentation tree: 45 documentation files, all indexed from `docs/README.md`; no missing relative links or unindexed documentation files remain.
- Added the previously omitted Phase 1 Security Operations and Zuri OS Demo Accounts runbooks to the central index.

### Runtime configuration and deployment boundary

- Implemented a Production MeBuMIP database bootstrap path: the API obtains its own Vercel OIDC token, requests the MAC runtime snapshot before MongoDB initialization, validates the service-bound `mebumip-mongodb-uri` secret as a credentialed TLS Atlas SRV URI, then connects. The config schema permits a missing URI only for a Vercel Production function. Local Production still requires an explicit bootstrap URI.
- This source path is not yet operational: MAC secret delivery remains disabled until the AWS OIDC/STS/KMS envelope-encryption trust role and key are provisioned; no `mebumip-mongodb-uri` secret has been created. The MAC internal endpoint also requires an accepted production Vercel workload identity and reachable non-SSO-blocked endpoint.
- The MAC API itself still needs its own bootstrap `MONGODB_URI` before it can read its database-backed secret vault. It cannot fetch its own database URI from itself. The `zurios-api` Production environment must therefore receive its bootstrap MongoDB URI and required issuer/audience settings, or the architecture must add a separate external bootstrap secret provider.
- Read-only Vercel environment-name inventory: `zurios-api` has feature-branch Preview variables but no Production variables; `zuri-mebumip-api` has no project environment variables. The MeBuMIP bootstrap is designed to avoid project env variables once MAC delivery is enabled, but it has not been deployed or live-tested.
- Vercel deployment status remains separate from GitHub CI: the frontend Preview was READY on an earlier commit, the API Preview was ERROR on an earlier commit, and no deployment for the latest candidate SHA has been verified. No Production promotion was performed.

### Vercel KMS issuer verification and rotation

- The Vercel KMS list summary omitted nested signing-key and policy metadata. Individual issuer inspection confirmed four issuers, each with an active signing key and a Production project grant. The earlier inference that all issuers lacked keys/policies was incorrect and is superseded.
- A session-JWT and audit-event key rotation was initiated. New active keys are `4c3bb914-5e1a-4f35-8ee6-254ee81c2995` and `dcd4febe-dcb8-44c5-b05f-40cfebebdfec`; the previous keys are in the configured one-hour revocation grace period. MAC inventory source was updated to the new active key IDs. The source and CI do not prove that a deployed Production function has signed/verified with the new keys.

### External infrastructure still blocks acceptance

- Atlas remains a Free `Cluster0`; the database inventory contains `zuri_demo` but no populated `zuri_os` or `zuri_mebumip` database. The network access list still includes `0.0.0.0/0`. No Atlas users, data, cluster settings or network rules were changed.
- AWS KMS envelope encryption remains unconfigured. The MAC API has no verified AWS OIDC trust role/key identifiers in its Vercel environment inventory, so runtime secret delivery returns blocked and fails closed.
- The MAC runtime endpoint requires production Vercel OIDC claims and the MeBuMIP project is still protected by Vercel access controls. A live project-to-project OIDC request must pass before this bootstrap is accepted.
- Exact-head CI and CodeQL for the latest source are pending; do not mark this checkpoint green until both finish successfully. PR #18 remains draft and unmerged. No migrations, production deployments, Meta authorization or Atlas security changes were applied.

**Release status:** source fixes are committed; CI/deployment/Production acceptance remains incomplete. Continue from the latest PR #18 head and preserve the production safety gates above.


## 30 November 2026 — MAC bootstrap and signing-key rotation review

- MeBuMIP API Production bootstrap now calls `getVercelOidcToken()` through `@vercel/oidc` inside the active Function request context, rather than attempting to retrieve OIDC at module initialization or reading the raw token header directly. Routes are registered against a lazy MongoDB handle; the first request bootstraps the database before route execution. The API can validate and rotate its MongoDB client when MAC publishes a new `mebumip-mongodb-uri`, without a Vercel redeployment. In Production, failed/revoked MAC secret access clears runtime secrets, closes the database connection and returns 503. Preview may fall back only to its own isolated deployment URI when MAC is unavailable.
- The production database URI remains unavailable until MAC secret delivery is enabled. This requires the AWS OIDC/STS role, envelope-encryption KMS key and Production configuration. The Zuri OS API itself still needs a separate bootstrap connection to its control-plane database before it can read MAC; this is the unavoidable bootstrap trust root and must be provisioned securely outside the same MAC database.
- Vercel KMS per-issuer inspection confirms active signing keys and Production-only project-grant policies. Current active key IDs: user-session JWT `4c3bb914-5e1a-4f35-8ee6-254ee81c2995`; audit event signing `dcd4febe-dcb8-44c5-b05f-40cfebebdfec`; Zuri OS workload identity `75899278-1e19-4444-bec0-141dc4d17eb0`; MeBuMIP workload identity `5d401897-e851-438f-a56c-b28453aff756`.
- Previous user-session key `2900b63b-5eed-4689-8726-b05a4618967f` and previous audit key `da6060ee-9fda-4389-a652-281c256be6d2` are in the Vercel KMS `revoking` state. The new user-session/audit keys are active; application signing uses the issuer's active key and JWT verification uses its JWKS. MAC's static inventory has been updated to the active key IDs.
- The two custom workload-identity KMS issuers are provisioned but remain marked pending runtime integration; the current service-to-service runtime client uses Vercel's native OIDC token, not those custom KMS issuers.
- **Audit key-retention acceptance remains open:** `verifyAuditEventSignature` verifies against the issuer's live JWKS. After a previous key is fully revoked and removed from JWKS, old signatures may no longer verify unless the public key is retained in an independently trusted immutable archive. Do not claim durable historical verification until this retention/verification chain is implemented and tested. No Production deployment was present during this inspection, so the revoking key IDs are not expected to have signed Production audit events yet.
- Vercel's official OIDC documentation confirms that in Functions the token is supplied as the `x-vercel-oidc-token` request header and that `getVercelOidcToken()` must not be called at module scope. See <https://vercel.com/docs/oidc/reference>.


## 30 November 2026 — Vercel deployment configuration and release gate

- All four Vercel projects now explicitly expose system environment variables and use `corepack pnpm install --frozen-lockfile`. Their build commands are dependency-aware: `@zuri/web...`, `@zuri/api...`, `@zuri/mebumip-web...` and `@zuri/mebumip-api...`. These settings were saved successfully; they do not themselves deploy or promote an application.
- A fresh Vercel deployment could not be created: the team exceeded the Vercel `api-deployments-free-per-day` allowance (more than 100 deployments). Vercel returned HTTP 402 and a 24-hour retry window. The Vercel CLI fallback was unavailable in the working environment, so no further deployment attempts were made.
- Recorded Production deployment states at this checkpoint: `zurios` frontend Ready on an older 18 November commit; `zurios-api` Error (older build could not resolve `@zuri/core-platform`); `zuri-mebumip` Error (older pnpm 9.15.4 install failed with `ERR_INVALID_THIS`); `zuri-mebumip-api` Canceled. The source/build settings have been corrected, but fresh Vercel build/runtime acceptance remains unverified until the quota resets.
- The requested `zurios-api.vercel.app` alias is not attached to the `zurios-api` project. It must not be attached until a healthy Production API deployment is available. Existing SSO protections were preserved; no public-access policy was weakened.
- Exact-head source CI and CodeQL passed on `37a31f889847706314be27711bf7e4756d127360` (CI run `46503402601`, CodeQL run `46503402492`). Subsequent commits only update progress/audit documentation; their exact-head workflows must complete before treating the documentation commit as the current green head.


- Cross-project runtime access is now configured: Vercel OIDC team issuer mode is enabled for `zuri-mebumip-api` and `zurios-api`. The `zurios-api` Production deployment protection trusts issuer `https://oidc.vercel.com/openpayglobal` only when claims match the MeBuMIP API project ID, team owner ID, team audience and `environment=production`; the rule grants access to the target Production environment only. The MeBuMIP API sends the short-lived token using Vercel's trusted OIDC header. This is configuration-complete but awaits a fresh deployment/runtime smoke test after the daily deployment quota resets.
- The code now calls `getVercelOidcToken()` through `@vercel/oidc` inside the active Function request context; it no longer reads the raw request token header directly or calls the helper at module scope. Vercel documents the request-context requirement and short-lived token behavior at <https://vercel.com/docs/oidc/reference>; its Trusted Sources guidance documents cross-project authorization at <https://vercel.com/changelog/trusted-sources-for-deployment-protection>.


## 10 December 2026 — CI, pull-request and deployment re-audit

### Exact-head security and CI evidence

- Current PR #18 head observed: `b37da82f3aa74d5297e94b18bafc5e16d007604c`. The latest Full CI run `48515398861` failed in `pnpm audit --audit-level=high`; CodeQL run `48515398851` passed.
- The audit reports GHSA-qmhq-mh7j-xr7c / CVE-2026-126837. Affected MongoDB Node.js driver versions are `>=3.3.3 <7.8.0`; patched baseline is 7.8.0. The three direct workspace dependencies (`apps/api`, `apps/mebumip-api`, `packages/core-platform`) still declare `^6.12.0`, and the lockfile resolves `6.22.0`. The MeBuMIP Production bootstrap documented above expects an Atlas SRV URI, so the SRV validation issue is relevant. MongoDB's 7.8 release notes also identify a separate timeoutMS security issue; 7.9.1 contains later security fixes and 7.10 is listed in current driver release notes. Target a currently supported patched 7.x release, regenerate the pnpm lockfile, then run the full replica-set/typecheck/test/build/audit suite. Do not suppress the audit or only edit manifest ranges.
- No driver upgrade or lockfile change has been committed in this pass. A lockfile generated by pnpm and validated by frozen CI is required; do not hand-edit package resolution metadata.
- The MeBuMIP progress mirror mismatch was corrected on this branch in commit `b37da82`; the current CI run still fails only at the dependency audit job. Reconfirm the documentation mirror after subsequent edits.

### Pull-request dependency and release state

- PRs #8, #9 and #10 remain open against `main`; their respective CI runs `44560880781`, `44561018488` and `44562416114` passed on their recorded heads.
- Their recorded heads all descend from base `cf863dc5bc19e6e84114d21e863f329df393c9e6`, with shared early commits and divergent later work (OpenAPI/ABAC, shared design system, domain contracts). They are not independent clean patches. Reconcile the common lockfile/workspace history and verify each resulting merge commit before merging in dependency order.
- Vercel deployment statuses on those three PR heads are failed with the team's `build-rate-limit` response. PR #15's CI and MeBuMIP Phase 1 verification runs passed on its recorded head, but its Vercel deployment statuses also failed. PR #18 remains draft/open/unmerged. Do not merge or promote while required deployment checks are failing or exact-head security CI is red.
- On PR #18's current head, Vercel statuses observed: `zurios`, `zuri-mebumip` and `zuri-mebumip-api` succeeded; `zurios-api` failed. A green source CI is not a substitute for a successful API deployment and runtime smoke test.

### Zuri OS frontend alias / DNS incident

- Vercel confirms `zurios.vercel.app` is attached to the `zurios` project. The alias was reassigned to the existing READY Production deployment `dpl_32od5yks3VNj9EhM1JW5VLwt6XkN` (commit `e98e1b8f322149a36823bdba99d087f96a8b5a69`).
- This verifies the Vercel alias mapping only. Public recursive DNS resolution and browser reachability were not verified from the execution environment; do not mark the NXDOMAIN incident resolved until the owner confirms external resolver results and the page loads.

### Outstanding acceptance gates carried forward

1. Upgrade and lock MongoDB driver to a patched 7.x version; complete exact-head audit, replica-set tests, typecheck, tests and build.
2. Reconcile PRs #8–#10 as a shared dependency chain, then verify deployment checks and mergeability at each resulting head. Keep #15/#18 integration/security reconciliation separate until their dependencies are satisfied.
3. Restore a successful `zurios-api` deployment and test `/health/live`, `/health/ready`, login, MFA, invitations, multi-workspace selection/switching, session revocation and MAC runtime-config/secret refresh.
4. Verify public DNS for `zurios.vercel.app` from independent public resolvers; alias reassignment alone is insufficient evidence.
5. Preserve the previously recorded external blockers: Production Atlas topology/backups and restricted ingress, AWS OIDC/STS/KMS envelope encryption, trusted email delivery, immutable audit archive, branch protection/required reviews, browser E2E, backup/restore and independent security acceptance.
6. Keep Meta objectives A–E gated on real portfolio/app credentials, App Review, permissions, webhook verification and provider acceptance.

**Status:** rolling source and infrastructure audit only. CodeQL passed; current Full CI is blocked by a critical dependency advisory; production deployment/runtime acceptance remains incomplete.


### Vercel API build investigation — 10 December 2026

- Inspected the failed latest `zurios-api` Preview deployment for commit `29ea690e07618ac3d0b9eae13a9ee53668a8e228`. The deployment log identifies the immediate build failure: Vercel's outer build command used Corepack/pnpm 11.28.13, but the `@zuri/api` package build script spawned a nested bare `pnpm` command that resolved to Vercel's pnpm 11.22.0. The nested command rejected the repository's pinned `packageManager: pnpm@11.28.13`.
- Corrected `apps/api/package.json` build script to invoke `corepack pnpm --filter @zuri/core-platform build` explicitly, preserving the repository's pinned package-manager version. A repository-wide scan of all six workspace `package.json` files found no other nested `pnpm` invocations in package scripts.
- Fix commit: `bfa7b64e05c0551c29178634433c53930a59a606`. A fresh `zurios-api` Preview deployment was created for this exact commit: `dpl_6B6CZHjRKyGL29ySurBpfnJMCZa1`. At the time of this audit update, the deployment was still BUILDING and the CI/CodeQL runs were still in progress; no successful build is claimed yet.
- The independent critical MongoDB driver advisory remains unresolved. This build-script correction does not change package versions or the lockfile and does not fix the audit failure.


## Verified autonomous implementation continuation — 2026-12-10

### MongoDB driver security remediation
- PR #20 was squash-merged into the PR #18 feature branch. The three workspace dependencies (apps/api, apps/mebumip-api, packages/core-platform) now use MongoDB Node.js driver ^7.10.0, and the pnpm lockfile resolves the patched 7.10.0 release.
- The focused verification passed frozen install, high/critical dependency audit, MongoDB replica-set initialization, lint, typecheck, all tests and workspace build. PR #18's post-merge Full CI and CodeQL also passed on the first integrated source checkpoint.
- This is source/CI acceptance only; no production database URI was created or deployed.

### 6A authorization backfill
- PR #21 was squash-merged into the PR #18 feature branch.
- Added pnpm --filter @zuri/api abac:backfill; dry-run is the default, and writes require ABAC_BACKFILL_APPLY=true.
- The planner emits only user-scoped policies derived from active memberships, active RBAC roles and active platform grants. Inactive memberships/roles and revoked/empty grants are skipped. Policy actions are deduplicated and sorted.
- Added unit coverage and docs/architecture/ABAC-DEFAULT-DENY-ROLLOUT.md. The production backfill has NOT been executed; it remains a controlled maintenance task requiring backup, operator review and audit evidence.

### 6A.5 shared design system
- PR #22 was squash-merged into the PR #18 feature branch.
- Added @zuri/design-system with shared Card, Button, TextField, SelectField, Badge, Alert and EmptyState primitives, semantic design tokens and shared stylesheet.
- Zuri OS web wrappers now use the shared primitives. Server-side component tests pass. This is a foundation, not a WCAG 2.2 AA certification or a completed visual-regression/accessibility acceptance.
- The Vercel preview builds for this change were rejected by the team's build-rate-limit; the GitHub workspace build passed, but no preview browser acceptance is claimed.

### 6B–6D domain contract foundation
- PR #23 was squash-merged into the PR #18 feature branch.
- Added @zuri/domain-contracts with tenant command/event envelopes; integer-minor-unit money; milli-unit quantities; ERP journal, purchase-order, invoice and payment-allocation schemas; POS sale, tender, terminal, cashier-shift and refund schemas; and Inventory warehouse, movement, reservation, balance, valuation and reorder schemas.
- Arithmetic invariants use safe-integer boundaries and BigInt reconciliation for journal balancing, purchase-order/invoice/sale totals and inventory valuation. The contract package has 12 passing tests.
- Added docs/architecture/DOMAIN-ECOSYSTEM-CONTRACTS.md documenting ownership and implementation order. This package is a contract foundation only; ERP, POS and Inventory operational workflows are not yet implemented or production-ready.

### Exact verification evidence
- Design-system migration workflow run 48534690249: lockfile regeneration, dependency audit, replica-set startup, lint, typecheck, tests and build all passed.
- Final design-system verification run 48535236394: frozen lockfile install, dependency audit, replica-set startup, lint, typecheck, tests and build all passed.
- Domain-contracts migration workflow run 48536221786: lockfile check, dependency audit, replica-set startup, lint, typecheck, all 12 domain-contract tests, full workspace tests and build all passed.
- Final domain-contracts verification run 48536420921: frozen lockfile install, dependency audit, replica-set startup, lint, typecheck, tests and build all passed.
- The dependency audit no longer reports the previously blocking MongoDB driver advisory on the migrated branch.

### Current boundaries and remaining acceptance
- PRs #20–#23 are implementation increments merged into PR #18's feature branch only. They are not merges to integration or main.
- PR #18 remains draft/open. Its latest source head is undergoing fresh CI/CodeQL after the latest documentation and UI test-warning cleanup.
- Vercel preview deployments for recent UI/domain changes are blocked by the team's build-rate-limit (retry reported after 24 hours). No quota bypass or billing change was made.
- The Zuri OS production Atlas replica set, AWS KMS/STS secret delivery, email provider credentials, Meta app/provider approvals, public-domain/SSO decision and live Production runtime acceptance remain outstanding.
- The ABAC backfill has not been applied to production. The domain contracts do not enable business workflows. No Production promotion or production readiness claim is made.




### Inventory reservation boundary hardening — 10 December 2026

- A further source audit found that `reserveStock` validated available quantity but did not independently verify that the tenant-scoped warehouse existed and was active. Stock movement commands already enforced active warehouse status, so the reservation command had a weaker boundary.
- Added an active-warehouse lookup inside the reservation transaction, before any balance, stock-ledger, reservation, audit or outbox write. Missing or inactive warehouses now fail with `WAREHOUSE_NOT_ACTIVE`.
- Added MongoDB replica-set regression coverage proving a reservation against a missing warehouse is rejected and leaves no reservation, ledger entry or stock-balance side effect.
- Source commits: `5181065bf33d183ad120b53c5b19e0c422dd4921`, `1ff83943024313c1fac91be10c4f71e239e9817e`, `b0e878ef2eff841982f9a54728b48339fb2a895a`.
- Exact-head Full CI run [48642171932](https://github.com/openpayglobal/zurios/actions/runs/48642171932) passed lint, typecheck, replica-set integration tests and full workspace build. CodeQL run [48642171946](https://github.com/openpayglobal/zurios/actions/runs/48642171946) passed. CodeQL triage run [48642171969](https://github.com/openpayglobal/zurios/actions/runs/48642171969) reported 95 findings, 94 covered by the verified global rate limiter, 1 narrowly documented high-entropy reset-token hash false positive and 0 actionable findings.
- PR #26 remains draft and targets PR #18's feature branch. Its current head is 102 commits ahead and 12 commits behind that base; GitHub currently reports it mergeable, but the dependency branch still needs reconciliation after PR #18 is accepted. No merge or Production acceptance is claimed.
- The previously observed Vercel Preview deployment quota response (HTTP 402 `api-deployments-free-per-day`) remains a deployment blocker; no new deployment was claimed in this checkpoint.

**Status:** source fix and exact-head GitHub verification complete; dependency reconciliation and deployed/Production acceptance remain outstanding.




### Inventory release and reservation-expiry lifecycle — 10 December 2026

- Corrected the reservation release outbox event from `inventory.stock.reserved` to `inventory.stock.released`; contract event types now include both release and expiry.
- Added transactional `expireReservation` and bounded `expireDueStockReservations` processing. Due reservations release reserved quantities, append stock-ledger legs, transition to `expired`, and write audit/outbox events atomically.
- Added replica-set coverage for release-event identity, released stock balances, expiry state and stock restoration.
- Exact-head CI run [48674290783](https://github.com/openpayglobal/zurios/actions/runs/48674290783) passed lint, typecheck, replica-set tests and build. CodeQL [48674290821](https://github.com/openpayglobal/zurios/actions/runs/48674290821) passed. Security triage [48674290753](https://github.com/openpayglobal/zurios/actions/runs/48674290753) reported 95 findings, 94 covered by the global limiter, one documented high-entropy token-hash false positive and zero actionable findings. Lockfile migration verification [48674290761](https://github.com/openpayglobal/zurios/actions/runs/48674290761) passed.
- The bounded expiry function still requires a trusted scheduler/worker invocation; automatic scheduling and operational monitoring are not yet implemented.
- PR #26 remains draft and dependent on PR #18. Current comparison is diverged and remains 12 commits behind the PR #18 base; the ahead count changes as commits are added to this branch. Reconcile dependency ancestry before merge. No Production acceptance or fresh Preview deployment is claimed.

**Status:** source-level release and expiry settlement verified; scheduler integration, dependency reconciliation and deployed acceptance outstanding.

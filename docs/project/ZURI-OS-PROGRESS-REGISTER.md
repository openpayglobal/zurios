# Zuri OS — Implementation Progress Register

**Status:** In progress  
**Owner:** Zuri OS programme / platform engineering  
**Last updated:** 2026-12-10  
**Source branches:** `main` (PRs #15 and #25 merged); `feat/mac-secrets-user-workflow-v2` (PR #18, reconciled/draft); `feat/domain-services-v2-current-platform` (domain-service integration in progress)

## 1. Executive status

The identity-first, multi-workspace sign-in foundation is implemented and CI-verified. One global user identity can have multiple active tenant memberships. Sign-in verifies the user first; after required MFA, the API returns the user's authorized active workspace choices. Selecting a workspace issues a tenant- and membership-bound session. Switching workspace revalidates membership and revokes the previous session.

The public **Request Zuri OS** flow is now present in the PR #14 source branch. It is deliberately separate from the workspace chooser: a request is a human-reviewed platform-access enquiry and does not create an identity, tenant, workspace or membership. The public request feature is disabled by default and production enablement requires an HTTPS privacy-notice URL. The request queue and review API are permission-gated and audited. Approval means approval for follow-up only; provisioning and membership assignment remain separate operations.

The canonical ecosystem, product, architecture, UX, database, API and deployment documents are indexed under `docs/`, including ADR-005 for the global identity/multi-workspace decision, access-request privacy requirements and safe API/web `.env.example` templates. This register distinguishes source/CI evidence from Vercel deployment and production readiness.

## 2. Current delivery evidence

| Area | Status | Evidence |
|---|---|---|
| Ecosystem and product documentation | Implemented; CI-verified | Master execution plan, PRD, technical architecture, database blueprint, UX design system and ecosystem overview indexed in `docs/README.md` |
| Global identity and multiple memberships | Implemented; CI-verified | Identity-first login; authorized workspace choices disclosed only after credentials and required MFA |
| Workspace selection | Implemented; CI-verified | Short-lived, purpose-bound, single-use selection token; server validates active user, tenant and membership before issuing a session |
| Workspace switching | Implemented; CI-verified | Authenticated endpoint validates target membership, issues new tenant-bound session and revokes previous session |
| Membership validity and lookup | Implemented; CI-verified | Time-valid membership filtering and indexed user/status workspace lookup |
| Frontend workspace chooser | Implemented; CI-verified | Post-login chooser and active-workspace switcher |
| Public “Request Zuri OS” workflow | Implemented; CI-verified on PR #14 | Public form, non-enumerating 202 response, rate limiting, feature flag disabled by default, HTTPS privacy-notice requirement in production, platform review queue, audit/outbox; approval does not provision |
| Access-request privacy and retention | Draft; owner/legal decision required | `docs/compliance/ACCESS-REQUEST-PRIVACY-AND-RETENTION.md`; no production retention period is invented; legal controller and notice require confirmation |
| Multi-workspace and access-request integration coverage | Implemented; CI-verified on PR #14 | MongoDB replica-set integration suite covers multiple memberships, selection/replay/switch, no-user-creation on request, feature-flag off, rate-limit acknowledgement, privileged review and no membership auto-creation |
| Production deployment | Blocked | Latest Vercel build/deployment state remains subject to team build-rate limit; aliases must be rechecked before release |
| Production API configuration | Blocked | Production secrets and approved privacy notice/retention decisions must be configured by the owner; preview-only secrets are not copied to production |

## 3. CI verification

### PR #14 — Zuri OS foundation branch

Latest verified head commit: `9ac593036ca913f8185ec0c3a08318d98c128ffe`

- [Full monorepo CI run 44788969224](https://github.com/openpayglobal/zurios/actions/runs/44788969224) — **passed**.
- [MeBuMIP Phase 1 verification run 44788970413](https://github.com/openpayglobal/zurios/actions/runs/44788970413) — **passed**.
- Full CI passed MongoDB replica-set startup, both OpenAPI 3.1 validations, route-drift validation, product-document mirror consistency, monorepo typecheck, tests and build.
- MeBuMIP verification passed dependency installation, API typecheck/tests/build, web typecheck and web build; the workflow completed successfully.
- The public access-request routes consume validated `AuthConfig` values supplied by API startup rather than reading `process.env` independently. Tests cover enabled and disabled configurations, including hidden privacy URL and HTTP 503 when disabled.
- `pnpm docs:sync` and `pnpm docs:check` maintain the five mirrored MeBuMIP product documents; CI executes the check.
- PR #14 is open, non-draft and reported mergeable at this verification checkpoint. Review threads should be rechecked before merge.
- Regression coverage asserts that a public access request does not create a user, tenant or membership and that public auth configuration and request responses are not cached.
- These runs verify the exact head commit above. They do not establish a Vercel deployment, production configuration or production release.

### PR #13 — API/security branch

Head commit at this verification: `52e94d1c6b1a87d516cba9fdd64337463259199f`

- [Full monorepo CI run 44742226521](https://github.com/openpayglobal/zurios/actions/runs/44742226521) — passed.
- [MeBuMIP Phase 1 verification run 44742226473](https://github.com/openpayglobal/zurios/actions/runs/44742226473) — passed.

These CI results apply to the exact named commit. They verify source, type, contract, test and build checks; they do not prove Vercel has deployed the commit or that production credentials are configured. The full MeBuMIP documentation set is now mirrored under `docs/products/zuri-mebumip/` and indexed by `docs/README.md`.

## 4. Canonical Vercel topology

| Role | Project | Intended domain |
|---|---|---|
| Frontend | `zurios` | https://zurios.vercel.app |
| API | `zurios-api` | https://zurios-api.vercel.app |

Duplicate projects `web` and `web-ojqo` have been deleted by the owner and are retired.

### Observed state

- The previously inspected `zurios.vercel.app` alias pointed to an older preview deployment, not a verified production deployment of the current source.
- The `zurios-api.vercel.app` domain was attached and verified, but the previously inspected alias lookup returned 404 because there was no READY API deployment to receive the alias.
- Vercel's GitHub commit checks currently report `build-rate-limit` for both `zurios` and `zurios-api`. A fresh Vercel API inspection on 2026-11-20 also returned HTTP 403 `forbidden` for deployment listing and alias lookup. This is an account permission/quota blocker, not evidence that the deployments are healthy or unhealthy. No authorized CLI fallback is available in the connected environment. Recheck with a Vercel team operator after build capacity and access are restored; do not infer deployment success from GitHub CI.

### Environment configuration

- Frontend project environment-variable list was previously empty; the frontend has a public API URL fallback to `https://zurios-api.vercel.app`.
- API production environment was previously observed with no configured variables.
- Existing API secrets were preview-only and branch-scoped. They must not be copied into production or broadened to other branches.
- Production API startup requires at minimum `MONGODB_URI`, `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_SECRET`, `MFA_ENCRYPTION_KEY`, `NODE_ENV=production`, `MONGODB_DATABASE` and an exact `CORS_ORIGINS` allowlist.
- Public access requests must remain disabled until the approved HTTPS privacy notice and owner-approved retention/controller decisions are in place. Configure `ACCESS_REQUESTS_ENABLED=true` only after those release gates; do not set this flag merely to make the button visible.

## 5. External ecosystem reference

The owner supplied [ODEI-Multi-Ecosystem](https://github.com/infoedutechos/ODEI-Multi-Ecosystem). The connected GitHub account previously returned 404 for that repository, so its private or inaccessible contents have not been assumed. The current Zuri OS documentation has been assembled from accessible Zuri repository specifications and explicit owner requirements.

To reconcile ODEI-specific product modules, workflows, user roles, workspace onboarding and acceptance criteria, repository access must be granted to the connected GitHub integration or the reference repository must be made accessible.

## 6. Remaining work and release gates

1. Reconcile the complete ODEI ecosystem product catalogue and requirements once access is granted.
2. Obtain legal/product-owner approval for the public access-request privacy notice, data controller, retention schedule, deletion authority and requester communication workflow.
3. Add end-to-end browser tests for sign-in, MFA, no-workspace state, multiple-workspace selection, switching, expired/replayed selection, public access request and logout.
4. Configure production API environment variables using owner-provided secrets and least-privilege database credentials.
5. Recheck Vercel build capacity and project/domain settings; do not create paid recurring spend unless explicitly approved.
6. Deploy and verify the latest frontend and API commits; confirm both aliases, API health/readiness, CORS, authentication, workspace isolation and runtime logs.
7. Keep public access requests disabled until privacy and retention gates are approved and implemented.
8. Promote to production only after the end-to-end release gate passes and the owner approves.

## 7. Status language

- **Implemented:** code exists.
- **CI-verified:** the named workflow passed on the exact commit.
- **Deployed:** a Vercel deployment artifact exists.
- **Production-configured:** production secrets and infrastructure controls are configured and verified.
- **Complete:** all approved acceptance criteria and release gates pass.

At this checkpoint, the identity-first multi-workspace foundation and PR #14 public access-request workflow are **CI-verified** on their recorded commits. The Zuri OS production deployment and production public-access enablement are **not complete**.

**Ecosystem documentation index expansion (2026-11-20):** audited the complete `docs/` tree (33 files) against `docs/README.md`. Added direct index entries for all previously unlisted platform foundation/Deliverable 6A specifications, event contracts, acceptance criteria, governance/release gates and the audit archive provider comparison. The authoritative index now exposes these engineering documents without requiring users to discover paths manually. CI verification for this documentation-only update is running; do not treat it as verified until the exact resulting commit's workflow succeeds.

**Pull-request integration risk review (2026-11-20):** PR #13 (draft API/security hardening) and PR #14 (foundation/product integration) are both open and currently reported mergeable, with no unresolved inline review threads at this inspection. Their changed-file sets overlap in 38 paths, including API authentication, MeBuMIP API configuration/services, web application panels, CI workflows and shared documentation. This is a material integration dependency: do not merge either PR independently or assume GitHub's mergeable flag proves semantic compatibility. Reconcile the overlapping implementations against the latest branch heads, preserve PR #13's additional security controls where not already superseded, then run the full CI and security acceptance suite on the combined candidate before merging. PR #13 remains draft; no merge or production action was taken.

**External standards and Meta version research refresh (2026-11-20):** rechecked official Meta, NIST and OWASP primary sources. The Meta Graph API landing page and Platform Versioning guide now identify v27.0 as latest, while the versions changelog still lists v26.0 as its latest Graph API table entry and v25.0 for Marketing API; the docs explicitly record this source synchronization discrepancy and require endpoint-level compatibility verification instead of hardcoding a version. Updated the security engineering reference set to include NIST SP 800-63-4 / SP 800-63B-4 and OWASP ASVS 5.0.0. These are design/test references, not certification or compliance claims. Official references: https://developers.facebook.com/docs/graph-api/ ; https://developers.facebook.com/docs/graph-api/guides/versioning ; https://developers.facebook.com/docs/graph-api/changelog/versions/ ; https://www.nist.gov/publications/nist-sp-800-63-4-digital-identity-guidelines ; https://csrc.nist.gov/pubs/sp/800/63/B/4/final ; https://asvs.owasp.org/ .

**Vercel API build diagnosis and tenant-document type correction (2026-11-20):** inspected actual Vercel deployment metadata and build events rather than attributing all failures to build-rate limits. A recent PR preview build on commit `d03c91a5e669427e6299747fb96833afa51464c2` failed in `packages/core-platform/src/tenant-service.ts` because the inferred provisioning object did not satisfy MongoDB's `OptionalId<TenantDocument>` shape (required tenant fields were inferred optional). Corrected the service to retain the runtime Zod validation while explicitly typing the validated input and persisted `TenantDocument`; this is commit `97fff94ba949068992f75ad93fd3c909a0adb7e9`. Full monorepo CI run [44790014410](https://github.com/openpayglobal/zurios/actions/runs/44790014410) passed OpenAPI validation, route drift, documentation mirror checks, typecheck, tests and build on that fix commit. MeBuMIP run [44790014662](https://github.com/openpayglobal/zurios/actions/runs/44790014662) passed API typecheck/tests/build and web typecheck/build; workflow cleanup was still running at last inspection. Added explicit integration assertions for tenant slug, legal/display names, locale, currency and timezone defaults in commit `1d5d077660e1361aa51819b13c20a6d3d30877bc`; exact-head full CI and MeBuMIP workflows are running and must pass before this regression addition is marked verified.

**Vercel deployment blockers distinguished (2026-11-20):** the current production API deployment `dpl_GnYxjtsWgTVxhMJkRH55vYoHDjQm` on older branch `fix/vercel-pnpm-node22` is `ERROR` with `module_not_found` for `@zuri/core-platform`; a newer feature-branch preview deployment on commit `d03c91a5e669427e6299747fb96833afa51464c2` failed on the tenant-document typing error described above. The frontend production deployment is `READY` but still serves older main commit `e98e1b8f322149a36823bdba99d087f96a8b5a69`. Vercel has not yet returned a deployment for the corrected commit `97fff94...` or regression-test commit `1d5d077...`; no production deployment or promotion is claimed. Recheck after Vercel processes the new commit, then investigate any remaining workspace-resolution or project-root configuration issue independently.

**Tenant provisioning type regression verification (2026-11-20):** the explicit `TenantDocument` type boundary and expanded MongoDB replica-set assertions for tenant slug, legal/display names, locale, currency and timezone defaults are committed in `1d5d077660e1361aa51819b13c20a6d3d30877bc`. Full monorepo CI [44790130954](https://github.com/openpayglobal/zurios/actions/runs/44790130954) completed successfully on that exact commit, including OpenAPI checks, route drift, docs mirror check, typecheck, tests and build. The API typecheck, tests and build also passed in MeBuMIP run [44790131002](https://github.com/openpayglobal/zurios/actions/runs/44790131002); its web checks were still progressing at the time of the update. The subsequent documentation/progress commit is `56ad23efd08dbb970c1cd5bb3cd1e4e29f2686fe`; its exact-head CI and MeBuMIP workflows are running separately. This verifies the source correction in CI, not yet a Vercel preview deployment.


**Latest exact-head verification and integration checkpoint (2026-11-20):** PR #14 head is now `0152eb2e790e551ce5a7dee82789660a664a9d2c`. Both required GitHub Actions workflows have completed successfully on this exact commit: [Full monorepo CI #44790417888](https://github.com/openpayglobal/zurios/actions/runs/44790417888) and [MeBuMIP Phase 1 verification #44790417922](https://github.com/openpayglobal/zurios/actions/runs/44790417922). Full CI passed MongoDB replica-set setup, both OpenAPI 3.1 validations, route-drift validation, documentation mirror consistency, monorepo typecheck, tests and build. MeBuMIP verification passed API typecheck/tests/build and web typecheck/build. The root Node engine is constrained to `>=22.12.0 <23` to prevent Vercel from selecting Node 26 when project settings specify Node 22. PR #14 remains open, non-draft and mergeable; PR #13 remains open and draft at head `52e94d1c6b1a87d516cba9fdd64337463259199f`. Latest inline review-thread checks returned zero threads on both PRs. The PR heads are not yet integrated: the previously audited 38 overlapping paths remain an explicit reconciliation gate, and no merge was performed.

**Deployment access recheck (2026-11-20):** an exact-SHA preview/deployment inspection for `0152eb2e790e551ce5a7dee82789660a664a9d2c` was attempted, but the connected Vercel API returned HTTP 403 `forbidden` on deployment listing. This is an authorization/access failure, not a build result. The earlier recorded Vercel build-rate-limit checks and older production API `module_not_found` failure remain distinct historical signals; neither can be declared resolved from GitHub CI. No successful latest-commit Vercel preview, API health check, alias verification, production configuration or promotion is established. A Vercel team operator must restore authorized deployment visibility/build capacity or provide an authorized CLI session before deployment can be verified. Keep production release blocked.


**Current branch-overlap reinspection and audit-chain reconciliation gate (2026-11-20):** refreshed the complete changed-file lists from both open pull requests: PR #13 changes 54 paths, PR #14 changes 73 paths, and the current intersection is **39 paths** (the earlier 38-path figure was from a prior snapshot). Focused source inspection found a semantic audit-integrity difference that must be resolved before integration: PR #13's `apps/mebumip-api/src/audit-service.ts` allocates sequence numbers and appends events in MongoDB transactions, links each event to its predecessor hash, signs the canonical event hash with a versioned key ID, verifies chain continuity/signatures and provides dry-run-first bounded legacy backfill. PR #14's `apps/mebumip-api/src/security.ts` contains versioned event signing and sequence allocation, but its inspected append path increments the counter and inserts the event without the same transaction-scoped predecessor-hash chain. This must not be treated as equivalent. Preserve and reconcile PR #13's stronger transactional, predecessor-linked chain while retaining PR #14's keyring rotation, export-manifest, platform-admin, password-recovery, CSRF and access-request work; add regression tests for concurrent appends, rollback, tampering, key rotation and legacy compatibility on the combined candidate. Cookie/CSRF code exists on both branches but differs and also requires a deliberate combined review. No branch merge was performed.

**Progress-register commit CI (2026-11-20):** the register update commit `947967863d1fbf7ab2a6b1fc5da171264ccd8c8e` passed [Full monorepo CI #44791315639](https://github.com/openpayglobal/zurios/actions/runs/44791315639), [MeBuMIP Phase 1 verification #44791315402](https://github.com/openpayglobal/zurios/actions/runs/44791315402), and the duplicate push-triggered MeBuMIP run [#44791303955](https://github.com/openpayglobal/zurios/actions/runs/44791303955). The GitHub commit status nevertheless reports Vercel deployment checks failed for both projects with the explicit message `Deployment rate limited — retry in 24 hours`; this is separate from successful CI and remains a release blocker.


**Final verification of latest register/risk update (2026-11-20):** commit `7ca6aa31d49c59c1582ba8d434a447736a59144f` completed successfully in [Full monorepo CI #44791610085](https://github.com/openpayglobal/zurios/actions/runs/44791610085) and [MeBuMIP Phase 1 verification #44791610046](https://github.com/openpayglobal/zurios/actions/runs/44791610046). Full CI completed OpenAPI validation, route drift, docs mirror check, typecheck, tests and build; MeBuMIP completed API typecheck/tests/build and web typecheck/build. Duplicate push-triggered MeBuMIP run [#44791596306](https://github.com/openpayglobal/zurios/actions/runs/44791596306) also passed. The current branch head's code and documentation changes are therefore CI-verified. This does not clear Vercel's separate build-rate-limit statuses, the 403 deployment-inspection restriction, production API module-resolution history, or the audit-chain integration gate.


**Workspace membership validity enforcement (2026-11-20):** focused authorization review found that the PR #14 branch's workspace listing, workspace selection, workspace switching, tenant-specific password login and tenant-bound MFA completion accepted memberships based on `status: active` without enforcing optional `validFrom`/`validUntil` bounds. Added a shared active-membership-window filter to all five paths in `apps/api/src/platform/auth-service.ts` (fix commit `5b8a2b7df156c2e2969672949575775071063b08`). Expanded `apps/api/src/platform/auth.integration.test.ts` to create expired and future-dated memberships, verify neither appears in workspace choices, reject selection of either, reject expired tenant-specific login, and verify a rejected switch to an expired membership does not revoke the user's existing valid session (test commits `9c1ef265c666f3f226091561d950ce9405d86893` and `48dbc319ffee4db8360473dfb61e3fe576ab2321`). Exact latest code/test commit `48dbc319ffee4db8360473dfb61e3fe576ab2321` passed [Full monorepo CI #44792188614](https://github.com/openpayglobal/zurios/actions/runs/44792188614) and [MeBuMIP Phase 1 verification #44792188600](https://github.com/openpayglobal/zurios/actions/runs/44792188600). Full CI completed typecheck, tests and build; MeBuMIP completed API typecheck/tests/build and web typecheck/build. This correction closes the time-validity gap in those API paths. It does not resolve the separate PR #13/#14 audit-chain reconciliation or Vercel deployment-rate-limit blockers.


**Security-branch unique-file inventory (2026-11-20):** a full changed-path comparison shows 15 PR #13-only changed paths in addition to the 39 overlaps. They include the MeBuMIP audit-chain backfill/export/verification CLIs and backfill tests; auth-lifecycle and tenant-member integration tests; the Phase 1 security operations runbook; and changes to core-platform ABAC, audit, feature-flag, idempotency, membership, organization and RBAC services. These core-platform files exist in PR #14 but have different branch contents; the PR #13 changes therefore require semantic diff/reconciliation rather than assuming the paths are missing or identical. The MeBuMIP backfill CLI and auth-lifecycle integration test files are absent from PR #14's current tree. Integration acceptance must preserve the dry-run-first legacy audit backfill, archive verification, concurrent/atomic bootstrap and refresh-replay tests, invitation delivery/revocation behavior, and the additional core-platform authorization/idempotency changes. No independent PR merge or silent omission of these security-branch-only changes is acceptable.


**PR #13 / PR #14 integration acceptance plan (2026-11-20):** added [PR13-PR14-SECURITY-INTEGRATION-ACCEPTANCE.md](../operations/PR13-PR14-SECURITY-INTEGRATION-ACCEPTANCE.md) and indexed it in [docs/README.md](../README.md). The plan records the divergent branch history, the 39 overlapping paths, capabilities that must be preserved from each PR, mandatory semantic reconciliation for audit-chain/keyring, cookies/CSRF, identity/workspace and core-platform services, and a concrete concurrency/rollback/tampering/tenant-isolation regression matrix. It explicitly prohibits blind merging, production migration/backfill apply, public-intake activation or deployment without separate approvals. Documentation commit `bc44a513f68b1ae4a517b563ff5b0cb4bb236d75` created the plan; index commit `4f9e0731685a3d8d09eb60401042d147f0a71ec8` indexed it. Exact-head CI for the index commit has not yet been observed; do not mark this documentation increment CI-verified until the corresponding workflows complete.


**Cookie CSRF Origin hardening (2026-11-20):** source review found that the PR #14 MeBuMIP API checked the CSRF cookie/header and token-derived value for unsafe cookie-authenticated requests but did not enforce the request Origin. Updated `apps/mebumip-api/src/auth.ts` to require an explicit exact-match Origin in configured `corsOrigins` for unsafe cookie-authenticated requests. Updated the MongoDB-backed integration test to reject missing and hostile Origin values, accept the configured development Origin, and include Origin in the subsequent MFA cookie step-up. Commits: `7141cd02c4ba445e2bbfb7f7b338dd2ab1906030`, `7377310f2c915add94b87b1b47739696486bf3aa`, `57206a26311d9b9ff455984f8f8fc6e2f34f2c49`. Verification subsequently completed successfully on code/test head `0fc31fb9d91c2bd3be27cb227871c5bb5629257a`: full monorepo CI run [44865289761](https://github.com/openpayglobal/zurios/actions/runs/44865289761) passed (replica-set startup, OpenAPI validation, route drift, docs mirror check, typecheck, tests and build), and MeBuMIP Phase 1 run [44865289773](https://github.com/openpayglobal/zurios/actions/runs/44865289773) passed (API typecheck/tests/build and web typecheck/build). These runs verify the code/test changes; this progress-register-only follow-up commit itself must not be described as tested until its triggered checks complete. The integration acceptance plan now records this hardening and its release verification gate.


## 30 November 2026 — whole-repository audit and integrated implementation checkpoint

**Working candidate:** PR #18 branch `feat/mac-secrets-user-workflow-v2`, exact source head at this register update: `0f4f7f111bf2a4d5f427461463b644e33464c856`. The repository tree currently enumerates 237 tracked files. Review covered the API/authentication and workspace paths, platform administration and MAC runtime-secret delivery, MeBuMIP API and customer workspace, Meta provider modules, core-platform services, frontend surfaces, integration tests, OpenAPI contracts and ecosystem documentation. This is a source-level engineering audit, not an independent security certification or production acceptance.

### Implemented in the current candidate

1. **Global identity and customer workspace**
   - CustomerWorkspace is wired into the MeBuMIP app, reads active memberships from the authenticated API, selects the callback tenant only if it is in the authorized membership list, and supports business profile, team membership and invitation flows.
   - Tenant profile mutation and audit append use a single MongoDB transaction. Team invitations require a recent MFA step-up.
2. **Meta Objective A foundation**
   - Ported the latest PR #14 Meta Graph API client, OAuth state, token vault, OAuth service, connection lifecycle, asset discovery, routes and associated tests into the PR #18 candidate.
   - Registered Meta routes, added tenant-scoped MongoDB uniqueness/TTL indexes and OpenAPI contracts, and added strict per-operation rate-limit budgets.
   - Customer workspace now starts the real OAuth flow after MFA step-up, returns to the authorized workspace, lists connections, discovers Facebook Pages/linked Instagram Business accounts and supports MFA-protected disconnect.
   - MAC-delivered Meta credentials are resolved per request after runtime-secret refresh; routes do not capture startup configuration. Fastify default request logging is disabled because OAuth callback query strings contain one-time codes/state.
3. **MAC runtime secret control**
   - Added Meta app ID/secret, redirect URI, webhook verification token, Graph/Marketing API versions, Login Config ID and a dedicated Meta token keyring to MAC runtime delivery.
   - Partial Meta secret snapshots fail closed. The dedicated token keyring must be distinct from MFA encryption and audit-signing material. Readiness output is metadata-only.
4. **API abuse controls**
   - Added a MongoDB-backed distributed global rate limiter to the Zuri OS API and strengthened MeBuMIP route budgets for login, MFA, Meta OAuth, asset discovery and connection revocation.
   - Added tests for 429 responses and concurrent first-counter creation races.
5. **CI test-infrastructure repair**
   - Diagnosed replica-set integration failures caused by MongoDB advertising its container hostname to tests running on the host. The CI workflow now initializes the replica set with `localhost:27017`.
   - Corrected the MeBuMIP integration test to use `MONGODB_TEST_URI` (with `MONGODB_URI` fallback), so the database-backed auth/invitation/tenant-isolation suite is no longer silently skipped in CI.
6. **Documentation and contract coverage**
   - Added Meta Graph API client/integration guides and indexed them in `docs/README.md`.
   - Updated MeBuMIP progress, customer journey and MAC secret-management documentation. Synchronized the product progress mirror.
   - Expanded the MeBuMIP OpenAPI contract for OAuth, connection and Page/Instagram asset routes.

### Audit findings and corrections recorded

- Removed unsafe `any` annotations from the platform workspace-selection path, MeBuMIP reply helpers, core-platform integration fixtures and the MAC frontend's API view models.
- Corrected the customer connection projection to use granted scopes and connection creation timestamps.
- Fixed request-scoped Meta configuration resolution so MAC rotation/revocation takes effect without a redeployment; added a route-level regression test.
- Added explicit comments and tests for the platform workspace authorization recheck, fail-closed provider-denial branch and SHA-256 digest of 256-bit random OAuth state. The latter is a high-entropy one-time bearer state, not a human password.
- Preserved audit transaction semantics by adding `withAuditTransaction` to the MeBuMIP audit service and importing audit verification from the correct audit-service module.

### CI and deployment state

- Earlier exact-head CI failures exposed issues in sequence: MongoDB replica-set hostname, skipped integration suite, Meta route typing/imports, malformed rate-limit path matching and incomplete MAC infrastructure response types. Corrections are committed; do not treat an earlier green CodeQL run as evidence that the current head's full CI passes.
- Exact-head CI and CodeQL for `0f4f7f111bf2a4d5f427461463b644e33464c856` were **in progress** at this update. Record them as verified only after both workflows finish successfully.
- No Vercel deployment for the latest candidate SHA has been verified. The previously observed production API `module_not_found` deployment and Vercel deployment visibility/rate-limit restrictions remain separate blockers. GitHub CI success does not establish a Vercel build, live health check, alias correctness or production readiness.
- PR #18 remains open; PR #13 and PR #14 remain separate open branches. No merge, migration apply, production promotion or live Meta authorization has been performed.

### Remaining acceptance gates — do not mark complete

- Exact-head full CI, MeBuMIP CI and CodeQL; resolve all current inline security review threads based on code evidence and test results.
- Semantic reconciliation of the latest PR #13/#14 changes with PR #18. PR #14's current head and the PR #15 integration base have diverged substantially; Meta-specific files have been ported, but the entire branch histories must not be assumed equivalent. Preserve the stronger audit chain, MFA/session, CSRF, authorization and core-platform changes.
- Vercel preview builds for both `zurios` and `zurios-api`, Node 22 verification, production API module resolution, health/readiness checks, domain/alias verification and runtime-secret refresh/rotation smoke tests.
- Independent production KMS/OIDC role and key custody validation; verified email delivery; immutable external audit archive; backup/restore and disaster-recovery drill; threat-model and tenant-isolation acceptance.
- Meta Business Portfolio/developer app creation, business and domain verification, App Review/Tech Provider approvals and real credentials. Webhook verification/inbox/replay, publishing, inbox/comments, insights, advertising, WhatsApp and external integrations remain outstanding. Meta Objective A is not complete; Objectives B–E remain phase-gated.

**Status rule:** implementation present is not the same as CI-verified, deployed, production-configured or complete. Keep the release blocked until each named gate is independently verified.


### PR #13 / PR #14 changed-path recheck — 30 November 2026

The current GitHub changed-file inventory reports 54 paths in PR #13 and 122 in PR #14, 53 shared paths and one PR #13-only path (`apps/mebumip-api/src/audit-service.ts`). That path is included in PR #14 and the PR #18 candidate tree; all 54 PR #13 changed paths are present in the candidate tree. This supersedes the older 15-path PR #13-only count. Path presence does not prove semantic equivalence; overlapping auth/MFA/CSRF/audit/core-platform code still requires regression review.


## 30 November 2026 — holistic source and infrastructure continuation

### Completed in source on the current feature branch

- Corrected Meta app ID and Graph/Marketing API version regexes that were rejecting valid configuration.
- Fixed strict platform-admin registration rate-budget precedence so the three-attempt policy is not shadowed by the broader eight-attempt policy.
- Fixed the MeBuMIP MFA recovery-code MongoDB aggregation variable from $recoveryHash to $$recoveryHash, restoring one-time recovery-code consumption.
- Reworked OAuth state storage to use a domain-separated HMAC keyed by the Meta app secret; no raw state is stored or logged.
- Corrected workspace-selection integration tests to use fresh one-time selection challenges and distinct recovery codes for MFA login and privileged step-up.
- Corrected the platform-denial audit assertion to expect both denied mutations to be recorded.
- Added MeBuMIP Production database bootstrap from the MAC runtime endpoint using the function's own Vercel OIDC identity. The URI is service-bound, Atlas-SRV-only, credentialed, TLS-required, and never logged.
- Updated MAC infrastructure inventory to display the current KMS signing key IDs and actual lifecycle states rather than hardcoding “Provisioned” for every item.
- Re-indexed all 45 documentation files; the docs/README.md index has no missing relative links or unindexed documentation files.

### Infrastructure evidence — read-only except KMS rotation

- Four Vercel KMS issuers have active signing keys and Production project grants. The session JWT and audit signing issuers were rotated; new active key IDs are 4c3bb914-5e1a-4f35-8ee6-254ee81c2995 and dcd4febe-dcb8-44c5-b05f-40cfebebdfec. The old keys are in the configured one-hour revocation grace period.
- The Vercel KMS summary list omitted nested key/policy data; detailed issuer inspection confirmed existing keys and grants. No new project grants were created.
- zurios-api currently has Preview-scoped feature-branch environment variables but no Production environment variables. zuri-mebumip-api has no project environment variables. The MeBuMIP source bootstrap can fetch mebumip-mongodb-uri from MAC, but the MAC AWS KMS envelope vault is not configured and no such secret has been registered.
- The MAC API itself still needs its own bootstrap MongoDB URI and required JWT issuer/audience settings before it can read the database-backed MAC vault.
- Atlas remains a Free cluster; there is no populated zuri_os or zuri_mebumip database, and the network access list still contains 0.0.0.0/0. No Atlas changes were made.

### Verification and release state

- The exact latest source head is subject to fresh CI and CodeQL verification. Previous runs exposed the test issues recorded above; do not reuse an earlier green result as proof for the latest commit.
- The frontend Preview was READY on an earlier commit; the API Preview was ERROR on an earlier commit. No Vercel deployment for the latest candidate head has been verified.
- PR #18 remains draft and unmerged. PR #15 remains the integration branch for the PR #13/#14 reconciliation. No PR merge, production promotion, Atlas migration, Meta authorization or provider credential creation was performed.
- Remaining release gates: exact-head CI/CodeQL; successful API/frontend previews and live health checks; AWS OIDC/STS/KMS provisioning; production Atlas replica set, backups/PITR and network restriction; Vercel Production bootstrap variables for MAC; MAC-to-MeBuMIP live OIDC/secret-delivery acceptance; independent security review and restore drill; Meta business/app approvals and real provider credentials.

**Status:** source implementation has advanced; production remains blocked and unaccepted. Do not mark Phase 1, MeBuMIP Objective A or the ecosystem release complete until the external gates above pass.


## 30 November 2026 — latest verified checkpoint

- The recursive Git tree at candidate head `37a31f889847706314be27711bf7e4756d127360` contains 237 tracked files (not truncated), including 45 files under `docs/`, 130 under `apps/` and 40 under `packages/`.
- Exact-head GitHub CI run [46503402601](https://github.com/openpayglobal/zurios/actions/runs/46503402601) passed: frozen workspace install, high/critical dependency audit, MongoDB replica-set startup, both OpenAPI 3.1 contracts, route drift, documentation mirrors, lint, typecheck, full test suite and build. CodeQL run [46503402492](https://github.com/openpayglobal/zurios/actions/runs/46503402492) also passed.
- The platform auth integration test now asserts that MFA-enabled tenant login returns an MFA challenge and verifies a one-time recovery code before expecting an access token. The test no longer treats a correct MFA challenge as an authenticated session.
- MeBuMIP API bootstrap now obtains the current Vercel OIDC token through `getVercelOidcToken()` inside the active request context, fetches the MAC runtime snapshot, lazily establishes the MongoDB replica-set connection and rotates that connection when the MAC URI changes. Production fails closed if MAC secret access is blocked; Preview can use only its isolated deployment URI. This remains source/CI verified, not live Production accepted.
- The OAuth provider factory owns the state-HMAC secret, and the callback test now expects the current `customer-workspace` return section. The configuration tests preserve the rule that local/Preview Production-mode runs need a bootstrap URI while Vercel Production can bootstrap through MAC.
- Vercel project settings were updated for all four projects: system environment variables exposed; frozen Corepack/pnpm installation; dependency-aware workspace build commands for `@zuri/web`, `@zuri/api`, `@zuri/mebumip-web` and `@zuri/mebumip-api`.
- Vercel deployment verification is blocked by the team's `api-deployments-free-per-day` limit (over 100 deployments; Vercel reports retry after 24 hours). Existing Production targets at inspection: Zuri frontend Ready but old (18 Nov); Zuri API Error; MeBuMIP frontend Error; MeBuMIP API Canceled. The Zuri API Production build previously failed resolving `@zuri/core-platform`; the build command is now dependency-aware. MeBuMIP frontend previously failed during pnpm 9.15.4 install with `ERR_INVALID_THIS`; frozen install and current workspace package-manager settings are now configured but require a fresh deployment to prove the fix.
- The `zurios-api` project does not currently have the requested `zurios-api.vercel.app` alias attached. Do not attach it until a healthy Production API deployment exists. The existing SSO protections were not weakened.
- PR #18 remains draft/unmerged. Eight PRs remain open (#8, #9, #10, #11, #13, #14, #15, #18); no merge or Production promotion was performed.

**Still blocked:** Production Atlas replica-set and backups/PITR; removal of Atlas `0.0.0.0/0` only after safe egress is configured; AWS OIDC/STS/KMS envelope-encryption role and key; MAC's own control-plane bootstrap URI; live MAC-to-MeBuMIP OIDC/secret delivery; trusted email delivery; independent audit-key retention and restore acceptance; Meta portfolio/app credentials and approvals; browser E2E and deployed health checks. Phase 1 and Production readiness remain **In progress / Blocked**, not Complete.


## 2026-12-10 verified implementation continuation

- MongoDB Node.js driver security remediation: PR #20 merged into the PR #18 feature branch. All three workspaces now declare mongodb ^7.10.0; regenerated pnpm lockfile resolves 7.10.0. High/critical dependency audit, replica-set CI, lint, typecheck, tests and builds passed. No Production database URI was provisioned.
- ABAC backfill: PR #21 merged into the PR #18 feature branch. Dry-run is the default; writes require ABAC_BACKFILL_APPLY=true. The planner derives user-scoped policies only from active memberships, active roles and active platform grants. Unit tests and rollout documentation added. Production backfill remains unexecuted.
- Shared design system: PR #22 merged into the PR #18 feature branch. Added @zuri/design-system and integrated shared Card, Button, TextField, Badge, Alert and EmptyState primitives into the Zuri OS web shell. SSR component tests pass. This is a foundation, not an accessibility certification. Vercel preview builds were rate-limited.
- ERP/POS/Inventory contract foundation: PR #23 merged into the PR #18 feature branch. Added @zuri/domain-contracts with 12 schema tests, safe-integer money/quantity constraints and BigInt arithmetic reconciliation. These are contracts only; operational workflows are not implemented or production-ready.
- Exact full CI on branch head 5d8b096220541779e16f6caa2f7a48d2825da555 passed dependency audit, MongoDB replica-set startup, both OpenAPI validations, route drift, documentation mirror checks, lint, typecheck, tests and workspace build. CodeQL was cancelled during overlapping branch updates and must be confirmed on the latest stable head.
- PRs #20–#23 are merged into PR #18's feature branch only. PR #18 remains draft/open/unmerged to integration and main. Vercel preview builds for the newer UI/domain changes remain blocked by build-rate-limit; no Production deployment or promotion is claimed.

### Remaining acceptance gates
- Run and review the ABAC backfill dry-run against the actual Production replica set; apply only with approved backup and audit evidence.
- Complete 6A.6 threat model, independent security review, tenant-isolation acceptance, backup/restore drill, immutable audit archive and operational incident runbooks.
- Complete visual regression and independent accessibility review of the shared design system.
- Implement Inventory ledger/reservations, ERP purchasing and double-entry posting, then POS checkout/tenders/refunds/offline sync against these contracts.
- Provision production Atlas, AWS KMS/STS, trusted email and Meta provider credentials; verify Vercel OIDC and MAC runtime secret delivery end-to-end.
- Resolve public domain/SSO access policy, obtain successful Vercel previews for current commits, then perform Production smoke tests and release acceptance.


## 2026-12-10 — autonomous implementation checkpoint

This section supersedes earlier status statements above where they described PR #15 as unmerged or the main branch as missing a pnpm lockfile.

### Main branch and MAC/MeBuMIP integration

- PR #15 was squash-merged into `main` after its exact-head CI and MeBuMIP Phase 1 verification passed. Merge commit: `52fefccd23f9db0c3e626dcb3f5abe1c8c773b7b`.
- PR #25 added a reproducible pnpm lockfile generated from the actual main-branch workspace manifests. Its exact verification passed frozen install, MongoDB replica-set startup, both OpenAPI contracts, route drift, docs mirror, lint, typecheck, tests and full workspace build. Merge commit: `9c1436a85d46fabcea218518afdd3640a56605e7`.
- PR #18 was reconciled with current main using two-parent merge commit `615cab58ebd6e8205bf6929ab4a390682f017001`. GitHub reports the PR mergeable. Exact-head CI run [48566052226](https://github.com/openpayglobal/zurios/actions/runs/48566052226), MeBuMIP Phase 1 verification [48566052409](https://github.com/openpayglobal/zurios/actions/runs/48566052409), CodeQL [48566052618](https://github.com/openpayglobal/zurios/actions/runs/48566052618) and CodeQL triage [48566044391](https://github.com/openpayglobal/zurios/actions/runs/48566044391) passed. PR #18 remains draft because a fresh deployment and Production dependency acceptance have not been verified.

### Vercel deployment blocker

- The canonical projects remain `zurios`, `zurios-api`, `zuri-mebumip` and `zuri-mebumip-api`.
- The earlier failed builds were tied to commits that did not yet contain `pnpm-lock.yaml`. That specific main-branch defect is now fixed.
- A fresh Preview deployment attempt returned HTTP 402 `api-deployments-free-per-day` and a 24-hour retry window. This is a Vercel team deployment quota, not a source-code CI failure. No quota bypass, plan upgrade or Production promotion was attempted.
- Production environment configuration, MAC-to-Vercel OIDC secret delivery, database health and the four project aliases remain unverified. Do not infer them from source CI.

### Business domain implementation

- Branch `feat/domain-services-v2-current-platform` is integrating the broader domain-service increment into the reconciled platform baseline.
- Added compiled runtime packages for `@zuri/domain-contracts` and `@zuri/domain-services`; the expanded contract set covers Inventory, ERP, POS, CRM, HR, Payroll, Payments, Commerce, Assets, Projects, Workflow and Supply Chain.
- Added authenticated API domain routes, tenant/org/location RBAC/ABAC scope checks, replica-set integration tests, tenant-scoped unique indexes, and OpenAPI 3.1 path definitions.
- Expanded the route-drift gate to include auth, platform administration and business routes. At the current source checkpoint it reports 110 documented paths and 72 idempotent mutations.
- This branch is still under verification. Earlier CI attempts exposed contract/export and OpenAPI drift issues; those were corrected in source. The latest exact-head lockfile, typecheck, integration-test and build runs must pass before this increment is considered implemented.
- The domain services are not Production accepted. External payment/carrier integrations, HR/payroll jurisdiction validation, offline replay UX, 6A.6 security, backup/restore and independent operational acceptance remain outstanding.

**Current release state:** main CI is green; PR #18 source checks are green; business domain service integration is in progress; Vercel Preview/Production verification is blocked by the deployment quota. Phase 1 and Production readiness remain **In progress / Blocked**, not Complete.

## 2026-12-10 — infrastructure and data readiness audit

The connected Atlas and Vercel inventory was inspected read-only. The detailed, secret-free evidence and remediation sequence are in [Production bootstrap readiness audit](../operations/PRODUCTION-BOOTSTRAP-READINESS-2026-12-10.md).

**Verified blockers:**
- Vercel Production environment variables were not surfaced for any of the four canonical projects; only Zuri OS API and frontend Preview variables were present. Sensitive values were not decrypted.
- The connected Atlas cluster is M0 Free. The `zuri_os` database has zero collections/documents; `zuri_demo` has 26 collections but only 14 documents.
- Demo seed records currently contain two active tenants, three users and three active memberships, but zero organizations, locations, policies, sessions, MAC secret records, audit events or outbox events. Memberships have empty organization/location scopes and only the tenant-viewer role.
- Atlas access list includes `0.0.0.0/0`. It was not changed because a verified Vercel static-egress/private-network design is not in place.
- MAC's current API startup requires a database URI before the MAC runtime-config route can deliver database secrets. This bootstrap dependency is unresolved; a database-stored secret cannot bootstrap the same database.
- MeBuMIP Production runtime depends on MAC runtime configuration and cannot be considered ready until the MAC bootstrap and OIDC service authorization are verified.

**Decision:** Production readiness remains **Blocked**. Do not promote the current Free/demo Atlas cluster, seed real customer data there, or merge/promote the dependent MAC and domain-service PRs until the bootstrap root of trust, dedicated production database, network restrictions, service-scoped KMS delivery and a fresh deployed Preview acceptance are complete.




## 2026-12-10 — Inventory reservation integrity follow-up

- Fixed `reserveStock` to require a tenant-scoped active warehouse before changing stock balances or writing ledger/reservation/audit/outbox records.
- Added replica-set regression assertions that missing-warehouse reservations fail closed and produce zero reservation, ledger and balance side effects.
- Exact-head Full CI run 48642171932 passed lint, typecheck, all tests and workspace build. CodeQL 48642171946 passed; CodeQL triage 48642171969 reported zero actionable findings.
- PR #26 remains draft and dependent on PR #18. The source branch is 112 commits ahead / 12 behind its PR #18 base; reconcile that dependency before merge. Preview deployment remains blocked by the previously observed Vercel HTTP 402 deployment quota.

**Status:** Inventory reservation source acceptance complete; end-to-end deployment and Production acceptance remain blocked.




## 2026-12-10 — Inventory release and expiry lifecycle

- Corrected stock release outbox event semantics and added release/expiry contract event types.
- Added bounded, tenant-scoped expiry settlement that atomically releases due reservations and restores available stock; added replica-set regression coverage.
- Exact-head CI 48674290783 passed lint, typecheck, tests and build. CodeQL 48674290821 passed. Security triage 48674290753 reported zero actionable findings. Lockfile migration verification 48674290761 passed.
- Automatic scheduler invocation for the expiry batch remains outstanding. PR #26 is still draft and remains 12 commits behind PR #18's base (the branches are diverged). Dependency reconciliation and current-source Preview acceptance remain blockers.

**Status:** Inventory release and expiry source acceptance verified; automated expiry operations and Production readiness remain in progress.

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
| CI coverage | Added workspace lint to CI and configured Turbo so dependent workspace packages build before lint. | `pnpm lint` now passes on the source commit. |

## 3. Audit coverage and current assessment

| Domain | Current assessment |
|---|---|
| Monorepo and workspace boundaries | Five application/package workspaces are present: Zuri API, core platform, MeBuMIP API, MeBuMIP web and Zuri web. Build/typecheck/test coverage exists. Dependency installation is not yet reproducible because no pnpm lockfile is committed. |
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
| CI / release | CI now includes lint, typecheck, tests, build, MongoDB replica-set setup, OpenAPI validation, route-drift and docs checks. Browser-level end-to-end tests, frozen dependency resolution and enforced branch protection remain gaps. |

## 4. Open findings and release blockers

### P0 — Do not claim Production readiness

1. **AWS secret-vault infrastructure is not provisioned.** AWS OIDC provider, exact-subject IAM role, KMS key and least-privilege policies still need to be created and verified. The code path has not completed a live STS/KMS round trip.
2. **Production MongoDB is not established.** The known Atlas cluster is a FREE cluster; the `zuri_os` production database was not present in the last verified inventory. Do not promote the demo database or free cluster to Production.
3. **Production runtime configuration is not verified.** Vercel environment-variable inventory and runtime-log access returned 403 Forbidden. No secrets were read or changed. Vercel deployment checks can be observed through GitHub statuses, but the deployed application's health and authenticated paths cannot be accepted without runtime access.
4. **MeBuMIP Production secret readiness is incomplete.** Mail delivery, MFA encryption and audit signing must be provisioned in MAC and verified through the deployed readiness endpoint. The platform-owner bootstrap must be performed once through the protected operational process.
5. **Database network exposure needs remediation.** The last verified Atlas network inventory included `0.0.0.0/0`. Restrict this only after the actual Vercel egress/private-network strategy is verified, so a premature allowlist change does not break service.
6. **Backup and restore are not accepted.** A documented backup policy is not evidence of a successful restore exercise.

### P1 — Engineering and governance gaps

1. **pnpm lockfile bootstrap is in progress.** CI now generates and uploads the lockfile for review, then a branch-scoped job commits it and dispatches exact-head validation. The workflow uses frozen installs whenever the lockfile exists. This finding remains open until the generated lockfile commit and frozen-install run pass.
2. **Feature branch protection is disabled.** GitHub reports the working branch as unprotected. Configure required review and required CI checks through repository administration.
3. **Runtime acceptance evidence is missing.** Test `/health/live`, `/health/ready`, sign-in, MFA, invitation acceptance, workspace selection/switch, session revocation, audit verification and MAC runtime-secret refresh against the exact deployment.
4. **No browser-level end-to-end suite is wired into CI.** Add deterministic browser tests for the highest-risk user journeys and authorization boundaries.
5. **MAC/MAD UI separation requires an explicit acceptance decision.** Backend authorization separates privileged MAC from read-only MAD; the current frontend is a shared shell with distinct sections. If separate applications/deployments are required, implement and test that boundary.
6. **Preview API origins are not yet first-class MAC configuration.** Preview frontends now fail closed unless an explicit Preview API origin is configured, preventing accidental calls into Production. To make MAC authoritative across Preview too, add environment-scoped `previewApiOrigins` to MAC's versioned schema, admin UI and public runtime response, then remove the Vercel Preview override.
7. **Vercel-native environment synchronization is not implemented.** Current MAC delivery is a server-side runtime-config/secret-consumption pattern. It avoids redeployment for declared runtime-safe application settings, but does not write Vercel project environment variables. Do not describe the two mechanisms as equivalent.
8. **Meta provider integration remains deferred.** No live Meta credentials, verified business portfolio, app review, webhooks or provider acceptance are established. Objectives A–E remain in the approved scope; their live provider work must not be marked complete.
9. **External audit archive storage is not configured.** Select and test immutable storage, retention, legal hold, access controls and independent restore/verification.
10. **Branch-level supply-chain/security controls need strengthening.** Add dependency update and code-scanning automation after the lockfile baseline is established; review action pinning and least-privilege workflow permissions.

### P2 — Operational completeness

- Verify production CORS origins and custom domains.
- Verify trusted proxy CIDRs and rate-limit source attribution.
- Run concurrency/replay tests for secret versioning, invitations, idempotency and refresh-token rotation under production-like MongoDB.
- Test graceful shutdown, cold starts, database recovery and index migration.
- Establish alerts, incident response, key rotation, credential revocation and operator access reviews.
- Verify demo seeding remains restricted to the synthetic `zuri_demo` database and is disabled outside approved preview use.
- Reconcile UI status labels with actual server evidence so planned or blocked modules are never presented as operational.

## 5. Deployment evidence at this checkpoint

- Source commit `66c75d9385cd30200bcb83f74fa09df26d553d1d`: GitHub CI passed lint, typecheck, tests and build, including the MeBuMIP serverless adapter and lazy MongoDB readiness.
- Documentation/deployment checkpoint `d30c414c2d3a6480ac41dc237374dcf05e671ed2`: both push and PR CI passed; all four Vercel project checks (Zuri web, Zuri API, MeBuMIP web and MeBuMIP API) reported success.
- Frontend environment-isolation source commit `4e7ce48bcc01cce65198fb9ca49c67c5bf5bff78`: exact-head push CI run `46346482907` passed all 14 validation steps, including lint, typecheck, tests and build.
- Latest full source integration fix: commit `b57aee714837992e1d56a78a35f5a3ec8c60541f`. It fixes the public MAC runtime-config response to include the approved browser-origin allowlist required by both frontends. Exact-head push CI run `46347234066` and PR CI run `46347228896` both passed all 14 validation steps.
- CI lockfile bootstrap is now implemented in `.github/workflows/ci.yml`: it captures the generated pnpm lockfile, commits it only on the named working branch after validation, and dispatches a frozen-install verification run. The first run is pending.
- Latest branch head at this audit update: `d96956df8b57af816dc4689fce74088e987a0bfd`; push and PR CI are running.
- Vercel checks on the latest branch head continue to report `build-rate-limit` for all four projects. The last four-project deployment success remains the earlier `d30c414c...` checkpoint; no newer deployment is claimed.
- Vercel runtime log access for `zuri-mebumip-api` returned 403 Forbidden. No runtime health or authenticated request was confirmed through that channel.
- PR #18 remains a draft, open and unmerged. No Production release is claimed.

## 6. Next execution order

1. Complete the lockfile bootstrap job, commit the generated lockfile and verify frozen installs on the resulting exact commit.
2. Complete route-by-route authorization and tenant-scope review across both APIs, including the newly corrected public runtime-config contract.
3. Inspect the deployed MeBuMIP API and validate health/readiness and authenticated flows through an authorized runtime channel.
4. Provision AWS OIDC/STS/KMS and Production MongoDB through authorized infrastructure access; test end-to-end secret delivery.
5. Configure and verify Production Vercel runtime settings without weakening deployment protection.
6. Complete backup/restore, immutable audit archive, browser E2E and operational acceptance.
7. Obtain owner approval before any Production promotion, paid infrastructure change or live Meta provider action.

**Audit report added at commit `b4a413cd2031e5c388488df193a636b4d9b4f7ed`. This is a rolling audit checkpoint, not a declaration that every planned Zuri OS product or every Production control is complete.**

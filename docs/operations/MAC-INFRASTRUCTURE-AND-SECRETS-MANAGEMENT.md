# MAC Infrastructure and Secrets Management

**Owner:** Blockchain Innovations LTD  
**Product:** Zuri OS / Zuri MeBuMIP  
**Status:** Partially implemented in source; production activation and runtime acceptance pending  
**Date:** 2026-11-21

## 1. Control-plane rule

MAC is the authoritative inventory and governance surface for runtime infrastructure configuration, secrets, keyrings, approved origins and provider connections. Vercel workloads retrieve authorized runtime configuration without redeployment. Vercel project environment variables remain limited to bootstrap/deployment inputs that cannot be fetched from MAC.

MAC must never return secret plaintext after initial credential submission or generation. Secret values are write-only, encrypted at rest, access-controlled, audited and redacted from logs, API responses, diffs and exports.

## 2. Resource lifecycle

Every resource follows: discover/provision → validate → classify → encrypt/store → approve → activate → monitor → rotate/revoke → audit.

| Resource | MAC behavior | External dependency |
|---|---|---|
| JWT signing keyring | Generate asymmetric signing keys via managed KMS where supported; store key IDs, algorithm, JWKS metadata, active/retiring/revoked state and rotation history | KMS issuer/project grant; runtime signer/verifier integration |
| MFA encryption keyring | Generate 256-bit data-encryption keys, wrap them with a dedicated encryption KMS, store ciphertext and key IDs, support re-encryption/rotation | A real encrypt/decrypt KMS or HSM is required; Vercel KMS JWT signing is not an encryption API |
| Audit-signing keyring | Generate signing keys, retain historical public verification material, support key rotation without breaking historic verification | KMS/HSM or audited key custody; current audit implementation must be migrated compatibly |
| MongoDB production connection | Initiate cluster/project/database-user provisioning where provider API authorization exists; validate TLS, authentication, replica-set/sharded topology and transaction support; store URI encrypted and mask it | MongoDB/Atlas organization/project credentials, cluster quota, database user and network allowlist |
| Approved API origins | Discover Vercel project domains, verify ownership/HTTPS, normalize exact origins and maintain environment-specific allowlists; reject wildcards and localhost in production | Verified Vercel domain ownership and domain configuration |
| Live provider credentials | Initiate OAuth or provider-issued credential flows, validate scopes and token health, encrypt server-side, rotate/revoke and audit | Meta app/portfolio, App Review/permissions, business verification and provider-issued credentials |

## 3. Vercel KMS signing keyrings provisioned

The connected Vercel team has four managed RS256 issuers with active signing keys and Production project grants. The detailed issuer endpoint is the source of truth for nested key/policy metadata; the list endpoint omitted those nested records. All grants are restricted to API project `zurios-api` (`prj_vkIcPCsN1TW3WOturczl3FcWEJkq`), team `team_Gn7gvUwfzUbCZpxOIRrYK5gD`, Production environment only.

| Issuer | Issuer ID | Active key ID | Claim purpose |
|---|---|---|---|
| Zuri OS MAC Runtime Workload Identity | `5653e1ff-fd71-4a0d-8720-380cdfcaf2c4` | `75899278-1e19-4444-bec0-141dc4d17eb0` | `service=zurios-api`, `config_scope=runtime:read` |
| Zuri OS User Session JWT Signing | `16d2fb82-30b7-4a0d-8c4e-49fb1de92919` | `4c3bb914-5e1a-4f35-8ee6-254ee81c2995` | `purpose=user-session` plus subject, tenant, membership and session IDs |
| Zuri OS Audit Event Signing | `55210f93-c052-45a5-aeb8-e083ed0d5dce` | `dcd4febe-dcb8-44c5-b05f-40cfebebdfec` | `purpose=audit-event` plus event ID/hash, tenant and sequence |
| Zuri MeBuMIP Runtime Workload Identity | `501ff21c-7c24-4e9e-b23e-789256cd6edd` | `5d401897-e851-438f-a56c-b28453aff756` | MeBuMIP Production workload identity |

The private signing keys are held by Vercel KMS and are not exportable. The central Zuri OS MAC displays issuer IDs, active key IDs, algorithm, project/environment scope and production-validation status. These are signing keyrings, not an MFA encryption keyring. Production session JWT signing and audit-event signing are integrated in source; live Production sign/verify and deployed health acceptance remain outstanding.

## 4. Critical bootstrapping boundary

The running API needs a database connection before it can read a MongoDB URI from a configuration record stored in that same database. This is a bootstrap dependency, not a UI omission.

The production database connection must be provisioned by the authorized database provider (or a separate control-plane secret manager) and then registered in MAC. MAC cannot safely create a working MongoDB cluster URI from random bytes. Until the database provider API and credentials are connected, MAC can validate and securely register an externally provisioned URI but cannot create the cluster itself.

Likewise, provider access tokens must be issued by Meta or another provider after consent; they cannot be invented by MAC.

## 5. Vercel runtime configuration boundary

- Runtime settings and provider credentials change through MAC's versioned runtime API; running deployments poll/refresh by revision/ETag and do not redeploy.
- The API is the only reader of private and secret values.
- Browser apps receive only a schema-validated public projection.
- Preview and production are isolated. Production secrets cannot be read by preview deployments.
- Build-time Vite values and bootstrap connectivity remain distinct from live runtime values.
- A failed authorization, unknown key, stale/revoked credential or invalid workload token fails closed.

## 6. Activation gates

- A secure encryption KMS/HSM is configured before MAC stores MFA/provider secret plaintext.
- MAC service uses a dedicated service identity and exact Vercel project/environment claims.
- Every secret mutation requires platform permission, recent MFA step-up, reason and idempotency key.
- Every secret read is attributable; audit metadata contains key IDs and outcomes, never values.
- Key rotation keeps old verification/decryption keys until all dependent records are migrated and verified.
- MongoDB validation proves replica-set or sharded topology with transaction support.
- API origins are exact HTTPS origins under verified domains.
- Provider connections have least-privilege scopes, expiry monitoring and revoke/disconnect paths.

## 7. Current blockers

- Four Vercel KMS issuers have active keys and Production-only project grants. Session-JWT and audit-event keys were rotated on 2026-11-30; the new keys are active and the previous keys are in their one-hour revocation grace period.
- KMS JWT signing does not provide arbitrary symmetric encryption/decryption; an encryption KMS/HSM is still required for app-managed secret storage.
- No production MongoDB cluster/replica-set credential is confirmed.
- No verified Meta app/portfolio credentials or provider-issued live tokens are configured.
- MAC secret lifecycle API/UI is present in source, but the AWS KMS envelope-encryption provider is not yet configured, so secret delivery remains blocked.
- The Zuri OS integration candidate contains an access request/workspace journey, but public access requests default off and the current MeBuMIP web UI is still an administration shell.


## Vercel KMS managed signing issuers provisioned — 2026-11-21

Four separate RS256 KMS issuers now exist, each with server-generated active signing key material and a Production project grant:

- Workload identity: `5653e1ff-fd71-4a0d-8720-380cdfcaf2c4`, key `75899278-1e19-4444-bec0-141dc4d17eb0`.
- User session JWT signing: `16d2fb82-30b7-4a0d-8c4e-49fb1de92919`, active key `4c3bb914-5e1a-4f35-8ee6-254ee81c2995`.
- Audit event signing: `55210f93-c052-45a5-aeb8-e083ed0d5dce`, active key `dcd4febe-dcb8-44c5-b05f-40cfebebdfec`.
- MeBuMIP runtime workload identity: `501ff21c-7c24-4e9e-b23e-789256cd6edd`, active key `5d401897-e851-438f-a56c-b28453aff756`.

The API exposes a platform-permission-protected `GET /v1/mac/infrastructure` inventory route and the MeBuMIP MAC now has an Infrastructure & Secrets panel. It returns only non-secret metadata, probes the connected database's replica-set/transaction topology, and reports current environment-based key/origin/provider readiness. KMS keyrings are marked provisioned but pending runtime signer/verifier integration; no claim is made that they already sign application sessions or audit events.


## 8. MeBuMIP Vercel projects

Two projects were created in the connected Vercel team and linked to the monorepo:

| Project | ID | Root | Domain |
|---|---|---|---|
| `zuri-mebumip` | `prj_ywOZfmePHpz6Gdjm7BBSAdjLDEU2` | `apps/mebumip-web` | `zuri-mebumip-openpayglobal-5300s-projects.vercel.app` |
| `zuri-mebumip-api` | `prj_7Ud5L31qXeLoFeguYm75Gje3sZDJ` | `apps/mebumip-api` | `zuri-mebumip-api-openpayglobal-5300s-projects.vercel.app` |

Both use Node 22, monorepo source files outside their app root and preview-only SSO protection. The API project has team OIDC token generation enabled. The MeBuMIP API workload identity issuer is `501ff21c-7c24-4e9e-b23e-789256cd6edd` with active key `5d401897-e851-438f-a56c-b28453aff756`, scoped to this API project's Production environment.

Projects are provisioned but not deployed. Production cannot start until required MongoDB, MFA encryption, audit and email provider configuration is available. No production environment values have been fabricated or copied.


## 9. Live runtime configuration — implemented

Zuri OS MAC now stores non-secret runtime configuration in the `platformRuntimeConfig` MongoDB document with monotonically increasing revisions and an append-only `platformRuntimeConfigHistory` collection. MAC edits are permission-gated, idempotent and audited.

- Browser-origin allowlist and approved API origins are stored in MAC, not compiled into the Vite bundle.
- The Fastify CORS hook reads the MAC allowlist with a five-second bounded cache and uses deployment environment values only as a bootstrap fallback.
- The public runtime endpoint returns an allowlisted projection with ETag/304 support.
- The internal runtime endpoint verifies the Vercel team OIDC JWT and exact owner/project/environment claims before returning project-scoped non-secret configuration.
- Public access-request enablement and privacy notice URL are read from MAC, so those controls can change without redeployment.
- The MAC UI includes edit controls and requires a published HTTPS privacy notice before enabling public access requests.
- Only the verified Vercel project domains are accepted; custom domains must pass ownership verification before registration.

**Secret boundary:** The internal endpoint currently returns no secret values. Vercel KMS signing issuers are provisioned, but Vercel KMS signing is not general-purpose encryption/decryption. Do not store or return MongoDB URIs, MFA encryption keys, Resend/Meta credentials or provider secrets until a dedicated encryption KMS/HSM and bootstrap design is operational.


## 10. Runtime consumers

The Zuri OS and MeBuMIP frontends now resolve their API origins from the public MAC runtime-config endpoint, using stable bootstrap URLs and bounded 30-second caches. The MeBuMIP API uses `@vercel/oidc` to obtain a short-lived workload token and calls the internal MAC runtime-config endpoint. Its CORS allowlist refreshes from MAC every five seconds, retaining last-known-good values if the control plane is temporarily unavailable.

The central MAC verifies Vercel's team JWKS at `https://oidc.vercel.com/openpayglobal-5300s-projects/.well-known/jwks`, the issuer `https://oidc.vercel.com/openpayglobal-5300s-projects`, the default team audience, exact `owner_id`, `project_id`, `sub` and Production environment. The exact claim contract still needs a live token test from a deployed Vercel function.

The existing `zurios-api` default domain is protected by Vercel SSO, so server-to-server runtime fetch is not yet reachable from the new MeBuMIP API project. Owner approval is required to make the production deployment URL public while keeping previews protected, or a verified custom domain must be attached.


## 11. Implementation checkpoint — 2026-11-24

This section supersedes earlier pending-status notes where later implementation evidence is now available.

- **Production session JWT signing:** implemented in `apps/api/src/platform/session-token.ts`. The `@vercel/kms` runtime helper signs Production access tokens with the existing `Zuri OS User Session JWT Signing` issuer (RS256). Verification uses the issuer JWKS and validates the configured issuer, audience and algorithm. The project grant remains Production-only. Local and Preview continue to use HS256; the Production KMS grant is never used as a Preview fallback. MFA challenge tokens remain separate short-lived HS256 tokens.
- **Session-signing regression test:** added for non-production HS256 issue/verify compatibility. Exact-head GitHub Actions run `45332099570` on commit `e2bcfc52e2d500c8fea91b1315af6672b65c4970` passed install, OpenAPI validation, route-drift, documentation mirror checks, typecheck, tests and build.
- **MAC runtime readiness:** the internal runtime-config endpoint now returns `503 RUNTIME_CONFIG_DATABASE_UNAVAILABLE` until the asynchronous MongoDB connection and index initialization has completed. A pre-created MongoDB handle is not treated as proof of readiness.
- **Cross-project trusted source:** the `zurios-api` target project now has a narrowly scoped Vercel Trusted Sources rule permitting only `zuri-mebumip-api` Production to call `zurios-api` Production. Existing SSO protection was retained. The provider accepted the project update; a real deployed OIDC request remains the live acceptance test.
- **Still pending:** KMS audit-event signing and historical verification; dedicated encryption KMS/HSM for MFA and MAC secrets; production Atlas replica set and network hardening; Resend and Meta credentials/authorization; live KMS signing and MAC runtime fetch from deployed Production functions; and successful API deployments/health checks after the Vercel build-rate limit clears.

**Important distinction:** source-level session KMS integration and passing CI do not establish that a Production function has successfully signed and verified a token. No production deployment, database credential, provider credential or encryption key has been fabricated or promoted.


## 12. Audit-event signing implementation checkpoint — 2026-11-24

Production audit writes in both the shared core-platform service and the API audit writer now request RS256 signatures from the dedicated Vercel KMS audit issuer. Canonical payload serialization, key-ID and fingerprint metadata, JWKS-based signature verification, tamper tests and fail-closed Production behavior are implemented in source. The KMS signing key remains managed by Vercel; no private key or symmetric secret is stored in MongoDB or application environment variables.

Exact-head CI run **45337383228** passed on **7793244a4612f62b60f4058e9e6348f322d7f6aa**. Live Production KMS calls, deployed API health, key-rotation/historical retention tests and immutable archive reconciliation remain release gates. The separate encryption KMS/HSM, production Atlas replica set, Resend and Meta credentials, and public activation approvals are still outstanding.


## Private runtime-configuration response hardening — 2026-11-24

- The MAC administrative runtime-config read now uses an explicit safe projection that omits `privateSettings`; a regression test asserts nested secret-like values are absent from the response projection.
- Runtime-config revision history no longer copies the legacy `privateSettings` field into new history records. Existing stored data is not destructively migrated or exposed.
- Public and internal workload endpoints continue to return only their explicitly scoped non-secret configuration. Secret delivery remains disabled until a dedicated encryption KMS/HSM provider, workload-scoped authorization and rotation/revocation lifecycle are deployed and accepted.
- Exact-head CI for the initial projection commit is pending; the follow-up history hardening commit is `6476ed9aa192e4e722ab2e5ff59d71261ee88de3`.


## AWS KMS-backed MAC secret vault source integration — 2026-11-24

- Added an AWS KMS envelope-encryption adapter for MAC secrets. Each secret version receives a fresh 256-bit data key from AWS KMS; the value is encrypted locally with AES-256-GCM and authenticated context binding. Only the KMS-wrapped data key and ciphertext are persisted.
- The adapter exchanges the MAC API Production Vercel OIDC token for short-lived AWS credentials using STS \`AssumeRoleWithWebIdentity\`. No static AWS access key is stored in Vercel.
- Added platform-admin secret metadata listing, encrypted upsert, fresh-data-key rotation, and revocation endpoints. Idempotency records contain an HMAC digest of the submitted value, never the plaintext. Audit records contain only secret identifiers, version and scope.
- Production MeBuMIP API workload requests may retrieve only active secrets explicitly scoped to \`zuri-mebumip-api\`; retrieval is no-store and audited before returning plaintext. Secret delivery fails closed if encryption, OIDC, KMS or audit signing is unavailable.
- Added AES-GCM context-binding/tamper tests, secret/version collection indexes, and OpenAPI contracts for the lifecycle endpoints.
- **Not provisioned/live:** AWS account IAM OIDC provider and exact-subject trust role, symmetric KMS key, role policy restricted to \`kms:GenerateDataKey\` and \`kms:Decrypt\`, and Production-only \`AWS_REGION\`, \`AWS_ROLE_ARN\`, \`MAC_SECRETS_KMS_KEY_ARN\` configuration. The adapter remains disabled until those external resources exist. No AWS account, key or paid service was created.


## Runtime consumption of MAC-managed secrets — 2026-11-24

The MAC vault is now consumed by both first-party API workloads in source:

- **Zuri OS API:** after its database is ready, it reads only \`zuri-os-jwt-secret\`, \`zuri-os-mfa-encryption-key\`, \`zuri-os-mfa-encryption-keyring\` and \`zuri-os-mfa-encryption-active-key-id\` for its own verified Production identity. It updates its live auth configuration without a deployment. Versioned MFA and invitation envelopes preserve old-key decryption during key rotation.
- **MeBuMIP API:** its Vercel OIDC runtime client retrieves the service-scoped secret snapshot from MAC and atomically applies validated Resend, mail sender, MFA and audit key/keyring values to the running process. Missing IDs clear revoked values. A failed Production refresh clears the runtime secrets rather than retaining a credential indefinitely.
- Both APIs audit secret-bundle access. Readiness is blocked when required Production runtime keys are absent. The runtime refresh interval is five seconds; this is application-level runtime configuration, not a mutation of Vercel's native \`process.env\` deployment settings.
- **Bootstrap exception:** the MAC API must obtain its own MongoDB URI before it can read its own database-backed vault. The Zuri OS API \`MONGODB_URI\` therefore remains a bootstrap deployment setting. MeBuMIP now obtains its Production database URI from the service-scoped MAC runtime snapshot before connecting; this remains blocked until the AWS KMS vault is provisioned and the `mebumip-mongodb-uri` secret is registered. The AWS region, role ARN and KMS key ARN are provider identifiers required to initialize the envelope-encryption adapter.
- Secret rotation and revocation after bootstrap do not require redeployment. Changing Vercel's native environment variables still follows Vercel's deployment semantics.

For key rotation, add the new key to the JSON keyring first, then switch the active key ID, and retain the legacy key until historical encrypted data/audit events are re-encrypted or retired under an approved retention plan.


### AWS KMS Production activation checklist

The repository intentionally does not create AWS resources or assume an AWS account. The account owner must provision these exact trust boundaries before enabling the vault:

1. Create the IAM OIDC provider for \`https://oidc.vercel.com/openpayglobal-5300s-projects\` with audience \`https://vercel.com/openpayglobal-5300s-projects\`.
2. Create a dedicated IAM role whose trust policy allows \`sts:AssumeRoleWithWebIdentity\` only for audience \`https://vercel.com/openpayglobal-5300s-projects\` and subject \`owner:openpayglobal-5300s-projects:project:zurios-api:environment:production\`. Do not allow Preview, other projects or wildcard subjects.
3. Create a symmetric AWS KMS key in the chosen region. Grant that role only \`kms:GenerateDataKey\` and \`kms:Decrypt\` on the exact key ARN, with encryption-context conditions for \`application=zuri-os-mac\` and \`purpose=mac-secret\`. Add old key ARNs to Decrypt permissions only for the approved historical-retention period.
4. Add these non-secret provider identifiers to the **Production** environment of the \`zurios-api\` Vercel project: \`AWS_REGION\`, \`AWS_ROLE_ARN\`, \`MAC_SECRETS_KMS_KEY_ARN\`. Do not add static AWS access keys. A one-time deployment is required for Vercel Functions to receive new environment settings.
5. After deployment, run a live acceptance test covering OIDC role assumption, GenerateDataKey, AES-GCM round trip, KMS Decrypt, service-scope denial, audit signing, rotation, revocation and historical recovery. Only then treat the vault as operational.

The Vercel Production environment currently has no AWS role/key settings, and the repository has no linked AWS account to provision. Do not enter real secret values until this checklist and the database bootstrap prerequisites are complete.


## MAC vault workload-identity boundary correction — 2026-11-24

- Removed reliance on caller-supplied `x-vercel-oidc-token` headers for AWS KMS operations.
- The MAC API now obtains its own short-lived Production workload identity through `@vercel/oidc`, verifies its exact team, project, owner, subject and Production claims, and only then exchanges that identity through AWS STS.
- Secret create, rotate, and internal workload delivery all use the MAC API's own identity. A MeBuMIP caller's token is used only to authenticate the caller to the MAC internal endpoint; it is never reused as the AWS role identity.
- Added `@vercel/oidc` to the Zuri OS API dependencies. Exact-head CI run **45346142900** passed typecheck, tests and build after this correction.
- Live AWS STS/KMS acceptance remains blocked until the account owner provisions the exact-subject AWS IAM OIDC provider/role, symmetric KMS key and Production-only provider identifiers. No AWS resources or costs were created.

This correction closes a workload-identity trust-boundary defect in the earlier source integration. It does not constitute live Production secret-vault acceptance.


## Secret metadata access audit — 2026-11-24

The platform-admin secret inventory endpoint now emits a signed audit event for every metadata enumeration, recording the administrator, count and operation without recording secret values or encrypted envelopes. The response remains metadata-only, excludes the encrypted envelope, and is marked no-store. This adds visibility to secret discovery as well as create, rotate, revoke and workload-delivery operations.


## MeBuMIP API deployment build correction — 2026-11-24

- A Vercel Preview deployment for the MeBuMIP API at source `ed9f50f277ac53491f8c58c44cb2770a2865e26a` failed TypeScript compilation because two runtime-secret keyring validators used `Object.hasOwn`, which the deployed TypeScript library configuration did not expose.
- Replaced both calls with `Object.prototype.hasOwnProperty.call`, matching the already-used compatibility-safe checks in the same module. No runtime behavior or accepted keyring shape changed.
- Fix commit: `643d9cf0f749e7eae0d92dbbc0794aa30799cee6`. Full GitHub CI is running for this exact source head.
- A redeployment was attempted against the exact commit but Vercel returned HTTP 402 `api-deployments-free-per-day` with a 24-hour retry interval. No alternate account, billing change, quota bypass or SSO weakening was used. The existing MeBuMIP API Preview remains in ERROR until a new deployment can be built.
- The Zuri OS API and both frontend deployment records were READY at the previous source commit `ed9f50f`; they do not prove that the latest source commit is deployed or that authenticated API workflows pass live.
- The MAC secret inventory endpoint now uses an explicit metadata field allowlist, and its exact-head source validation passed on commit `c64f57da8565c42af5adcd1cd20efddec947eea6` (both CI runs).


## Workload secret delivery least-privilege correction — 2026-11-24

- Replaced the internal runtime endpoint's broad query for every secret assigned to a workload with explicit per-service secret-ID allowlists.
- Zuri OS API receives only its JWT and MFA encryption key material. MeBuMIP API receives only its mail, MFA and audit-signing configuration.
- The shared vault query always applies the explicit secret-ID filter alongside Production environment, service assignment and non-revoked state. Unknown future secrets are not implicitly delivered.
- Added regression assertions for both service allowlists. Exact-head CI is running on `081f419e549b8b135bed447f064e1779e6e48fa4`; the result will be recorded after completion.
- This is a source-level least-privilege correction. Live workload delivery remains unaccepted until the API deployment quota clears and real Production OIDC/KMS requests pass.


### Least-privilege delivery validation follow-up — 2026-11-24

- The first CI attempt exposed two type errors in the refactor: an impossible empty-tuple guard and one remaining call using the old optional secret-ID argument. Both were corrected.
- Final implementation commit: `c82b76a1dc985fa892c76a1c5dd6f0ee83603d23`.
- Exact-head Full CI run **45369507739** passed: MongoDB replica-set setup, both OpenAPI validations, route-drift validation, documentation mirrors, typecheck, tests and build.
- The source now uses the same explicit workload secret allowlists for both the Zuri OS API's own MAC secret refresh and the cross-project internal runtime-config endpoint.
- Deployment and live runtime acceptance remain blocked by Vercel's deployment build-rate limit and the outstanding AWS/Production provisioning gates.


## MeBuMIP MAC runtime snapshot validation — 2026-11-24

- Added strict consumer-side validation before a MAC runtime snapshot can update MeBuMIP process configuration.
- The API now requires a non-negative safe-integer revision, the exact `zuri-mebumip-api` service identity, exact HTTPS origins without credentials/path/query/fragment, 1–20 unique approved-shape HTTPS browser origins, a recognized secret-access state, and string values for only the eight explicitly permitted MeBuMIP secret IDs.
- A blocked secret-access response is required to contain no secret values. Unknown secret IDs, malformed values, unsafe origins, duplicate origins and invalid revisions fail closed.
- Added regression tests for valid snapshots and each rejection boundary.
- Implementation commits: client validation `b89e6d5b4f75bfa91a60ac9d0871be97d00e36df`; test coverage `3ecb381816c443f06044d8ab4063b0a9ba4d305e`.
- Exact-head Full CI run **45373177245** passed, including both OpenAPI validations, route drift, documentation mirror checks, typecheck, tests and build.
- This is source/CI validation only; the latest source remains undeployed while Vercel deployment access/quota is blocked. Live MAC-to-MeBuMIP acceptance remains pending.


## MeBuMIP MAC identity-destination hardening — 2026-11-24

- Closed a credential-forwarding trust-boundary gap: the MeBuMIP API now validates `MAC_RUNTIME_CONFIG_URL` before obtaining/sending its short-lived Vercel OIDC identity. The destination is pinned to the approved MAC HTTPS host and exact internal runtime-config path; alternate hosts, HTTP, ports, credentials, path changes, query strings and fragments are rejected.
- Runtime-config bearer headers reject empty and CR/LF-injected tokens.
- Added regression tests for approved destination acceptance and malicious/malformed destination rejection, plus token-header validation.
- Implementation commit: `64b87a53f7d5c4daa05ad14025841192a5e69b95`; test commit: `bcb7fa406ec665c7c9744cc7c9040325b8dc1bac`.
- Initial CI exposed an over-broad CR/LF character-class check that rejected ordinary token strings; corrected the expression and changed the regression test to inject actual CR/LF bytes. Final exact-head push CI run **45386574943** and PR CI run **45386581584** both passed install, replica-set setup, both OpenAPI validations, route-drift validation, documentation mirror validation, typecheck, tests and build on `178d6af4f474cf75660c7b8704abbc34d99205fe`.
- This is a source-level control-plane security fix. It does not constitute deployed OIDC/MAC acceptance; Vercel deployment checks remain blocked by `build-rate-limit`.


## MeBuMIP workload identity request hardening — 2026-11-24

- Removed the ability for an inbound HTTP request header to supply the OIDC token used by the MeBuMIP API when calling MAC. The API now obtains its workload identity inside the Vercel function through `@vercel/oidc`; caller-controlled request headers are not identity credentials.
- MAC runtime-config requests now explicitly disable caching and reject HTTP redirects, preventing an identity-bearing request from following an unexpected redirect.
- Added a regression test asserting `cache: no-store` and `redirect: error` on MAC runtime-config requests.
- Implementation commits: `1ef37a815762de42ca31d72fa89680277b36de34`, `3b0bddc1865116fdbd03ebc96eca64ea43ea5bb8`; request-policy/test commits: `3ce2a6ec7263a0861e2553edd86fd704c910bb1a`, `cc89ed6fb90646cc8eb0112ba2e416f52067d043`.
- Exact-head push CI run `45388310743` and PR CI run `45388317050` both passed install, Mongo replica-set setup, both OpenAPI validations, route-drift validation, documentation mirror validation, typecheck, tests and build on `cc89ed6fb90646cc8eb0112ba2e416f52067d043`.
- This verifies source and CI only. Live Vercel deployment and Production MAC/OIDC/AWS acceptance remain blocked by Vercel `build-rate-limit` and unprovisioned Production dependencies.


## 29 November 2026 — identity and envelope hardening checkpoint

- Corrected the Vercel team owner ID in both the MAC runtime-config verifier and the AWS secret-vault workload verifier. The authoritative team ID is `team_Gn7gvUwfzUbCZpxOIRrYK5g` (without a trailing character).
- MAC secret decryption now requires the envelope KMS key ARN to match `MAC_SECRETS_KMS_KEY_ARN`; an altered database envelope cannot choose a different KMS key. Regression tests cover missing and substituted key ARNs.
- MeBuMIP API uses an explicit Vercel serverless function entrypoint and lazy database readiness. MAC remains the source of approved runtime-safe settings and application secrets; this does not update Vercel's native project environment-variable store.
- Source CI passed lint, typecheck, tests and build on `66c75d9385cd30200bcb83f74fa09df26d553d1d`; all four Vercel deployment checks reported success on `d30c414c2d3a6480ac41dc237374dcf05e671ed2`.
- Runtime acceptance is still outstanding because Vercel log/environment access returned 403 and AWS OIDC/STS/KMS Production resources remain unprovisioned. See the [project-wide audit](../security/PROJECT-WIDE-AUDIT-2026-11.md).


### Frontend runtime origin trust boundary — 29 November 2026

- Zuri OS and MeBuMIP browser clients validate runtime API origins as exact HTTPS origins and require the current browser origin to appear in MAC's approved-origin list before applying a Production API origin.
- MAC public runtime-config fetches use `cache: no-store` and a five-second timeout.
- Local development uses localhost. Production resolves its API origin from MAC. Preview frontends must use an explicit Preview API origin and fail closed rather than sending Preview user/session traffic to Production.
- Preview API origins are not yet first-class MAC runtime-config fields; the current Preview override remains a Vercel project environment value. Add environment-scoped Preview origins to MAC before claiming that MAC controls Preview routing too.
- Source commit `4e7ce48bcc01cce65198fb9ca49c67c5bf5bff78` passed full GitHub CI. Current audit findings: `docs/security/PROJECT-WIDE-AUDIT-2026-11.md`.


### Latest audit verification — 29 November 2026

- Frontend API-origin isolation source commit `4e7ce48bcc01cce65198fb9ca49c67c5bf5bff78` passed exact-head Full CI run `46346482907`.
- Latest branch head `66541dda68b2ce6b7019989dbed2af7fc99cba7a` passed push CI run `46346705400` and PR CI run `46346699256`; both completed OpenAPI validation, route drift, docs mirrors, lint, typecheck, tests and build.
- All four Vercel checks on the latest branch head are blocked by `build-rate-limit`. The last checkpoint with all four Vercel deployment checks green is `d30c414c2d3a6480ac41dc237374dcf05e671ed2`.
- Runtime log access remains 403 Forbidden, so deployed health/readiness and authenticated flows are not accepted. See `docs/security/PROJECT-WIDE-AUDIT-2026-11.md` for the current evidence and remaining gates.


### 30 November 2026 — dependency, CI and infrastructure audit continuation

- Remediated GHSA-mrhx-c7xc-m3w5 across all three direct Zod consumers: Zuri API, MeBuMIP API and core-platform now use Zod 4.6.7; both APIs use `@vercel/oidc` 5.0.0. Migrated all one-argument `z.record` schemas, preserved the audit-export nested default, bounded membership/policy/feature-flag/break-glass collections and added regression tests.
- Root `pnpm-lock.yaml` is now committed as `194161b9bcb8bdf5327d7af2136cc769153e6b62`. Exact-commit CI workflow-dispatch run `46349299034` passed frozen install, high/critical dependency audit, both OpenAPI checks, route drift, docs mirror, lint, typecheck, tests and build.
- Source integration commit `11d3dd3d203669e0350be41b50f3540c350a3ad3` passed push CI `46349169972`, PR CI `46349175285` and CodeQL `46349170033`.
- Added weekly Dependabot updates, CodeQL JavaScript/TypeScript `security-extended` analysis, immutable action/image pins and a CODEOWNERS file. GitHub still reports `main`, the integration branch and the working branch as unprotected, so code-owner approval is not yet enforced.
- Read-only Atlas audit: the only cluster is FREE `Cluster0` (AWS EU_WEST_3, MongoDB 8.0.39). Database inventory contains `zuri_demo` but no `zuri_os` or `zuri_mebumip`; the demo DB has 3 users, 3 memberships, 2 tenants, 0 sessions and one seed run. Atlas reports zero open alerts.
- Atlas network access still includes `0.0.0.0/0`; DB users include an atlasAdmin principal, two Preview read/write principals scoped to `zuri_os`, one `zuri_os` runtime principal and one demo runtime principal. No rules or users were changed because Vercel egress and active credential use have not been verified. The broad access rule must be removed only after a safe connectivity plan is proven.
- Latest PR head is `38f40f22ca00cc171f6542240753b956b53940a7`; its documentation CI/CodeQL checks are pending. Vercel deployment checks on the preceding source checkpoint continue to fail with `build-rate-limit` for all four projects. Runtime logs, environment inventory and firewall/security review access return 403.
- Full findings and exact evidence are in `docs/security/PROJECT-WIDE-AUDIT-2026-11.md`. Production remains unaccepted.


## 30 November 2026 — Meta provider runtime secret identifiers

The MeBuMIP API now consumes the following MAC-managed runtime secret/configuration identifiers for the Meta provider. They are delivered only to the authorized `zuri-mebumip-api` workload through the authenticated MAC runtime-config endpoint; they must never be rendered back as plaintext in MAC/MAD responses.

| MAC secret ID | Runtime configuration | Classification |
|---|---|---|
| `meta-app-id` | `META_APP_ID` | Provider application identifier |
| `meta-app-secret` | `META_APP_SECRET` | Secret |
| `meta-redirect-uri` | `META_REDIRECT_URI` | Approved callback configuration |
| `meta-webhook-verify-token` | `META_WEBHOOK_VERIFY_TOKEN` | Secret |
| `meta-graph-api-version` | `META_GRAPH_API_VERSION` | Version policy |
| `meta-login-config-id` | `META_LOGIN_CONFIG_ID` | Provider configuration identifier |
| `meta-marketing-api-version` | `META_MARKETING_API_VERSION` | Separate Marketing API version policy |
| `meta-token-encryption-keyring` | `META_TOKEN_ENCRYPTION_KEYRING` | Dedicated 256-bit AES keyring |
| `meta-token-encryption-active-key-id` | `META_TOKEN_ENCRYPTION_ACTIVE_KEY_ID` | Key selector |

The runtime schema validates the complete Meta app configuration atomically. Partial provider snapshots fail closed; revocation removes cached values from the API process. Meta token keys must be distinct from MFA encryption and audit-signing key material. Graph API version selection is explicit and centrally governed; Marketing API version selection remains separate.

The Meta route layer resolves the configuration after the MAC pre-handler on each request. This is required for rotation and revocation to take effect without redeployment; capturing provider configuration at application startup would make runtime secret changes ineffective.

The values above are configuration identifiers, not evidence that a Meta app, Business Portfolio, business verification, redirect-domain verification, App Review or Tech Provider approval has been completed.


## 30 November 2026 — MeBuMIP database bootstrap and KMS rotation

- MeBuMIP API production startup now supports fetching `mebumip-mongodb-uri` from MAC using the function's own Vercel OIDC identity before opening MongoDB. The URI is accepted only from an enabled, service-bound `zuri-mebumip-api` runtime snapshot and must be a credentialed TLS MongoDB Atlas SRV URI on a `*.mongodb.net` host. It is never logged or returned to browser clients.
- The MeBuMIP API config schema permits a missing database URI only for a Vercel Production function, allowing the MAC bootstrap request to run. Local production mode still requires an explicit bootstrap URI. The secret ID is allowlisted in the MeBuMIP runtime client.
- This does not remove the bootstrap exception for the MAC API itself: `zurios-api` must connect to its own database before it can read the database-backed MAC vault. Its Production `MONGODB_URI` remains a one-time deployment bootstrap dependency until a separate external secret manager is used for MAC's own connection.
- The MAC runtime endpoint returns no secret values until AWS OIDC/STS/KMS envelope encryption is configured. No `mebumip-mongodb-uri` value has been created or delivered; MeBuMIP remains not ready until the owner provisions the approved Production Atlas database, AWS KMS trust/key and service-scoped secret.
- Live Vercel environment-name inventory: `zurios-api` currently has Preview-only variables for the feature branch and no Production variables; `zuri-mebumip-api` has no project environment variables. The new MAC bootstrap path is source-complete but not deployed or live-accepted.
- Detailed Vercel KMS issuer inspection confirmed all four issuers already had active keys and Production project grants. A new automatic signing-key rotation was initiated for the session and audit issuers. The new active keys are `4c3bb914-5e1a-4f35-8ee6-254ee81c2995` (session) and `dcd4febe-dcb8-44c5-b05f-40cfebebdfec` (audit); prior keys are in the configured one-hour revocation grace period. MAC inventories now show the new active key IDs.
- Vercel KMS signing keys are not a general-purpose encryption KMS. AWS KMS envelope encryption remains disabled until the account owner provisions the exact Production OIDC trust role, symmetric KMS key and three non-secret provider identifiers.

# Production bootstrap and data-readiness audit — 2026-12-10

**Status: BLOCKED — do not promote to Production.**

This is a read-only infrastructure/data audit performed against the connected GitHub, Vercel and MongoDB Atlas resources on 2026-12-10. No secret values were retrieved or recorded. No production credentials, databases, Atlas access-list entries or Vercel environment values were changed.

## Vercel project inventory

The canonical projects are:

| Project | Intended responsibility | Observed environment-variable state |
|---|---|---|
| `zurios` | Zuri OS frontend | Preview-only variables, branch-scoped to `feat/mac-secrets-user-workflow-v2`; no Production variables surfaced |
| `zurios-api` | Zuri OS API and MAC control plane | Preview-only variables; no Production variables surfaced |
| `zuri-mebumip` | MeBuMIP frontend | No project environment variables surfaced |
| `zuri-mebumip-api` | MeBuMIP API | No project environment variables surfaced |

Sensitive variable values were not decrypted. The absence of Production variables in the Vercel inventory is distinct from the application secrets that the design expects MAC to deliver at runtime.

### Preview controls and demo credentials

- Vercel SSO protection was enabled for the `zurios` Preview deployment target only. Production remains public.
- The `zurios-api` and MeBuMIP Preview projects already have SSO protection configured.
- Zuri OS frontend Preview contains `VITE_DEMO_MODE` and `VITE_DEMO_PASSWORD` as plain Vite build variables. These are compiled into client-visible assets and are not secrets. They must only represent a low-privilege, isolated demo identity and must never be reused for Production or privileged accounts.
- The frontend Preview API URL and demo autofill settings are branch-scoped, not global Production configuration.

## MongoDB Atlas observations

- Atlas project: `Project 0`; cluster: `Cluster0`.
- Cluster tier: **M0 Free**, AWS `EU_WEST_3`, MongoDB `8.0.39`, replica-set topology.
- Databases: `sample_mflix`, `zuri_demo`; `zuri_os` has zero collections and zero documents.
- `zuri_demo` contains 26 collections, 14 documents and 81 indexes.
- Counts in `zuri_demo`: tenants 2, users 3, memberships 3, roles 2, organizations 0, locations 0, policies 0, sessions 0, demo seed runs 1, MAC secret records 0, MAC secret-version records 0, audit events 0 and outbox events 0.
- All three demo memberships are active and reference the tenant-viewer role, but have empty organization and location scopes. The two seeded tenant records are active. The demo data therefore proves identity/membership seed records exist, but does not demonstrate complete organization/location administration, policy evaluation, session creation, audit history or outbox delivery.
- Atlas access list currently includes `0.0.0.0/0` (“Access from anywhere”) and `41.210.144.10/32`. No access-list changes were made because Vercel egress requirements and a static/private connectivity plan have not been established.
- No open Atlas alerts were returned.
- Runtime database users include `zuri_os_runtime` scoped to `zuri_os`, two preview users also scoped to `zuri_os`, and `zuri_demo_runtime` scoped to `zuri_demo`. A separate Atlas administrator user has `atlasAdmin`; keep this administrative identity out of application runtime configuration.

## MAC bootstrap dependency — blocking defect

The current Zuri OS API code requires `MONGODB_URI` in `apps/api/src/config.ts` during module initialization and calls `connectMongo()` before its internal MAC runtime-config route can serve requests. The MAC secret-vault path then expects:

- A reachable MAC database containing active `mac_secrets` records.
- `AWS_REGION`, `AWS_ROLE_ARN` and `MAC_SECRETS_KMS_KEY_ARN` in the MAC API Production runtime.
- A working Vercel OIDC trust relationship and least-privilege AWS role.
- A bootstrap route/database credential that is available before MAC can read secrets from its own database.

The connected Atlas cluster currently has no `zuri_os` collections and `zuri_demo` has no MAC secret records. The Vercel project inventory did not surface Production bootstrap or KMS role variables. Therefore the intended “MAC delivers runtime secrets without redeployment” flow is **not yet proven or operationally complete**. It has a bootstrap dependency: MAC cannot read a MongoDB-stored connection secret before it can connect to the database. A documented, independently provisioned bootstrap root of trust is required (for example a tightly scoped bootstrap database credential or an external OIDC-accessible secret store); do not pretend that storing the only database URI inside the same database removes this dependency.

MeBuMIP API uses the MAC runtime-config endpoint to obtain its Production database URI and secrets. Until the MAC API bootstrap path and Production workload OIDC allowlist are configured and tested, MeBuMIP cannot be considered operationally ready either.

## Required remediation before Production

1. Provision a dedicated, paid, backed-up production MongoDB Atlas deployment or an explicitly approved equivalent. Do not promote the current M0 demo cluster as Production.
2. Establish a secure network path. Replace `0.0.0.0/0` only after a verified Vercel static-egress or private-network design is active; avoid breaking current Preview access.
3. Provision least-privilege database users per service/database and separate administrative identities. Confirm the production database name and create its indexes only after migration and duplicate-data review.
4. Resolve the MAC bootstrap cycle. Define and provision the root-of-trust/bootstrap URI source, AWS OIDC trust, KMS key, role permissions, and rotation/revocation procedures. Keep actual values in the approved secret store; never commit them.
5. Populate MAC secret records and verify service-scoped delivery for `zurios-api` and `zuri-mebumip-api` using Production-like OIDC claims. Verify audit records and revocation behavior.
6. Configure Vercel Production settings and approved domains/origins for all four projects. Confirm the frontend/API project links and production branch before deployment.
7. Expand demo seed data only in the isolated demo database: organizations, locations, explicit policies, sessions created through the supported auth flow, and auditable events. Keep demo users low privilege.
8. Run a restore drill, database migration/index rollout, tenant-isolation tests, readiness/liveness checks, email delivery and provider sandbox acceptance.
9. Retry Vercel Preview deployment after the daily deployment quota resets. Verify all four projects before Production promotion.

## Current decision

Source CI and replica-set tests are useful evidence, but they do not establish production infrastructure readiness. Keep PR #18 and dependent PR #26 unmerged/draft until a fresh Preview deployment is available and the MAC bootstrap, Atlas, secret-delivery and end-to-end runtime gates are proven. No production data or credentials should be created on the current Free demo cluster as a shortcut.

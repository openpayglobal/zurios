# ABAC default-deny rollout

Zuri OS authorization is layered: the request must pass authentication, active membership or platform-grant validation, RBAC permission checks, and ABAC policy evaluation. Explicit deny policies override allows; no matching allow is a denial. A backfill must never widen RBAC permissions or introduce wildcard grants.

## Safe rollout sequence

1. Keep the backfill in dry-run mode and inspect the counts and source records.
2. Verify role permissions, membership status, tenant ownership, and active platform-operator grants (grant-scoped policies).
3. Review the planned policy keys and expected action lists for least privilege.
4. Run the apply mode during a controlled maintenance window with an audited operator identity and a verified database backup.
5. Confirm the expected membership-scoped policies exist before enabling default-deny enforcement for legacy principals.
6. Monitor denials and investigate missing policies individually; do not add global wildcard policies as a workaround.

## Commands

Dry run is the default and does not write policies:

```sh
pnpm --filter @zuri/api abac:backfill
```

Apply is explicit:

```sh
ABAC_BACKFILL_APPLY=true pnpm --filter @zuri/api abac:backfill
```

The utility derives actions from each membership's assigned active roles and from the exact permission set on active platform-operator grants. Stable policy keys make repeated runs idempotent. The script reports counts and skipped records; it does not grant permissions absent from the source RBAC role or grant.

## Verification

- Run the dry-run first and retain its output in the change record.
- Verify every active membership with assigned active roles has a matching `membership-role:<membershipId>` policy in its tenant scope.
- Verify each active platform-operator grant has a matching `platform-operator:<grantId>` policy in the platform scope.
- Run the MongoDB replica-set integration suite, authorization route tests, typecheck, and build.
- Confirm tenant isolation and negative authorization tests still deny suspended, expired, revoked, and cross-tenant principals.
- Review audit evidence and confirm no wildcard action or global subject/resource policy was introduced.

## Rollback and operational boundary

The backfill is a data migration, not a bypass for the authorization model. Roll back only the specific generated policy keys through a reviewed, audited change. Do not disable default-deny checks or broaden permissions globally. Production execution requires a verified replica-set backup, an authorized operator, and a reviewed change window.

CI success does not mean the production backfill has been executed. Record dry-run and apply evidence separately in the release register.


## Membership identity isolation

Membership-derived allow policies are staged for active, invited and suspended memberships; only active memberships can authenticate. They must include both userId and the exact membershipId in the policy subject. The evaluator ignores legacy membership-role policies that do not carry membershipId; this prevents a revoked or replaced membership's user-level allow from leaking into a later membership for the same user. The backfill updates the stable membership-role:<membershipId> key with this exact scope. Platform-operator policies remain grant-scoped by grantId and are deactivated in the same transaction when a grant is revoked.

export interface AbacBackfillMembership {
  membershipId: string;
  tenantId: string;
  userId: string;
  roleIds?: string[];
  status: string;
}
export interface AbacBackfillRole {
  tenantId: string;
  roleId: string;
  permissionKeys?: string[];
  status: string;
}
export interface AbacBackfillPlatformGrant {
  grantId: string;
  userId: string;
  permissionKeys?: string[];
  status: string;
}
export interface AbacBackfillPolicy {
  tenantId: string;
  actorId: "bootstrap:abac-backfill";
  key: string;
  effect: "allow";
  priority: 0;
  subject: { userId: string; membershipId?: string };
  resource: Record<string, string>;
  actions: string[];
  conditions: Record<string, never>;
}
export interface AbacBackfillPlan {
  policies: AbacBackfillPolicy[];
  skippedMemberships: number;
  skippedPlatformGrants: number;
}

/**
 * Build only least-privilege, user-scoped allow policies from active RBAC
 * assignments. Inactive memberships and inactive roles never grant access.
 */
export function buildAbacBackfillPlan(input: {
  memberships: readonly AbacBackfillMembership[];
  roles: readonly AbacBackfillRole[];
  platformGrants: readonly AbacBackfillPlatformGrant[];
}): AbacBackfillPlan {
  const activeRoles = new Map<string, string[]>();
  for (const role of input.roles) {
    if (role.status !== "active") continue;
    const key = role.tenantId + ":" + role.roleId;
    activeRoles.set(key, [...new Set((role.permissionKeys ?? []).filter((value) => typeof value === "string" && value.length > 0))].sort());
  }

  const policies: AbacBackfillPolicy[] = [];
  let skippedMemberships = 0;
  for (const membership of input.memberships) {
    if (!["active","invited","suspended"].includes(membership.status) || !membership.membershipId || !membership.tenantId || !membership.userId) {
      skippedMemberships++;
      continue;
    }
    const actions = [...new Set((membership.roleIds ?? []).flatMap((roleId) => activeRoles.get(membership.tenantId + ":" + roleId) ?? []))].sort();
    if (actions.length === 0) {
      skippedMemberships++;
      continue;
    }
    policies.push({
      tenantId: membership.tenantId,
      actorId: "bootstrap:abac-backfill",
      key: "membership-role:" + membership.membershipId,
      effect: "allow",
      priority: 0,
      subject: { userId: membership.userId, membershipId: membership.membershipId },
      resource: {},
      actions,
      conditions: {},
    });
  }

  let skippedPlatformGrants = 0;
  for (const grant of input.platformGrants) {
    const actions = [...new Set((grant.permissionKeys ?? []).filter((value) => typeof value === "string" && value.length > 0))].sort();
    if (grant.status !== "active" || !grant.grantId || !grant.userId || actions.length === 0) {
      skippedPlatformGrants++;
      continue;
    }
    policies.push({
      tenantId: "platform",
      actorId: "bootstrap:abac-backfill",
      key: "platform-operator:" + grant.grantId,
      effect: "allow",
      priority: 0,
      subject: { userId: grant.userId },
      resource: { resourceType: "platform_admin" },
      actions,
      conditions: {},
    });
  }
  return { policies, skippedMemberships, skippedPlatformGrants };
}

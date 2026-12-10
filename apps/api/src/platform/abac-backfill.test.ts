import test from "node:test";
import assert from "node:assert/strict";
import { buildAbacBackfillPlan } from "./abac-backfill.js";

test("ABAC backfill derives deduplicated permissions only from active roles and memberships", () => {
  const plan = buildAbacBackfillPlan({
    memberships: [
      { membershipId: "m-active", tenantId: "t-1", userId: "u-1", roleIds: ["r-a", "r-b"], status: "active" },
      { membershipId: "m-suspended", tenantId: "t-1", userId: "u-2", roleIds: ["r-a"], status: "suspended" },
      { membershipId: "m-no-role", tenantId: "t-1", userId: "u-3", roleIds: ["missing"], status: "active" },
    ],
    roles: [
      { tenantId: "t-1", roleId: "r-a", permissionKeys: ["tenant.read", "tenant.write", "tenant.read"], status: "active" },
      { tenantId: "t-1", roleId: "r-b", permissionKeys: ["tenant.write", "reports.read"], status: "active" },
      { tenantId: "t-1", roleId: "r-disabled", permissionKeys: ["platform.admin"], status: "inactive" },
    ],
    platformGrants: [],
  });
  assert.equal(plan.policies.length, 1);
  assert.deepEqual(plan.policies[0], {
    tenantId: "t-1",
    actorId: "bootstrap:abac-backfill",
    key: "membership-role:m-active",
    effect: "allow",
    priority: 0,
    subject: { userId: "u-1" },
    resource: {},
    actions: ["reports.read", "tenant.read", "tenant.write"],
    conditions: {},
  });
  assert.equal(plan.skippedMemberships, 2);
});

test("ABAC backfill scopes active platform grants and skips inactive or empty grants", () => {
  const plan = buildAbacBackfillPlan({
    memberships: [],
    roles: [],
    platformGrants: [
      { grantId: "g-active", userId: "u-1", permissionKeys: ["platform.read", "platform.read"], status: "active" },
      { grantId: "g-inactive", userId: "u-2", permissionKeys: ["platform.write"], status: "revoked" },
      { grantId: "g-empty", userId: "u-3", permissionKeys: [], status: "active" },
    ],
  });
  assert.equal(plan.policies.length, 1);
  assert.equal(plan.policies[0].tenantId, "platform");
  assert.equal(plan.policies[0].key, "platform-operator:g-active");
  assert.deepEqual(plan.policies[0].resource, { resourceType: "platform_admin" });
  assert.deepEqual(plan.policies[0].actions, ["platform.read"]);
  assert.equal(plan.skippedPlatformGrants, 2);
});

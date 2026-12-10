import test from "node:test";
import assert from "node:assert/strict";
import { buildAbacBackfillPlan } from "./abac-backfill.js";

test("ABAC backfill derives deduplicated permissions only from active roles and memberships", () => {
  const plan = buildAbacBackfillPlan({
    memberships: [
      { membershipId: "m-active", tenantId: "t-1", userId: "u-1", roleIds: ["r-a", "r-b"], status: "active" },
      { membershipId: "m-invited", tenantId: "t-1", userId: "u-2", roleIds: ["r-a"], status: "invited" },
      { membershipId: "m-suspended", tenantId: "t-1", userId: "u-4", roleIds: ["r-b"], status: "suspended" },
      { membershipId: "m-no-role", tenantId: "t-1", userId: "u-3", roleIds: ["missing"], status: "active" },
      { membershipId: "m-revoked", tenantId: "t-1", userId: "u-5", roleIds: ["r-a"], status: "revoked" },
    ],
    roles: [
      { tenantId: "t-1", roleId: "r-a", permissionKeys: ["tenant.read", "tenant.write", "tenant.read"], status: "active" },
      { tenantId: "t-1", roleId: "r-b", permissionKeys: ["tenant.write", "reports.read"], status: "active" },
      { tenantId: "t-1", roleId: "r-disabled", permissionKeys: ["platform.admin"], status: "inactive" },
    ],
    platformGrants: [],
  });
  assert.equal(plan.policies.length, 3);
  const policy = plan.policies.find((item) => item.key === "membership-role:m-active");
  assert.ok(policy);
  assert.deepEqual(policy, {
    tenantId: "t-1",
    actorId: "bootstrap:abac-backfill",
    key: "membership-role:m-active",
    effect: "allow",
    priority: 0,
    subject: { userId: "u-1", membershipId: "m-active" },
    resource: {},
    actions: ["reports.read", "tenant.read", "tenant.write"],
    conditions: {},
  });
  assert.equal(plan.skippedMemberships, 2);
  assert.ok(plan.policies.some((item) => item.key === "membership-role:m-invited"));
  assert.ok(plan.policies.some((item) => item.key === "membership-role:m-suspended"));
  assert.ok(!plan.policies.some((item) => item.key === "membership-role:m-revoked"));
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
  const policy = plan.policies[0];
  assert.ok(policy);
  assert.equal(policy.tenantId, "platform");
  assert.equal(policy.key, "platform-operator:g-active");
  assert.deepEqual(policy.resource, { resourceType: "platform_admin" });
  assert.deepEqual(policy.actions, ["platform.read"]);
  assert.equal(plan.skippedPlatformGrants, 2);
});

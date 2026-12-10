import test from "node:test";
import assert from "node:assert/strict";
import { createAuditExportSchema, inviteUserSchema } from "./admin-schemas.js";
import { createMembershipSchema, featureFlagSchema, upsertPolicySchema } from "./platform-schemas.js";

test("admin invitation bounds organization, location and role collections", () => {
  const base = { email: "owner@example.com", displayName: "Example Owner", reason: "Approved by platform administration." };
  assert.equal(inviteUserSchema.safeParse({ ...base, organizationIds: ["org-1"], locationIds: [], roleIds: [] }).success, true);
  assert.equal(inviteUserSchema.safeParse({ ...base, organizationIds: Array.from({ length: 51 }, (_, i) => String(i)) }).success, false);
  assert.equal(inviteUserSchema.safeParse({ ...base, organizationIds: ["org-1"], locationIds: Array.from({ length: 101 }, (_, i) => String(i)) }).success, false);
  assert.equal(inviteUserSchema.safeParse({ ...base, organizationIds: ["org-1"], roleIds: Array.from({ length: 51 }, (_, i) => String(i)) }).success, false);
});

test("membership and policy schemas bound caller-controlled collections", () => {
  assert.equal(createMembershipSchema.safeParse({ userId: "user-1", organizationIds: ["org-1"], locationIds: [], roleIds: [] }).success, true);
  assert.equal(createMembershipSchema.safeParse({ userId: "user-1", organizationIds: Array.from({ length: 51 }, (_, i) => String(i)) }).success, false);
  assert.equal(upsertPolicySchema.safeParse({ effect: "allow", priority: 1, actions: ["tenant:read"] }).success, true);
  assert.equal(upsertPolicySchema.safeParse({ effect: "allow", priority: 1, actions: Array.from({ length: 101 }, (_, i) => String(i)) }).success, false);
});

test("feature flag schemas cap environments and rule collections", () => {
  assert.equal(featureFlagSchema.safeParse({ enabled: true }).success, true);
  assert.equal(featureFlagSchema.safeParse({ enabled: true, environments: Array.from({ length: 11 }, (_, i) => String(i)) }).success, false);
  assert.equal(featureFlagSchema.safeParse({ enabled: true, rules: Array.from({ length: 101 }, () => ({})) }).success, false);
});

test("audit export preserves the 10,000-event default after the Zod 4 migration", () => {
  const parsed = createAuditExportSchema.parse({ reason: "Approved export for a compliance investigation." });
  assert.equal(parsed.filters.limit, 10_000);
});

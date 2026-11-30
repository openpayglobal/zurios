import test from "node:test";
import assert from "node:assert/strict";
import type { ClientSession, Db } from "mongodb";
import { createMembership } from "./membership-service.js";
import { upsertPolicy } from "./policy-service.js";
import { setFeatureFlag } from "./feature-flag-service.js";
import { createBreakGlassGrant } from "./break-glass-service.js";

const unusedDb = {} as Db;
const unusedSession = {} as ClientSession;

test("core membership scope rejects oversized collections before database access", async () => {
  await assert.rejects(createMembership(unusedDb, "tenant-1", "actor-1", {
    userId: "user-1",
    organizationIds: Array.from({ length: 51 }, (_, i) => String(i)),
  }));
});

test("core policy rejects oversized action collections before database access", async () => {
  await assert.rejects(upsertPolicy(unusedDb, "tenant-1", "actor-1", {
    key: "policy.test",
    effect: "allow",
    priority: 1,
    actions: Array.from({ length: 101 }, (_, i) => String(i)),
  }));
});

test("core feature flags reject oversized environment and rule collections", async () => {
  await assert.rejects(setFeatureFlag(unusedDb, "tenant-1", "actor-1", {
    key: "feature.test",
    enabled: true,
    environments: Array.from({ length: 11 }, (_, i) => String(i)),
  }));
  await assert.rejects(setFeatureFlag(unusedDb, "tenant-1", "actor-1", {
    key: "feature.test",
    enabled: true,
    rules: Array.from({ length: 101 }, () => ({})),
  }));
});

test("core break-glass grants reject oversized organization scope before database access", async () => {
  await assert.rejects(createBreakGlassGrant(unusedDb, unusedSession, {
    tenantId: "tenant-1",
    userId: "user-1",
    permissionKeys: ["platform.audit.read"],
    organizationIds: Array.from({ length: 51 }, (_, i) => String(i)),
    locationIds: [],
    reason: "Emergency access is required for an approved incident.",
    requestedBy: "requester",
    approvedBy: "approver",
    durationMinutes: 15,
  }));
});

import { connectMongo, closeMongo } from "../src/db/mongo.js";
import { coreCollections, upsertPolicy } from "@zuri/core-platform";
import { buildAbacBackfillPlan } from "../src/platform/abac-backfill.js";

const apply = process.env.ABAC_BACKFILL_APPLY === "true";
const db = await connectMongo();

try {
  const collections = coreCollections(db);
  const [memberships, roles, platformGrants] = await Promise.all([
    collections.memberships.find({ status: { $in: ["active", "invited", "suspended"] } }).toArray(),
    collections.roles.find({ status: "active" }).toArray(),
    db.collection("platform_operator_grants").find({ status: "active" }).toArray(),
  ]);
  const plan = buildAbacBackfillPlan({ memberships, roles, platformGrants });

  if (apply) {
    for (const policy of plan.policies) {
      const { tenantId, actorId, ...input } = policy;
      await upsertPolicy(db, tenantId, actorId, input);
    }
  }

  const membershipPolicies = plan.policies.filter((policy) => policy.key.startsWith("membership-role:")).length;
  const platformPolicies = plan.policies.length - membershipPolicies;
  process.stdout.write(JSON.stringify({
    mode: apply ? "apply" : "dry-run",
    membershipPolicies,
    platformPolicies,
    skippedMemberships: plan.skippedMemberships,
    skippedPlatformGrants: plan.skippedPlatformGrants,
    writes: apply ? plan.policies.length : 0,
  }) + "\n");
  if (!apply) {
    process.stdout.write("Dry run only. Set ABAC_BACKFILL_APPLY=true to persist these idempotent, user-scoped policies.\n");
  }
} finally {
  await closeMongo();
}

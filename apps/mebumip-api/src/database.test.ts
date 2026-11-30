import test from "node:test";
import assert from "node:assert/strict";
import type { Db } from "mongodb";
import { ensureMeBuMIPIndexes } from "./database.js";

test("MeBuMIP indexes enforce one active tenant and platform-admin invitation per hashed pending key", async () => {
  const calls: Array<{ collection: string; key: Record<string, 1 | -1>; options: Record<string, unknown> }> = [];
  const db = {
    collection(name: string) {
      return {
        async createIndex(key: Record<string, 1 | -1>, options: Record<string, unknown> = {}) {
          calls.push({ collection: name, key, options });
          return String(options.name ?? "index");
        },
      };
    },
  } as unknown as Db;

  await ensureMeBuMIPIndexes(db);

  for (const [collection, name] of [
    ["tenantInvitations", "tenant_invitation_pending_key_unique"],
    ["platformAdminInvitations", "platform_admin_invitation_pending_key_unique"],
  ] as const) {
    const index = calls.find((item) => item.collection === collection && item.options.name === name);
    assert.ok(index);
    assert.deepEqual(index.key, { pendingKey: 1 });
    assert.equal(index.options.unique, true);
    assert.deepEqual(index.options.partialFilterExpression, { pendingKey: { $type: "string" } });
  }
});

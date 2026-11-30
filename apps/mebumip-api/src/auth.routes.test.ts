import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { Db } from "mongodb";
import { registerAuthRoutes } from "./auth.js";
import { registerAdminRoutes } from "./admin.js";
import { registerInfrastructureRoutes } from "./infrastructure.js";
import { registerTenantMemberRoutes } from "./tenant-members.js";
import { registerCustomerWorkflowRoutes } from "./customer-workflow.js";

test("all MeBuMIP route groups register without duplicate method/path entries", async () => {
  const app = Fastify();
  const db = {} as Db;
  try {
    registerAuthRoutes(app, db);
    registerAdminRoutes(app, db);
    registerInfrastructureRoutes(app, db);
    registerTenantMemberRoutes(app, db);
    registerCustomerWorkflowRoutes(app, db);
    await app.ready();
    const routes = app.printRoutes();
    assert.ok(routes.includes("v1/"));
    assert.ok(routes.includes("register (POST)"));
  } finally {
    await app.close();
  }
});

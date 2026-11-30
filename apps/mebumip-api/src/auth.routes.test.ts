import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { Db } from "mongodb";
import { registerAuthRoutes } from "./auth.js";

test("MeBuMIP authentication routes register without duplicate method/path entries", async () => {
  const app = Fastify();
  try {
    registerAuthRoutes(app, {} as Db);
    await app.ready();
    const routes = app.printRoutes();
    assert.match(routes, /\/v1\/auth\/register/);
    assert.match(routes, /\/v1\/auth\/register-platform-admin/);
  } finally {
    await app.close();
  }
});

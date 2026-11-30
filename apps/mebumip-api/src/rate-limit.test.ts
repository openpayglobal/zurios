import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { Db } from "mongodb";
import { createRateLimitKey, registerDatabaseRateLimit } from "./rate-limit.js";

test("rate limit keys are opaque and do not expose raw client addresses", () => {
  const address = "203.0.113.20";
  const key = createRateLimitKey(address, "/v1/auth/login", 1_700_000_000_000);
  assert.equal(key.length, 64);
  assert.equal(key.includes(address), false);
});

test("rate limit keys isolate route, client and fixed time window", () => {
  const first = createRateLimitKey("client-a", "/v1/auth/login", 1000);
  assert.notEqual(first, createRateLimitKey("client-b", "/v1/auth/login", 1000));
  assert.notEqual(first, createRateLimitKey("client-a", "/v1/auth/step-up", 1000));
  assert.notEqual(first, createRateLimitKey("client-a", "/v1/auth/login", 2000));
});

test("database rate limiter rejects excess login attempts and emits retry headers", async () => {
  const db = {
    collection: () => ({
      findOneAndUpdate: async () => ({ _id: "opaque", count: 9, expiresAt: new Date() }),
    }),
  } as unknown as Db;
  const app = Fastify({ logger: false });
  registerDatabaseRateLimit(app, db);
  app.post("/v1/auth/login", async () => ({ ok: true }));
  const response = await app.inject({ method: "POST", url: "/v1/auth/login", remoteAddress: "203.0.113.20" });
  assert.equal(response.statusCode, 429);
  assert.equal(response.headers["x-ratelimit-limit"], "8");
  assert.equal(response.headers["retry-after"] !== undefined, true);
  await app.close();
});

test("database rate limiter retries a concurrent unique-key creation race", async () => {
  let calls = 0;
  const db = {
    collection: () => ({
      findOneAndUpdate: async (_filter: unknown, _update: unknown, options: { upsert?: boolean }) => {
        calls += 1;
        if (options.upsert) throw { code: 11000 };
        return { _id: "opaque", count: 1, expiresAt: new Date() };
      },
    }),
  } as unknown as Db;
  const app = Fastify({ logger: false });
  registerDatabaseRateLimit(app, db);
  app.post("/v1/auth/login", async () => ({ ok: true }));
  const response = await app.inject({ method: "POST", url: "/v1/auth/login" });
  assert.equal(response.statusCode, 200);
  assert.equal(calls, 2);
  await app.close();
});

test("bootstrap and privileged MFA reset use strict rate budgets", async () => {
  for (const path of ["/v1/platform/bootstrap", "/v1/auth/register-platform-admin", "/v1/auth/mfa/reset"]) {
    const db = {
      collection: () => ({
        findOneAndUpdate: async () => ({ _id: "opaque", count: 4, expiresAt: new Date() }),
      }),
    } as unknown as Db;
    const app = Fastify({ logger: false });
    registerDatabaseRateLimit(app, db);
    app.post(path, async () => ({ ok: true }));
    const response = await app.inject({ method: "POST", url: path });
    assert.equal(response.statusCode, 429, path);
    assert.equal(response.headers["x-ratelimit-limit"], "3", path);
    await app.close();
  }
});

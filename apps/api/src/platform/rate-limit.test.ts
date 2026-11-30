import test from "node:test";
import assert from "node:assert/strict";
import type { Db } from "mongodb";
import type { FastifyReply, FastifyRequest } from "fastify";
import { createApiRateLimitKey, enforceApiRateLimit } from "./rate-limit.js";

function fakeDb(count: number) {
  const calls: unknown[] = [];
  const db = {
    collection: (name: string) => ({
      findOneAndUpdate: async (...args: unknown[]) => {
        calls.push({ name, args });
        return { key: "hashed", count, expiresAt: new Date() };
      },
    }),
  } as unknown as Db;
  return { db, calls };
}

function request(method: string, path: string): FastifyRequest {
  return { method, routeOptions: { url: path }, url: path, ip: "203.0.113.10", id: "request-12345678" } as unknown as FastifyRequest;
}

function reply() {
  const headers = new Map<string, string>();
  let statusCode = 200;
  let payload: unknown;
  const value = {
    header(name: string, content: string) { headers.set(name.toLowerCase(), content); return value; },
    code(code: number) { statusCode = code; return value; },
    send(body: unknown) { payload = body; return value; },
    get headers() { return headers; },
    get statusCode() { return statusCode; },
    get payload() { return payload; },
  };
  return value as unknown as FastifyReply & typeof value;
}

test("rate-limit keys are deterministic, method/path scoped and do not reveal client IP", () => {
  const key = createApiRateLimitKey("POST", "/auth/login", "203.0.113.10", 1_800_000);
  assert.equal(key, createApiRateLimitKey("POST", "/auth/login", "203.0.113.10", 1_800_000));
  assert.notEqual(key, createApiRateLimitKey("GET", "/auth/login", "203.0.113.10", 1_800_000));
  assert.notEqual(key, createApiRateLimitKey("POST", "/auth/login", "203.0.113.11", 1_800_000));
  assert.equal(key.includes("203.0.113.10"), false);
});

test("applies a stricter login budget and emits standard rate-limit headers", async () => {
  const { db, calls } = fakeDb(11);
  const response = reply();
  await enforceApiRateLimit(db, request("POST", "/auth/login"), response);
  assert.equal(calls.length, 1);
  assert.equal(response.statusCode, 429);
  assert.equal(response.headers.get("x-ratelimit-limit"), "10");
  assert.equal(response.headers.get("x-ratelimit-remaining"), "0");
  assert.equal(response.headers.has("retry-after"), true);
});

test("allows requests below the budget and does not rate-limit health probes", async () => {
  const { db, calls } = fakeDb(1);
  const allowed = reply();
  await enforceApiRateLimit(db, request("GET", "/platform/admin/overview"), allowed);
  assert.equal(allowed.statusCode, 200);
  assert.equal(allowed.headers.get("x-ratelimit-limit"), "180");
  const before = calls.length;
  await enforceApiRateLimit(db, request("GET", "/health/live"), reply());
  assert.equal(calls.length, before);
});

test("uses a fixed-window expiry and retries a concurrent first-write duplicate key", async () => {
  let attempts = 0;
  const db = {
    collection: () => ({
      findOneAndUpdate: async (_filter: unknown, _update: unknown, options: { upsert?: boolean }) => {
        attempts += 1;
        if (options.upsert) throw { code: 11000 };
        return { key: "hashed", count: 2, expiresAt: new Date() };
      },
    }),
  } as unknown as Db;
  const response = reply();
  await enforceApiRateLimit(db, request("GET", "/platform/admin/overview"), response);
  assert.equal(attempts, 2);
  assert.equal(response.statusCode, 200);
});

test("applies tighter budgets to refresh and workspace switching", async () => {
  const { db } = fakeDb(31);
  const refresh = reply();
  await enforceApiRateLimit(db, request("POST", "/auth/refresh"), refresh);
  assert.equal(refresh.statusCode, 429);
  assert.equal(refresh.headers.get("x-ratelimit-limit"), "30");

  const { db: switchDb } = fakeDb(21);
  const workspaceSwitch = reply();
  await enforceApiRateLimit(switchDb, request("POST", "/auth/workspace/switch"), workspaceSwitch);
  assert.equal(workspaceSwitch.statusCode, 429);
  assert.equal(workspaceSwitch.headers.get("x-ratelimit-limit"), "20");
});

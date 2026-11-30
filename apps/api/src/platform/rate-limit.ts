import { createHash } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Db } from "mongodb";

type RateLimitCounter = { key: string; count: number; expiresAt: Date };
type Policy = { match: (method: string, path: string) => boolean; limit: number; windowMs: number };

const POLICIES: readonly Policy[] = [
  { match: (method, path) => method === "POST" && path === "/auth/login", limit: 10, windowMs: 15 * 60_000 },
  { match: (method, path) => method === "POST" && path === "/auth/refresh", limit: 30, windowMs: 60_000 },
  { match: (method, path) => method === "POST" && path === "/auth/workspace/switch", limit: 20, windowMs: 15 * 60_000 },
  { match: (method, path) => method === "POST" && /^\/auth\/(password\/reset|email\/verify|mfa\/verify|workspace\/select)$/.test(path), limit: 8, windowMs: 15 * 60_000 },
  { match: (method, path) => method === "POST" && /^\/auth\/(access-requests|invitations\/[^/]+\/accept|memberships\/[^/]+\/accept)$/.test(path), limit: 5, windowMs: 60 * 60_000 },
  { match: (method, path) => method === "POST" && /^\/auth\/mfa\//.test(path), limit: 8, windowMs: 5 * 60_000 },
  { match: (_method, path) => path.startsWith("/"), limit: 180, windowMs: 60_000 },
];

export function createApiRateLimitKey(method: string, path: string, ip: string, windowStart: number): string {
  const ipDigest = createHash("sha256").update(ip || "unknown").digest("hex");
  return createHash("sha256").update(["zuri-api-rate-limit-v1", method, path, ipDigest, String(windowStart)].join(":")).digest("hex");
}

function duplicateKey(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === 11000);
}

export async function enforceApiRateLimit(db: Db, request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const path = request.routeOptions.url ?? request.url.split("?")[0] ?? "/";
  if (path.startsWith("/health/")) return;
  const policy = POLICIES.find((candidate) => candidate.match(request.method, path));
  if (!policy) return;

  const now = Date.now();
  const windowStart = Math.floor(now / policy.windowMs) * policy.windowMs;
  const key = createApiRateLimitKey(request.method, path, request.ip || "unknown", windowStart);
  const counters = db.collection<RateLimitCounter>("auth_rate_limits");
  const update = { $inc: { count: 1 }, $setOnInsert: { key, expiresAt: new Date(windowStart + policy.windowMs * 2) } };
  let counter: RateLimitCounter | null;
  try {
    counter = await counters.findOneAndUpdate({ key }, update, { upsert: true, returnDocument: "after" });
  } catch (error) {
    if (!duplicateKey(error)) throw error;
    counter = await counters.findOneAndUpdate({ key }, update, { returnDocument: "after" });
  }

  const count = counter?.count ?? policy.limit + 1;
  const remaining = Math.max(0, policy.limit - count);
  reply.header("x-ratelimit-limit", String(policy.limit));
  reply.header("x-ratelimit-remaining", String(remaining));
  reply.header("x-ratelimit-reset", String(Math.ceil((windowStart + policy.windowMs) / 1000)));
  if (count > policy.limit) {
    const retryAfter = Math.max(1, Math.ceil((windowStart + policy.windowMs - now) / 1000));
    reply.header("retry-after", String(retryAfter));
    reply.code(429).send({ error: "RATE_LIMITED", retryAfterSeconds: retryAfter, correlationId: request.id });
  }
}

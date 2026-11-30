import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import { MongoClient, type Db } from "mongodb";
import { config, corsOrigins, applyMacRuntimeSecrets } from "./config.js";
import { registerAuthRoutes } from "./auth.js";
import { registerAdminRoutes } from "./admin.js";
import { ensureMeBuMIPIndexes } from "./database.js";
import { registerDatabaseRateLimit } from "./rate-limit.js";
import { registerTenantMemberRoutes } from "./tenant-members.js";
import { registerCustomerWorkflowRoutes } from "./customer-workflow.js";
import { registerInfrastructureRoutes } from "./infrastructure.js";
import { registerMetaRoutes } from "./meta-routes.js";
import { getMacRuntimeConfig, validateMacRuntimeMongoUri } from "./runtime-config-client.js";

const app = Fastify({
  logger: true,
  // OAuth callback query strings contain one-time authorization codes and state.
  // The explicit onResponse hook logs only route templates, never raw URLs.
  disableRequestLogging: true,
  bodyLimit: 1_048_576,
  trustProxy: config.TRUSTED_PROXY_CIDRS ? config.TRUSTED_PROXY_CIDRS.split(",").map((value) => value.trim()).filter(Boolean) : false,
  genReqId: (request) => {
    const supplied = request.headers["x-correlation-id"];
    return typeof supplied === "string" && /^[a-zA-Z0-9._-]{8,100}$/.test(supplied)
      ? supplied
      : randomUUID();
  },
});
let mongo: MongoClient | undefined;
let database: Db | undefined;
let databaseReady = false;
let databaseInitialization: Promise<void> | undefined;
let allowedOriginsCache = [...corsOrigins];
let allowedOriginsCacheAt = 0;
let lastRuntimeRefreshAt = 0;

async function initializeDatabase(): Promise<void> {
  if (databaseReady) return;
  if (!mongo || !database) throw new Error("MONGODB_NOT_CONFIGURED");
  if (!databaseInitialization) {
    databaseInitialization = (async () => {
      await mongo!.connect();
      await database!.command({ ping: 1 });
      const hello = await database!.command({ hello: 1 });
      if (typeof hello.setName !== "string" || hello.isWritablePrimary !== true || typeof hello.logicalSessionTimeoutMinutes !== "number") {
        throw new Error("MONGODB_REPLICA_SET_REQUIRED");
      }
      await ensureMeBuMIPIndexes(database!);
      databaseReady = true;
      app.log.info("MeBuMIP database connection and foundation indexes established");
    })().catch((error: unknown) => {
      databaseInitialization = undefined;
      throw error;
    });
  }
  await databaseInitialization;
}

await app.register(helmet);
await app.register(cors, {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (Date.now() - allowedOriginsCacheAt <= 5_000) {
      return callback(null, allowedOriginsCache.includes(origin));
    }
    allowedOriginsCacheAt = Date.now();
    void getMacRuntimeConfig(true).then((runtime) => {
      if (runtime) {
        allowedOriginsCache = runtime.allowedOrigins;
        corsOrigins.splice(0, corsOrigins.length, ...runtime.allowedOrigins);
      }
      callback(null, allowedOriginsCache.includes(origin));
    }).catch((error) => {
      app.log.warn({ err: error }, "MAC origin refresh failed; retaining last known-good origin list");
      callback(null, allowedOriginsCache.includes(origin));
    });
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["content-type", "authorization", "x-correlation-id", "x-csrf-token"],
  exposedHeaders: ["X-Audit-Archive-SHA256", "X-Audit-Archive-Object-Key", "X-Audit-Archive-Status"],
});

// Refresh MAC configuration using an OIDC token minted inside this function.
app.addHook("preHandler", async (request) => {
  if (request.url.startsWith("/health/live") || Date.now() - lastRuntimeRefreshAt <= 5_000) return;
  lastRuntimeRefreshAt = Date.now();
  try {
    const runtime = await getMacRuntimeConfig(true);
    if (!runtime) throw new Error("MAC_RUNTIME_CONFIG_UNAVAILABLE");
    // Apply a validated full snapshot; missing IDs clear revoked secrets.
    applyMacRuntimeSecrets(runtime.secrets ?? {});
    allowedOriginsCache = runtime.allowedOrigins;
    corsOrigins.splice(0, corsOrigins.length, ...runtime.allowedOrigins);
    allowedOriginsCacheAt = Date.now();
  } catch (error) {
    if (process.env.VERCEL_ENV === "production") {
      // A failed MAC refresh must not leave a revoked credential usable indefinitely.
      applyMacRuntimeSecrets({});
    }
    app.log.warn({ code:error instanceof Error?error.name:"UNKNOWN" }, "MAC runtime refresh unavailable; clearing Production secrets and retaining last known-good non-secret settings");
  }
});

app.get("/health/live", async () => ({
  status: "ok",
  service: "zuri-mebumip-api",
  environment: process.env.VERCEL_ENV ?? config.NODE_ENV,
}));

app.get("/health/ready", async (_request, reply) => {
  if (!config.MONGODB_URI) {
    return reply.code(503).send({ status: "not_ready", reason: "database_not_configured" });
  }
  try {
    await initializeDatabase();
  } catch {
    return reply.code(503).send({ status: "not_ready", reason: "database_unavailable" });
  }
  if (!databaseReady) {
    return reply.code(503).send({ status: "not_ready", reason: "database_unavailable" });
  }
  if (process.env.VERCEL_ENV === "production") {
    const missingRuntimeSecrets = [
      !(config.RESEND_API_KEY && config.MAIL_FROM) ? "mail_delivery" : null,
      !(config.MFA_ENCRYPTION_KEY || config.MFA_ENCRYPTION_KEYRING) ? "mfa_encryption" : null,
      !(config.AUDIT_SIGNING_KEY || config.AUDIT_SIGNING_KEYRING) ? "audit_signing" : null,
    ].filter((value): value is string => value !== null);
    if (missingRuntimeSecrets.length) {
      return reply.code(503).send({
        status: "not_ready",
        reason: "mac_runtime_secrets_unavailable",
        missing: missingRuntimeSecrets,
      });
    }
  }
  return { status: "ready", database: "connected", runtimeSecrets: "configured" };
});

// Database initialization runs before rate limiting and application routes.
// Liveness remains independent; readiness attempts a bounded connection and reports 503 on failure.
app.addHook("onRequest", async (request, reply) => {
  if (request.url.startsWith("/health/live")) return;
  try {
    await initializeDatabase();
  } catch (error) {
    request.log.error({ err: error }, "Database unavailable for request");
    if (request.url.startsWith("/health/ready")) return;
    return reply.code(503).send({ error: "DATABASE_UNAVAILABLE" });
  }
});

// MeBuMIP is a downstream service: its production database credential is
// bootstrapped from MAC using this Vercel function's own workload identity.
// The MAC API itself retains a separate bootstrap database connection.
if (!config.MONGODB_URI && process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production") {
  try {
    const runtime = await getMacRuntimeConfig(true);
    if (!runtime || runtime.secretAccess !== "enabled") throw new Error("MAC_SECRET_DELIVERY_BLOCKED");
    const databaseUri = runtime.secrets["mebumip-mongodb-uri"];
    if (!databaseUri) throw new Error("MAC_MEBUMIP_MONGODB_URI_MISSING");
    config.MONGODB_URI = validateMacRuntimeMongoUri(databaseUri);
    process.env.MONGODB_URI = config.MONGODB_URI;
    applyMacRuntimeSecrets(runtime.secrets);
    allowedOriginsCache = runtime.allowedOrigins;
    corsOrigins.splice(0, corsOrigins.length, ...runtime.allowedOrigins);
    allowedOriginsCacheAt = Date.now();
    app.log.info("MeBuMIP database bootstrap completed from MAC runtime secrets");
  } catch (error) {
    app.log.error({ code: error instanceof Error ? error.name : "UNKNOWN" }, "MeBuMIP MAC database bootstrap unavailable; readiness remains 503");
  }
}

// Register routes before Fastify is ready; requests cannot reach them until the
// database and replica-set checks have passed in the onRequest gate.
if (config.MONGODB_URI) {
  mongo = new MongoClient(config.MONGODB_URI, { serverSelectionTimeoutMS: 5_000 });
  database = mongo.db(config.MONGODB_DATABASE);
  // Install shared MongoDB-backed budgets before route plugins register handlers.
  registerDatabaseRateLimit(app, database);
  registerMetaRoutes(app, database);
  registerAuthRoutes(app, database);
  registerTenantMemberRoutes(app, database);
  registerAdminRoutes(app, database);
  registerCustomerWorkflowRoutes(app, database);
  registerInfrastructureRoutes(app, database);
} else {
  app.log.warn("MONGODB_URI is not configured; readiness will remain unavailable");
}

app.setNotFoundHandler((_request, reply) => {
  return reply.code(404).send({ error: "NOT_FOUND", correlationId: reply.request.id });
});

app.setErrorHandler((error, request, reply) => {
  request.log.error({ err: error, correlationId: request.id }, "Unhandled API error");
  return reply.code(500).send({ error: "INTERNAL_SERVER_ERROR", correlationId: request.id });
});

export default app;

export async function closeMeBuMIPServer(): Promise<void> {
  await app.close();
  if (mongo) await mongo.close();
}

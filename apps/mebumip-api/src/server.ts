import { randomUUID } from "node:crypto";
import Fastify, { type FastifyRequest } from "fastify";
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
import { getMacRuntimeConfig, resolveMacDatabaseUri, type MacRuntimeConfig } from "./runtime-config-client.js";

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

const deploymentMongoUri = config.MONGODB_URI;
let mongo: MongoClient | undefined;
let database: Db | undefined;
let activeMongoUri: string | undefined;
let databaseReady = false;
let macSecretAccessEnabled = false;
let databaseInitialization: Promise<void> | undefined;
let allowedOriginsCache = [...corsOrigins];
let allowedOriginsCacheAt = 0;

/**
 * Routes are registered before the first request, while Production obtains its
 * database URI from MAC using the incoming Vercel OIDC request token. This
 * proxy defers Db method access until the onRequest bootstrap has connected.
 */
const lazyDatabase = new Proxy({} as Db, {
  get(_target, property) {
    if (!database) throw new Error("DATABASE_NOT_READY");
    const value = Reflect.get(database, property, database);
    return typeof value === "function" ? value.bind(database) : value;
  },
});

async function closeDatabase(): Promise<void> {
  const current = mongo;
  mongo = undefined;
  database = undefined;
  activeMongoUri = undefined;
  databaseReady = false;
  macSecretAccessEnabled = false;
  config.MONGODB_URI = deploymentMongoUri;
  if (deploymentMongoUri) process.env.MONGODB_URI = deploymentMongoUri;
  else delete process.env.MONGODB_URI;
  if (current) await current.close();
}

async function initializeDatabase(request: FastifyRequest): Promise<void> {
  if (databaseInitialization) return databaseInitialization;

  databaseInitialization = (async () => {
    const requestOidcToken = request.headers["x-vercel-oidc-token"];
    const isVercelRuntime = process.env.VERCEL === "1" ||
      process.env.VERCEL_ENV === "production" ||
      process.env.VERCEL_ENV === "preview" ||
      typeof requestOidcToken === "string";
    let runtime: MacRuntimeConfig | null = null;
    if (isVercelRuntime) {
      try {
        runtime = await getMacRuntimeConfig(
          false,
          typeof requestOidcToken === "string" ? requestOidcToken : undefined,
        );
      } catch (error) {
        if (process.env.VERCEL_ENV !== "preview" || !deploymentMongoUri) throw error;
        if (macSecretAccessEnabled) applyMacRuntimeSecrets({});
        macSecretAccessEnabled = false;
        request.log.warn({ code: error instanceof Error ? error.name : "UNKNOWN" }, "MAC unavailable; Preview is falling back to its isolated deployment database");
      }
    }
    if (runtime) {
        allowedOriginsCache = runtime.allowedOrigins;
        corsOrigins.splice(0, corsOrigins.length, ...runtime.allowedOrigins);
        allowedOriginsCacheAt = Date.now();
        if (runtime.secretAccess === "enabled") {
          // A validated full snapshot clears credentials revoked in MAC.
          macSecretAccessEnabled = true;
          applyMacRuntimeSecrets(runtime.secrets);
        } else {
          const wasEnabled = macSecretAccessEnabled;
          macSecretAccessEnabled = false;
          if (wasEnabled || process.env.VERCEL_ENV === "production") applyMacRuntimeSecrets({});
        }
    }

    let databaseUri = config.MONGODB_URI;
    if (runtime?.secretAccess === "enabled") {
      // An authorized Production project receives its database URI only from MAC.
      databaseUri = resolveMacDatabaseUri(runtime);
      config.MONGODB_URI = databaseUri;
      process.env.MONGODB_URI = databaseUri;
    } else if (isVercelRuntime && process.env.VERCEL_ENV === "preview") {
      // Preview may use only its own isolated deployment URI when MAC is unavailable.
      databaseUri = deploymentMongoUri;
      config.MONGODB_URI = databaseUri;
      if (databaseUri) process.env.MONGODB_URI = databaseUri;
      else delete process.env.MONGODB_URI;
    } else if (isVercelRuntime) {
      throw new Error("MAC_SECRET_DELIVERY_BLOCKED");
    }
    if (!databaseUri) throw new Error("MONGODB_NOT_CONFIGURED");

    // Refresh/rotate the connection when MAC publishes a new URI. Keep the
    // previous client alive until the replacement passes replica-set checks.
    if (databaseReady && activeMongoUri === databaseUri) return;

    const nextMongo = new MongoClient(databaseUri, { serverSelectionTimeoutMS: 5_000 });
    const nextDatabase = nextMongo.db(config.MONGODB_DATABASE);
    try {
      await nextMongo.connect();
      await nextDatabase.command({ ping: 1 });
      const hello = await nextDatabase.command({ hello: 1 });
      if (
        typeof hello.setName !== "string" ||
        hello.isWritablePrimary !== true ||
        typeof hello.logicalSessionTimeoutMinutes !== "number"
      ) {
        throw new Error("MONGODB_REPLICA_SET_REQUIRED");
      }
      await ensureMeBuMIPIndexes(nextDatabase);
    } catch (error) {
      await nextMongo.close().catch(() => undefined);
      throw error;
    }

    const previousMongo = mongo;
    mongo = nextMongo;
    database = nextDatabase;
    activeMongoUri = databaseUri;
    databaseReady = true;
    if (previousMongo) await previousMongo.close().catch((error) => {
      app.log.warn({ err: error }, "Previous MAC database connection could not close after rotation");
    });
    app.log.info(
      { database: config.MONGODB_DATABASE, connectionRotated: Boolean(previousMongo) },
      "MeBuMIP database connection and foundation indexes established",
    );
  })();

  const initialization = databaseInitialization;
  try {
    await initialization;
  } finally {
    if (databaseInitialization === initialization) databaseInitialization = undefined;
  }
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
        allowedOriginsCacheAt = Date.now();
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

app.addHook("onRequest", async (request, reply) => {
  if (request.url.startsWith("/health/live")) return;
  try {
    await initializeDatabase(request);
  } catch (error) {
    request.log.error(
      { code: error instanceof Error ? error.name : "UNKNOWN" },
      "MAC database bootstrap or MongoDB readiness failed",
    );
    if (process.env.VERCEL_ENV === "production" || macSecretAccessEnabled) {
      macSecretAccessEnabled = false;
      applyMacRuntimeSecrets({});
      await closeDatabase().catch((closeError) => {
        request.log.error({ err: closeError }, "Failed to close revoked Production database connection");
      });
    }
    const reason = process.env.VERCEL_ENV === "production"
      ? "mac_runtime_unavailable"
      : "database_unavailable";
    return reply.code(503).send({ status: "not_ready", reason });
  }
});


app.get("/health/live", async () => ({
  status: "ok",
  service: "zuri-mebumip-api",
  environment: process.env.VERCEL_ENV ?? config.NODE_ENV,
}));

app.get("/health/ready", async (_request, reply) => {
  if (!databaseReady) {
    return reply.code(503).send({ status: "not_ready", reason: "database_unavailable" });
  }
  if (process.env.VERCEL_ENV === "production" || macSecretAccessEnabled) {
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

// Vercel exposes its OIDC token on the incoming Function request, not at module
// initialization. Bootstrap/refresh MAC before any route or rate-limit handler
// can touch MongoDB. A failed Production refresh fails closed and can retry on
// the next request after MAC recovers.
// Register all handlers against the lazy Db proxy. The onRequest hook above
// guarantees a validated connection before these handlers execute.
registerDatabaseRateLimit(app, lazyDatabase);
registerMetaRoutes(app, lazyDatabase);
registerAuthRoutes(app, lazyDatabase);
registerTenantMemberRoutes(app, lazyDatabase);
registerAdminRoutes(app, lazyDatabase);
registerCustomerWorkflowRoutes(app, lazyDatabase);
registerInfrastructureRoutes(app, lazyDatabase);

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

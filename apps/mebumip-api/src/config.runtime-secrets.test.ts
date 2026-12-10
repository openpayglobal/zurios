import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { Db } from "mongodb";
import { getMetaIntegrationReadiness } from "./meta-provider.js";
import { registerMetaRoutes } from "./meta-routes.js";
import { applyMacRuntimeSecrets, config } from "./config.js";

const metaKey = "33".repeat(32);
const app = {
  "meta-app-id": "123456789012345",
  "meta-app-secret": "test-meta-app-secret-that-is-long-enough",
  "meta-redirect-uri": "https://example.test/v1/meta/oauth/callback",
  "meta-graph-api-version": "v27.0",
  "meta-token-encryption-keyring": JSON.stringify({ "meta-2026": metaKey }),
  "meta-token-encryption-active-key-id": "meta-2026",
};

test("MAC applies a complete Meta provider snapshot and revocation clears runtime credentials", () => {
  applyMacRuntimeSecrets(app);
  assert.equal(config.META_APP_ID, app["meta-app-id"]);
  assert.equal(config.META_APP_SECRET, app["meta-app-secret"]);
  assert.equal(config.META_GRAPH_API_VERSION, "v27.0");
  assert.equal(process.env.META_APP_SECRET, app["meta-app-secret"]);
  applyMacRuntimeSecrets({});
  assert.equal(config.META_APP_ID, undefined);
  assert.equal(config.META_APP_SECRET, undefined);
  assert.equal(config.META_TOKEN_ENCRYPTION_KEYRING, undefined);
  assert.equal(process.env.META_APP_SECRET, undefined);
});

test("MAC rejects partial Meta credentials and reused MFA/audit key material", () => {
  assert.throws(() => applyMacRuntimeSecrets({ "meta-app-secret": app["meta-app-secret"] }), /A Meta app requires/);
  const legacyMfa = "44".repeat(32);
  assert.throws(() => applyMacRuntimeSecrets({
    ...app,
    "mebumip-mfa-encryption-key": legacyMfa,
    "mfa-encryption-keyring": JSON.stringify({ legacy: legacyMfa, "mfa-2026": metaKey }),
    "mfa-encryption-active-key-id": "mfa-2026",
  }), /Meta token keys must be distinct/);
  applyMacRuntimeSecrets({});
});

test("Meta routes observe MAC secrets changed after server route registration", async () => {
  applyMacRuntimeSecrets({});
  const fakeDb = { collection: () => ({}) } as unknown as Db;
  const appServer = Fastify({ logger: false });
  registerMetaRoutes(appServer, fakeDb);
  try {
    const before = await appServer.inject({ method: "GET", url: "/v1/meta/oauth/callback" });
    assert.equal(before.statusCode, 503);
    applyMacRuntimeSecrets(app);
    assert.equal(getMetaIntegrationReadiness().oauthConfigured, true);
    const after = await appServer.inject({ method: "GET", url: "/v1/meta/oauth/callback" });
    assert.equal(after.statusCode, 400);
  } finally {
    applyMacRuntimeSecrets({});
    await appServer.close();
  }
});

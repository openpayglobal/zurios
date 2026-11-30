import { getVercelOidcToken } from "@vercel/oidc";

export type MacRuntimeConfig = {
  revision: number;
  service: "zuri-mebumip-api";
  apiOrigin: string;
  allowedOrigins: string[];
  secrets: Record<string,string>;
  secretAccess: "enabled" | "blocked_until_encryption_kms_is_configured";
};

const MEBUMIP_SECRET_IDS = [
  "mebumip-mongodb-uri",
  "resend-api-key",
  "mail-from",
  "mebumip-mfa-encryption-key",
  "mfa-encryption-keyring",
  "mfa-encryption-active-key-id",
  "mebumip-audit-signing-key",
  "audit-signing-keyring",
  "audit-signing-active-key-id",
] as const;

const MAC_RUNTIME_CONFIG_HOST = "zurios-api-openpayglobal-5300s-projects.vercel.app";
const MAC_RUNTIME_CONFIG_PATH = "/platform/internal/runtime-config";
const DEFAULT_MAC_RUNTIME_CONFIG_URL = `https://${MAC_RUNTIME_CONFIG_HOST}${MAC_RUNTIME_CONFIG_PATH}`;

/** Only accept credentialed MongoDB Atlas SRV URIs from the MAC secret vault. */
export function validateMacRuntimeMongoUri(value: unknown): string {
  if (typeof value !== "string" || value.length < 32 || value.length > 4096) {
    throw new Error("MAC_MONGODB_URI_INVALID");
  }
  try {
    const url = new URL(value);
    if (
      url.protocol !== "mongodb+srv:" ||
      !url.hostname.endsWith(".mongodb.net") ||
      url.hostname === "mongodb.net" ||
      url.port !== "" ||
      !url.username ||
      !url.password ||
      url.hash ||
      [...url.searchParams.entries()].some(([key, option]) =>
        (key.toLowerCase() === "tls" || key.toLowerCase() === "ssl") && option.toLowerCase() === "false"
      )
    ) throw new Error("MAC_MONGODB_URI_INVALID");
    return value;
  } catch {
    throw new Error("MAC_MONGODB_URI_INVALID");
  }
}

export function resolveMacDatabaseUri(runtime: MacRuntimeConfig): string {
  if (runtime.service !== "zuri-mebumip-api" || runtime.secretAccess !== "enabled") {
    throw new Error("MAC_DATABASE_BOOTSTRAP_UNAVAILABLE");
  }
  const value = runtime.secrets["mebumip-mongodb-uri"];
  if (!value) throw new Error("MAC_MEBUMIP_MONGODB_URI_MISSING");
  return validateMacRuntimeMongoUri(value);
}

function isExactHttpsOrigin(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 512) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.origin === value &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash;
  } catch {
    return false;
  }
}

/** Pin the identity-bearing request to MAC's approved host and exact endpoint. */
export function validateMacRuntimeConfigUrl(value: unknown): string {
  if (typeof value !== "string" || value.length > 1024) {
    throw new Error("MAC_RUNTIME_CONFIG_URL_INVALID");
  }
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.hostname !== MAC_RUNTIME_CONFIG_HOST ||
      url.port !== "" ||
      url.username !== "" ||
      url.password !== "" ||
      url.pathname !== MAC_RUNTIME_CONFIG_PATH ||
      url.search !== "" ||
      url.hash !== "" ||
      url.href !== value
    ) {
      throw new Error("MAC_RUNTIME_CONFIG_URL_INVALID");
    }
    return url.href;
  } catch {
    throw new Error("MAC_RUNTIME_CONFIG_URL_INVALID");
  }
}

/** Validate the entire control-plane response before any runtime state is changed. */
export function validateMacRuntimeConfig(value: unknown): MacRuntimeConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("MAC_RUNTIME_CONFIG_INVALID");
  }
  const body = value as Record<string, unknown>;
  if (
    !Number.isSafeInteger(body.revision) ||
    (body.revision as number) < 0 ||
    body.service !== "zuri-mebumip-api" ||
    !isExactHttpsOrigin(body.apiOrigin) ||
    !Array.isArray(body.allowedOrigins) ||
    body.allowedOrigins.length < 1 ||
    body.allowedOrigins.length > 20 ||
    !body.allowedOrigins.every(isExactHttpsOrigin) ||
    new Set(body.allowedOrigins).size !== body.allowedOrigins.length ||
    (body.secretAccess !== "enabled" &&
      body.secretAccess !== "blocked_until_encryption_kms_is_configured")
  ) {
    throw new Error("MAC_RUNTIME_CONFIG_INVALID");
  }

  const rawSecrets = body.secrets === undefined ? {} : body.secrets;
  if (!rawSecrets || typeof rawSecrets !== "object" || Array.isArray(rawSecrets)) {
    throw new Error("MAC_RUNTIME_CONFIG_INVALID");
  }
  const secrets = rawSecrets as Record<string, unknown>;
  const allowedSecretIds = new Set<string>(MEBUMIP_SECRET_IDS);
  if (Object.entries(secrets).some(([key, secret]) =>
    !allowedSecretIds.has(key) || typeof secret !== "string"
  )) {
    throw new Error("MAC_RUNTIME_CONFIG_INVALID");
  }
  if (body.secretAccess !== "enabled" && Object.keys(secrets).length > 0) {
    throw new Error("MAC_RUNTIME_CONFIG_INVALID");
  }

  return {
    revision: body.revision as number,
    service: "zuri-mebumip-api",
    apiOrigin: body.apiOrigin,
    allowedOrigins: [...body.allowedOrigins] as string[],
    secrets: { ...secrets } as Record<string,string>,
    secretAccess: body.secretAccess,
  };
}

export function buildMacRuntimeConfigHeaders(token: string): Record<string, string> {
  if (typeof token !== "string" || token.trim() === "" || /[\r\n]/.test(token)) {
    throw new Error("MAC_RUNTIME_CONFIG_TOKEN_INVALID");
  }
  return {
    authorization: `Bearer ${token}`,
    "x-vercel-trusted-oidc-idp-token": token,
    accept: "application/json",
  };
}

export function buildMacRuntimeConfigRequest(token: string): RequestInit {
  return {
    method: "GET",
    headers: buildMacRuntimeConfigHeaders(token),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5_000),
  };
}

const MAC_RUNTIME_CONFIG_URL = validateMacRuntimeConfigUrl(
  process.env.MAC_RUNTIME_CONFIG_URL ?? DEFAULT_MAC_RUNTIME_CONFIG_URL,
);
let cached: MacRuntimeConfig | null = null;
let cachedUntil = 0;
let inFlight: Promise<MacRuntimeConfig | null> | null = null;

export async function getMacRuntimeConfig(forceRefresh = false, oidcToken?: string): Promise<MacRuntimeConfig | null> {
  if (!forceRefresh && cached && Date.now() < cachedUntil) return cached;
  if (inFlight) return inFlight;

  inFlight = (async () => {
    // Prefer the request-scoped token supplied by Fastify. If it is absent,
    // use Vercel's request context/environment helper. Local development
    // without a linked Vercel OIDC token simply has no remote MAC snapshot.
    let token = oidcToken;
    if (!token) {
      try {
        token = await getVercelOidcToken();
      } catch (error) {
        if (!process.env.VERCEL && !process.env.VERCEL_ENV) return null;
        throw error;
      }
    }
    const response = await fetch(MAC_RUNTIME_CONFIG_URL, buildMacRuntimeConfigRequest(token));
    if (!response.ok) throw new Error(`MAC_RUNTIME_CONFIG_UNAVAILABLE_${response.status}`);
    const body = validateMacRuntimeConfig(await response.json());
    cached = body;
    cachedUntil = Date.now() + 5_000;
    return body;
  })();

  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

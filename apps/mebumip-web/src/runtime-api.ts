function isExactHttpsOrigin(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 512) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash;
  } catch {
    return false;
  }
}

const MAC_BOOTSTRAP_API = "https://zurios-api-openpayglobal-5300s-projects.vercel.app";
const DEFAULT_MEBUMIP_API = "https://zuri-mebumip-api-openpayglobal-5300s-projects.vercel.app";
const MEBUMIP_API_FALLBACK = isExactHttpsOrigin(import.meta.env.VITE_MEBUMIP_API_BASE) ? import.meta.env.VITE_MEBUMIP_API_BASE : DEFAULT_MEBUMIP_API;
let cachedBase = MEBUMIP_API_FALLBACK;
let cachedAt = 0;
let pending: Promise<string> | null = null;

export async function getMeBuMIPApiBase(): Promise<string> {
  if (pending && Date.now() - cachedAt < 30_000) return pending;
  cachedAt = Date.now();
  pending = (async () => {
    try {
      const response = await fetch(MAC_BOOTSTRAP_API + "/platform/public/runtime-config", {
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      });
      if (response.ok) {
        const runtime = await response.json();
        const origin = runtime?.apiOrigins?.mebumip;
        const approvedOrigins = runtime?.allowedOrigins;
        if (isExactHttpsOrigin(origin) && Array.isArray(approvedOrigins) && approvedOrigins.includes(window.location.origin)) {
          cachedBase = origin;
        }
      }
    } catch {
      // Keep the stable Vercel project-domain bootstrap when MAC is temporarily unavailable.
    }
    return cachedBase;
  })();
  return pending;
}

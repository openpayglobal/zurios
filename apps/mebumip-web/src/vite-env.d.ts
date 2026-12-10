/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_VERCEL_ENV?: "development" | "preview" | "production";
  readonly VITE_MEBUMIP_API_BASE?: string;
}

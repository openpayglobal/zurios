import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  define: {
    "import.meta.env.VITE_VERCEL_ENV": JSON.stringify(process.env.VERCEL_ENV ?? (process.env.NODE_ENV === "development" ? "development" : "production")),
  },
  server: { port: 5174 },
  preview: { port: 4174 },
});
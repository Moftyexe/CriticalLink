import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Todd's EIP dashboard is reused in place (not copied, not modified) through the @eip alias.
const eipDashboardSrc = fileURLToPath(new URL("../vendor/eip/dashboard/src", import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@eip": eipDashboardSrc },
    // Vendor files must resolve this app's single React copy.
    dedupe: ["react", "react-dom", "maplibre-gl"],
  },
  server: {
    // The backend CORS and origin allow-lists accept 127.0.0.1:5173 and localhost:5173.
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    fs: { allow: [".", "../vendor/eip/dashboard/src"] },
  },
  preview: { host: "127.0.0.1", port: 5173, strictPort: true },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The login service runs on its own port (server/auth.mjs). Proxying /auth keeps
    // the browser on one origin, so the session cookie is set for the hub.
    proxy: {
      "/auth": { target: "http://127.0.0.1:4001", changeOrigin: false },
    },
  },
});

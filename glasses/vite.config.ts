import { defineConfig } from "vite";

export default defineConfig({
  server: {
    port: 5173,
    host: true, // LAN-exposed so the Even App / simulator can load it
    strictPort: true,
  },
});

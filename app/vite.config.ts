import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";

const regelnPfad = fileURLToPath(new URL("../backend/pb_hooks/lib/regeln.js", import.meta.url));

/**
 * Die Fachregeln liegen einmal im Backend (CommonJS für PocketBase).
 * Dieses Plugin macht daraus für die App ein ES-Modul, damit Server und App dieselben Regeln nutzen.
 */
function gemeinsameRegeln(): Plugin {
  return {
    name: "wb-gemeinsame-regeln",
    transform(code, id) {
      if (id.replace(/\\/g, "/").endsWith("pb_hooks/lib/regeln.js")) {
        return { code: code.replace("module.exports =", "export default"), map: null };
      }
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version || "dev"),
  },
  resolve: {
    alias: { "@regeln": regelnPfad },
  },
  server: {
    port: 5173,
    // Im Entwicklungsbetrieb geht /api an den lokalen PocketBase-Server
    proxy: {
      "/api": { target: process.env.PB_DEV_URL || "http://127.0.0.1:8099", changeOrigin: true },
    },
    fs: { allow: [".."] },
  },
  plugins: [
    gemeinsameRegeln(),
    svelte(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Weihnachtsbaum-App",
        short_name: "Bäume",
        description: "Verkauf und Auslieferung von Weihnachtsbäumen",
        lang: "de",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#f4f7f2",
        theme_color: "#1b6b35",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: "/index.html",
        // API und Admin-Dashboard nie aus dem Cache bedienen
        navigateFallbackDenylist: [/^\/api\//, /^\/_\//],
        // Angesehene Kartenkacheln merken, damit die Karte auch bei schlechtem Netz lädt
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
            handler: "CacheFirst",
            options: {
              cacheName: "kartenkacheln",
              expiration: { maxEntries: 1500, maxAgeSeconds: 30 * 24 * 3600 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: "node",
    setupFiles: ["fake-indexeddb/auto"],
    // Mehrgeräte-Test braucht einen laufenden Server (PB_URL) – sonst überspringen
    exclude: process.env.PB_URL ? ["**/node_modules/**"] : ["**/node_modules/**", "src/integration/**"],
  },
});

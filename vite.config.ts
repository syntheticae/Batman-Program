import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

export default defineConfig({
  define: {
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [
        "fonts/InstrumentSerif-Regular.ttf",
        "fonts/InstrumentSerif-Italic.ttf",
        "fonts/Urbanist-400.woff2",
        "fonts/Urbanist-500.woff2",
        "fonts/Urbanist-600.woff2",
        "fonts/Urbanist-700.woff2",
        "models/athlete.glb",
        "apple-touch-icon.png",
        "icon-192.png",
        "icon-512.png",
        "source-logo.jpeg",
      ],
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ["**/*.{js,css,html,ico,png,svg,ttf,woff2,jpeg,glb}"],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
      manifest: {
        name: "Batman",
        short_name: "Batman",
        description: "Program latihan personal V-taper monokrom offline-first.",
        lang: "id",
        start_url: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#050505",
        theme_color: "#050505",
        icons: [
          {
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any maskable",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {
              name: "chunk-three",
              test: /[\\/]node_modules[\\/]three[\\/]/,
            },
            {
              name: "chunk-vendor-react",
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
            {
              name: "chunk-dexie",
              test: /[\\/]node_modules[\\/]dexie[\\/]/,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
  server: {
    host: true,
    port: 5176,
  },
});

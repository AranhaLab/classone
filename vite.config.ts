import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    // API local (npm run dev:api)
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
  plugins: [
    // O laboratório roda num iframe isolado (origem "null"), que só carrega arquivos liberados por CORS.
    {
      name: "lab-cors",
      configureServer(server) {
        server.middlewares.use("/lab", (_req, res, next) => {
          res.setHeader("Access-Control-Allow-Origin", "*");
          next();
        });
      },
    },
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      includeAssets: ["favicon.svg", "favicon-64.png", "apple-touch-icon.png"],
      manifest: {
        id: "/",
        name: "Class One",
        short_name: "Class One",
        description: "Turmas, atividades, notas, chamada e gamificação em sala de aula.",
        lang: "pt-BR",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#313841",
        categories: ["education"],
        icons: [
          { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "/maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          { name: "Minhas atividades", short_name: "Atividades", url: "/aluno", icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }] },
          { name: "Entrar em uma turma", short_name: "Entrar", url: "/entrar", icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }] },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        // Postgres e Python do laboratório são grandes: só baixam quando usados.
        globIgnores: ["lab/**"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/health$/, /^\/lab\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === "https://fonts.googleapis.com" || url.origin === "https://fonts.gstatic.com",
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts",
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));

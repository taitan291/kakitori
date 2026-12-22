import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import {
  materialSymbolsSvgo,
  notoSansJpSubset,
} from "./scripts/vite-assets.ts";

export default defineConfig({
  plugins: [
    // 同梱の文字とアイコンを小さくする（scripts/vite-assets.ts）
    notoSansJpSubset(),
    materialSymbolsSvgo(),
    tailwindcss(),
    svelte(),
    // PWA（設計計画書 4.2「PWA と Service Worker」）
    VitePWA({
      registerType: "prompt", // 新しい版は、出題中ではないときに利用者が押して反映する
      injectRegister: false,
      includeAssets: ["icons/apple-touch-icon.png"],
      manifest: {
        name: "漢字と英単語の書き取り",
        short_name: "漢字",
        description: "漢字と英単語の書き取りを手書きで練習する",
        lang: "ja",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "any",
        background_color: "#fafaf9",
        theme_color: "#1c1917",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,webmanifest}"],
        navigateFallback: "/index.html",
        // ないパス（/xxx）は Service Worker がアプリを返さず、サーバーの 404.html を出す
        navigateFallbackAllowlist: [/^\/(index\.html)?(\?.*)?$/],
        // ログイン画面への転送をキャッシュしない
        navigateFallbackDenylist: [/^\/login/, /^\/logout/, /^\/data\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // 同梱のフォント（Noto Sans JP）は文字の範囲ごとに分かれているので、使った分だけ残す
            // （ビルドで使う文字だけに減らしている。scripts/vite-assets.ts）
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/assets/") &&
              url.pathname.endsWith(".woff2"),
            handler: "CacheFirst",
            options: {
              cacheName: "fonts",
              expiration: { maxEntries: 200 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // 問題データ（漢字・英単語・テストの一覧）は、取れたら必ずキャッシュを新しくする。
            // 画面はこのキャッシュを先に読む（src/state/fetch-data.ts。名前をそろえる）
            urlPattern: ({ url }) =>
              /^\/data\/(questions|tests|vocab-words|vocab-sentences)\.json$/.test(
                url.pathname,
              ),
            handler: "NetworkFirst",
            options: {
              cacheName: "questions",
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
  },
});

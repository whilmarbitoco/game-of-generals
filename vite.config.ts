import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { nitro } from 'nitro/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  server: {
    port: 3000,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    /**
     * Nitro produces the deployable server in `.output/`, which is what
     * `npm start` runs. It also auto-detects its hosting preset from the
     * environment — on Vercel the `VERCEL` env var selects the vercel preset
     * and emits serverless functions — so no `vercel.json` is required.
     */
    nitro({
      /**
       * `firebase-admin` must NOT be bundled into the server chunks.
       *
       * It reaches Firestore through `google-gax`, which reads its gRPC
       * `.proto` files off disk at import time via
       * `path.join(__dirname, "..", "..", "build", "protos")`. Bundling that
       * into an ESM chunk breaks it twice over: `__dirname` does not exist in
       * ES module scope (crashing every server function with a
       * `ReferenceError`), and the `.proto` files are never emitted, so even a
       * `__dirname` shim would only move the failure one line down.
       *
       * Listing it here marks it external and hands it to the file tracer,
       * which copies the real package tree into `.output/server/node_modules`.
       * The tracer carries a dedicated `google-gax` rule that recognises the
       * `googleProtoFilesDir` lookup above and emits the proto directory
       * alongside it. Tracing follows imports, so `@google-cloud/firestore`
       * and `google-gax` come along without being named.
       */
      traceDeps: ['firebase-admin'],
    }),
    // react's vite plugin must come after start's vite plugin
    viteReact(),
  ],
})

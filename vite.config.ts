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
    nitro(),
    // react's vite plugin must come after start's vite plugin
    viteReact(),
  ],
})

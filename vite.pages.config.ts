// Prototype-only static build for GitHub Pages. Lovable never uses this file.
// AI and shopping server functions are swapped for stubs (pages/stubs.ts): cached/demo results still work.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const base = process.env.PAGES_BASE ?? "/pairly-notes/kodi/";

const clientRoot = {
  name: "pages-client-root",
  enforce: "pre" as const,
  // The app root route renders a full <html> document (SSR shell); use a client-only root instead.
  resolveId(source: string, importer?: string) {
    if (source === "./routes/__root" && importer?.endsWith("routeTree.gen.ts")) return r("./pages/root.tsx");
  },
};

export default defineConfig({
  root: r("./pages"),
  base,
  plugins: [clientRoot, react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^@\/lib\/(styleGeneration|shopping)\.functions$/, replacement: r("./pages/stubs.ts") },
      { find: /^@\//, replacement: r("./src") + "/" },
    ],
  },
  build: { outDir: r("./dist-pages"), emptyOutDir: true },
});

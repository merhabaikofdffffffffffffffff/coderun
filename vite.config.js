import { defineConfig } from "vite";

export default defineConfig({
  server: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp"
    },
    proxy: {
      "/api/extensions": {
        target: "https://open-vsx.org",
        changeOrigin: true,
        rewrite(path) {
          const url = new URL(path, "http://vite.local");
          if (url.pathname === "/api/extensions/search") {
            url.pathname = "/api/-/search";
          } else if (url.pathname === "/api/extensions/download") {
            const namespace = encodeURIComponent(url.searchParams.get("namespace") || "");
            const name = encodeURIComponent(url.searchParams.get("name") || "");
            const version = encodeURIComponent(url.searchParams.get("version") || "");
            const filename = encodeURIComponent(`${url.searchParams.get("namespace")}.${url.searchParams.get("name")}-${url.searchParams.get("version")}.vsix`);
            url.pathname = `/api/${namespace}/${name}/${version}/file/${filename}`;
          }
          return `${url.pathname}${url.search}`;
        }
      }
    }
  },
  preview: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp"
    }
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/monaco-editor/")) return "monaco";
          if (id.includes("/node_modules/@xterm/")) return "xterm";
          if (
            id.includes("/node_modules/react/") ||
            id.includes("/node_modules/react-dom/") ||
            id.includes("/node_modules/scheduler/")
          ) return "react-vendor";
        }
      }
    }
  }
});

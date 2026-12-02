import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const gateway = env.VITE_DEV_GATEWAY_URL || "http://localhost:8080";

  return {
    server: {
      host: "0.0.0.0",
      port: 5173,
      // Permite o preview HTTPS do sandbox/Arena sem liberar o servidor para a rede local.
      allowedHosts: true,
      proxy: {
        "/api": {
          target: gateway,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
      },
    },
    preview: {
      host: "0.0.0.0",
      port: 4173,
    },
    build: {
      outDir: "dist",
      sourcemap: true,
    },
  };
});

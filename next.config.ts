import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";
const csp = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "worker-src 'self' blob:", `connect-src 'self'${dev ? " ws:" : ""}`,
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  // Loaded by Node at runtime instead of being bundled.
  serverExternalPackages: ["sharp", "mongodb", "onnxruntime-web", "@tensorflow/tfjs-core", "@tensorflow/tfjs-converter", "@tensorflow/tfjs-backend-wasm"],
  outputFileTracingExcludes: { "/*": [".data/**"] },
  // Model weights and wasm engines are opened by path, so the bundler has to be told about them.
  outputFileTracingIncludes: Object.fromEntries(["/api/lessons", "/api/look"].map((r) => [r, [
    "models/*.{onnx,json,bin}", "node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm",
    "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{wasm,mjs}",
  ]])),
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "Content-Security-Policy", value: csp },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "geolocation=(), microphone=(), payment=(), usb=(), browsing-topics=()" },
      // Older browsers ignore frame-ancestors; this keeps the site out of other sites' frames there too.
      { key: "X-Frame-Options", value: "DENY" },
      // Other windows cannot reach into this one, which blocks a family of cross-site leaks.
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      // HTTPS only, for two years. Not sent in development, where the site runs on plain http.
      ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000" }]),
    ],
  }, {
    // The example pictures rarely change: browsers keep them a day and refresh them quietly after that.
    source: "/samples/:file*",
    headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
  }],
};

export default config;

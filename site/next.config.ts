import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // OCR des CV PDF en image : binaire natif (rendu) et worker + wasm
  // (Tesseract) chargés tels quels depuis node_modules.
  serverExternalPackages: ["@napi-rs/canvas", "tesseract.js", "tesseract.js-core"],
  outputFileTracingIncludes: {
    "/api/cv/**": ["./node_modules/tesseract.js/**/*", "./node_modules/tesseract.js-core/**/*"],
  },
};

export default nextConfig;

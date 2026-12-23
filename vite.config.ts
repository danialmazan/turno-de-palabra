/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: process.env.BASE_PATH ?? "/turno-de-palabra/",
  define: { __LEGISLATURAS__: readFileSync(new URL("public/data/legislaturas.json", import.meta.url), "utf8") },
  plugins: [react()],
  build: { target: "es2022" },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});

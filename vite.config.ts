/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: process.env.BASE_PATH ?? "/turno-de-palabra/",
  plugins: [react()],
  build: { target: "es2022" },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});

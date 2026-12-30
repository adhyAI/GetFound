import { defineConfig } from "vitest/config";
// `pnpm test:live`: drives the real engines through the signed-in GetFound Chrome profile. Needs a
// getfound.config.yaml in the working directory and `getfound login` done. Never part of `pnpm test`.
export default defineConfig({ test: { include: ["test/live/**/*.test.ts"], testTimeout: 15 * 60 * 1000, hookTimeout: 60 * 1000 } });

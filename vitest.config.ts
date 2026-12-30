import { defineConfig } from "vitest/config";
// `pnpm test` is pure: no network, no Chrome. Live engine tests live under test/live and run only with `pnpm test:live`.
export default defineConfig({ test: { include: ["test/**/*.test.ts"], exclude: ["test/live/**", "node_modules/**"] } });

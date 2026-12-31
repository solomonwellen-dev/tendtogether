import { defineConfig } from "vitest/config";
// Its own database, wiped by every test, so files take turns.
process.env.DATABASE_URL = process.env.UNIT_DATABASE_URL ?? "postgres://postgres@localhost:5544/carecircle_unit_test";
export default defineConfig({ resolve: { alias: { "@": import.meta.dirname } }, test: { fileParallelism: false, include: ["tests/db/*.test.ts"] } });

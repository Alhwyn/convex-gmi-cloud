import { afterEach, expect, it, vi } from "vitest";
import { componentsGeneric } from "convex/server";
import { GmiCloud } from "./index.js";
import type { ComponentApi } from "../component/_generated/component.js";
const component = componentsGeneric().gmiCloud as unknown as ComponentApi;
afterEach(() => vi.unstubAllEnvs());
it("uses explicit apiKey over app environment and passes chat metadata", async () => {
  vi.stubEnv("GMI_CLOUD_API_KEY", "env-key");
  const runAction = vi.fn().mockResolvedValue({ choices: [] });
  const gmi = new GmiCloud(component, { apiKey: "explicit-key" });
  await gmi.chat(
    { runAction },
    { request: { model: "test", messages: [] }, userId: "alice" },
  );
  expect(runAction.mock.calls[0][1]).toMatchObject({
    apiKey: "explicit-key",
    userId: "alice",
  });
});
it("reads environment at call time and fails clearly when absent", async () => {
  const gmi = new GmiCloud(component);
  const runAction = vi.fn().mockResolvedValue({ data: [] });
  vi.stubEnv("GMI_CLOUD_API_KEY", "env-key");
  await gmi.listModels({ runAction });
  expect(runAction.mock.calls[0][1]).toEqual({ apiKey: "env-key" });
  vi.stubEnv("GMI_CLOUD_API_KEY", "");
  expect(() => gmi.listModels({ runAction })).toThrow("Set GMI_CLOUD_API_KEY");
});
it("delegates reactive status, listing, usage and totals queries", async () => {
  const runQuery = vi.fn().mockResolvedValue([]);
  const gmi = new GmiCloud(component);
  await gmi.getJob({ runQuery }, "job");
  await gmi.listJobs({ runQuery }, { userId: "alice" });
  await gmi.usage({ runQuery });
  await gmi.usageTotals({ runQuery });
  expect(runQuery.mock.calls.map((c) => c[1])).toEqual([
    { jobId: "job" },
    { userId: "alice" },
    {},
    {},
  ]);
});

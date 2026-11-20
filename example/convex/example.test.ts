import { afterEach, expect, it, vi } from "vitest";
import { initConvexTest } from "./setup.test.js";
import { api } from "./_generated/api.js";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
it("rejects anonymous paid requests and hides other users' usage", async () => {
  const t = initConvexTest();
  await expect(
    t.action(api.example.chat, { model: "test", prompt: "hi" }),
  ).rejects.toThrow("Sign in first");
  await expect(
    t.action(api.example.submitMedia, { model: "test", payload: {} }),
  ).rejects.toThrow("Sign in first");
  expect(await t.query(api.example.usage, {})).toEqual([]);
  expect(await t.query(api.example.jobs, {})).toEqual([]);
});
it.each(["success", "failed"])(
  "passes a typed callback handle across the component boundary on %s",
  async (status) => {
    vi.useFakeTimers();
    vi.stubEnv("GMI_CLOUD_API_KEY", "test-key");
    const t = initConvexTest();
    const alice = t.withIdentity({ subject: "alice", issuer: "test" });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ request_id: "request" }))
        .mockResolvedValue(
          Response.json({
            status,
            outcome: { video_url: "https://example.com/result" },
          }),
        ),
    );
    const jobId = await alice.action(api.example.submitMedia, {
      model: "Veo3",
      payload: { prompt: "Ocean" },
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      await t.run((ctx) => ctx.db.query("completions").collect()),
    ).toMatchObject([{ jobId, status }]);
    expect(await alice.query(api.example.jobs, {})).toMatchObject([{ status }]);
    expect(
      await t
        .withIdentity({ subject: "bob", issuer: "test" })
        .query(api.example.jobs, {}),
    ).toEqual([]);
  },
);

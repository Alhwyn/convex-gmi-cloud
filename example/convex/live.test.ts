import { afterEach, expect, it, vi } from "vitest";
import { initConvexTest } from "./setup.test.js";
import { internal } from "./_generated/api.js";
import { models } from "./live.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
it("preflights the installed component without credentials or fetch", async () => {
  const t = initConvexTest();
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(await t.query(internal.live.preflight, {})).toEqual({
    backend: "ready",
    component: "gmiCloud",
    models,
    usageModels: 0,
  });
  expect(fetch).not.toHaveBeenCalled();
});
it("requires the dedicated live key before calling the provider", async () => {
  const t = initConvexTest();
  vi.stubEnv("GMI_LIVE_API_KEY", "");
  await expect(t.action(internal.live.text, {})).rejects.toThrow(
    "GMI_LIVE_API_KEY is unset",
  );
});
it("runs chat through the component and returns actual text", async () => {
  const t = initConvexTest();
  vi.stubEnv("GMI_LIVE_API_KEY", "test-key");
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [{ id: models.text }] }))
      .mockResolvedValue(
        Response.json({ choices: [{ message: { content: "Hello" } }] }),
      ),
  );
  expect(await t.action(internal.live.text, {})).toEqual({
    model: models.text,
    content: "Hello",
  });
});
it("rejects empty chat completions", async () => {
  const t = initConvexTest();
  vi.stubEnv("GMI_LIVE_API_KEY", "test-key");
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [{ id: models.text }] }))
      .mockResolvedValueOnce(Response.json({ choices: [] })),
  );
  await expect(t.action(internal.live.text, {})).rejects.toThrow(
    "Chat returned no text",
  );
});
it("stops before chat when the smoke model is no longer available", async () => {
  const t = initConvexTest();
  vi.stubEnv("GMI_LIVE_API_KEY", "test-key");
  const fetch = vi.fn().mockResolvedValue(Response.json({ data: [] }));
  vi.stubGlobal("fetch", fetch);

  await expect(t.action(internal.live.text, {})).rejects.toThrow(
    `Smoke model ${models.text} is not in the GMI catalog`,
  );
  expect(fetch).toHaveBeenCalledTimes(1);
});
it.each(["image", "video"] as const)(
  "submits and observes a %s job through the component",
  async (modality) => {
    vi.useFakeTimers();
    const t = initConvexTest();
    vi.stubEnv("GMI_LIVE_API_KEY", "test-key");
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ request_id: "request" }))
      .mockResolvedValue(
        Response.json({
          status: "success",
          outcome: { media_urls: ["https://example.com/result"] },
        }),
      );
    vi.stubGlobal("fetch", fetch);
    const jobId = await t.action(internal.live.submit, { modality });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
      model: models[modality],
    });
    expect(await t.query(internal.live.job, { jobId })).toMatchObject({
      status: "pending",
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.query(internal.live.job, { jobId })).toMatchObject({
      status: "success",
      outcome: { media_urls: ["https://example.com/result"] },
    });
  },
);

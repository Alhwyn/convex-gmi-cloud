import { afterEach, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api.js";
import { initConvexTest } from "./setup.test.js";
import { QUEUE_URL } from "./httpClient.js";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const args = {
  apiKey: "test-key",
  model: "Veo3",
  payload: { prompt: "Ocean" },
  userId: "alice",
};
it("submits documented payload, polls with backoff, and stores result URLs reactively", async () => {
  vi.useFakeTimers();
  const t = initConvexTest();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ request_id: "req/1", status: "dispatched" }),
    )
    .mockResolvedValueOnce(Response.json({ status: "processing" }))
    .mockResolvedValueOnce(
      Response.json({
        status: "success",
        outcome: { video_url: "https://example.com/video.mp4" },
      }),
    );
  vi.stubGlobal("fetch", fetch);
  const jobId = await t.action(api.jobs.submit, args);
  expect(fetch.mock.calls[0][0]).toBe(QUEUE_URL);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    model: args.model,
    payload: args.payload,
  });
  expect(await t.query(api.jobs.get, { jobId })).toMatchObject({
    status: "pending",
    attempts: 0,
  });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(fetch.mock.calls[1][0]).toBe(QUEUE_URL + "/req%2F1");
  expect(await t.query(api.jobs.get, { jobId })).toMatchObject({
    status: "success",
    attempts: 2,
    outcome: { video_url: "https://example.com/video.mp4" },
  });
  expect(await t.query(api.jobs.list, { userId: "bob" })).toEqual([]);
  expect(await t.query(api.jobs.list, { userId: "alice" })).toHaveLength(1);
  const job = await t.query(api.jobs.get, { jobId });
  expect(job).not.toHaveProperty("apiKey");
});
it.each(["failed", "error", "cancelled"])(
  "terminates a %s job",
  async (status) => {
    vi.useFakeTimers();
    const t = initConvexTest();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ request_id: "req" }))
        .mockResolvedValue(Response.json({ status })),
    );
    const jobId = await t.action(api.jobs.submit, args);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.query(api.jobs.get, { jobId })).toMatchObject({
      status: "failed",
      error: "GMI job failed",
    });
  },
);
it("retries transient HTTP errors and stops on deadline", async () => {
  vi.useFakeTimers();
  const t = initConvexTest();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ request_id: "req" }))
    .mockImplementation(() =>
      Promise.resolve(new Response("", { status: 429 })),
    );
  vi.stubGlobal("fetch", fetch);
  const jobId = await t.action(api.jobs.submit, { ...args, timeoutMs: 4000 });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await t.query(api.jobs.get, { jobId })).toMatchObject({
    status: "timeout",
  });
  expect(fetch).toHaveBeenCalledTimes(3);
});
it("fails permanent auth errors rather than retrying", async () => {
  vi.useFakeTimers();
  const t = initConvexTest();
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ request_id: "req" }))
      .mockResolvedValue(new Response("", { status: 401 })),
  );
  const jobId = await t.action(api.jobs.submit, args);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await t.query(api.jobs.get, { jobId })).toMatchObject({
    status: "failed",
    error: "GMI Cloud HTTP 401",
  });
});
it.each([{}, { request_id: "" }])(
  "rejects invalid submission responses",
  async (data) => {
    const t = initConvexTest();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(data)));
    await expect(t.action(api.jobs.submit, args)).rejects.toThrow(
      "Invalid GMI request_id",
    );
    expect(await t.query(api.jobs.list, {})).toEqual([]);
  },
);
it("rejects submission HTTP errors and invalid deadlines", async () => {
  const t = initConvexTest();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("", { status: 400 })),
  );
  await expect(t.action(api.jobs.submit, args)).rejects.toThrow(
    "GMI Cloud HTTP 400",
  );
  await expect(
    t.action(api.jobs.submit, { ...args, timeoutMs: 0 }),
  ).rejects.toThrow("timeoutMs");
  expect(await t.query(api.jobs.list, {})).toEqual([]);
});
it.each(["network", "json"])(
  "sanitizes submission %s errors without storing provider details",
  async (kind) => {
    const t = initConvexTest();
    const fetch = vi.fn();
    if (kind === "network")
      fetch.mockRejectedValue(new Error("secret provider details test-key"));
    else fetch.mockResolvedValue(new Response("secret provider details"));
    vi.stubGlobal("fetch", fetch);
    await expect(t.action(api.jobs.submit, args)).rejects.toThrow(
      /^GMI Cloud request failed$/,
    );
    expect(await t.query(api.jobs.list, {})).toEqual([]);
  },
);
it("handles empty jobs and ignores repeat polls after completion", async () => {
  vi.useFakeTimers();
  const t = initConvexTest();
  expect(await t.query(api.jobs.list, {})).toEqual([]);
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ request_id: "req" }))
      .mockResolvedValue(Response.json({ status: "success", outcome: {} })),
  );
  const jobId = await t.action(api.jobs.submit, args);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await t.action(internal.jobs.poll, { jobId, apiKey: args.apiKey });
  expect(fetch).not.toHaveBeenCalled();
});

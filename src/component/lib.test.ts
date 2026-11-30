import { afterEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api.js";
import { initConvexTest } from "./setup.test.js";
import { LLM_URL } from "./httpClient.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const chatArgs = {
  apiKey: "test-key",
  request: { model: "test-model", messages: [{ role: "user", content: "Hi" }] },
  userId: "alice",
  tag: "test",
};
const completion = {
  choices: [{ message: { content: "Hello" } }],
  usage: { prompt_tokens: 4, completion_tokens: 7 },
};
describe("chat and usage", () => {
  it("returns completion, forwards options, and atomically maintains per-user and global totals", async () => {
    const t = initConvexTest();
    const fetch = vi.fn().mockResolvedValue(Response.json(completion));
    vi.stubGlobal("fetch", fetch);
    expect(
      await t.action(api.lib.chat, {
        ...chatArgs,
        request: {
          ...chatArgs.request,
          temperature: 0.5,
          max_tokens: 20,
          extra: { top_p: 0.9, stream: true },
        },
      }),
    ).toEqual(completion);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(LLM_URL + "/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer test-key");
    expect(JSON.parse(init.body)).toMatchObject({
      model: "test-model",
      temperature: 0.5,
      max_tokens: 20,
      top_p: 0.9,
      stream: false,
    });
    const usage = await t.query(api.lib.usage, { userId: "alice" });
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({
      promptTokens: 4,
      completionTokens: 7,
      status: "success",
      tag: "test",
    });
    expect(usage[0].latencyMs).toBeGreaterThanOrEqual(0);
    expect(await t.query(api.lib.totals, {})).toMatchObject([
      {
        model: "test-model",
        promptTokens: 4,
        completionTokens: 7,
        requests: 1,
      },
    ]);
    expect(await t.query(api.lib.totals, { userId: "alice" })).toMatchObject([
      { promptTokens: 4 },
    ]);
    expect(await t.query(api.lib.usage, { userId: "bob" })).toEqual([]);
  });
  it("returns empty usage and totals before any calls", async () => {
    const t = initConvexTest();
    expect(await t.query(api.lib.usage, {})).toEqual([]);
    expect(await t.query(api.lib.totals, {})).toEqual([]);
  });
  it.each(["http", "network", "malformed", "empty"])(
    "logs %s errors without leaking provider text",
    async (kind) => {
      const t = initConvexTest();
      const fetch = vi.fn();
      if (kind === "http")
        fetch.mockResolvedValue(
          new Response("secret upstream detail", { status: 401 }),
        );
      if (kind === "network")
        fetch.mockRejectedValue(new Error("secret network detail"));
      if (kind === "malformed") fetch.mockResolvedValue(Response.json({}));
      vi.stubGlobal("fetch", fetch);
      await expect(
        t.action(
          api.lib.chat,
          kind === "empty"
            ? { ...chatArgs, request: { model: "test-model", messages: [] } }
            : chatArgs,
        ),
      ).rejects.toThrow(
        kind === "http" ? "GMI Cloud HTTP 401" : "Chat request failed",
      );
      expect((await t.query(api.lib.usage, {}))[0]).toMatchObject({
        status: "error",
        promptTokens: 0,
        completionTokens: 0,
      });
      if (kind === "empty") expect(fetch).not.toHaveBeenCalled();
    },
  );
  it("accumulates requests including missing usage, and limits recent results", async () => {
    const t = initConvexTest();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => Response.json({ choices: [] })),
    );
    await t.action(api.lib.chat, chatArgs);
    await t.action(api.lib.chat, chatArgs);
    expect(await t.query(api.lib.usage, { limit: 1 })).toHaveLength(1);
    expect(await t.query(api.lib.totals, {})).toMatchObject([
      { requests: 2, promptTokens: 0 },
    ]);
  });
});
describe("models", () => {
  it("caches per credential, refreshes on TTL expiry and supports forced refresh", async () => {
    const t = initConvexTest();
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockImplementation(() => Response.json({ data: [{ id: "model" }] }));
    vi.stubGlobal("fetch", fetch);
    const args = { apiKey: "one", ttlMs: 1000 };
    await t.action(api.lib.models, args);
    await t.action(api.lib.models, args);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1001);
    await t.action(api.lib.models, args);
    await t.action(api.lib.models, { ...args, forceRefresh: true });
    await t.action(api.lib.models, { apiKey: "two" });
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(fetch.mock.calls[0][0]).toBe(LLM_URL + "/models");
  });
  it("caches an empty model list", async () => {
    const t = initConvexTest();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => Response.json({ data: [] })),
    );
    expect(await t.action(api.lib.models, { apiKey: "one" })).toEqual({
      data: [],
    });
  });
  it.each([401, 500])("does not cache HTTP %s errors", async (status) => {
    const t = initConvexTest();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("", { status })),
    );
    await expect(t.action(api.lib.models, { apiKey: "one" })).rejects.toThrow(
      "GMI Cloud HTTP",
    );
    expect(await t.run((ctx) => ctx.db.query("models").collect())).toEqual([]);
  });
  it("rejects malformed model responses", async () => {
    const t = initConvexTest();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({})));
    await expect(t.action(api.lib.models, { apiKey: "one" })).rejects.toThrow(
      "Invalid GMI models",
    );
  });
  it.each(["network", "json"])(
    "sanitizes model %s errors without caching provider details",
    async (kind) => {
      const t = initConvexTest();
      const fetch = vi.fn();
      if (kind === "network")
        fetch.mockRejectedValue(new Error("secret provider details test-key"));
      else fetch.mockResolvedValue(new Response("secret provider details"));
      vi.stubGlobal("fetch", fetch);
      await expect(
        t.action(api.lib.models, { apiKey: "test-key" }),
      ).rejects.toThrow(/^GMI Cloud request failed$/);
      expect(await t.run((ctx) => ctx.db.query("models").collect())).toEqual(
        [],
      );
    },
  );
  it.each(["forced", "expired"])(
    "preserves the cache after a failed %s refresh",
    async (mode) => {
      vi.useFakeTimers();
      const t = initConvexTest();
      const data = { data: [{ id: "cached-model" }] };
      const fetch = vi
        .fn()
        .mockResolvedValueOnce(Response.json(data))
        .mockResolvedValueOnce(new Response("", { status: 503 }));
      vi.stubGlobal("fetch", fetch);
      const args = { apiKey: "one", ttlMs: 1000 };
      await t.action(api.lib.models, args);
      const cached = await t.run((ctx) => ctx.db.query("models").unique());
      expect(cached).not.toBeNull();

      vi.advanceTimersByTime(mode === "expired" ? 1001 : 100);
      await expect(
        t.action(api.lib.models, {
          ...args,
          forceRefresh: mode === "forced",
        }),
      ).rejects.toThrow("GMI Cloud HTTP 503");

      expect(
        await t.query(internal.lib.cachedModels, { key: cached!.key }),
      ).toEqual(cached);
      if (mode === "forced")
        expect(await t.action(api.lib.models, args)).toEqual(data);
      expect(fetch).toHaveBeenCalledTimes(2);
    },
  );
});

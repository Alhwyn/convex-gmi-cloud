import { v } from "convex/values";
import {
  action,
  query,
  internalQuery,
  internalMutation,
} from "./_generated/server.js";
import { internal } from "./_generated/api.js";
import schema, { usageFields } from "./schema.js";
import { LLM_URL, request } from "./httpClient.js";

export const logUsage = internalMutation({
  args: usageFields,
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.insert("usage", args);
    for (const userId of args.userId === undefined
      ? [undefined]
      : [undefined, args.userId]) {
      const row = await ctx.db
        .query("totals")
        .withIndex("by_userId_and_model", (q) =>
          q.eq("userId", userId).eq("model", args.model),
        )
        .unique();
      const totals = {
        promptTokens: (row?.promptTokens ?? 0) + args.promptTokens,
        completionTokens: (row?.completionTokens ?? 0) + args.completionTokens,
        requests: (row?.requests ?? 0) + 1,
      };
      if (row) await ctx.db.patch("totals", row._id, totals);
      else
        await ctx.db.insert("totals", { model: args.model, userId, ...totals });
    }
    return null;
  },
});
export const chat = action({
  args: {
    apiKey: v.string(),
    request: v.object({
      model: v.string(),
      messages: v.array(v.any()),
      temperature: v.optional(v.number()),
      max_tokens: v.optional(v.number()),
      extra: v.optional(v.record(v.string(), v.any())),
    }),
    userId: v.optional(v.string()),
    tag: v.optional(v.string()),
  },
  returns: v.any(),
  handler: async (ctx, args): Promise<any> => {
    const start = Date.now();
    let result: any;
    let error: string | undefined;
    try {
      if (!args.request.messages.length) throw new Error("Empty messages");
      const { extra, ...body } = args.request;
      result = await request(`${LLM_URL}/chat/completions`, args.apiKey, {
        ...extra,
        ...body,
        stream: false,
      });
      if (!Array.isArray(result?.choices)) throw new Error("Invalid response");
    } catch (e) {
      error =
        e instanceof Error && e.message.startsWith("GMI Cloud HTTP")
          ? e.message
          : "Chat request failed";
    }
    await ctx.runMutation(internal.lib.logUsage, {
      model: args.request.model,
      userId: args.userId,
      tag: args.tag,
      promptTokens:
        typeof result?.usage?.prompt_tokens === "number"
          ? result.usage.prompt_tokens
          : 0,
      completionTokens:
        typeof result?.usage?.completion_tokens === "number"
          ? result.usage.completion_tokens
          : 0,
      latencyMs: Date.now() - start,
      status: error ? "error" : "success",
      ...(error ? { error } : {}),
    });
    if (error) throw new Error(error);
    return result;
  },
});
export const usage = query({
  args: { userId: v.optional(v.string()), limit: v.optional(v.number()) },
  returns: v.array(schema.doc("usage")),
  handler: async (ctx, args) => {
    const q =
      args.userId === undefined
        ? ctx.db.query("usage")
        : ctx.db
            .query("usage")
            .withIndex("by_userId", (q) => q.eq("userId", args.userId));
    return await q
      .order("desc")
      .take(Math.max(1, Math.min(args.limit ?? 100, 1000)));
  },
});
export const totals = query({
  args: { userId: v.optional(v.string()) },
  returns: v.array(schema.doc("totals")),
  handler: async (ctx, args) =>
    await ctx.db
      .query("totals")
      .withIndex("by_userId_and_model", (q) => q.eq("userId", args.userId))
      .take(1000),
});
export const cachedModels = internalQuery({
  args: { key: v.string() },
  returns: v.union(v.null(), schema.doc("models")),
  handler: async (ctx, args) =>
    await ctx.db
      .query("models")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .unique(),
});
export const saveModels = internalMutation({
  args: { key: v.string(), data: v.any(), expiresAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const old = await ctx.db
      .query("models")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .unique();
    if (old) await ctx.db.replace("models", old._id, args);
    else await ctx.db.insert("models", args);
    return null;
  },
});
export const models = action({
  args: {
    apiKey: v.string(),
    ttlMs: v.optional(v.number()),
    forceRefresh: v.optional(v.boolean()),
  },
  returns: v.any(),
  handler: async (ctx, args): Promise<any> => {
    const key = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(args.apiKey),
        ),
      ),
    )
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
    const cached = await ctx.runQuery(internal.lib.cachedModels, { key });
    if (cached && cached.expiresAt > Date.now() && !args.forceRefresh)
      return cached.data;
    const data = await request(`${LLM_URL}/models`, args.apiKey);
    if (!Array.isArray(data?.data))
      throw new Error("Invalid GMI models response");
    await ctx.runMutation(internal.lib.saveModels, {
      key,
      data,
      expiresAt:
        Date.now() + Math.max(0, Math.min(args.ttlMs ?? 300_000, 86_400_000)),
    });
    return data;
  },
});

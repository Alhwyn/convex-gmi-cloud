import { action, query, internalMutation } from "./_generated/server.js";
import { components, internal } from "./_generated/api.js";
import { GmiCloud } from "@alhwyn/convex-gmi-cloud";
import { v } from "convex/values";
const gmi = new GmiCloud(components.gmiCloud);

export const chat = action({
  args: { prompt: v.string(), model: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in first");
    return await gmi.chat(ctx, {
      request: {
        model: args.model,
        messages: [{ role: "user", content: args.prompt }],
      },
      userId: identity.tokenIdentifier,
    });
  },
});
export const usage = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    return await gmi.usage(ctx, { userId: identity.tokenIdentifier });
  },
});
export const completed = internalMutation({
  args: { jobId: v.string(), status: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.insert("completions", args);
    return null;
  },
});

export const submitMedia = action({
  args: { model: v.string(), payload: v.any() },
  returns: v.string(),
  handler: async (ctx, args): Promise<string> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in first");
    return await gmi.submitJob(ctx, {
      ...args,
      userId: identity.tokenIdentifier,
      onComplete: internal.example.completed,
    });
  },
});
export const jobs = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    return await gmi.listJobs(ctx, { userId: identity.tokenIdentifier });
  },
});

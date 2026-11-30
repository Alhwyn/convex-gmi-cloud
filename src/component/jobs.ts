import { v } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server.js";
import { internal } from "./_generated/api.js";
import type { Id, Doc } from "./_generated/dataModel.js";
import type { FunctionHandle } from "convex/server";
import { GmiHttpError, QUEUE_URL, request } from "./httpClient.js";
import schema, { jobStatus } from "./schema.js";

export const insert = internalMutation({
  args: {
    model: v.string(),
    userId: v.optional(v.string()),
    requestId: v.string(),
    apiKey: v.string(),
    timeoutMs: v.number(),
    onComplete: v.optional(v.string()),
  },
  returns: v.id("jobs"),
  handler: async (ctx, { apiKey, timeoutMs, ...args }) => {
    const jobId = await ctx.db.insert("jobs", {
      ...args,
      status: "pending",
      attempts: 0,
      deadline: Date.now() + timeoutMs,
    });
    await ctx.scheduler.runAfter(1000, internal.jobs.poll, { jobId, apiKey });
    return jobId;
  },
});
export const submit = action({
  args: {
    apiKey: v.string(),
    model: v.string(),
    payload: v.any(),
    userId: v.optional(v.string()),
    timeoutMs: v.optional(v.number()),
    onComplete: v.optional(v.string()),
  },
  returns: v.id("jobs"),
  handler: async (ctx, args): Promise<Id<"jobs">> => {
    const timeoutMs = args.timeoutMs ?? 900_000;
    if (
      !Number.isFinite(timeoutMs) ||
      timeoutMs < 1000 ||
      timeoutMs > 86_400_000
    )
      throw new Error("timeoutMs must be between 1000 and 86400000");
    const data = await request(QUEUE_URL, args.apiKey, {
      model: args.model,
      payload: args.payload,
    });
    if (typeof data?.request_id !== "string" || !data.request_id)
      throw new Error("Invalid GMI request_id");
    return await ctx.runMutation(internal.jobs.insert, {
      apiKey: args.apiKey,
      model: args.model,
      userId: args.userId,
      requestId: data.request_id,
      timeoutMs,
      onComplete: args.onComplete,
    });
  },
});
export const load = internalQuery({
  args: { jobId: v.id("jobs") },
  returns: v.union(v.null(), schema.doc("jobs")),
  handler: async (ctx, args) => await ctx.db.get("jobs", args.jobId),
});
export const advance = internalMutation({
  args: {
    jobId: v.id("jobs"),
    apiKey: v.string(),
    status: jobStatus,
    outcome: v.optional(v.any()),
    error: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const job = await ctx.db.get("jobs", args.jobId);
    if (!job || job.status !== "pending") return null;
    const status =
      args.status === "pending" && Date.now() >= job.deadline
        ? "timeout"
        : args.status;
    await ctx.db.patch("jobs", job._id, {
      status,
      attempts: job.attempts + 1,
      ...(args.outcome === undefined ? {} : { outcome: args.outcome }),
      ...(args.error ? { error: args.error } : {}),
    });
    if (status === "pending") {
      await ctx.scheduler.runAfter(
        Math.min(
          30_000,
          1000 * 2 ** Math.min(job.attempts + 1, 5),
          Math.max(0, job.deadline - Date.now()),
        ),
        internal.jobs.poll,
        { jobId: job._id, apiKey: args.apiKey },
      );
    } else if (job.onComplete) {
      await ctx.scheduler.runAfter(
        0,
        job.onComplete as FunctionHandle<
          "mutation",
          { jobId: string; status: string }
        >,
        { jobId: job._id, status },
      );
    }
    return null;
  },
});
export const poll = internalAction({
  args: { jobId: v.id("jobs"), apiKey: v.string() },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const job: Doc<"jobs"> | null = await ctx.runQuery(internal.jobs.load, {
      jobId: args.jobId,
    });
    if (!job || job.status !== "pending") return null;
    if (Date.now() >= job.deadline) {
      await ctx.runMutation(internal.jobs.advance, {
        ...args,
        status: "timeout",
      });
      return null;
    }
    let status: "pending" | "success" | "failed" = "pending";
    let outcome: any;
    let error: string | undefined;
    try {
      const data = await request(
        `${QUEUE_URL}/${encodeURIComponent(job.requestId)}`,
        args.apiKey,
      );
      if (typeof data?.status !== "string")
        throw new Error("Invalid poll response");
      if (data.status === "success") {
        status = "success";
        outcome = data.outcome ?? null;
      } else if (
        ["failed", "failure", "error", "cancelled", "canceled"].includes(
          data.status,
        )
      ) {
        status = "failed";
        error = "GMI job failed";
      }
    } catch (e) {
      if (
        e instanceof GmiHttpError &&
        e.status < 500 &&
        ![408, 429].includes(e.status)
      ) {
        status = "failed";
        error = e.message;
      }
    }
    await ctx.runMutation(internal.jobs.advance, {
      ...args,
      status,
      ...(outcome === undefined ? {} : { outcome }),
      ...(error ? { error } : {}),
    });
    return null;
  },
});
export const get = query({
  args: { jobId: v.id("jobs") },
  returns: v.union(v.null(), schema.doc("jobs")),
  handler: async (ctx, args) => await ctx.db.get("jobs", args.jobId),
});
export const list = query({
  args: { userId: v.optional(v.string()), limit: v.optional(v.number()) },
  returns: v.array(schema.doc("jobs")),
  handler: async (ctx, args) => {
    const q =
      args.userId === undefined
        ? ctx.db.query("jobs")
        : ctx.db
            .query("jobs")
            .withIndex("by_userId", (q) => q.eq("userId", args.userId));
    return await q
      .order("desc")
      .take(Math.max(1, Math.min(args.limit ?? 100, 1000)));
  },
});

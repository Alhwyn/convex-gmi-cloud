import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
export const usageFields = {
  model: v.string(),
  userId: v.optional(v.string()),
  tag: v.optional(v.string()),
  promptTokens: v.number(),
  completionTokens: v.number(),
  latencyMs: v.number(),
  status: v.union(v.literal("success"), v.literal("error")),
  error: v.optional(v.string()),
};
export const jobStatus = v.union(
  v.literal("pending"),
  v.literal("success"),
  v.literal("failed"),
  v.literal("timeout"),
);
export default defineSchema({
  usage: defineTable(usageFields).index("by_userId", ["userId"]),
  totals: defineTable({
    model: v.string(),
    userId: v.optional(v.string()),
    promptTokens: v.number(),
    completionTokens: v.number(),
    requests: v.number(),
  }).index("by_userId_and_model", ["userId", "model"]),
  models: defineTable({
    key: v.string(),
    data: v.any(),
    expiresAt: v.number(),
  }).index("by_key", ["key"]),
  jobs: defineTable({
    model: v.string(),
    userId: v.optional(v.string()),
    requestId: v.string(),
    status: jobStatus,
    outcome: v.optional(v.any()),
    error: v.optional(v.string()),
    attempts: v.number(),
    deadline: v.number(),
    onComplete: v.optional(v.string()),
  }).index("by_userId", ["userId"]),
});

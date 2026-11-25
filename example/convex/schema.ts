import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  completions: defineTable({ jobId: v.string(), status: v.string() }),
});

import { v } from "convex/values";
import { GmiCloud } from "@alhwyn/convex-gmi-cloud";
import { components } from "./_generated/api.js";
import { internalAction, internalQuery } from "./_generated/server.js";

export const models = {
  text: "deepseek-ai/DeepSeek-V3.2",
  image: "seedream-5.0-lite",
  video: "Wan-AI_Wan2.1-T2V-14B",
};
function client() {
  const apiKey = process.env.GMI_LIVE_API_KEY;
  if (!apiKey) throw new Error("GMI_LIVE_API_KEY is unset");
  return new GmiCloud(components.gmiCloud, { apiKey });
}
export const preflight = internalQuery({
  args: {},
  returns: v.object({
    backend: v.literal("ready"),
    component: v.literal("gmiCloud"),
    models: v.object({
      text: v.string(),
      image: v.string(),
      video: v.string(),
    }),
    usageModels: v.number(),
  }),
  handler: async (ctx) => {
    const totals = await new GmiCloud(components.gmiCloud).usageTotals(ctx);
    return {
      backend: "ready" as const,
      component: "gmiCloud" as const,
      models,
      usageModels: totals.length,
    };
  },
});
export const text = internalAction({
  args: {},
  returns: v.object({ model: v.string(), content: v.string() }),
  handler: async (ctx) => {
    const gmi = client();
    const catalog = await gmi.listModels(ctx);
    if (
      !catalog.data.some(
        (model: { id?: string } | null) => model?.id === models.text,
      )
    )
      throw new Error(`Smoke model ${models.text} is not in the GMI catalog`);
    const result = await gmi.chat(ctx, {
      request: {
        model: models.text,
        messages: [{ role: "user", content: "Reply with a short greeting." }],
        max_tokens: 128,
        temperature: 0,
      },
      userId: "live-smoke",
      tag: "live-smoke",
    });
    const message = result?.choices?.[0]?.message;
    const content = message?.content || message?.reasoning_content;
    if (typeof content !== "string" || !content.trim())
      throw new Error("Chat returned no text");
    return { model: models.text, content };
  },
});
export const submit = internalAction({
  args: { modality: v.union(v.literal("image"), v.literal("video")) },
  returns: v.string(),
  handler: async (ctx, { modality }): Promise<string> => {
    const payload =
      modality === "image"
        ? {
            prompt:
              "A single blue ceramic cup on a white table, studio photograph.",
            size: "2K",
            max_images: 1,
            sequential_image_generation: "disabled",
          }
        : {
            prompt:
              "A blue ceramic cup on a white table, static camera, gentle sunlight.",
            video_length: 5,
            prompt_extend: false,
          };
    return await client().submitJob(ctx, {
      model: models[modality],
      payload,
      userId: "live-smoke",
      timeoutMs: 15 * 60_000,
    });
  },
});
export const job = internalQuery({
  args: { jobId: v.string() },
  returns: v.any(),
  handler: async (ctx, args) =>
    await new GmiCloud(components.gmiCloud).getJob(ctx, args.jobId),
});

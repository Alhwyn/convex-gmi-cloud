import { createFunctionHandle } from "convex/server";
import type {
  FunctionArgs,
  FunctionReference,
  GenericActionCtx,
  GenericDataModel,
  GenericQueryCtx,
} from "convex/server";
import type { ComponentApi } from "../component/_generated/component.js";
type ActionCtx = Pick<GenericActionCtx<GenericDataModel>, "runAction">;
type QueryCtx = Pick<GenericQueryCtx<GenericDataModel>, "runQuery">;
type ChatArgs = Omit<FunctionArgs<ComponentApi["lib"]["chat"]>, "apiKey">;
type SubmitArgs = Omit<
  FunctionArgs<ComponentApi["jobs"]["submit"]>,
  "apiKey" | "onComplete"
> & {
  onComplete?: FunctionReference<
    "mutation",
    "public" | "internal",
    { jobId: string; status: string },
    any
  >;
};
export class GmiCloud {
  constructor(
    public component: ComponentApi,
    private options: { apiKey?: string } = {},
  ) {}
  private key() {
    const key = this.options.apiKey ?? process.env.GMI_CLOUD_API_KEY;
    if (!key) throw new Error("Set GMI_CLOUD_API_KEY or pass apiKey");
    return key;
  }
  chat(ctx: ActionCtx, args: ChatArgs) {
    return ctx.runAction(this.component.lib.chat, {
      ...args,
      apiKey: this.key(),
    });
  }
  listModels(
    ctx: ActionCtx,
    args: { ttlMs?: number; forceRefresh?: boolean } = {},
  ) {
    return ctx.runAction(this.component.lib.models, {
      ...args,
      apiKey: this.key(),
    });
  }
  async submitJob(ctx: ActionCtx, { onComplete, ...args }: SubmitArgs) {
    return await ctx.runAction(this.component.jobs.submit, {
      ...args,
      apiKey: this.key(),
      ...(onComplete
        ? { onComplete: await createFunctionHandle(onComplete) }
        : {}),
    });
  }
  getJob(ctx: QueryCtx, jobId: string) {
    return ctx.runQuery(this.component.jobs.get, {
      jobId: jobId as FunctionArgs<ComponentApi["jobs"]["get"]>["jobId"],
    });
  }
  listJobs(ctx: QueryCtx, args: { userId?: string; limit?: number } = {}) {
    return ctx.runQuery(this.component.jobs.list, args);
  }
  usage(ctx: QueryCtx, args: { userId?: string; limit?: number } = {}) {
    return ctx.runQuery(this.component.lib.usage, args);
  }
  usageTotals(ctx: QueryCtx, args: { userId?: string } = {}) {
    return ctx.runQuery(this.component.lib.totals, args);
  }
}

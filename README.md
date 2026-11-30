# GMI Cloud for Convex

Chat completions and durable image/video generation in your Convex backend.
Usage tracking, model caching, reactive job status, and completion callbacks.

[Get started](#quickstart) · [Chat](#chat-and-usage) · [Models](#models) ·
[Media](#image-and-video) · [Development](#development)

## Quickstart

Install the component and set your backend API key:

```sh
npm install @alhwyn/convex-gmi-cloud convex
npx convex env set GMI_CLOUD_API_KEY your-key
```

> Before the first npm release, run `bun run build && bun pm pack` in this
> repository and install the resulting tarball instead.

Register it in `convex/convex.config.ts`:

```ts
import { defineApp } from "convex/server";
import gmiCloud from "@alhwyn/convex-gmi-cloud/convex.config.js";

const app = defineApp();
app.use(gmiCloud);
export default app;
```

Run `npx convex dev` to generate your app's component references.

## Chat and usage

Create a client in your Convex backend, then call it from an authenticated
action:

```ts
import { v } from "convex/values";
import { GmiCloud } from "@alhwyn/convex-gmi-cloud";
import { action } from "./_generated/server.js";
import { components } from "./_generated/api.js";

const gmi = new GmiCloud(components.gmiCloud);

export const chat = action({
  args: { prompt: v.string() },
  returns: v.any(),
  handler: async (ctx, { prompt }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthorized");

    return await gmi.chat(ctx, {
      request: {
        model: "deepseek-ai/DeepSeek-V3.2",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 512,
      },
      userId: identity.tokenIdentifier,
    });
  },
});
```

Chat returns the provider's JSON response. Pass additional model options through
`request.extra`; explicit options take precedence. Streaming is disabled.

Read usage inside an authenticated app query:

```ts
const identity = await ctx.auth.getUserIdentity();
if (!identity) throw new Error("Unauthorized");

const userId = identity.tokenIdentifier;
const recent = await gmi.usage(ctx, { userId, limit: 50 });
const totals = await gmi.usageTotals(ctx, { userId });
```

Usage records token counts, latency, status, and optional `tag` metadata. Totals
are maintained per model without scanning history. Failed requests are recorded
with sanitized errors; prompts, messages, and credentials are not stored in
usage rows. Missing token counts are recorded as zero.

**Keep authorization in your app.** Derive `userId` from the authenticated
identity. Omitting it returns global data, which should be restricted to trusted
callers. Keep the client and API key in backend code; an explicit `{ apiKey }`
client option overrides `GMI_CLOUD_API_KEY`.

## Models

List available LLMs from an app action:

```ts
const models = await gmi.listModels(ctx);
const fresh = await gmi.listModels(ctx, { forceRefresh: true });
```

Returns GMI's `{ object, data }` response. Results are cached per credential for
five minutes; set `ttlMs` to change the lifetime, up to one day. Failed
refreshes preserve the previous entry. Media models use their own payload
schemas.

## Image and video

Submit a job from an authenticated app action:

```ts
const jobId = await gmi.submitJob(ctx, {
  model: "seedream-5.0-lite",
  payload: {
    prompt: "Ocean at sunrise",
    size: "2K",
    max_images: 1,
    sequential_image_generation: "disabled",
  },
  userId: identity.tokenIdentifier,
});
```

Payloads are forwarded unchanged. Query the job reactively through your app,
checking ownership before returning it:

```ts
const job = await gmi.getJob(ctx, jobId);
if (!job || job.userId !== identity.tokenIdentifier)
  throw new Error("Not found");

const jobs = await gmi.listJobs(ctx, {
  userId: identity.tokenIdentifier,
  limit: 50,
});
```

Jobs move from `pending` to `success`, `failed`, or `timeout`. Successful jobs
preserve GMI's outcome, including generated media URLs. For a completion
callback, pass `onComplete` a mutation reference accepting
`{ jobId: v.string(), status: v.string() }`. See the
[working example](https://github.com/Alhwyn/convex-gmi-cloud/blob/main/example/convex/example.ts).

<details>
<summary>Behavior and limits</summary>

- Usage and job lists default to 100 results and are capped at 1000. Usage is
  newest first; totals return up to 1000 models. `getJob` returns `null` if
  absent.
- Model-cache keys use a SHA-256 credential fingerprint. Expired entries refresh
  on the next call; concurrent misses may both fetch.
- Polling starts after one second and backs off to 30 seconds. `timeoutMs`
  defaults to 15 minutes and accepts 1 second–24 hours. In-flight HTTP requests
  and scheduler delays can extend wall-clock completion time.
- Polls retry network, JSON, HTTP 408, 429, and 5xx failures. Other HTTP errors
  fail the job; unknown provider statuses continue until timeout.
- Terminal updates and callback scheduling are transactional. A callback is
  scheduled once; an application error in the callback leaves the job's
  completed status intact.
- Submission is not retried automatically. A lost response may leave an upstream
  job that cannot be recovered. Cancellation, provider-side idempotency, and
  automatic data retention are not provided.
- API keys are absent from job documents. Dashboard operators can inspect them
  in private scheduler arguments.

</details>

## Development

Use Bun 1.4.5. These checks run without calling GMI:

```sh
bun install --frozen-lockfile
bun run check
bun run build
bun run test:e2e
```

The package exports a `convex-test` helper at `@alhwyn/convex-gmi-cloud/test`.
See [Development guide](./CONTRIBUTING.md) for the example app and live tests,
and [Publishing guide](./PUBLISHING.md) for npm and directory submission.

---

[MIT](./LICENSE) · Built from the
[Convex component template](https://github.com/convex/templates/tree/main/template-component).
The template's Apache-2.0 license is retained in
[LICENSE.template](./LICENSE.template).

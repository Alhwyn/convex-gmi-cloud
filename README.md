# GMI Cloud for Convex

A server-side [Convex component](https://docs.convex.dev/components/authoring)
for GMI Cloud: chat completions, usage tracking, a cached model catalog, and
image/video generation jobs with reactive status and completion callbacks.

## Setup

Install the package and set your key in the app's Convex backend:

```sh
npm install @alhwyn/convex-gmi-cloud convex
npx convex env set GMI_CLOUD_API_KEY your-key
```

Before the first npm release, build this repository with `bun run build`, run
`bun pm pack`, and install the resulting tarball instead.

Register the component in `convex/convex.config.ts`:

```ts
import { defineApp } from "convex/server";
import gmiCloud from "@alhwyn/convex-gmi-cloud/convex.config.js";

const app = defineApp();
app.use(gmiCloud);
export default app;
```

Create the client in backend code:

```ts
import { GmiCloud } from "@alhwyn/convex-gmi-cloud";
import { components } from "./_generated/api.js";

const gmi = new GmiCloud(components.gmiCloud);
// An explicit { apiKey: "..." } option overrides GMI_CLOUD_API_KEY.
```

The client reads `GMI_CLOUD_API_KEY` at call time and passes it to component
actions. Keep keys out of browser code. The app must authenticate users,
authorize paid actions, and derive `userId` from the identity. Component
functions are internal to the app; they have no app auth context.

## Chat and usage

Inside an app action:

```ts
const identity = await ctx.auth.getUserIdentity();
if (!identity) throw new Error("Unauthorized");

return await gmi.chat(ctx, {
  request: {
    model: "deepseek-ai/DeepSeek-V3.2",
    messages: [{ role: "user", content: "Explain durable execution." }],
    temperature: 0.7,
    max_tokens: 512,
    extra: { top_p: 0.95 },
  },
  userId: identity.tokenIdentifier,
  tag: "explanation",
});
```

Chat returns the provider's JSON response. `extra` forwards model-specific
OpenAI-compatible parameters; explicit options take precedence. Streaming is
always disabled. Failed requests are recorded with a sanitized error and then
throw. Prompts, messages and credentials are not stored in usage rows. Missing
token counts are recorded as zero.

Inside an authorized app query:

```ts
const userId = identity.tokenIdentifier;
const recent = await gmi.usage(ctx, { userId, limit: 50 });
const totals = await gmi.usageTotals(ctx, { userId });
```

Recent usage is newest first, with a default limit of 100 and a maximum of 1000.
Rows include model, token counts, latency, status and optional error, userId and
tag. Totals are maintained transactionally per model and include token sums and
request counts, including failed requests. They return up to 1000 models without
scanning usage history.

Omitting `userId` returns global usage or totals. Keep global reads restricted
to trusted callers; never accept a browser-supplied user ID for authorization.

## Models

Inside an app action:

```ts
const models = await gmi.listModels(ctx);
const fresh = await gmi.listModels(ctx, { ttlMs: 60_000, forceRefresh: true });
```

Returns the LLM `/models` response as `{ object, data }`. The cache lasts five
minutes by default, up to one day, and refreshes on the next call after expiry.
Entries are partitioned by a SHA-256 fingerprint of the API key. Concurrent
misses may both fetch; failed refreshes preserve the previous cache entry. Media
model discovery is separate: use GMI's model documentation for payloads.

## Image and video jobs

Inside an authenticated app action:

```ts
import { internal } from "./_generated/api.js";

const jobId = await gmi.submitJob(ctx, {
  model: "seedream-5.0-lite",
  payload: {
    prompt: "Ocean at sunrise",
    size: "2K",
    max_images: 1,
    sequential_image_generation: "disabled",
  },
  userId: identity.tokenIdentifier,
  onComplete: internal.media.completed, // Optional app mutation.
});
```

Payloads are model-specific and forwarded unchanged. The callback mutation must
accept `{ jobId: v.string(), status: v.string() }`. The client creates a Convex
function handle, and the component schedules the callback once when the job
reaches a terminal state. See the
[example](https://github.com/Alhwyn/convex-gmi-cloud/blob/main/example/convex/example.ts)
for a complete callback.

Inside an authorized app query:

```ts
const job = await gmi.getJob(ctx, jobId);
if (!job || job.userId !== identity.tokenIdentifier)
  throw new Error("Not found");
const jobs = await gmi.listJobs(ctx, {
  userId: identity.tokenIdentifier,
  limit: 50,
});
```

Jobs have `pending`, `success`, `failed` or `timeout` status, plus their
provider request ID, model, poll attempts, deadline and optional outcome/error.
`getJob` returns `null` when absent. Results preserve the provider's outcome,
including generated media URLs. Lists default to 100 jobs and are capped
at 1000.

Polling starts after one second, backs off to 30 seconds, and stops at the
deadline. `timeoutMs` defaults to 15 minutes and accepts 1 second–24 hours.
Network, JSON, HTTP 408, 429 and 5xx failures retry; other HTTP errors fail the
job. Unknown provider statuses keep polling until timeout. An in-flight HTTP
call can take up to 30 seconds, and scheduler delays may extend wall-clock time.

Terminal updates and callback scheduling are transactional. Callback application
errors do not change the completed job. Submission is not retried automatically:
a lost provider response can leave an upstream job that cannot be recovered.
There is no cancellation, provider-side idempotency or automatic data retention.
The key is not stored in job documents, but dashboard operators can inspect it
in private scheduler arguments.

## Development

Use Bun 1.4.5. Run the checks without GMI credentials:

```sh
bun install --frozen-lockfile
bun run check
bun run build
bun run test:e2e
```

Consumers can register the component in `convex-test` with
`import gmiTest from "@alhwyn/convex-gmi-cloud/test"; gmiTest.register(t);`.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the example app and live tests, and
[PUBLISHING.md](./PUBLISHING.md) for npm publication and directory submission.

MIT licensed, copyright Alhwyn Geonzon. Built from the
[Convex component template](https://github.com/convex/templates/tree/main/template-component);
its Apache-2.0 license is retained in `LICENSE.template`.

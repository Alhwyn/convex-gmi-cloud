# GMI Cloud for Convex

`@alhwyn/convex-gmi-cloud` is a server-side Convex component for GMI Cloud:
non-streaming chat completions, usage accounting, cached LLM models, and durable
asynchronous image/video jobs with reactive status queries.

Built from the official
[Convex component template](https://github.com/get-convex/templates/tree/main/template-component).

MIT licensed, copyright Alhwyn Geonzon. The template's original Apache-2.0
license is retained in `LICENSE.template` for inherited template material.

## Install

```sh
npm install @alhwyn/convex-gmi-cloud convex
npx convex env set GMI_CLOUD_API_KEY your-key
```

This repository is local-only and has not been published. Until publication, run
`npm run build && npm pack` here and install the resulting tarball in your app.

Register the component in `convex/convex.config.ts`:

```ts
import { defineApp } from "convex/server";
import gmiCloud from "@alhwyn/convex-gmi-cloud/convex.config.js";
const app = defineApp();
app.use(gmiCloud);
export default app;
```

Create a client **in backend code only**:

```ts
import { GmiCloud } from "@alhwyn/convex-gmi-cloud";
import { components } from "./_generated/api.js";
const gmi = new GmiCloud(components.gmiCloud);
// Or: new GmiCloud(components.gmiCloud, { apiKey: "..." })
```

The client reads `GMI_CLOUD_API_KEY` at call time in the app and passes it to
component actions. Component code never reads app environment variables. Do not
put keys in browser code. Scheduled polls carry the key in private Convex
scheduler arguments; it is not stored in job documents or returned by queries.
Dashboard operators can inspect scheduler arguments.

## Chat and usage

Inside an app action:

```ts
const identity = await ctx.auth.getUserIdentity();
if (!identity) throw new Error("Unauthorized");
const response = await gmi.chat(ctx, {
  request: {
    model: "deepseek-ai/DeepSeek-R1",
    messages: [{ role: "user", content: "Explain durable execution." }],
    temperature: 0.7,
    max_tokens: 512,
    extra: { top_p: 0.95, response_format: { type: "json_object" } },
  },
  userId: identity.tokenIdentifier,
  tag: "explanation",
});
return response;
```

`extra` forwards additional model-specific OpenAI-compatible parameters such as
`tools`, `stop`, and `top_k`. Explicit model/messages/options override `extra`.
Streaming is always disabled: a Convex action returns a single JSON completion.
Responses preserve the provider JSON. Failed HTTP/network/JSON requests log
usage with error status and then throw. Error text is deliberately sanitized;
provider response bodies, prompts, messages and keys are not logged. Missing
token usage is recorded as zero. Empty messages are rejected and logged.

Inside app queries, use:

```ts
const recent = await gmi.usage(ctx, { userId, limit: 50 });
const totals = await gmi.usageTotals(ctx, { userId });
// Omitting userId returns global recent usage / global totals.
```

Recent usage is newest first (default 100, capped at 1000). Totals are
maintained transactionally per model, globally and per user; no scan of usage
history is required. Totals include successful and failed request counts and
report up to 1000 models. Rows include model, promptTokens, completionTokens,
latencyMs, status, optional error, userId and tag. Totals contain token sums and
requests.

**Authorization belongs in the app.** The component has no app auth context.
Derive userId from the authenticated identity, never a browser argument. Always
filter usage/jobs by that ID before exposing them, and authorize paid actions.
Do not expose global reads to untrusted callers.

## Cached models

Inside an action:

```ts
const models = await gmi.listModels(ctx);
const fresh = await gmi.listModels(ctx, { ttlMs: 60_000, forceRefresh: true });
```

This calls the LLM `/models` API, returning its `{ object, data }` JSON. Cache
lifetime defaults to five minutes (maximum one day). Expired entries refresh on
the next call. Entries are partitioned by a SHA-256 fingerprint of the API key,
not by plaintext credentials; concurrent misses may both fetch. Failed refreshes
throw without overwriting the last cached entry. Media model discovery is not
included; consult GMI's media model schemas for payload fields.

## Image/video jobs

Inside an app action:

```ts
import { internal } from "./_generated/api.js";
const jobId = await gmi.submitJob(ctx, {
  model: "Veo3",
  payload: {
    prompt: "Ocean at sunrise",
    durationSeconds: "8",
    aspectRatio: "16:9",
  },
  userId,
  timeoutMs: 15 * 60_000,
  onComplete: internal.media.completed, // optional app mutation reference
});
return jobId;
```

The client turns the callback reference into a Convex function handle. Define
that mutation with exactly `{ jobId: v.string(), status: v.string() }`. It can
query the component's completed job using `gmi.getJob(ctx, jobId)` to retrieve
its outcome. See `example/convex/example.ts` for a working callback.

Reactive app queries can call:

```ts
const job = await gmi.getJob(ctx, jobId); // null if absent; authorize ownership!
const jobs = await gmi.listJobs(ctx, { userId, limit: 50 });
```

Jobs have `pending | success | failed | timeout` status, requestId, model,
attempts, deadline, and optional outcome/error. Outcome preserves GMI's artifact
dictionary, e.g. `outcome.video_url` and `outcome.thumbnail_image_url`. Payload
schemas vary by model and are forwarded unchanged.

Polling starts after one second, backs off at 2, 4, 8, 16, then 30 seconds, and
stops at the deadline (default 15 minutes, configurable 1 second–24 hours).
Transient network, JSON, 408, 429 and 5xx errors retry until timeout; other 4xx
errors fail immediately. Unknown provider statuses keep polling until timeout.
GMI `success` completes successfully; `failed/failure/error/cancelled/canceled`
fail. A deadline is enforced between HTTP calls; an in-flight call can take up
to 30 seconds, and scheduler delays can extend wall-clock completion time.

Terminal state changes and callback scheduling are transactional. The callback
is scheduled once as an app mutation, with the terminal status; it is not
awaited by the poller. Callback application errors do not change the completed
job. Submission is not retried automatically: a failed response after provider
acceptance may leave an upstream job that the component cannot recover. There is
no cancellation, provider-side idempotency, or automatic data retention policy.

## Example and development

```sh
npm ci
npm run build
npx convex dev
# In a second terminal:
npm run dev:frontend
```

The example has authenticated chat/media actions, per-user usage and job
queries, a completion callback and a small chat UI. Configure your own Convex
authentication provider/sign-in flow before using the protected actions; the
minimal UI intentionally does not ship an identity provider.

For local codegen without a Convex account:

```sh
CONVEX_AGENT_MODE=anonymous npx convex dev --once
npm run build:codegen
```

Checks (no real GMI key needed):

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

Tests use `convex-test`, mocked fetch, fake time and scheduled-function
execution, including app callback handles. Consumers can use the exported
`/test` helper:
`import gmiTest from "@alhwyn/convex-gmi-cloud/test"; gmiTest.register(t);`.

## Documentation findings

Read before implementation:

- [Convex component authoring](https://docs.convex.dev/components/authoring)
- [GMI LLM API](https://docs.gmicloud.ai/inference-engine/api-reference/llm-api-reference)
- [GMI video API](https://docs.gmicloud.ai/inference-engine/api-reference/video-api-reference)

The requested endpoint/auth assumptions match the current GMI docs:
`https://api.gmi-serving.com/v1/chat/completions`, `/models`, and Bearer auth;
media POSTs to
`https://console.gmicloud.ai/api/v1/ie/requestqueue/apikey/requests` and GETs
that URL plus `/{request_id}`. Media payloads are wrapped as
`{ model, payload }`. The documented terminal success status is `success`
(although surrounding prose also says “finished”); results are in `outcome`. The
docs do not enumerate every failure status, so unknown states time out.

One change from the original premise: current Convex authoring docs now support
explicitly declared component environment variables. This package deliberately
uses the requested app-client-to-action credential pattern instead.

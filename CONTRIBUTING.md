# Development

Use Bun 1.4.5, matching `packageManager` and CI. Run commands from the
repository root. Build before starting the example, since it imports the
packaged output.

## Run locally

```sh
bun install --frozen-lockfile
bun run build
bunx convex dev
# In a second terminal:
bun run dev:frontend
```

The example contains authenticated chat/media actions, per-user usage and job
queries, a completion callback, and a minimal chat UI. Configure a Convex
authentication provider and a sign-in flow before using its protected actions;
the UI does not include an identity provider.

For local codegen without a Convex account:

```sh
CONVEX_AGENT_MODE=anonymous bunx convex dev --once
bun run build:codegen
```

## Run checks

```sh
bun run check
bun run build
bun run test:e2e
```

`check` runs Vitest, TypeScript and ESLint. Tests use `convex-test`, mocked
fetch, fake time and scheduled-function execution, including app callback
handles. `test:e2e` starts an anonymous local Convex backend, deploys the
example and component, then executes an internal query across their boundary
without calling GMI. It also works as `bun run test:live --preflight`.

Keep generated code current and review codegen changes before committing:

```sh
git diff -- src/component/_generated example/convex/_generated
```

## Test the real GMI API

Create a root `.env` from `.env.example` and set `GMI_CLOUD_API_KEY`. Bun loads
this file automatically. It is ignored by Git; never use a `VITE_` prefix or
expose the key to the browser.

For an interactive terminal demo, run one mode at a time:

```sh
bun scripts/demo.mjs          # One short chat and its recorded token usage
bun scripts/demo.mjs image    # One image job, with status updates
bun scripts/demo.mjs video    # One video job, with status updates
```

Each command uses API credits. The demo starts an anonymous local backend and
removes its temporary credential when finished. Media completion depends on
GMI's availability and queue; stopping the demo does not cancel an upstream
request.

To exercise all three modes as a smoke test:

```sh
bun run test:live
```

This is billable. It runs one short chat, one image and one video through the
real component, then waits for the component scheduler to finish the jobs. It
prints text, job IDs, status transitions and result URLs. Failed requests,
failed jobs, timeouts and missing output URLs fail the test; submissions are not
retried automatically. Without a key, the runner reports a skip.

| Test  | Model                       | Request                                               |
| ----- | --------------------------- | ----------------------------------------------------- |
| Chat  | `deepseek-ai/DeepSeek-V3.2` | Short greeting, max 128 tokens                        |
| Image | `seedream-5.0-lite`         | One 2K image, sequential generation disabled          |
| Video | `Wan-AI_Wan2.1-T2V-14B`     | Five seconds, default resolution, no prompt extension |

Payloads follow GMI's
[chat](https://docs.gmicloud.ai/model-quickstarts/text/deepseek-ai-deepseek-v3-2),
[image](https://docs.gmicloud.ai/model-quickstarts/image/seedream-5-0-lite) and
[video](https://docs.gmicloud.ai/model-quickstarts/video/wan-ai-wan2-1-t2v-14b)
quickstarts. Check current model availability and pricing before running.

The runner refuses cloud, production and self-hosted configurations. Use an
anonymous local checkout and run only one smoke test at a time. It keeps the
backend alive while polling and shuts it down when finished.

Live entrypoints are internal functions called through the local admin CLI. The
runner pipes your key over stdin into a temporary local backend variable,
`GMI_LIVE_API_KEY`, and removes it on normal success or failure. Your configured
variable remains `GMI_CLOUD_API_KEY`. After a forced termination, remove the
temporary backend variable with:

```sh
bunx convex env remove GMI_LIVE_API_KEY
```

The local backend state remains in the checkout. Interrupting a submitted media
job does not cancel its upstream processing or charges.

## Release

Add a Changeset for each user-visible package change with `bunx changeset`.
Review the version PR and changelog before merging, and wait for checks to pass.
See [PUBLISHING.md](./PUBLISHING.md) for the first npm release and Convex
directory submission. Automatic version PRs and tags remain disabled until npm
trusted publishing and the workflow repository guards are configured.

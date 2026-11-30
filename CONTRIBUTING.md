# Developing guide

## Running locally

```sh
bun install --frozen-lockfile
bun run dev
```

## Testing

```sh
bun run build
bun run check
bun run test:e2e
```

The local Convex smoke test runs after the fast checks. If your component needs
secrets, external services, or additional E2E coverage, adapt `test:e2e` and the
CI setup before relying on it for release checks. Commit generated files used by
the tests and release workflow.

## Releases

Add a Changeset for each user-visible package change with `bunx changeset`.
Review the generated version PR and its changelog before merging. Approve its
GitHub Actions runs if GitHub requests approval, and wait for `Test and lint` to
pass. See [PUBLISHING.md](./PUBLISHING.md) for first-release and directory
submission instructions. The inherited version workflow remains disabled until
npm trusted publishing is configured and its repository guard is updated.

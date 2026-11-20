# Developing guide

## Running locally

```sh
npm ci
npm run dev
```

## Testing

```sh
npm run build
npm run check
npm run test:e2e
```

The local Convex smoke test runs after the fast checks. If your component needs
secrets, external services, or additional E2E coverage, adapt `test:e2e` and the
CI setup before relying on it for release checks. Commit generated files used by
the tests and release workflow.

## Releases

Add a Changeset for each user-visible package change with `npx changeset`.
Review the generated version PR and its changelog before merging. Approve its
GitHub Actions runs if GitHub requests approval, and wait for `Test and lint` to
pass. This local repository has no remote or configured publishing credentials;
the inherited template release workflows are not an active release setup.

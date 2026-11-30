# Publish GMI Cloud for Convex

This is a packaged Convex component named `@alhwyn/convex-gmi-cloud`, with the
default instance name `gmiCloud`. Publishing the npm package makes it
installable; submitting to the Convex directory starts a separate review.
Neither step deploys a backend into a user's Convex project.

## Validate the release

Use Bun 1.4.5 as pinned in `package.json`, plus Node.js and npm. From a checkout
of the exact commit to release:

```sh
bun install --frozen-lockfile
bun run build
bun run check
CONVEX_DISABLE_TELEMETRY=1 bun run test:e2e
git diff --exit-code -- src/component/_generated example/convex/_generated
npm publish --dry-run --access public
git status --short
```

`test:e2e` starts an anonymous local Convex backend, installs the component and
queries it through the example app. It makes no GMI API calls. The unit tests
mock the provider. Real chat, image and video verification is a separate,
billable `GMI_CLOUD_API_KEY=... bun run test:live` run; do not claim provider
verification from the preflight alone.

Review the packed files. They should contain the built client, component source,
generated types, exported test helper, README and both license files. They must
not include keys, dotenv files, local backend state or unit-test files. Test an
installation of the tarball in a separate consumer before publishing.

## First npm release

The first release must be published by an npm account with access to the
`@alhwyn` scope. Do not commit npm credentials or GMI keys.

```sh
npm login
npm whoami
npm publish --access public
npm view @alhwyn/convex-gmi-cloud version repository.url
```

Complete npm's browser authentication and any required 2FA. Check the registry
after publishing. If a version already exists, do not overwrite or unpublish it;
prepare a new version instead.

## Submit to the Convex directory

The [directory requirements](https://www.convex.dev/components) require a
published npm package, a public GitHub or GitLab repository, and compliance with
the
[component authoring guidelines](https://docs.convex.dev/components/authoring).
The GitHub repository was private when this release was prepared. Making it
public exposes its history as well as the current files, so confirm that change
with the owner first.

1. After the release commit is pushed and the source repository is public, run
   Convex's
   [component preflight](https://www.convex.dev/components/submit/check) against
   `https://github.com/Alhwyn/convex-gmi-cloud`, with npm package
   `@alhwyn/convex-gmi-cloud`. Resolve any reported issues.
2. Sign in on the [submission page](https://www.convex.dev/components/submit).
3. Use the following listing details, matching the form's available fields:

   - Name: **GMI Cloud**
   - npm package: `@alhwyn/convex-gmi-cloud`
   - Repository: `https://github.com/Alhwyn/convex-gmi-cloud`
   - Description: **GMI Cloud inference for Convex: chat completions with usage
     tracking, a cached model catalog, and durable image/video generation jobs
     with reactive status queries and completion callbacks.**
   - Relevant categories: **AI Infrastructure**, **Integrations**
   - Documentation: `https://github.com/Alhwyn/convex-gmi-cloud#readme`

   If adding an optional thumbnail, the directory recommends 1536 x 864 pixels
   at a 16:9 aspect ratio. This is a community integration; do not claim
   official GMI Cloud or Convex verification.

4. Submit for review and check the
   [submission profile](https://www.convex.dev/components/profile) for updates.
   Submission is not approval or a live listing; the Convex team reviews it.

## Optional CI publishing after the first release

The inherited `.github/workflows/version.yml` guards still reference
`example-org/sample-component`, so automatic version PRs and tags are disabled.
After the first package exists on npm, follow the
[Convex template publishing guide](https://github.com/convex/templates/blob/main/template-component/PUBLISHING.md)
to configure stage-only trusted publishing for this repository's `release.yml`.
Then update both guards to `Alhwyn/convex-gmi-cloud`, enable Actions-created
PRs, and require the `Test and lint` check on `main`.

The release workflow builds and tests a tagged commit, then stages the package
on npm. A maintainer must approve the staged release with 2FA. Do not trigger it
until npm trust, versioning and release notes are configured.

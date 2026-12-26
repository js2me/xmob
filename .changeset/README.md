# Releasing xmob

Run `pnpm exec changeset`, select the affected packages and commit the generated Markdown file with your changes. Documentation and CI changes alone need no version bump.

After **Builds, tests & co** succeeds on a push to the current tip of `main`, [Version or Publish](../.github/workflows/version-or-publish.yml) runs Changesets.

- With pending changesets, the workflow opens or updates the **Version Packages** PR. Review its versions, changelogs and lockfile before merging.
- When the PR is merged and CI passes, the workflow runs `pnpm exec sborshik ci --github-releases`. Changesets publishes every missing workspace version to npm with public access. For each newly published version, sborshik pushes a tag such as `@xmob/core@0.1.0` and creates a GitHub Release from the package changelog.
- Any successful push to `main` without pending changesets runs the same publish check. Already published versions are skipped.

To preview the version PR, run `pnpm version-packages` in a disposable checkout. It consumes pending changesets locally.

## First publication and npm authentication

The first release PR removes the initial changeset. Its entries use `none` because all four manifests and changelogs already specify `0.1.0`.

1. Before merging that PR, confirm the npm account can create public packages under the [xmob organization](https://www.npmjs.com/org/xmob).
2. To publish new package names from GitHub Actions, create a short-lived [granular npm token](https://docs.npmjs.com/creating-and-viewing-access-tokens/) with read and write access limited to the `@xmob` scope and permission to bypass 2FA for publishing. Save it as the repository [Actions secret](https://github.com/js2me/xmob/settings/secrets/actions) `NPM_TOKEN`. Keep the token out of commits and logs.
3. Merge the release PR. Check that all four versions appear on npm and that GitHub Releases contains the corresponding tags.
4. Configure [trusted publishing](https://docs.npmjs.com/trusted-publishers/) for `@xmob/core`, `@xmob/react`, `@xmob/solid` and `@xmob/vite-plugin`. Select **GitHub Actions**, owner `js2me`, repository `xmob` and workflow filename `version-or-publish.yml`. Leave the environment empty and allow `npm publish`.
5. Delete the `NPM_TOKEN` secret and revoke the temporary token on npm. Future releases use GitHub OIDC with `id-token: write`.

## Documentation

CI builds the site for pushes and pull requests. To deploy it, enable GitHub Pages in the repository settings and select **GitHub Actions** as the source. Check the site's visibility before enabling Pages for a private repository. **Deploy docs to Pages** follows a successful release job on `main`.

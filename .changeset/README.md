# Releasing xmob

Run `pnpm exec changeset`, select the affected packages and commit the generated Markdown file with your changes. Documentation and CI changes alone need no version bump.

After **Builds, tests & co** succeeds on a push to the current tip of `main`, [Version or Publish](../.github/workflows/version-or-publish.yml) runs Changesets.

- With pending changesets, the workflow opens or updates the **Version Packages** PR. Review its versions, changelogs and lockfile before merging.
- When the PR is merged and CI passes, the workflow checks npm access for every unpublished version before running `pnpm exec sborshik ci --github-releases`. This catches missing trusted publishers before Changesets uploads packages in parallel. For each newly published version, sborshik pushes a tag such as `@xmob/core@0.1.0` and creates a GitHub Release from the package changelog.
- Any successful push to `main` without pending changesets runs the same publish check. Already published versions are skipped.

To preview the version PR, run `pnpm version-packages` in a disposable checkout. It consumes pending changesets locally.

## Chrome extension

For user-visible changes to the inspector, include `@xmob/chrome-extension` in a changeset. The package stays private. Changesets updates its version and [changelog](../packages/chrome-extension/CHANGELOG.md) in the **Version Packages** PR. The package version also sets the Chrome manifest version and the ZIP filename.

On the first push to `main` containing the package and on each subsequent version change, [Builds, tests & co](../.github/workflows/main.yml) publishes a [GitHub Release](https://github.com/js2me/xmob/releases?q=chrome-extension) after all checks pass. The release uses the tag `@xmob/chrome-extension@<version>`, the matching changelog entry and the exact ZIP tested in Chromium. It runs independently of npm publishing.

If an upload is interrupted, rerun the failed job on the original push. It resumes the draft and leaves completed assets in place. A different archive or commit for an existing tag requires a new version.

## npm authentication

The first public release (`0.1.0`) was published from the npm CLI. The published packages use [trusted publishing](https://docs.npmjs.com/trusted-publishers/) for subsequent releases. GitHub Actions requests a short-lived npm credential using `id-token: write`. The repository needs no npm token secret.

Each package trusts the GitHub repository `js2me/xmob` and the workflow file `version-or-publish.yml` with permission to run `npm publish`. Leave the environment empty. Update the publisher settings on npm if the repository or workflow is renamed.

For a new package, reserve its name with [npm staged publishing](https://docs.npmjs.com/staged-publishing/) using a separate bootstrap version. Configure the trusted publisher for that name and run `verify-npm` before merging the release PR. The check discovers public packages from `packages/*/package.json`. Publish the first stable version through Actions within two days to validate the publisher, then reject the unused bootstrap draft.

If npm authentication returns HTTP 404, check that the package name is reserved and the trusted publisher matches the repository and workflow above. After fixing the settings, rerun the failed release job on the current tip of `main`.

The first release of `@xmob/queries-api` is pending name reservation. Only when both the npm package and its OIDC exchange return 404 does the automatic job defer it and show a warning in the job summary. Other packages can still ship. Once the name is reserved, the next publish run requires working npm access for this package too. After the first release, remove the `deferQueriesApi` exception.

To test access, run **Version or Publish** manually on `main` in the Actions tab. Only `verify-npm` runs. It checks the OIDC exchange for every package and discards the credentials. This check publishes nothing and does not replace the first release.

## Documentation

CI builds the site for pushes and pull requests. To deploy it, enable GitHub Pages in the repository settings and select **GitHub Actions** as the source. Check the site's visibility before enabling Pages for a private repository. **Deploy docs to Pages** follows a successful release job on `main`.

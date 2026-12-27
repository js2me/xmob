# Releasing xmob

Run `pnpm exec changeset`, select the affected packages and commit the generated Markdown file with your changes. Documentation and CI changes alone need no version bump.

After **Builds, tests & co** succeeds on a push to the current tip of `main`, [Version or Publish](../.github/workflows/version-or-publish.yml) runs Changesets.

- With pending changesets, the workflow opens or updates the **Version Packages** PR. Review its versions, changelogs and lockfile before merging.
- When the PR is merged and CI passes, the workflow runs `pnpm exec sborshik ci --github-releases`. Changesets publishes every missing workspace version to npm with public access. For each newly published version, sborshik pushes a tag such as `@xmob/core@0.1.0` and creates a GitHub Release from the package changelog.
- Any successful push to `main` without pending changesets runs the same publish check. Already published versions are skipped.

To preview the version PR, run `pnpm version-packages` in a disposable checkout. It consumes pending changesets locally.

## npm authentication

The first public release (`0.1.0`) was published from the npm CLI. The published packages use [trusted publishing](https://docs.npmjs.com/trusted-publishers/) for subsequent releases. GitHub Actions requests a short-lived npm credential using `id-token: write`. The repository needs no npm token secret.

Each package trusts the GitHub repository `js2me/xmob` and the workflow file `version-or-publish.yml` with permission to run `npm publish`. Leave the environment empty. Update the publisher settings on npm if the repository or workflow is renamed.

For a new package, reserve its name with [npm staged publishing](https://docs.npmjs.com/staged-publishing/) using a separate bootstrap version. Configure the trusted publisher for that name and add it to the `verify-npm` check. Run the check before merging the release PR. Publish the first stable version through Actions within two days to validate the publisher, then reject the unused bootstrap draft.

To test access, run **Version or Publish** manually on `main` in the Actions tab. Only `verify-npm` runs. It checks the OIDC exchange for every package and discards the credentials. This check publishes nothing and does not replace the first release.

## Documentation

CI builds the site for pushes and pull requests. To deploy it, enable GitHub Pages in the repository settings and select **GitHub Actions** as the source. Check the site's visibility before enabling Pages for a private repository. **Deploy docs to Pages** follows a successful release job on `main`.

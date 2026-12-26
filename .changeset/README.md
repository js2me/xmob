# Releasing xmob

Run `pnpm exec changeset`, select the affected packages and commit the generated Markdown file with your changes. A documentation or CI change alone needs no version bump.

After **Builds, tests & co** passes on a push to `main`, **Version or Publish** uses Changesets to open or update the version PR. GitHub requires **Allow GitHub Actions to create and approve pull requests** in the repository's Actions settings. The workflow never approves or merges PRs.

Run `pnpm version-packages` in a disposable checkout to inspect the version changes, changelogs and lockfile. This consumes pending changesets locally.

## npm and GitHub Releases

Publishing is off until the repository variable `NPM_PUBLISH` is `true`. Before enabling it, configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) for each package in the `@xmob` scope. Use owner `js2me`, repository `xmob` and workflow `version-or-publish.yml`. Check the package names, public access and first-release permissions on npm.

When enabled, a successful push to `main` with no pending changesets can publish **every unpublished workspace version**, including the initial versions. `sborshik` creates tags and GitHub Releases from each package's `CHANGELOG.md`. Authentication uses GitHub OIDC.

## Documentation

CI builds the site for pushes and pull requests. To deploy it, enable GitHub Pages in the repository settings and select **GitHub Actions** as the source. Check the site's visibility before enabling Pages for a private repository. **Deploy docs to Pages** follows a successful release job on `main` and works independently of npm publishing.

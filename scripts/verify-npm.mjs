import { globSync, readFileSync } from 'node:fs';

const registry = 'https://registry.npmjs.org/';

// Changesets publishes concurrently. Check every pending package before any uploads start.
export async function verifyNpm(core, { all = false, fetch = globalThis.fetch } = {}) {
  for (const file of globSync('packages/*/package.json')) {
    const pkg = JSON.parse(readFileSync(file, 'utf8'));
    if (pkg.private) continue;

    const name = pkg.name.replace('/', '%2f');
    if (!all) {
      const version = await fetch(registry + name + '/' + pkg.version, {
        method: 'HEAD',
        redirect: 'error',
      });
      if (version.ok) continue;
      if (version.status !== 404) {
        throw new Error(
          `Cannot check ${pkg.name}@${pkg.version} on npm (HTTP ${version.status})`,
        );
      }
    }

    const id = await core.getIDToken('npm:registry.npmjs.org');
    const response = await fetch(registry + '-/npm/v1/oidc/token/exchange/package/' + name, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + id },
      redirect: 'error',
    });
    // npm requires a reserved name before a trusted publisher can be configured.
    if (!all && pkg.name === '@xmob/queries-api' && response.status === 404) {
      const registration = await fetch(registry + name, { method: 'HEAD', redirect: 'error' });
      if (registration.status === 404) {
        const message =
          `Deferred ${pkg.name}@${pkg.version}. Reserve the name on npm and configure ` +
          'trusted publishing as described in .changeset/README.md, then rerun this job.';
        core.warning(message);
        await core.summary.addRaw(message).write();
        core.setOutput('deferQueriesApi', 'true');
        continue;
      }
    }
    if (!response.ok || !(await response.json()).token) {
      core.setFailed(
        `${pkg.name} failed npm authentication (HTTP ${response.status}). ` +
          'Check the npm trusted publisher for version-or-publish.yml. See .changeset/README.md.',
      );
    } else {
      core.info(pkg.name + ' authenticated with npm');
    }
  }
}

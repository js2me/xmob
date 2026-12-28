import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const folder = 'packages/chrome-extension';
const manifest = folder + '/package.json';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

export function releaseNotes(changelog, version, filename) {
  const sections = changelog.replaceAll('\r\n', '\n').split(/^## /m);
  const section = sections.slice(1).find((s) => s.startsWith(version + '\n'));
  const notes = section?.slice(version.length).trim();
  if (!notes) throw new Error('Missing Chrome extension changelog for ' + version);
  return [
    notes,
    '### Install in Chrome',
    'Download **' +
      filename +
      '** from Assets and unzip it. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the directory containing `manifest.json`.',
    '[User guide](https://js2me.github.io/xmob/devtools.html)',
  ].join('\n\n');
}

export async function releaseExtension(github, context) {
  const {
    sha,
    repo,
    payload: { before },
  } = context;
  const { name, version } = JSON.parse(readFileSync(manifest, 'utf8'));
  const tag = name + '@' + version;
  // An earlier push may have failed CI before creating its tag. Publish the
  // first passing build even if the package version hasn't changed since then.
  if (git('tag', '--list', tag)) {
    if (!/^0+$/.test(before) && git('ls-tree', '--name-only', before, '--', manifest)) {
      const previous = JSON.parse(git('show', before + ':' + manifest));
      if (previous.version === version)
        return console.log('Chrome extension version unchanged.');
    }
    if (git('rev-parse', 'refs/tags/' + tag + '^{commit}') !== sha)
      throw new Error('Refusing to move a release tag for another commit: ' + tag);
  }

  const filename = 'xmob-chrome-extension-' + version + '.zip';
  const path = folder + '/artifacts/' + filename;
  const archived = JSON.parse(
    execFileSync('unzip', ['-p', path, 'manifest.json'], { encoding: 'utf8' }),
  );
  if (archived.version !== version || archived.manifest_version !== 3)
    throw new Error('Unexpected manifest in ' + filename);
  const body = releaseNotes(readFileSync(folder + '/CHANGELOG.md', 'utf8'), version, filename);
  const zip = readFileSync(path);
  await uploadExtension(github, { repo, sha, tag, body, zip, filename });
}

// GitHub can leave a draft when an upload is interrupted. Resume that draft
// and never overwrite an uploaded asset, even when a workflow is rerun.
export async function uploadExtension(github, { repo, sha, tag, body, zip, filename }) {
  const api = github.rest.repos;
  let release;
  for await (const { data } of github.paginate.iterator(api.listReleases, {
    ...repo,
    per_page: 100,
  })) {
    release = data.find((item) => item.tag_name === tag);
    if (release) break;
  }
  if (!release) {
    ({ data: release } = await api.createRelease({
      ...repo,
      tag_name: tag,
      target_commitish: sha,
      name: tag,
      body,
      draft: true,
      make_latest: 'false',
    }));
  }
  if (release.target_commitish !== sha) throw new Error('Different release target for ' + tag);
  const params = { ...repo, release_id: release.id };
  const asset = release.assets.find((item) => item.name === filename);
  if (asset?.state === 'uploaded') {
    const digest = 'sha256:' + createHash('sha256').update(zip).digest('hex');
    if (asset.size !== zip.length || (asset.digest && asset.digest !== digest))
      throw new Error('Different archive already attached to ' + tag);
  } else {
    if (asset?.state === 'starter')
      await api.deleteReleaseAsset({ ...repo, asset_id: asset.id });
    await api.uploadReleaseAsset({
      ...params,
      name: filename,
      data: zip,
      headers: { 'content-type': 'application/zip' },
    });
  }
  if (release.draft) await api.updateRelease({ ...params, draft: false, make_latest: 'false' });
  console.log(tag + ' ready with ' + filename);
}

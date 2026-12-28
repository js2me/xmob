import { expect, test, vi } from 'vitest';
import { releaseNotes, uploadExtension } from '../scripts/release-extension.mjs';

const params = {
  repo: { owner: 'example', repo: 'xmob' },
  sha: 'a'.repeat(40),
  tag: '@xmob/chrome-extension@1.2.3',
  filename: 'xmob-chrome-extension-1.2.3.zip',
  body: 'Changes in this version',
  zip: Buffer.from('tested ZIP'),
};

function client(releases = []) {
  const api = {
    listReleases: vi.fn(),
    createRelease: vi.fn(async (input) => ({ data: { ...input, id: 42, assets: [] } })),
    uploadReleaseAsset: vi.fn(),
    deleteReleaseAsset: vi.fn(),
    updateRelease: vi.fn(),
  };
  const github = {
    rest: { repos: api },
    paginate: {
      async *iterator() {
        yield { data: releases };
      },
    },
  };
  return { api, publish: () => uploadExtension(github, params) };
}

test('the release body contains only the matching Changesets section and install instructions', () => {
  const changelog =
    '# Extension\r\n\r\n## 1.2.30\r\n\r\nLater\r\n## 1.2.3\r\n\r\n### Patch Changes\r\n\r\n- A fix\r\n## 1.2.2\r\n\r\nOlder';
  const notes = releaseNotes(changelog, '1.2.3', params.filename);
  expect(notes).toContain('### Patch Changes\n\n- A fix');
  expect(notes).toContain(params.filename);
  expect(notes).toContain('chrome://extensions');
  expect(notes).not.toMatch(/Later|Older/);
  expect(() => releaseNotes(changelog, '1.2.4', params.filename)).toThrow(/Missing/);
});

test('a release stays private until GitHub accepts the tested archive', async () => {
  const { api, publish } = client();
  await publish();
  expect(api.createRelease).toHaveBeenCalledWith(
    expect.objectContaining({
      tag_name: params.tag,
      target_commitish: params.sha,
      body: params.body,
      draft: true,
    }),
  );
  expect(api.uploadReleaseAsset).toHaveBeenCalledWith(
    expect.objectContaining({
      release_id: 42,
      name: params.filename,
      data: params.zip,
    }),
  );
  expect(api.updateRelease).toHaveBeenCalledWith(
    expect.objectContaining({
      release_id: 42,
      draft: false,
      make_latest: 'false',
    }),
  );
  expect(api.uploadReleaseAsset).toHaveBeenCalledBefore(api.updateRelease);
  const failed = client();
  failed.api.uploadReleaseAsset.mockRejectedValue(new Error('network'));
  await expect(failed.publish()).rejects.toThrow('network');
  expect(failed.api.updateRelease).not.toHaveBeenCalled();
});

test('retries repair interrupted uploads, preserve existing assets and reject another commit', async () => {
  const asset = { id: 7, name: params.filename, state: 'starter' };
  const release = {
    id: 123,
    tag_name: params.tag,
    target_commitish: params.sha,
    draft: true,
    assets: [asset],
  };
  const retry = client([release]);
  await retry.publish();
  expect(retry.api.createRelease).not.toHaveBeenCalled();
  expect(retry.api.deleteReleaseAsset).toHaveBeenCalledWith({ ...params.repo, asset_id: 7 });
  expect(retry.api.uploadReleaseAsset).toHaveBeenCalledOnce();
  expect(retry.api.updateRelease).toHaveBeenCalledOnce();

  asset.state = 'uploaded';
  asset.size = params.zip.length;
  release.draft = false;
  const done = client([release]);
  await done.publish();
  expect(done.api.deleteReleaseAsset).not.toHaveBeenCalled();
  expect(done.api.uploadReleaseAsset).not.toHaveBeenCalled();
  expect(done.api.updateRelease).not.toHaveBeenCalled();
  asset.digest = 'sha256:wrong';
  await expect(done.publish()).rejects.toThrow('Different archive');
  release.target_commitish = 'b'.repeat(40);
  await expect(done.publish()).rejects.toThrow('Different release target');
});

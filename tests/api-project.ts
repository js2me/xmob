import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { onTestFinished } from 'vitest';

// Generated imports resolve the workspace packages just as they would in a consumer.
export async function project() {
  await mkdir('dist', { recursive: true });
  const cwd = await mkdtemp(resolve('dist', 'api-test-'));
  onTestFinished(() => rm(cwd, { recursive: true, force: true }));
  return cwd;
}

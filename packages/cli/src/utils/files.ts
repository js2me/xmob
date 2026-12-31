import { randomUUID } from 'node:crypto';
import {
  type FileHandle,
  lstat,
  mkdir,
  open,
  rename,
  rm,
  rmdir,
  writeFile,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';

// Protect existing user files; never follow scaffolding directory symlinks.
export async function createFiles(directory: string, contents: Record<string, string>) {
  const files = Object.entries(contents).map(([path, code]) => ({
    path: join(directory, path),
    code,
  }));
  const createdDirs: string[] = [];
  // Keep handles open to prevent inode reuse during rollback.
  const created = new Map<string, FileHandle>();
  try {
    for (const dir of new Set([directory, ...files.map(({ path }) => dirname(path))])) {
      try {
        await mkdir(dir);
        createdDirs.push(dir);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        if (!(await lstat(dir)).isDirectory())
          throw new Error(`Expected a directory at ${dir}`);
      }
    }
    for (const { path, code } of files) {
      const file = await open(path, 'wx');
      created.set(path, file);
      await file.writeFile(code);
    }
    return [...created.keys()];
  } catch (error) {
    // Check file identity in case an editor replaced the path.
    for (const [path, file] of created) {
      const original = await file.stat({ bigint: true });
      const current = await lstat(path, { bigint: true }).catch(() => undefined);
      if (current?.dev === original.dev && current.ino === original.ino) {
        await rm(path, { force: true });
      }
    }
    for (const dir of createdDirs.reverse()) await rmdir(dir).catch(() => {});
    const { code, path } = error as NodeJS.ErrnoException;
    if (code === 'EEXIST') throw new Error(`Refusing to overwrite ${path}.`, { cause: error });
    throw error;
  } finally {
    await Promise.all(Array.from(created.values(), (file) => file.close()));
  }
}

// API clients can be regenerated; scaffolds cannot.
export async function replaceFile(path: string, contents: string) {
  const directory = dirname(path);
  const temporary = join(directory, `.xmob-${randomUUID()}.tmp`);
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(temporary, contents);
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

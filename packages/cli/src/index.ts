import { createRequire } from 'node:module';
import { isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { commands } from './registry.js';

export { commands };
export type { CommandRegistry } from './registry.js';

export interface CommandContext {
  cwd: string;
  args: string[];
}

export type CommandHandler = (context: CommandContext) => Promise<void>;

const help = (arg?: string) => !arg || arg === '--help' || arg === '-h';

export async function runCli(
  [group, name, ...args]: string[],
  registry = commands,
  cwd = process.cwd(),
) {
  if (!help(group) && !Object.hasOwn(registry, group)) {
    throw new Error(`Unknown command "${group}". Run xmob --help.`);
  }
  if (help(group) || help(name)) {
    for (const [key, targets] of Object.entries(registry)) {
      if (!help(group) && group !== key) continue;
      for (const [target, command] of Object.entries(targets)) {
        console.log(`xmob ${key} ${target}  ${command.description}`);
      }
    }
    return;
  }

  const targets = registry[group];
  if (!Object.hasOwn(targets, name)) {
    throw new Error(`Unknown command "${group} ${name}". Run xmob ${group} --help.`);
  }

  const { entry } = targets[name];
  const file = isAbsolute(entry) ? entry : resolvePackage(entry, cwd);
  const { run }: { run: CommandHandler } = await import(pathToFileURL(file).href);
  if (typeof run !== 'function') throw new Error(`${entry} must export a run function`);
  await run({ cwd, args });
}

// Resolve from the consuming project, including when core is in a pnpm store.
function resolvePackage(entry: string, cwd: string) {
  try {
    return createRequire(resolve(cwd, 'package.json')).resolve(entry);
  } catch (error) {
    const pkg = entry
      .split('/')
      .slice(0, entry.startsWith('@') ? 2 : 1)
      .join('/');
    throw new Error(`Cannot resolve ${entry}. Install ${pkg} in this project.`, {
      cause: error,
    });
  }
}

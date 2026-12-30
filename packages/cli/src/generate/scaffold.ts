import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { CommandHandler } from '../index.js';
import { createFiles } from '../utils/files.js';
import { parseName } from '../utils/naming.js';

export function scaffold(
  command: string,
  example: string,
  render: (name: string) => Record<string, string>,
): CommandHandler {
  return async ({ cwd, args }) => {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: { help: { type: 'boolean', short: 'h' } },
    });
    const usage = `Usage: xmob generate ${command} <name>\nExample: xmob generate ${command} ${example}`;
    if (values.help) {
      const { directory } = parseName(example);
      const paths = Object.keys(render(example)).map((file) => `${directory}/${file}`);
      console.log(`${usage}\nCreates ${paths.join(' and ')} in the current directory.`);
      console.log('Use PascalCase or kebab-case. Existing files are never overwritten.');
      return;
    }
    if (positionals.length !== 1) throw new Error(usage);
    const { name, directory } = parseName(positionals[0]);
    const files = await createFiles(resolve(cwd, directory), render(name));
    for (const path of files) console.log(`Generated ${path}`);
  };
}

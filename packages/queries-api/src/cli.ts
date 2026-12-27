import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import type { CommandHandler } from '@xmob/core/cli';
import { generateApi, type GenerateApiOptions } from './generate.js';

export { generateApi };
export type { GenerateApiOptions };

export function defineConfig(config: GenerateApiOptions) {
  return config;
}

export const run: CommandHandler = async ({ cwd, args }) => {
  const { values } = parseArgs({
    args,
    options: {
      config: { type: 'string', short: 'c' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(
      'Usage: xmob generate api [-c, --config <path>]\nDefault: api-codegen.config.{ts,js,mjs,json}',
    );
    return;
  }
  const file = values.config
    ? resolve(cwd, values.config)
    : ['ts', 'js', 'mjs', 'json']
        .map((ext) => resolve(cwd, `api-codegen.config.${ext}`))
        .find(existsSync);
  if (!file || !existsSync(file))
    throw new Error(
      `Cannot find ${file ?? 'api-codegen.config.{ts,js,mjs,json}'}. Pass --config <path>.`,
    );
  const options = file.endsWith('.json')
    ? JSON.parse(await readFile(file, 'utf8'))
    : (await import(pathToFileURL(file).href)).default;
  const output = await generateApi(options, dirname(file));
  console.log(`Generated ${output}`);
};

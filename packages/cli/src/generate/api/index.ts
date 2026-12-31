import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import type { CommandContext, CommandHandler } from '../../index.js';
import { generate } from './generate.js';

type Filter = string | readonly string[] | RegExp;

export interface ApiAdapter {
  resolve(name: string): string;
  matches(value: string | undefined, filter?: Filter): boolean;
}

// Resolve the shared route peer from the API adapter.
export interface ApiOptions<Route> {
  input: string | object;
  /** Directory for the generated index.ts.
   * [**documentation**](https://js2me.github.io/xmob/queries-api.html#generator-options)
   */
  output: string;
  groupBy?: 'tag';
  namespace?: string;
  filterEndpoints?: Filter | ((route: Route) => boolean);
  formatEndpointName?: (name: string, route: Route) => string;
  zodContracts?: boolean;
}

export function createApiGenerator<Route>(adapter: ApiAdapter) {
  const generateApi = (config: ApiOptions<Route>, cwd = process.cwd()) =>
    generate(config, cwd, adapter);
  const run: CommandHandler = (context) => runApi(context, adapter);
  return { generateApi, run };
}

async function runApi({ cwd, args }: CommandContext, adapter: ApiAdapter) {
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
  const output = await generate(options, dirname(file), adapter);
  console.log(`Generated ${output}`);
}

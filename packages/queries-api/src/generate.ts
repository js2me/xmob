import { randomUUID } from 'node:crypto';
import { access, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GenerateApiParams, ParsedRoute } from 'swagger-typescript-api';
import { matches, type Filter } from './filter.js';
import { zodContracts } from './zod.js';

export interface GenerateApiOptions {
  input: string | object;
  /** Directory for the generated index.ts. */
  output: string;
  groupBy?: 'tag';
  namespace?: string;
  filterEndpoints?: Filter | ((route: ParsedRoute) => boolean);
  formatEndpointName?: (name: string, route: ParsedRoute) => string;
  zodContracts?: boolean;
}

const reserved =
  /^(arguments|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|enum|eval|export|extends|false|finally|for|function|if|implements|import|in|instanceof|interface|let|new|null|package|private|protected|public|return|static|super|switch|this|throw|true|try|typeof|var|void|while|with|yield)$/;
function isIdentifier(name: string) {
  return /^[a-zA-Z_$][\w$]*$/.test(name) && !reserved.test(name);
}

function responseType(route: ParsedRoute, success: boolean) {
  const types = route.raw.responsesTypes
    .filter((r) => r.isSuccess === success)
    .map((r) => (r.type === 'any' ? 'unknown' : r.type));
  return [...new Set(types)].join(' | ') || 'unknown';
}

function parameters({ request }: ParsedRoute) {
  const fields = [...(request.parameters ?? [])];
  for (const [name, field] of [
    ['query', request.query],
    ['body', request.payload],
    ['headers', request.headers],
  ] as const) {
    if (field) fields.push({ name, optional: field.optional, type: field.type });
  }
  const names = fields.map((f) => String(f.name));
  if (names.includes('requestParams') || new Set(names).size !== names.length)
    throw new Error(`Conflicting parameter names at ${request.path}`);
  return {
    type: fields
      .map((f) => `${JSON.stringify(f.name)}${f.optional ? '?' : ''}: ${f.type}`)
      .join(';\n'),
    required: fields.filter((f) => !f.optional).map((f) => String(f.name)),
  };
}

function missingPeer(name: string, install: string) {
  return (error: NodeJS.ErrnoException): never => {
    if (error.code === 'ERR_MODULE_NOT_FOUND' && error.message.includes(`'${name}'`))
      throw new Error(`Install ${name} with pnpm add ${install}`, { cause: error });
    throw error;
  };
}

async function loadSpec({ input, filterEndpoints: filter }: GenerateApiOptions, cwd: string) {
  const { generateApi: generate } = await import('swagger-typescript-api').catch(
    missingPeer('swagger-typescript-api', '-D swagger-typescript-api'),
  );
  if (input instanceof URL)
    input = input.protocol === 'file:' ? fileURLToPath(input) : input.href;
  const source =
    typeof input !== 'string'
      ? { spec: input }
      : /^https?:\/\//i.test(input)
        ? { url: input }
        : { input: resolve(cwd, input) };
  if ('input' in source && source.input) await access(source.input);
  return generate({
    ...(source as GenerateApiParams),
    output: false,
    generateClient: false,
    generateResponses: true,
    // Fetch returns Blob for downloads and accepts either Blob or File for uploads.
    primitiveTypeConstructs: {
      file: 'Blob',
      string: { binary: 'Blob', file: 'Blob', byte: 'string' },
    },
    typeOnlyImports: true,
    silent: true,
    hooks: {
      onCreateRoute(route) {
        const keep =
          typeof filter === 'function'
            ? filter(route)
            : matches(route.raw.operationId || route.routeName.usage, filter);
        if (!keep) return false;
      },
    },
  });
}

async function render(config: GenerateApiOptions, cwd: string) {
  const { namespace, groupBy } = config;
  const { configuration, files, formatTSContent } = await loadSpec(config, cwd);
  const { routes, apiConfig, utils, modelTypes } = configuration;
  const operations: [string, ParsedRoute][] = [];
  const groups = new Map<string, string[]>();
  const used = new Set(modelTypes.map((model) => model.name));
  function reserve(name: string) {
    if (!isIdentifier(name))
      throw new Error(
        `Invalid generated name "${name}". Use formatEndpointName or another namespace.`,
      );
    if (used.has(name))
      throw new Error(`Duplicate generated name "${name}". Use formatEndpointName.`);
    used.add(name);
    return name;
  }

  const code = [files[0]?.fileContent ?? ''];
  for (const route of [
    ...routes.outOfModule,
    ...(routes.combined ?? []).flatMap((g) => g.routes),
  ]) {
    const { raw, request } = route;
    const original = route.routeName.usage;
    const name = reserve(config.formatEndpointName?.(original, route) ?? original);
    const params = reserve(utils.pascalCase(name) + 'Params');
    const fields = parameters(route);
    const group = groupBy === 'tag' ? raw.tags?.[0] || 'other' : undefined;
    if (group) {
      const key = utils.internalCase(group);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(name);
    }

    const meta = {
      operationId: raw.operationId || original,
      method: raw.method.toUpperCase(),
      path: request.path!.replace(/\$\{/g, '{'),
      baseUrl: apiConfig.baseUrl || undefined,
      contentType: request.contentTypes?.[0],
      format: route.responseBodyInfo?.success?.isBinary ? 'blob' : undefined,
      tags: raw.tags ?? [],
      group,
      namespace,
      requiredParams: fields.required,
    };
    operations.push([name, route]);
    const contract = config.zodContracts
      ? `, contract: {params: contracts["${name}Params"]!, data: contracts["${name}Data"]!}`
      : '';
    code.push(
      `export type ${params} = { ${fields.type} };`,
      `export const ${name} = new XmobEndpoint<${params}, ${responseType(route, true)}, ${responseType(route, false)}>(
        {${JSON.stringify(meta).slice(1, -1)}${contract}}
      );`,
    );
  }
  if (operations.length) {
    reserve('XmobEndpoint');
    if (config.zodContracts) {
      reserve('contracts');
      reserve('xmobZod');
      const z = await import('zod').catch(missingPeer('zod', 'zod'));
      code.unshift(zodContracts(operations, configuration.config.swaggerSchema, z));
    }
    code.unshift("import { Endpoint as XmobEndpoint } from '@xmob/queries-api';");
  }
  const exports = groups.size
    ? [...groups].map(([key, members]) => {
        const value = `{ ${members.join(', ')} }`;
        if (!namespace) {
          const name =
            isIdentifier(key) && !used.has(key) ? key : 'group' + utils.pascalCase(key);
          code.push(`export const ${reserve(name)} = ${value};`);
        }
        return `${JSON.stringify(key)}: ${value}`;
      })
    : operations.map(([name]) => name);
  if (namespace) code.push(`export const ${reserve(namespace)} = { ${exports.join(', ')} };`);

  return formatTSContent(code.join('\n\n') || 'export {};');
}

export async function generateApi(config: GenerateApiOptions, cwd = process.cwd()) {
  if (!config?.input || !config.output || typeof config.output !== 'string')
    throw new Error('Expected input and output in the API configuration');
  // Finish rendering before touching the previous client. Never clean the user's directory.
  const content = await render(config, cwd);
  const directory = resolve(cwd, config.output);
  const output = resolve(directory, 'index.ts');
  const temporary = resolve(directory, `.xmob-${randomUUID()}.tmp`);
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(temporary, '// Generated by xmob generate api.\n' + content);
    await rename(temporary, output);
  } finally {
    await rm(temporary, { force: true });
  }
  return output;
}

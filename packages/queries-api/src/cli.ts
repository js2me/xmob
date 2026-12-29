import { createApiGenerator, type ApiOptions } from '@xmob/core/cli/api';
import type { ParsedRoute } from 'swagger-typescript-api';
import { matches } from './filter.js';

export interface GenerateApiOptions extends ApiOptions<ParsedRoute> {}

export function defineConfig(config: GenerateApiOptions) {
  return config;
}

// Resolve optional peers from queries-api, even when pnpm installs core separately.
export const { generateApi, run } = createApiGenerator<ParsedRoute>({
  resolve: import.meta.resolve,
  matches,
});

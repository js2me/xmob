import { defineConfig } from '@xmob/queries-api/cli';

export default defineConfig({
  input: './openapi.yaml',
  output: './dist',
  groupBy: 'tag',
  namespace: 'api',
  zodContracts: true,
});

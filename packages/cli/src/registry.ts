import { fileURLToPath } from 'node:url';

export type CommandRegistry = Record<
  string,
  Record<string, { description: string; entry: string }>
>;

// Resolve built-ins locally and external packages from the consumer.
export const commands: CommandRegistry = {
  generate: {
    api: {
      description: 'Generate API endpoints from OpenAPI or Swagger',
      entry: '@xmob/queries-api/cli',
    },
    component: {
      description: 'Create a React or Solid component and its view model',
      entry: fileURLToPath(new URL('./generate/component/index.js', import.meta.url)),
    },
    model: {
      description: 'Create a standalone model',
      entry: fileURLToPath(new URL('./generate/model/index.js', import.meta.url)),
    },
  },
};

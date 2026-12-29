import { fileURLToPath } from 'node:url';

export type CommandRegistry = Record<
  string,
  Record<string, { description: string; entry: string }>
>;

// Built-ins belong to the running CLI. Package entries resolve from the user's project.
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
      description: 'Create a standalone model with @inject.model()',
      entry: fileURLToPath(new URL('./generate/model/index.js', import.meta.url)),
    },
  },
};

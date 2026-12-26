import { defineConfig } from 'vite';

// VitePress installs Docusite's head tags after the dev client starts.
// Point the browser's earlier automatic favicon request at the same logo.
export default defineConfig({
  plugins: [
    {
      name: 'docs-favicon',
      configureServer(server) {
        server.middlewares.use('/favicon.ico', (_request, response) => {
          response.writeHead(302, { Location: server.config.base + 'logo.png' });
          response.end();
        });
      },
    },
  ],
});

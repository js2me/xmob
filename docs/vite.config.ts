import { defineConfig } from 'vite';
import type { SiteConfig } from 'vitepress';
import { languageScript } from './language';

export default defineConfig({
  plugins: [
    {
      name: 'docs-language-links',
      // Docusite serializes its config, so install the per-page hook here.
      configResolved(config) {
        const { vitepress } = config as { vitepress?: SiteConfig };
        if (!vitepress) return;
        const translations = Object.keys(vitepress.site.locales).filter(
          (key) => key !== 'root',
        );
        const script = languageScript(vitepress.site.base, translations);
        if (config.command === 'serve') {
          vitepress.site.head.unshift(['script', {}, script]);
        }
        // Run before VitePress loads its module. WebKit can otherwise start it
        // with incomplete page data when the redirect interrupts HTML parsing.
        vitepress.transformHtml = (html, _id, { siteData, pageData }) => {
          if (siteData.localeIndex !== 'root' || pageData.isNotFound) return;
          return html.replace('<head>', `<head>\n    <script>${script}</script>`);
        };

        const root = vitepress.sitemap?.hostname;
        if (!root) return;
        // Replace Docusite's site-wide canonical with one per translation.
        vitepress.site.head = vitepress.site.head.filter(
          ([tag, attrs]) => tag !== 'link' || attrs.rel !== 'canonical',
        );
        const languages = Object.entries(vitepress.site.locales).map(([key, locale]) => ({
          lang: locale.lang,
          prefix: key === 'root' ? '' : key + '/',
        }));
        vitepress.transformPageData = ({ relativePath, frontmatter }) => {
          const path = relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '.html');
          const current = languages.find(({ prefix }) => prefix && path.startsWith(prefix));
          const page = path.slice(current?.prefix.length ?? 0);
          frontmatter.head = [
            ...(frontmatter.head ?? []),
            ['link', { rel: 'canonical', href: root + path }],
            ...languages.map(({ lang, prefix }) => [
              'link',
              { rel: 'alternate', hreflang: lang, href: root + prefix + page },
            ]),
            ['meta', { property: 'og:url', content: root + path }],
          ];
        };
      },
    },
    {
      name: 'docs-favicon',
      // Point the browser's early favicon request at the same logo as Docusite.
      configureServer(server) {
        server.middlewares.use('/favicon.ico', (_request, response) => {
          response.writeHead(302, { Location: server.config.base + 'logo.png' });
          response.end();
        });
      },
    },
  ],
});

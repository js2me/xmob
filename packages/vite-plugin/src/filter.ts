export const coreEntry = 'virtual:xmob/core';
export const vueEntry = 'virtual:xmob/vue';
export const solidEntry = 'virtual:xmob/solid-tracking';
export const solidCjsEntry = solidEntry + '.cjs';
export const isSolidEntry = (id: string) => id === solidEntry || id === solidCjsEntry;

// Rolldown runs these expressions in Rust. Only match path segments before the query.
const include = /^[^?]*\.(?:[jt]sx|[cm]?[jt]s)(?:\?|$)/;
const exclude = [
  /^\x00/,
  /^(?:[^?]*[/\\])?node_modules[/\\]/,
  /^[^?]*\.d\.[cm]?ts(?:\?|$)/,
  /^[^?]*\?(?:[^?]*&)?(?:raw|url|worker|sharedworker)(?:[=&?]|$)/,
];
// Rust's whitespace class omits the BOM. Allow comments after a namespace star too.
const bindings = /\b(?:component|observer)\b|\*[\s\uFEFF]*(?:as|from|\/[/*])/;
const factories = /createElement|forwardRef|memo/;
const taskNames = /\b(?:fetch|setTimeout|setInterval)\b/;

export const filter = {
  id: { include, exclude },
  // Match any possible transform, including tagless factories and escaped names.
  // A quoted package name such as '@xmob/core' alone isn't a decorator.
  code: [/[<\\]|(?:^|[\s;{\uFEFF])@|inject/, bindings, factories, taskNames],
};

const sfc = /^[^?]*\.vue(?:\?|$)/;
const vueImports = /\b(?:computed|watch|watchEffect)\b|[\\*]/;
export const vueFilter = {
  id: { include: [include, sfc], exclude },
  code: [vueImports, /export\s+default/],
};

export function selectVue(code: string, id: string) {
  if (exclude.some((pattern) => pattern.test(id))) return;
  // In production plugin-vue can move a TypeScript setup into a script subrequest.
  const block = /[?&]type=([^&]+)/.exec(id)?.[1];
  if (sfc.test(id) && !block) return 'component';
  if (sfc.test(id) ? block !== 'script' : !include.test(id)) return;
  if (code.includes('vue') && vueImports.test(code)) return 'script';
}

export function selectSource(code: string, id: string, framework: 'react' | 'solid') {
  // Vite before 6.3 can call the handler without consulting the hook filter.
  if (!include.test(id) || exclude.some((pattern) => pattern.test(id))) return;
  const query = id.indexOf('?');
  const filename = query < 0 ? id : id.slice(0, query);
  const jsx = filename.endsWith('x');
  // Even fragments and self-closing tags need both characters. TS generics don't.
  const tags = jsx && code.includes('<') && code.includes('/');
  const escaped = code.includes('\\');
  const core = code.lastIndexOf('@xmob/core');
  // All specifiers, including re-exports, come before the source string.
  const bind =
    (escaped && (jsx || core >= 0) && code.includes('from')) ||
    (core >= 0 && bindings.test(code.slice(0, core)));
  const tracking = tags && framework === 'solid';
  const inject =
    jsx && code.includes('inject') && (core >= 0 || code.includes(coreEntry) || escaped);
  const components =
    jsx &&
    (code.includes('=>') || code.includes('function')) &&
    (inject || (framework === 'react' && (tags || escaped || factories.test(code))));
  const tasks = code.includes('constructor') && taskNames.test(code);
  const decorators = code.includes('class') && /(?:^|[\s;{])@[$\p{ID_Start}(]/u.test(code);
  if (bind || tracking || components || tasks || decorators)
    return { filename, jsx, framework, bind, tracking, components, tasks, decorators };
}

export type Source = NonNullable<ReturnType<typeof selectSource>>;

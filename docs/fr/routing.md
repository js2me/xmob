# Routage et navigation {#routing-and-navigation}

Ouvrez `/users/42?tab=files&page=2` dans un nouvel onglet. L’application doit afficher la deuxième page des fichiers de l’utilisateur 42. Avec `@xmob/routing`, le chemin, les filtres et la route courante sont observables. Un modèle peut donc charger les bonnes données avant même le montage du composant.

```sh
npm install @xmob/core @xmob/routing
```

Le routeur suffit pour lire les paramètres bruts de l’URL. Le premier exemple utilise aussi [Zod](https://zod.dev/) pour convertir `page` en nombre et vérifier le nom de l’onglet. Installez Zod séparément si vous voulez cette validation.

```sh
npm install 'zod@^4.1.1'
```

## Ouvrir les fichiers d’un utilisateur {#declare-routes}

Créez le routeur de l’application et déclarez les routes nécessaires au démarrage. Exécutez `await router.start()` avant le rendu. Le routeur vérifie l’URL de la barre d’adresse. Un favori ouvre ainsi la bonne page dès le premier rendu. Un nouvel appel à `start()` renvoie le même résultat de démarrage.

```ts
import { autorun } from '@xmob/core';
import { createRouter } from '@xmob/routing';
import { z } from 'zod';

const router = createRouter();
const home = router.route('/');
const users = router.route('/users');
const user = users.extend('/:id', {
  query: {
    tab: z.enum(['profile', 'files']).optional(),
    page: z.coerce.number().int().positive().catch(1),
  },
});
const pages = router.group({ home, users }, { index: home });

await router.start();
const stop = autorun(() => {
  if (router.isNotFound) console.log('Page not found');
  if (user.isOpened) console.log(user.params?.id, user.query.tab, user.query.page);
});

await user.open({ params: { id: 42 }, query: { tab: 'files', page: 2 } });
await user.update({ query: { page: 3 } });
// /users/42?tab=files&page=3

const url = user.createUrl({ params: { id: 15 } });
console.log(url, router.history.createHref(url));
await pages.open(); // Home
stop();
router.destroy();
```

- `open` ajoute une entrée à l’historique. Ici, `update` modifie seulement `page` pour lui donner la valeur `3`. L’identifiant, l’onglet `files`, le fragment et l’état de l’historique sont conservés. Pour garder aussi l’entrée précédente, passez `replace: false`. Pour abandonner les anciens filtres, utilisez `mergeQuery: false`.
- `createUrl` construit une URL sans l’ouvrir. Passez le résultat à `history.createHref(url)` pour obtenir un lien compatible avec l’historique par fragment. Pour aller à une URL connue, utilisez `router.navigate({ url, query, hash, state, replace })`.
- `back()`, `forward()` et `go(delta)` existent sur le routeur et sur son historique. Attendez leur résultat. Vous recevez `true` quand la navigation prend effet et `false` si elle est refusée, annulée ou remplacée par une autre. Une erreur rejette la promesse.
- Un groupe reste ouvert tant qu’un membre ou un descendant est ouvert. `pages.open()` mène à l’accueil car nous avons choisi `home` comme index. Sans index explicite, le routeur cherche `index: true` puis le premier sous-groupe accessible. Sans destination, `canNavigate` vaut `false`.

## Comment une URL correspond aux routes imbriquées {#matching-and-nested-paths}

Le routeur ouvre toutes les routes qui correspondent au chemin entier ainsi que leurs parents. Pour `/users/new`, `/users/new` et `/users/:id` peuvent toutes deux apparaître dans `router.matches`. Un simple préfixe ne suffit pas. Avec les seules routes ci-dessus, `/users/42/unknown` donne une erreur 404. Une route virtuelle peut rester ouverte sur cette page.

Sélectionnez la page avec `isOpened` et mettez en évidence la rubrique du menu avec `isPathMatched`. Consultez `path` et les `params` décodés pour la correspondance, ou `parent`, `children` et `hasOpenedChildren` pour la position dans l’arbre. Les paramètres d’un chemin inactif valent `null`.

Pour vérifier une correspondance exacte sans naviguer, utilisez `matchPath(path?)`. L’exemple suivant ajoute aussi un titre via `meta` et convertit l’identifiant en nombre.

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter({ baseUrl: '/app' });
const project = router.route('/projects/:id', {
  params: ({ id }) => /^\d+$/.test(id) && { projectId: Number(id) },
  meta: { title: 'Project' },
});
const files = project.extend('/files{/*path}');

console.log(project.matchPath('/app/projects/7')?.params.projectId); // 7
console.log(files.createUrl({ params: { id: 7, path: ['src', 'index.ts'] } }));
// /app/projects/7/files/src/index.ts
```

Les chemins suivent la syntaxe de [path-to-regexp v8](https://github.com/pillarjs/path-to-regexp). TypeScript déduit les paramètres du motif.

- `:id` est un segment obligatoire. `{/:tab}` rend l’onglet facultatif.
- `*path` capture plusieurs segments, par exemple `['src', 'index.ts']`.
- Les groupes facultatifs peuvent s’imbriquer comme dans `/calendar{/:year{/:month}}` ou couvrir un suffixe comme dans `/files/:name{.:ext}`.

L’enfant hérite des paramètres de chemin et du schéma de requête du parent. Les valeurs brutes du chemin sont des chaînes ou des tableaux de chaînes. Une fonction `params` peut les convertir ou refuser la correspondance en renvoyant `false` ou `null`.

Vous pouvez ajouter des routes après le démarrage. Après une modification de l’arbre, utilisez `await router.ready` pour attendre la nouvelle vérification de l’URL. Pour retirer une branche, appelez `route.destroy()` ou passez un `signal` à la déclaration de la route et déclenchez son annulation plus tard.

## Vérifier les droits avant d’ouvrir une page {#guard-a-transition}

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter();
router.route('/login');
const account = router.route('/account', {
  async beforeOpen({ signal }) {
    const response = await fetch('/api/session', { signal });
    if (response.status === 401) return { url: '/login', replace: true };
    if (!response.ok) throw new Error(response.statusText);
  },
  afterOpen({ signal }) {
    const source = new EventSource('/api/activity');
    signal.addEventListener('abort', () => source.close(), { once: true });
  },
});

await router.start();
console.log(account.isOpening, account.isOpened, account.isClosing);
```

Avant d’ouvrir `/account`, le routeur vérifie la session. Un code `401` renvoie l’utilisateur vers `/login`. Par défaut, une redirection remplace l’entrée courante de l’historique. Une boucle de redirections rejette la promesse de navigation.

Le routeur appelle `beforeClose` des enfants vers les parents, puis `beforeOpen` des parents vers les enfants pour les routes à ouvrir ou à actualiser. À égalité, il suit l’ordre d’enregistrement. Chaque garde peut annuler toute la navigation en renvoyant `false`.

La garde reçoit la destination proposée et un `AbortSignal`. Si l’utilisateur relance une navigation, la dernière l’emporte même si la garde ignore l’annulation. Les boutons Précédent et Suivant peuvent changer l’adresse pendant la vérification. Si elle échoue, le routeur rétablit l’entrée précédente.

L’URL et l’état de la route changent ensemble. `afterOpen` reçoit un nouveau signal qui reste actif au fil des appels à `afterUpdate`. À la sortie, le routeur déclenche l’annulation, exécute le nettoyage renvoyé par `afterOpen` et appelle `afterClose`. Ici, le signal ferme le flux d’événements. Une erreur dans ces fonctions parvient à l’appelant une fois la navigation déjà effective.

Pour contrôler une seule route, donnez-lui un prédicat réactif `checkOpened`. Les autres routes correspondantes restent ouvertes.

## Garder les filtres dans l’URL {#work-with-query-parameters}

`router.query` fournit les paramètres bruts. Si seuls les filtres vous intéressent, associez `createQueryParams` à un historique. Cet exemple ajoute deux valeurs de `tag` et change de page sans perdre le fragment `#items`.

```ts
import { createMemoryHistory, createQueryParams } from '@xmob/routing';

const history = createMemoryHistory({ initialEntries: ['/catalog?page=2#items'] });
const query = createQueryParams({ history });
const tag = query.param('tag');

await tag.set(['books', 'music']);
console.log(tag.value); // ['books', 'music']
await query.update({ page: 3 });
console.log(history.locationUrl); // /catalog?page=3&tag=books&tag=music#items
await query.delete(['tag']);
history.destroy();
```

- `query.set` remplace la chaîne de requête, `query.update` fusionne les champs et `query.delete` les supprime. Par défaut, ces trois méthodes ajoutent une entrée à l’historique. La méthode `set` d’un seul champ remplace l’entrée courante. Choisissez le comportement avec `{ replace }`.
- Construisez le lien avec `query.createUrl(patch, path?)` ou `field.createUrl(value)`. Modifier la requête conserve le fragment et déclenche les gardes de navigation.
- La valeur brute est une chaîne, un tableau de chaînes pour une clé répétée ou `undefined` pour une clé absente. Écrivez `null`, `undefined` ou `[]` pour la retirer. `parseSearchString` et `buildSearchString` utilisent `URLSearchParams`.

### Analyser et valider les filtres avec Zod {#validate-query-parameters-with-zod}

Dans l’URL, `page=2` fournit la chaîne `"2"`. Un schéma Zod la convertit en nombre `2`. Passez à `query` une table de schémas par champ comme ci-dessus. Pour vérifier plusieurs champs ensemble, par exemple deux dates, utilisez un objet Zod. TypeScript déduit les types obtenus pour l’état de la route, les gardes et les écritures. Vous pouvez réutiliser un schéma de champ dans `query.param`.

```ts
import { createMemoryHistory, createRouter } from '@xmob/routing';
import { z } from 'zod';

const history = createMemoryHistory({ initialEntries: ['/catalog?page=2&tag=books'] });
const router = createRouter({ history });
const pageNumber = z.coerce.number().int().positive().catch(1);
const catalog = router.route('/catalog', {
  query: z
    .object({
      page: pageNumber,
      tag: z.array(z.string()).default([]),
      archived: z.stringbool().default(false),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    })
    .refine(({ from, to }) => !from || !to || from <= to),
});

await router.start();
const page = router.query.param('page', pageNumber);
console.log(page.value, page.rawValue); // 2, "2"
console.log(catalog.query.tag); // ['books']
await page.set(3);
await catalog.update({ query: { archived: true } });
// /catalog?page=3&tag=books&archived=true

router.destroy();
history.destroy();
```

- Un champ scalaire lit la première occurrence. `z.coerce.number()` convertit les nombres et `z.stringbool()` traite les indicateurs tels que `false` et `0`. Un champ tableau reçoit toutes les occurrences. Même `tag=books` devient `['books']`.
- Les clés absentes donnent `undefined`. Acceptez-les avec `.optional()`, donnez une valeur par défaut avec `.default(value)` ou récupérez une entrée invalide avec `.catch(value)`. Une erreur de validation non gérée fait échouer la navigation avant les gardes et la modification de l’historique. Un champ autonome est validé à la lecture de `.value`.
- Chaque route correspondante exécute son propre schéma synchrone. Les enfants héritent des champs analysés et peuvent les redéfinir. Un objet Zod applique aussi ses validations supplémentaires et ses règles pour les clés inconnues.
- Pour réécrire le champ dans l’URL, le routeur passe sa valeur analysée à `.encode()`. Les dates deviennent des chaînes ISO. Pour un format personnalisé comme JSON, définissez les deux sens avec [`z.codec()`](https://zod.dev/codecs). Une conversion à sens unique via `.transform()` permet de lire l’URL mais lève une exception à l’écriture.

## Routes virtuelles pour les boîtes de dialogue {#virtual-routes}

Une boîte de dialogue peut avoir besoin du bouton Précédent sans posséder son propre chemin. Ici, `filters` suit `?dialog=filters` et `preview` garde simplement un identifiant en mémoire. Les gestionnaires personnalisés `open` et `close` s’exécutent quand vous les appelez. Si l’URL change autrement, la boîte suit le changement sans réécrire l’historique.

Dans `checkOpened`, lisez `route.query` sur l’argument. Ces filtres correspondent à la destination proposée. Si des modifications restent à enregistrer, `beforeClose` peut ainsi refuser le retour et garder la boîte et l’URL en accord. Ailleurs, `router.query` reflète toujours l’URL courante. Gardez `checkOpened` synchrone et évitez d’y modifier l’état.

```ts
import { createRouter } from '@xmob/routing';

const router = createRouter();
let hasUnsavedFilters = false;
const filters = router.virtual({
  checkOpened: (route) => route.query.dialog === 'filters',
  beforeClose: () => !hasUnsavedFilters,
  open: () => router.query.update({ dialog: 'filters' }),
  close: () => router.query.delete(['dialog']),
});
const preview = router.virtual<{ id: number }>();

await router.start();
await filters.open();
hasUnsavedFilters = true;
await router.back(); // false, the dialog stays open
hasUnsavedFilters = false;
await router.back(); // true
await preview.open({ params: { id: 42 } });
await preview.close();
router.destroy();
```

## Historique et modifications non enregistrées {#choose-and-block-a-history}

Par défaut, le routeur utilise les chemins du navigateur côté client et un historique en mémoire sur le serveur. Pour des liens comme `#/settings`, utilisez `createHashHistory()`. Dans une iframe, passez son `window` à l’une des deux fabriques d’historique du navigateur. Pour démarrer au milieu d’un historique en mémoire, définissez `initialEntries` et `initialIndex`.

```ts
import { observable } from '@xmob/core';
import { blockHistoryWhile, createBrowserHistory, createRouter } from '@xmob/routing';

const history = createBrowserHistory();
const router = createRouter({ history });
const dirty = observable.box(false);
const stop = blockHistoryWhile(dirty.get, {
  history,
  blocker(tx) {
    if (window.confirm('Discard your edits?')) {
      dirty.set(false);
      void tx.retry().catch(console.error);
    }
  },
});

await router.start();
dirty.set(true);
await router.navigate({ url: '/settings' });
stop();
router.destroy();
history.destroy();
```

Tant que `dirty` est vrai, `blockHistoryWhile` demande confirmation avant de quitter la page. Levez le blocage avant d’appeler `retry()` pour ne pas être bloqué à nouveau. Un blocage actif permet aussi au navigateur d’avertir l’utilisateur à la fermeture de l’onglet.

`history.block` intercepte les navigations et renvoie une fonction pour lever le blocage. `blockHistoryWhile` accepte aussi un `AbortSignal` pour le nettoyage. Pour afficher l’état du blocage, lisez `isBlocked`, `blockersCount` ou `lastBlockedTx`. Pour journaliser les navigations terminées, utilisez `history.listen` et lisez `action` et `location`.

Le routeur détruit l’historique qu’il a créé. Si vous le lui avez fourni, détruisez-le vous-même. Gardez un seul routeur actif par historique et utilisez son API pour les écritures afin que Précédent et Suivant retrouvent les bonnes entrées.

## Un routeur par requête serveur {#request-scoped-routing-and-di}

Le jeton `ROUTER` donne aux modèles d’une même racine accès à un seul routeur. Sur le serveur, enregistrez une fabrique dans un nouvel [injecteur](di.md) pour chaque requête. Initialisez l’historique avec l’URL reçue. L’injecteur libère le routeur. Comme l’exemple crée l’historique à part, il le libère aussi explicitement.

```ts
import { createInjector } from '@xmob/core';
import { ROUTER, createMemoryHistory, createRouter } from '@xmob/routing';

export async function resolvePage(url: string) {
  const root = createInjector([
    {
      provide: ROUTER,
      useFactory: () =>
        createRouter({ history: createMemoryHistory({ initialEntries: [url] }) }),
    },
  ]);
  const router = root.get(ROUTER);
  const project = router.route('/projects/:id');
  try {
    await router.start();
    return { projectId: project.params?.id, notFound: router.isNotFound };
  } finally {
    root.destroy();
    router.history.destroy();
  }
}
```

Pour le [SSR](ssr.md), attendez la fin du rendu avant de détruire la racine. Déclarez les mêmes routes dans le navigateur avant l’hydratation.

## Charger un projet ou un panneau à l’ouverture d’une route {#load-data-or-connect-a-module}

La [requête](queries.md) ci-dessous lit l’identifiant du projet ouvert. Changer de projet change la clé. Quand l’utilisateur quitte la page, la fonction renvoie `null` et l’abonnement s’arrête. Le client de requêtes gère l’annulation et le cache.

```ts
import { createRouter } from '@xmob/routing';
import { createQueryClient, query } from '@xmob/queries';

const router = createRouter();
const client = createQueryClient();
const project = router.route('/projects/:id');
const details = query(() => {
  const id = project.params?.id;
  if (!project.isOpened || !id) return null;
  return {
    client,
    key: ['project', id],
    fn: async ({ signal }) => {
      const response = await fetch('/api/projects/' + encodeURIComponent(id), { signal });
      if (!response.ok) throw new Error(response.statusText);
      return response.json();
    },
  };
});

await router.start();
export function shutdown() {
  details.destroy();
  client.destroy();
  router.destroy();
}
```

Pour charger un [module](modules.md#load-a-feature-on-demand) à l’entrée, connectez-le dans `afterOpen` et renvoyez `connection.disconnect`. Si l’utilisateur part avant l’arrivée du code, le panneau ne se monte pas.

```ts
import { createModule, type ModuleLoader } from '@xmob/core/modules';
import { createRouter } from '@xmob/routing';

export function createWorkspace(load: ModuleLoader) {
  const modules = createModule();
  const router = createRouter();
  router.route('/review', {
    afterOpen() {
      const connection = modules.connect('review', load);
      void connection.ready.catch(console.error);
      return connection.disconnect;
    },
  });
  return {
    start: () => router.start(),
    destroy() {
      router.destroy();
      modules.destroy();
    },
  };
}
```

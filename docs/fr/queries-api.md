# Générer un client API {#generating-an-api-client}

`@xmob/queries-api` génère une fonction TypeScript par opération OpenAPI ou Swagger. Appelez-la directement pour une requête ponctuelle. Pour partager le résultat entre plusieurs composants, [mettez-le en cache](queries.md) avec `toQuery`.

## Générer un client à partir d’un fichier {#install-and-generate}

La commande `xmob` est livrée avec `@xmob/core` et fonctionne sous Node.js 24. Installez le générateur dans le projet où vous exécuterez la commande.

```sh
pnpm add @xmob/core @xmob/queries @xmob/queries-api
pnpm add -D swagger-typescript-api
```

Enregistrez le [schéma d’exemple](../examples/queries-api/openapi.yaml) sous le nom `openapi.yaml`. Dans le même dossier, créez `api-codegen.config.ts` avec les réglages suivants, puis lancez le générateur.

```ts
import { defineConfig } from '@xmob/queries-api/cli';

export default defineConfig({
  input: './openapi.yaml',
  output: './src/api',
  groupBy: 'tag',
  namespace: 'api',
});
```

```sh
pnpm exec xmob generate api
```

Vérifiez que `src/api/index.ts` contient les fonctions `getUsers`, `getUser` et `updateUser`. Si la génération échoue, la dernière version réussie reste en place. Les autres fichiers du dossier restent intacts.

La CLI cherche un fichier `api-codegen.config` avec l’extension `.ts`, `.js`, `.mjs` ou `.json`. Les chemins sont relatifs à ce fichier. Pour en choisir un autre, passez `--config` ou `-c`.

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## Appeler les fonctions générées {#use-the-generated-endpoints}

Dans cet exemple, `getUser({ id: 1 })` envoie `GET /users/1`. L’appel à `save.mutate` modifie le nom de l’utilisateur via `updateUser`. Le client recharge alors le profil et affiche `Lin`.

Passez les paramètres de chemin au premier niveau. Utilisez `body` pour le corps, `query` pour les paramètres d’URL, `headers` pour les en-têtes et `requestParams` pour les options de Fetch comme `signal`. Remplacez `https://api.example.com` par l’URL de votre serveur.

```ts
import { createInjector } from '@xmob/core';
import { HTTP_CLIENT, HttpClient } from '@xmob/queries-api';
import { api, type User } from './api';

const app = createInjector([
  { provide: HTTP_CLIENT, useValue: new HttpClient({ baseUrl: 'https://api.example.com' }) },
]);
const { getUser, updateUser } = api.users;

try {
  const response = await app.run(() => getUser({ id: 1 }));
  const user: User = response.data;
  console.log(response.status, user.name);

  const detail = app.run(() => getUser.toQuery({ params: { id: 1 } }));
  const save = app.run(() => updateUser.toMutation({ invalidateEndpoints: { tag: 'Users' } }));
  await detail.refetch();
  await save.mutate({ id: 1, body: { name: 'Lin' } });
  console.log(detail.data?.name);
} finally {
  app.destroy();
}
```

`getUser(params)` et `getUser.request(params)` renvoient une promesse qui fournit une `HttpResponse`. Le champ `data` contient le corps de la réponse, `status` le statut HTTP, `headers` les en-têtes et `originalResponse` l’objet `Response` d’origine.

En cas d’erreur HTTP, `await getUser(params)` lève une exception de type `HttpResponse` avec le corps de l’erreur dans `error`. Dans `catch`, `isHttpBadResponse(error, 404)` distingue un statut HTTP 404 des erreurs réseau ou de validation.

Sans fournisseur `HTTP_CLIENT`, un appel direct utilise le `fetch` de la plateforme. Configurez `HttpClient` pour partager `baseUrl`, `baseApiParams` ou votre propre `fetch`. Une fonction asynchrone `interceptor(params)` peut renvoyer des options de requête modifiées. Le client vérifie d’abord `requestParams.baseUrl`, puis son propre `baseUrl`. En l’absence de ces deux valeurs, il utilise l’URL du serveur déclarée dans le schéma.

## Paramètres réactifs et mutations {#reactive-reads-and-writes}

Les requêtes et les mutations conservent le client HTTP et le `QUERY_CLIENT` le plus proche au moment de leur création, même lors des actualisations. Hors injecteur, fournissez `client` ou `queryClient` et éventuellement `httpClient`. À la fin, appelez `destroy()` sur chaque requête ou mutation autonome. Quand `props.id` change, `Profile` demande le profil qui correspond au nouvel identifiant.

```ts
import { getUser, updateUser } from './api';

export class Profile {
  constructor(readonly props: { id?: number }) {}

  name = getUser.toQuery({
    params: () => (this.props.id == null ? null : { id: this.props.id }),
    transform: ({ data }) => data.name,
    uniqKey: 'name',
  });

  save = updateUser.toMutation({ invalidateEndpoints: { tag: 'Users' } });
}
```

**Quand charger les données ?** Si `params` renvoie `null`, `undefined` ou `false`, la requête se détache de l’entrée du cache. Avec `enabled: false`, elle continue de la suivre sans chargement automatique. `update(options)` modifie seulement les options fournies. `start(params)` fixe les paramètres et relance le chargement.

**Que contient le cache ?** La fonction `transform` reçoit la réponse complète et renvoie une valeur ou une promesse. Ici, `name.data` contient uniquement le nom et `name.response` la réponse d’origine. Si le nom est déjà en cache, vous pouvez le lire avant l’arrivée de la réponse.

**Partager une entrée du cache.** Par défaut, chaque fonction `transform` a sa propre entrée. Pour partager l’entrée entre des transformations équivalentes, donnez-leur la même option `uniqKey`, par exemple `uniqKey: 'name'`. La clé devient aussi prévisible pour le SSR.

Une fonction peut calculer la clé à partir de champs observables. Incluez tous les paramètres dont dépend le résultat sous forme de valeurs compatibles JSON. Parmi les options de `requestParams`, seule l’URL de base effective entre dans la clé. Conservez les identifiants dans les réglages du client HTTP.

Avec `{ tag: 'Users' }`, le client marque comme périmées les entrées des opérations portant le tag `Users` et actualise les requêtes actives.

**Après un enregistrement.** Une mutation réussie exécute `invalidateEndpoints`. Filtrez par `endpoint`, `operationId`, `namespace`, `group`, `tag` ou `predicate`. Pour les noms, utilisez une chaîne, un tableau ou une expression régulière. `'by-tag'` et `'by-group'` sélectionnent les opérations associées dans le même espace de noms. `true` essaie le groupe puis les tags.

**Annulation.** Le client annule les lectures devenues inutiles. Détruire une mutation interrompt ses requêtes en cours. Vous pouvez aussi fournir `requestParams.signal`.

En SSR, créez un injecteur par requête. Préremplissez le cache avec `client.setQueryData(getUser.toQueryKey({ id: 1 }), user)`. Le composant lit l’entrée pendant le rendu et s’abonne au montage. Utilisez la même URL de base et la même clé dans le navigateur. Le résultat de `transform` exige une clé distincte.

## Pagination avec `toInfiniteQuery` {#load-more-pages}

`toInfiniteQuery` s’appuie sur [`infiniteQuery`](queries.md#load-pages). Les pages ayant les mêmes filtres partagent une entrée du cache. Ici, `loadMore()` charge la page suivante si elle existe puis rassemble les utilisateurs de toutes les pages encore en cache.

```ts
import { getUsers } from './api';

export class Directory {
  users = getUsers.toInfiniteQuery({
    initialPageParam: { offset: 0 },
    mergePageParam: 'query',
    getNextPageParam: (last, _, cursor) =>
      last.length ? { offset: cursor.offset + last.length } : null,
    maxPages: 5,
  });

  async loadMore() {
    if (this.users.hasNextPage) await this.users.fetchNextPage();
    return this.users.data?.pages.flat();
  }
}
```

L’option `maxPages: 5` limite le cache à cinq pages. Après le chargement de la sixième page, `loadMore()` renvoie les utilisateurs des pages deux à six.

Le premier chargement commence à `offset=0`. Chaque chargement suivant augmente `offset` du nombre d’utilisateurs reçus.

`mergePageParam: 'query'` fusionne l’objet curseur avec les paramètres d’URL. Les autres destinations possibles sont `'body'`, `'headers'` et `'params'` au premier niveau. Pour un curseur numérique, fournissez une fonction comme `(params, offset) => ({ ...params, query: { offset } })`. Utilisez `toInfiniteQueryKey` pour placer des pages en cache à l’avance.

## Options du générateur {#generator-options}

`generateApi` accepte les mêmes options que `defineConfig`. L’appel à `await generateApi(...)` renvoie le chemin du fichier généré. Passez le dossier de base en second argument pour résoudre les chemins relatifs. Par défaut, c’est le dossier courant.

```ts
import { generateApi } from '@xmob/queries-api/cli';

await generateApi({
  input: 'https://api.example.com/openapi.json',
  output: './src/api',
  filterEndpoints: ({ raw }) => raw.tags?.includes('Users') ?? false,
  formatEndpointName: (name) => (name === 'patchUser' ? 'updateUser' : name),
});
```

| Option               | Comportement                                                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `input`              | Fichier JSON ou YAML local, URL HTTP(S) ou objet de spécification                                                                |
| `output`             | Dossier où générer `index.ts`                                                                                                    |
| `groupBy: 'tag'`     | Utilise le premier tag comme nom de groupe. Les opérations sans tag vont dans `other`.                                           |
| `namespace`          | Expose les groupes ou opérations via un objet, par exemple `api.users.getUser`. Les imports nommés restent disponibles.          |
| `filterEndpoints`    | Sélectionne les identifiants d’opération par chaîne, liste ou expression régulière, ou applique un prédicat à la route analysée. |
| `formatEndpointName` | Crée un identifiant TypeScript unique à partir du nom proposé et de la route analysée.                                           |
| `zodContracts: true` | Génère des schémas Zod pour vérifier les paramètres avant l’envoi et valider les réponses réussies.                              |

Si vous activez `zodContracts`, installez Zod avec `pnpm add zod@^4.6.7`. Le client généré importe Zod uniquement dans ce mode. Pour l’essayer sans serveur, lancez `pnpm example:api` dans le dépôt xmob. La commande génère le client, vérifie les types et lance [l’exemple hors ligne](../examples/queries-api/main.ts).

Si vous migrez depuis `mobx-tanstack-query-api`, importez la configuration depuis `@xmob/queries-api/cli`, gardez les options prises en charge ci-dessus et régénérez le client. Enregistrez les fournisseurs `QUERY_CLIENT` et `HTTP_CLIENT` de xmob. Remplissez le cache avec les clés du code nouvellement généré.

## Tester une requête sans serveur {#test-endpoints}

Installez `vitest` et `msw` comme dépendances de développement. Utilisez `mockEndpointRequestOnce` de `@xmob/queries-api/testing` pour remplacer la réponse du serveur lors du prochain appel.

```ts
import { mockEndpointRequestOnce } from '@xmob/queries-api/testing';
import { expect, test } from 'vitest';
import { getUser } from './api';

test('loads a user', async () => {
  const spy = mockEndpointRequestOnce(getUser, { success: { id: 1, name: 'Ada' } });
  try {
    expect((await getUser({ id: 1 })).data.name).toBe('Ada');
  } finally {
    spy.mockRestore();
  }
});
```

L’appel à `getUser` renvoie ici le nom `Ada`. Le bloc `finally` rétablit le comportement d’origine même si le test échoue.

Pour tester les nouvelles tentatives, définissez une séquence avec `mockEndpointRequestSequence`. Examinez les données envoyées avec `captureEndpointRequestParams` et les invalidations du cache avec `captureInvalidations`.

Pour tester `fetch` lui-même, passez `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))` au serveur MSW. Simulez une erreur HTTP avec `mswEndpointErrorResponse`.

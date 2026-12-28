# Générer un client API {#generating-an-api-client}

À partir d’un fichier OpenAPI ou Swagger, `@xmob/queries-api` génère une fonction TypeScript par opération. Nous allons générer `getUser`, l’appeler une première fois pour lire la réponse HTTP, puis l’utiliser dans un modèle qui [met le résultat en cache et l’actualise](queries.md).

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

Vérifiez que `src/api/index.ts` a été créé. Si la génération échoue, la dernière version réussie reste en place. Les autres fichiers du dossier restent intacts.

La CLI cherche un fichier `api-codegen.config` avec l’extension `.ts`, `.js`, `.mjs` ou `.json`. Les chemins sont relatifs à ce fichier. Pour en choisir un autre, passez `--config` ou `-c`.

```sh
pnpm exec xmob generate api --config services/users/api.config.ts
pnpm exec xmob generate --help
```

## Charger un utilisateur et modifier son nom {#use-the-generated-endpoints}

Dans le schéma, l’identifiant de l’utilisateur fait partie du chemin. Appelez donc `getUser({ id: 1 })`. Placez le nouveau nom dans `body`, les paramètres d’URL dans `query`, les en-têtes dans `headers` et les options de Fetch comme `signal` dans `requestParams`. Remplacez `https://api.example.com` par l’URL de votre serveur.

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

`getUser(params)` et `getUser.request(params)` renvoient une promesse de `HttpResponse`. Lisez `data` pour l’utilisateur, `status` et `headers` pour les détails HTTP ou `originalResponse` pour la réponse Fetch d’origine. En cas de statut d’échec, la promesse est rejetée avec un `HttpResponse` contenant `error`. Dans le bloc catch, `isHttpBadResponse(error, 404)` distingue un utilisateur introuvable d’une erreur réseau ou de validation.

Sans fournisseur `HTTP_CLIENT`, un appel direct utilise le `fetch` de la plateforme. Configurez `HttpClient` pour partager `baseUrl`, `baseApiParams` ou votre propre `fetch`. Une fonction asynchrone `interceptor(params)` peut renvoyer des options de requête modifiées. Le `baseUrl` de la requête prime sur l’URL du client et celle du serveur déclarée dans le schéma.

## Suivre l’identifiant de l’utilisateur dans un modèle {#reactive-reads-and-writes}

`Profile` attend `props.id` et expose uniquement le nom de l’utilisateur. À sa création, chaque requête ou mutation mémorise le client HTTP et le `QUERY_CLIENT` le plus proche. Les actualisations réutilisent ces clients. Hors d’un injecteur, fournissez `client` ou `queryClient` et, si nécessaire, `httpClient`. Appelez `destroy()` sur chaque requête ou mutation autonome après utilisation.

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

**Que contient le cache ?** `transform` reçoit la réponse complète et peut renvoyer une promesse. Son résultat devient `data`. Le champ `response` contient la dernière réponse brute obtenue par cette requête précise. Si le cache contient déjà la valeur, vous pouvez disposer de `data` avant d’avoir `response`.

**Partager une entrée du cache.** Par défaut, chaque fonction `transform` a sa propre entrée. Donnez le même `uniqKey`, par exemple `'name'`, aux transformations équivalentes pour partager l’entrée. La clé devient aussi prévisible pour le SSR.

Pour des données propres à un compte, incluez son identifiant. Une fonction peut composer la clé à partir de champs observables. Utilisez des valeurs compatibles JSON et gardez les secrets dans les réglages de transport. Dans `requestParams`, seule l’URL de base effective influe sur la clé.

**Après un enregistrement.** Une mutation réussie exécute `invalidateEndpoints`. Ici, les requêtes portant le tag `Users` sont marquées comme périmées. Filtrez par `endpoint`, `operationId`, `namespace`, `group`, `tag` ou `predicate`. Pour les noms, utilisez une chaîne, un tableau ou une expression régulière. `'by-tag'` et `'by-group'` sélectionnent les opérations associées dans le même espace de noms. `true` essaie le groupe puis les tags.

**Annulation.** Le client annule les lectures devenues inutiles. Détruire une mutation interrompt ses requêtes en cours. Vous pouvez aussi fournir `requestParams.signal`.

Pour le SSR, créez un injecteur par requête. Dans cet injecteur, appelez `client.setQueryData(getUser.toQueryKey({ id: 1 }), user)` pour fournir la fiche utilisateur complète. Le composant la lit pendant le rendu et s’y abonne au montage. Utilisez la même URL de base et la même clé dans le navigateur. Un résultat transformé, comme le nom ci-dessus, a besoin de sa propre clé.

## Ajouter un bouton « Charger la suite » {#load-more-pages}

`toInfiniteQuery` s’appuie sur [`infiniteQuery`](queries.md#load-pages). Les pages ayant les mêmes filtres partagent une entrée du cache. Dans cet annuaire, `offset` indique au serveur où commence la page suivante.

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

`mergePageParam: 'query'` fusionne l’objet curseur avec les paramètres d’URL. Les autres destinations possibles sont `'body'`, `'headers'` et `'params'` au premier niveau. Pour un curseur numérique, fournissez une fonction comme `(params, offset) => ({ ...params, query: { offset } })`. Utilisez `toInfiniteQueryKey` pour placer des pages en cache à l’avance.

## Options du générateur {#generator-options}

`generateApi` accepte les mêmes options que `defineConfig` et renvoie le chemin du fichier généré. Passez le dossier de base en second argument pour résoudre les chemins relatifs. Par défaut, c’est le dossier courant.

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

Si vous activez les contrats, installez Zod avec `pnpm add zod@^4.6.7`. Le client généré importe Zod uniquement dans ce mode. Pour l’essayer sans serveur, lancez `pnpm example:api` dans le dépôt xmob. La commande génère le client, vérifie les types et lance [l’exemple hors ligne](../examples/queries-api/main.ts).

Si vous migrez depuis `mobx-tanstack-query-api`, importez la configuration depuis `@xmob/queries-api/cli`, gardez les options prises en charge ci-dessus et régénérez le client. Enregistrez les fournisseurs `QUERY_CLIENT` et `HTTP_CLIENT` de xmob. Remplissez le cache avec les clés du code nouvellement généré.

## Tester une requête sans serveur {#test-endpoints}

Installez `vitest` et `msw` comme dépendances de développement. Le test suivant utilise `@xmob/queries-api/testing` pour renvoyer Ada pour une seule requête.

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

Pour tester les nouvelles tentatives, définissez une séquence avec `mockEndpointRequestSequence`. Examinez les données envoyées avec `captureEndpointRequestParams` et les invalidations du cache avec `captureInvalidations`.

Pour tester `fetch` lui-même, passez `mswEndpointHandler(getUser, ({ params }) => ({ id: Number(params.id), name: 'Ada' }))` au serveur MSW. Simulez une erreur HTTP avec `mswEndpointErrorResponse`.

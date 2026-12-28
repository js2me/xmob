# Requêtes et mutations {#queries-and-mutations}

Le nom d’un projet peut figurer dans l’en-tête et sur une carte. Si les deux composants demandent ce projet en même temps, `@xmob/queries` peut envoyer une seule requête et leur donner le résultat. Ils doivent utiliser la même clé de requête et le même `QueryClient`. Chaque client a son propre cache.

```sh
npm install @xmob/core @xmob/queries
```

## Charger et archiver un projet {#load-a-project}

La carte ci-dessous charge un projet avec `query` et envoie un `PATCH` avec `mutation`. Dans un [modèle de composant](models.md), les deux fonctions demandent le client à l’injecteur le plus proche. Par défaut, la racine le crée à la première demande. Pour partager le cache entre arbres de composants, donnez-leur le même [injecteur parent](models.md#component-options). Le [plugin Vite](vite.md) suit les lectures du JSX dans React et Solid.

```tsx
import { component } from '@xmob/core';
import { query, mutation } from '@xmob/queries';

type Project = { id: number; name: string; archived: boolean };

async function request(id: number, init: RequestInit): Promise<Project> {
  const response = await fetch(`/api/projects/${id}`, init);
  if (!response.ok) throw new Error(response.statusText);
  return response.json();
}

class ProjectModel {
  constructor(readonly props: { id: number }) {}

  project = query(() => {
    const { id } = this.props;
    return {
      key: ['project', id],
      fn: ({ signal }) => request(id, { signal }),
      staleTime: 30_000,
    };
  });

  archive = mutation(
    (id: number, { signal }) =>
      request(id, {
        signal,
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ archived: true }),
      }),
    {
      onSuccess(project, id, { client }) {
        client.setQueryData(['project', id], project);
        return client.invalidateQueries(['projects']);
      },
    },
  );
}

export const ProjectCard = component(ProjectModel, ({ project, archive }) => (
  <section>
    <h2>{project.data?.name}</h2>
    {project.isLoading && <p>Loading…</p>}
    {project.isError && <p>Could not load the project.</p>}
    <button
      disabled={!project.data || project.data.archived || archive.isPending}
      onClick={() => {
        const item = project.data;
        if (item) archive.mutate(item.id).catch(console.error);
      }}
    >
      Archive
    </button>
    {archive.isError && <p>Could not archive the project.</p>}
  </section>
));
```

Affichez `<ProjectCard id={42} />` et cliquez sur **Archive**. Supposons que vous ouvriez le projet 43 avant la réponse du serveur. La carte lit désormais `['project', 43]`. Comme `onSuccess` utilise l’identifiant transmis à `mutate`, il met à jour le projet 42 et demande l’actualisation de la liste des projets.

Utilisez un tableau de valeurs JSON comme clé. Incluez tout ce qui détermine les données reçues, par exemple le compte, l’identifiant du projet et les filtres. L’ordre des champs d’un objet est sans importance. Gardez les secrets d’authentification hors des clés.

## Chargement et actualisation des données {#control-loading}

- Pour une clé fixe, passez les options dans un objet. Si elle dépend des props, passez une fonction. Renvoyez `null` tant qu’il manque des entrées ou utilisez `enabled: false` pour suspendre le chargement d’une clé déjà connue.
- Passez `signal` à `fetch`. Le client peut alors annuler la requête au départ du dernier abonné. Une réponse tardive à une requête annulée n’écrase pas les nouvelles données.
- `staleTime` indique combien de temps un résultat reste à jour. Ici, ce sont 30 secondes. La valeur par défaut est `0`. `gcTime` détermine combien de temps une entrée inutilisée reste en cache, cinq minutes par défaut. Les deux durées sont en millisecondes.
- Utilisez `isLoading` pour l’écran de chargement initial et `isFetching` pour un indicateur qui couvre aussi les requêtes en arrière-plan. `refetch()` demande de nouvelles données et `invalidate()` marque l’entrée courante comme périmée.
- Remplacez les données du cache avec `setData(next)` ou `setData(previous => next)`. Gardez les modifications non enregistrées dans des [champs observables](stores.md).

**Que se passe-t-il si deux enregistrements se chevauchent ?** Chaque appel à `mutate(variables)` a sa propre promesse et ses propres rappels `onSuccess`, `onError` et `onSettled`. Gérez les rejets de promesse même si l’interface affiche `error`. Les valeurs `data` et `error` concernent le dernier appel lancé. `isPending` reste vrai jusqu’à la fin de tous les appels. `reset()` efface le résultat affiché.

Détruire la mutation déclenche son signal d’annulation. Le serveur peut avoir déjà appliqué la modification.

## Charger une liste page par page {#load-pages}

`infiniteQuery` ajoute des pages à une liste existante. La clé identifie la liste et ses filtres, `pageParam` la page à charger. Réservez une clé distincte à la liste paginée car son résultat a une autre structure que celui d’une requête classique.

```ts
import { createQueryClient, infiniteQuery } from '@xmob/queries';

const client = createQueryClient();
const list = infiniteQuery({
  client,
  key: ['users', 'pages'],
  initialPageParam: 0,
  maxPages: 3,
  async fn({ pageParam, signal }): Promise<string[]> {
    const response = await fetch('/users?offset=' + pageParam, { signal });
    if (!response.ok) throw new Error(response.statusText);
    return response.json();
  },
  getNextPageParam: (last, _, offset) => (last.length ? offset + last.length : null),
  getPreviousPageParam: (_, __, offset) => (offset > 0 ? Math.max(0, offset - 20) : null),
});

try {
  await list.refetch();
  if (list.hasNextPage) await list.fetchNextPage();
  console.log(list.data?.pages.flat());
} finally {
  list.destroy();
  client.destroy();
}
```

Chaque élément de `data.pages` a un curseur correspondant dans `data.pageParams`. Pour arrêter la pagination dans un sens, renvoyez `null` ou `undefined` depuis la fonction de curseur correspondante. Vérifiez `hasPreviousPage` avant d’appeler `fetchPreviousPage()`. Chaque sens possède ses propres indicateurs, comme `isFetchingNextPage` et `isFetchNextPageError`.

Avec `maxPages: 3`, charger la quatrième page retire la première. Recharger la première retire la quatrième. Pour toutes les garder, omettez `maxPages` ou fixez-le à zéro.

L’actualisation part du premier curseur conservé, puis suit les nouveaux curseurs. Les anciennes pages restent visibles jusqu’à la réussite de toute l’opération. Les chargements simultanés d’une même clé partagent une requête.

Si votre serveur fournit une spécification OpenAPI, vous pouvez [générer le client](queries-api.md) et appeler `.toInfiniteQuery()` sur le point d’accès.

## Lancer des requêtes sans injecteur {#use-an-explicit-client}

Passez `client` directement à `query` et à `mutation`. Un client explicite est prioritaire même dans un modèle. Cet exemple fonctionne sans serveur. L’ajout de Lin invalide la liste des utilisateurs et les deux noms apparaissent dans le prochain affichage.

```ts
import { createQueryClient, mutation, query } from '@xmob/queries';

const client = createQueryClient({
  defaultOptions: { queries: { staleTime: 30_000, gcTime: 300_000 } },
});
const names = ['Ada'];
const users = query({ client, key: ['users'], fn: async () => [...names] });
const add = mutation(async (name: string) => names.push(name), {
  client,
  onSuccess: () => client.invalidateQueries(['users']),
});

try {
  await add.mutate('Lin');
  console.log(users.data); // ['Ada', 'Lin']
} finally {
  add.destroy();
  users.destroy();
  client.destroy();
}
```

## Lire et modifier le cache {#work-with-cached-entries}

`getQueryData(key)` lit le résultat en cache. `getQueryState(key)` renseigne aussi sur l’état de la requête. Pour utiliser les données tout de suite, appelez `fetchQuery({ key, fn })`. Pour les préparer en vue de l’écran suivant, appelez `prefetchQuery({ key, fn })`.

Pour modifier plusieurs entrées à la fois, sélectionnez-les par préfixe de clé, par prédicat ou avec les deux. Utilisez `exact: true` pour cibler une seule clé.

```ts
import type { QueryClient } from '@xmob/queries';

async function refresh(client: QueryClient, accountId: string) {
  await client.invalidateQueries(['projects', accountId]);
  await client.refetchQueries(['profile', accountId], { exact: true });
  await client.cancelQueries(({ key }) => key[0] === 'search');
  client.removeQueries(['drafts'], { predicate: ({ key }) => key[1] === accountId });
}
```

`invalidateQueries` marque toutes les entrées correspondantes comme périmées et actualise les requêtes actives. `refetchQueries` recharge uniquement les entrées avec une requête active et non suspendue. `clear()` vide tout le cache.

## Quels composants partagent un cache ? {#choose-the-cache-lifetime}

Retirer un composant libère les requêtes et mutations de son modèle. Les autres composants peuvent continuer à utiliser le même cache. L’injecteur qui fournit `QUERY_CLIENT` détermine qui le partage. Pour isoler le cache d’un [module](modules.md) ou d’un test, enregistrez le jeton dans un injecteur enfant.

```ts
import { createInjector } from '@xmob/core';
import { createQueryClient, QUERY_CLIENT } from '@xmob/queries';

const root = createInjector();
const panel = root.createChild([
  { provide: QUERY_CLIENT, useFactory: () => createQueryClient() },
]);
const client = panel.get(QUERY_CLIENT);
client.setQueryData(['project', 42], { id: 42, name: 'Demo', archived: false });
panel.destroy();
root.destroy();
```

Une copie commune de `@xmob/queries` permet au module d’hériter du client de l’hôte. Si chaque bundle inclut sa propre copie, les deux jetons `QUERY_CLIENT` sont des objets distincts. Transmettez le client de l’hôte au module et enregistrez-le sous le jeton du module avec `{ provide: QUERY_CLIENT, useValue: hostClient }`.

En [SSR](ssr.md), créez une racine par requête. Remplissez le cache du serveur avant le rendu, puis celui du navigateur avec les mêmes données avant l’hydratation. Les composants peuvent les lire immédiatement. Les requêtes automatiques attendent le montage. Si vous avez fourni le client via `useValue`, vous devez le détruire.

Pour fournir votre propre cache, étendez `BaseQueryClient` ou implémentez `QueryClient`. La méthode `subscribe(options, listener)` doit transmettre l’état courant de façon synchrone, notifier l’écouteur des changements et renvoyer une fonction de désabonnement.

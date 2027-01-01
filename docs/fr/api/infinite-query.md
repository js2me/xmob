# infiniteQuery

`infiniteQuery(source)`, dans `@xmob/queries`, renvoie un objet `InfiniteQuery<TPage, TPageParam, TError>`. Toutes les pages et leurs curseurs partagent une seule clé de cache.

```ts
import { createQueryClient, infiniteQuery } from '@xmob/queries';

const client = createQueryClient();
const rows = ['Ada', 'Lin', 'Sam'];
const list = infiniteQuery({
  client,
  key: ['people', 'pages'],
  initialPageParam: 0,
  fn: ({ pageParam }) => rows.slice(pageParam, pageParam + 2),
  getNextPageParam: (last, pages, offset) => (last.length === 2 ? offset + 2 : null),
});

try {
  await list.refetch();
  if (list.hasNextPage) await list.fetchNextPage();
  console.log(list.data?.pages.flat()); // ['Ada', 'Lin', 'Sam']
} finally {
  list.destroy();
  client.destroy();
}
```

Ici, le curseur indique l’indice du premier élément de la page. Avec `pageParam: 0`, la requête renvoie `Ada` et `Lin`. Avec `pageParam: 2`, elle renvoie `Sam`. Comme la deuxième page ne contient qu’un élément, `getNextPageParam` renvoie `null`.

## Options {#options}

Passez `InfiniteQueryOptions` ou une fonction qui lit les entrées observables et renvoie les options ou `null`. Partez des [options de `query`](query.md#source-and-options) et réservez une clé aux données paginées. Incluez les filtres dans la clé et passez le curseur séparément dans `pageParam`.

- `initialPageParam` est le premier curseur.
- `fn({ key, signal, pageParam, direction })` charge une page. `direction` indique le sens de la requête, `'forward'` pour avancer ou `'backward'` pour revenir en arrière.
- Renvoyez le curseur suivant depuis `getNextPageParam(last, pages, lastParam, pageParams)`. Pour revenir en arrière, `getPreviousPageParam` reçoit la première page et son curseur à la place de la dernière page et du sien. Renvoyez `null` ou `undefined` s’il ne reste plus de page dans ce sens.
- `maxPages` accepte un entier positif ou nul. Une fois la limite atteinte, ajouter une page en retire une à l’autre extrémité. Omettez la limite ou fixez-la à zéro pour garder toutes les pages.

## Charger une autre page ou actualiser la liste {#result}

Dans `data` (`InfiniteData<TPage, TPageParam>`), `pageParams[i]` est le curseur de `pages[i]`. Si `hasNextPage` est vrai, appelez `fetchNextPage()`. Dans l’autre sens, vérifiez `hasPreviousPage` et appelez `fetchPreviousPage()`. Les deux méthodes renvoient une promesse qui fournit les données mises à jour.

Suivez le chargement avec `isFetchingNextPage` et `isFetchingPreviousPage` et vérifiez les échecs avec `isFetchNextPageError` et `isFetchPreviousPageError`.

`refetch()` repart du premier curseur encore en cache. La méthode recalcule les autres curseurs au fil du chargement et remplace la liste seulement si toutes les pages demandées ont été chargées.

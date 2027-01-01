# query

`query(source)`, dans `@xmob/queries`, renvoie une instance réactive de `Query<TData, TError>`. Deux composants qui utilisent le même client et la même clé partagent une entrée du cache. Si une requête est en cours, les deux peuvent attendre sa réponse.

```ts
import { createQueryClient, query } from '@xmob/queries';

const client = createQueryClient();
const project = query({
  client,
  key: ['project', 42],
  fn: async () => ({ title: 'Docs' }),
  enabled: false,
});

try {
  await project.refetch();
  console.log(project.data?.title); // Docs
} finally {
  project.destroy();
  client.destroy();
}
```

L’option `enabled: false` désactive le chargement automatique. Après `await project.refetch()`, `project.data` contient l’objet `{ title: 'Docs' }`.

## Configurer une requête {#source-and-options}

Passez `QueryOptions<TData>` ou une fonction qui renvoie ces options. xmob suit les lectures observables dans la fonction et actualise les options quand les entrées changent. Si un argument requis manque, renvoyez `null` pour vous désabonner de la clé précédente.

| Option                | Comportement                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `key`                 | Un tableau obligatoire de [valeurs JSON](create-query-client.md#hashquerykey). Incluez tous les paramètres dont dépend le résultat.        |
| `fn({ key, signal })` | Renvoie les données ou une promesse. Transmettez `signal` à votre client HTTP pour qu’il puisse annuler la requête.                        |
| `client`              | Utilise par défaut `QUERY_CLIENT` de l’injecteur. Hors injection de dépendances, passez explicitement un [client](create-query-client.md). |
| `enabled`             | Vaut `true` par défaut. Choisissez `false` pour suivre le cache sans chargement automatique.                                               |
| `staleTime`           | Durée en millisecondes pendant laquelle les données sont considérées comme à jour. Le client utilise `0` par défaut.                       |
| `gcTime`              | Durée de conservation d’une entrée après le départ du dernier abonné. La valeur par défaut est de cinq minutes (`300_000` ms).             |

## Lire et actualiser le résultat {#query-result}

Consultez `data`, `error` et `status` (`pending`, `success` ou `error`). Utilisez `isLoading` pour le chargement initial et `isFetching` pour toute requête en cours, y compris une actualisation en arrière-plan. `isStale` indique si les données ont besoin d’être actualisées.

- `refetch()` demande des données à jour et renvoie `Promise<TData>`. Si une requête est déjà en cours, la méthode attend son résultat.
- `invalidate()` marque les données de cette clé comme périmées et les actualise pour les abonnés actifs qui autorisent le chargement.
- `setData(valueOrUpdater)` écrit une valeur dans le cache ou lui applique une fonction de mise à jour, puis renvoie le résultat. Si la fonction renvoie `undefined`, le cache reste inchangé.
- `destroy()` désabonne cette requête. Si vous l’avez créée dans un injecteur, celui-ci appelle `destroy()` à sa fermeture.

Pour charger les pages suivantes, consultez [`infiniteQuery`](infinite-query.md). Pour enregistrer les modifications, consultez [`mutation`](mutation.md).

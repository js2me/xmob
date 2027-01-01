# createQueryClient

`createQueryClient(options?)`, dans `@xmob/queries`, renvoie un `QueryClient`. Pour qu’une écriture mette à jour les données en cache utilisées ailleurs, donnez le même client aux [requêtes](query.md), aux [listes paginées](infinite-query.md) et aux [mutations](mutation.md).

```ts
import { createQueryClient } from '@xmob/queries';

const client = createQueryClient({
  defaultOptions: { queries: { staleTime: 30_000, gcTime: 300_000 } },
});

const key = ['project', 42];
client.setQueryData(key, 'Draft');
console.log(client.getQueryData<string>(key)); // Draft
await client.invalidateQueries(['project']);
console.log(client.getQueryState(key)?.isStale); // true
client.destroy();
```

Ici, `invalidateQueries(['project'])` indique que les données du projet `42` sont périmées. En l’absence d’abonné actif, `Draft` reste dans le cache sans nouveau chargement.

## Durée de conservation des données en cache {#options-and-lifetime}

Dans `defaultOptions.queries`, `staleTime` indique combien de temps les données sont considérées comme à jour (`0` ms par défaut). `gcTime` indique combien de temps garder une entrée inutilisée en mémoire (`300_000` ms par défaut). Chaque requête peut redéfinir ces deux durées.

Avec l’injection de dépendances, la première demande de `QUERY_CLIENT` crée un client par racine. Redéfinissez ce jeton pour [séparer les caches](/fr/queries.md#choose-the-cache-lifetime). Si vous créez un client autonome, appelez `destroy()` quand plus personne ne s’en sert. Pour personnaliser le client, vous pouvez étendre `BaseQueryClient`.

## Lire et modifier les données en cache {#cache-methods}

- Lisez les données avec `getQueryData(key)` ou l’état complet avec `getQueryState(key)`. Les deux méthodes renvoient `undefined` pour une clé inconnue.
- `setQueryData(key, valueOrUpdater)` enregistre une valeur ou applique une fonction de mise à jour et renvoie les données obtenues. Si la fonction renvoie `undefined`, le cache reste inchangé.
- `fetchQuery(options)` renvoie une promesse. La méthode réutilise les données du cache si elles sont encore à jour. Sinon, elle attend la réponse à la requête.
- `prefetchQuery(options)` précharge les données. La méthode renvoie `Promise<void>` et ignore les échecs de la requête.
- `subscribe(options, listener)` communique immédiatement l’état actuel à l’écouteur, puis lui signale les changements. Pour vous désabonner, appelez la fonction renvoyée par `subscribe`.
- `clear()` vide le cache. Appelez `destroy()` quand vous avez fini d’utiliser le client.

[`invalidateQueries`, `refetchQueries`, `cancelQueries` et `removeQueries`](/fr/queries.md#work-with-cached-entries) acceptent un préfixe de clé ou un prédicat. Pour cibler une seule clé, passez `{ exact: true }`. L’invalidation marque les entrées correspondantes comme périmées et recharge les entrées actives dont le chargement est autorisé.

## hashQueryKey

`hashQueryKey(key): string` convertit la clé en une chaîne JSON stable qui sert à la recherche dans le cache. Fournissez un tableau de valeurs JSON. L’ordre des propriétés d’un objet ne change pas la clé. L’ordre des éléments d’un tableau la modifie. Gardez les mots de passe et les jetons d’accès hors des clés.

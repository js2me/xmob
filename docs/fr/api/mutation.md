# mutation

`mutation(fn, options?)`, dans `@xmob/queries`, renvoie une `Mutation<TData, TVariables, TError>`. Chaque appel à `mutate(variables)` lance une écriture et renvoie sa propre promesse.

Si le serveur renvoie l’enregistrement sauvegardé, mettez le cache à jour sans requête supplémentaire. S’il renvoie une simple confirmation, [invalidez les requêtes concernées](create-query-client.md).

```ts
import { createQueryClient, mutation } from '@xmob/queries';

const client = createQueryClient();
const save = mutation(async (title: string) => ({ id: 1, title }), {
  client,
  onSuccess(item) {
    client.setQueryData(['item', item.id], item);
  },
});

try {
  const saved = await save.mutate('Docs');
  console.log(saved.title, save.status); // Docs success
} finally {
  save.destroy();
  client.destroy();
}
```

L’appel à `save.mutate('Docs')` lance `fn`. À la fin de l’enregistrement, `onSuccess` place les données avec leur nouveau titre dans le cache sous la clé `['item', 1]`.

## Lancer une écriture et traiter son résultat {#parameters}

La fonction `fn(variables, context)` doit renvoyer des données ou une promesse. Le `MutationContext` fournit un [client de requêtes](create-query-client.md) et un `signal` d’annulation. Hors injection de dépendances, précisez vous-même `options.client`.

Les fonctions de rappel s’exécutent à chaque appel de `mutate`. Si l’une d’elles renvoie une promesse, `mutate` attend qu’elle se termine.

| Option                                       | Moment de l’exécution                                                                                       |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `onSuccess(data, variables, context)`        | Après une écriture réussie. Mettez à jour ou invalidez les requêtes en cache ici.                           |
| `onError(error, variables, context)`         | En cas d’échec de l’écriture. L’appelant doit toujours gérer le rejet de la promesse renvoyée par `mutate`. |
| `onSettled(data, error, variables, context)` | Après un succès ou un échec, si la mutation n’a pas été détruite.                                           |

## Quand plusieurs écritures se chevauchent {#result}

`status` passe de `idle` à `pending`, puis à `success` ou `error`. Le dernier appel lancé détermine `status`, `variables`, `data` et `error`. S’il se termine avant un appel précédent, `isPending` reste à `true` jusqu’à la fin de cet appel aussi.

- `reset()` efface l’état visible. Les écritures en cours et leurs fonctions de rappel peuvent encore aller à leur terme.
- `destroy()` annule le signal partagé, réinitialise l’état et bloque les nouveaux appels. L’injecteur qui possède la mutation s’en charge automatiquement. Le serveur peut déjà avoir enregistré la modification.

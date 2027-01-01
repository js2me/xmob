# runInAction

`runInAction<T>(fn: () => T): T` appelle `fn` immédiatement et une seule fois dans une [action](action.md). Le résultat est celui de `fn`.

```ts
import { autorun, observable, runInAction } from '@xmob/core';

const page = observable({ status: 'loading', title: '' });
const stop = autorun(() => console.log(page.status, page.title));

const title = await Promise.resolve('Changes');
const length = runInAction(() => {
  page.title = title;
  page.status = 'ready';
  return page.title.length;
}); // one update, "ready Changes"

stop();
console.log(length); // 7
```

Dans `fn`, vous pouvez lire immédiatement le nouveau titre. L’appel à `runInAction` renvoie donc la longueur de `Changes`, soit `7`. La réaction `autorun` affiche le titre avec le nouveau statut `ready`.

## Quand les changements deviennent visibles {#timing}

Dans `fn`, chaque nouvelle valeur est lisible dès son écriture. Ces lectures [ne sont pas suivies](untracked.md). Les réactions attendent la fin du groupe le plus externe. Une exception conserve les modifications précédentes.

À la première instruction `await`, la fonction asynchrone renvoie une promesse et l’action se termine. Attendez le résultat, puis regroupez les écritures dans `runInAction`. Voir [la gestion du chargement et des erreurs](/fr/actions.md#update-after-an-await).

## Autres façons de regrouper les écritures {#related-calls}

- [`action(fn)`](action.md) renvoie une fonction à appeler plus tard. Chaque appel regroupe les écritures et ignore les lectures dans `fn`.
- [`transaction(fn)`](transaction.md) s’exécute immédiatement et continue de suivre les lectures pour l’appelant.

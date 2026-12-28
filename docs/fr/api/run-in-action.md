# runInAction

`runInAction<T>(fn: () => T): T` appelle `fn` immédiatement et une seule fois dans une [action](action.md). Le résultat est celui de `fn`.

Ici, le titre arrive après `await`. Quand la page passe à `ready`, le nouveau titre est déjà en place. L’appelant reçoit sa longueur.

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

## Quand les changements deviennent visibles {#timing}

Dans `fn`, chaque nouvelle valeur est lisible dès son écriture. Ces lectures [ne sont pas suivies](untracked.md). Les réactions attendent la fin du groupe le plus externe. Une exception conserve les modifications précédentes.

À la première instruction `await`, la fonction asynchrone renvoie une promesse et l’action se termine. Attendez le résultat, puis regroupez les écritures dans `runInAction`. Voir [la gestion du chargement et des erreurs](/fr/actions.md#update-after-an-await).

## Autres façons de regrouper les écritures {#related-calls}

- [`action(fn)`](action.md) renvoie une fonction à appeler plus tard. Chaque appel regroupe les écritures et ignore les lectures dans `fn`.
- [`transaction(fn)`](transaction.md) s’exécute immédiatement et continue de suivre les lectures pour l’appelant.

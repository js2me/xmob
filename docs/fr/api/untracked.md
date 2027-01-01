# untracked

`untracked<T>(fn: () => T): T` exécute `fn` de façon synchrone et renvoie son résultat sans abonner l’appelant aux valeurs lues par `fn`.

```ts
import { autorun, observable, untracked } from '@xmob/core';

const file = observable({ name: 'notes.md', revision: 1 });
const stop = autorun(() => {
  const name = untracked(() => file.name);
  console.log(name, file.revision); // notes.md 1
});

file.name = 'todo.md'; // no output
file.revision++; // todo.md 2
stop();
```

## Où lire le champ {#tracking-boundaries}

Dans `untracked(() => file.name)`, la fonction lit `name` pendant que le suivi est désactivé. La réaction `autorun` n’affiche donc le nouveau nom `todo.md` qu’au changement de `file.revision`.

Dans `untracked(() => file).name`, la fonction renvoie l’objet. Quand vous lisez `.name`, le suivi a repris et `autorun` se relance aussi en cas de renommage.

`untracked` agit uniquement sur les lectures. Pour regrouper aussi les écritures, utilisez [`runInAction`](run-in-action.md). Pour suivre une expression séparément de l’effet déclenché, utilisez [`reaction`](reaction.md).

# untracked

`untracked<T>(fn: () => T): T` exécute `fn` de façon synchrone et renvoie son résultat sans abonner l’appelant aux valeurs lues par `fn`.

Consignez le nom du fichier une seule fois par version, même si le fichier change plusieurs fois de nom entre deux versions.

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

Accédez à la propriété dans le rappel. `untracked(() => file.name)` ignore la lecture de `name`. Avec `untracked(() => file).name`, le suivi a déjà repris quand vous lisez `name`.

`untracked` agit uniquement sur les lectures. Pour regrouper aussi les écritures, utilisez [`runInAction`](run-in-action.md). Pour suivre une expression séparément de l’effet déclenché, utilisez [`reaction`](reaction.md).

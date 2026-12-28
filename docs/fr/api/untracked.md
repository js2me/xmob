# untracked

`untracked<T>(fn: () => T): T` exécute `fn` de façon synchrone et renvoie son résultat sans abonner l’appelant aux valeurs lues par `fn`.

Ici, on veut une ligne de journal par révision. Renommer le fichier seul n’affiche rien. Quand la révision change, la ligne suivante inclut le nom actuel.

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

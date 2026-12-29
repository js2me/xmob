# observable.box

`observable.box` conserve une valeur que vous lisez avec `get()` et remplacez avec `set()`. Ici, l’identifiant sélectionné est indéfini au départ. Sélectionner deux fois `42` ne déclenche qu’une mise à jour.

```ts
import { autorun, observable } from '@xmob/core';

const selection = observable.box<number>();
const stop = autorun(() => console.log(selection.get())); // undefined
selection.set(42); // 42
selection.set(42); // no output
stop();
```

## Avec ou sans valeur initiale {#signatures}

- `observable.box<T>(value, options?)` prend `value` comme valeur initiale et renvoie `IObservableValue<T>`.
- `observable.box<T>()` renvoie `IObservableValue<T | undefined>`. Jusqu’à la première écriture, `get()` renvoie `undefined`.

Appeler `get()` dans une réaction l’abonne à la boîte. `set(next)` renvoie `void`. Si la comparaison juge les valeurs égales, la boîte garde la précédente.

## Options

Par défaut, xmob rend les objets simples et les collections imbriquées observables lors de la création de la boîte ou de l’acceptation d’une nouvelle valeur. Passez `deep: false` pour conserver la référence d’origine.

Lors de l’appel à `set(next)`, `equals(previous, next)` reçoit la valeur stockée et la valeur d’origine passée à `set`. La comparaison utilise `Object.is` par défaut. Si elle renvoie `true`, xmob évite de convertir la nouvelle valeur et ses enfants. MobX convertit la nouvelle valeur avant la comparaison.

Ici, `comparer.shallow` trouve le même `name` dans les deux objets. `get()` renvoie donc toujours `original`.

```ts
import { comparer, observable } from '@xmob/core';

const original = { name: 'Ada' };
const profile = observable.box(original, { deep: false, equals: comparer.shallow });
profile.set({ name: 'Ada' });
console.log(profile.get() === original); // true
```

[`observable(0)`](observable.md) donne aussi une boîte. Avec `observable({ name: 'Ada' })`, vous pouvez modifier `name` directement. Utilisez [`isBoxedObservable`](is-observable.md#containers) pour distinguer ces deux formes.

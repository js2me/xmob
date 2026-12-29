# observable.set

`observable.set<T>(initial?, options?)` crée un `ObservableSet<T>` à partir d’un itérable (`IObservableSetInitialValues<T>`) ou à vide.

```ts
import { autorun, observable } from '@xmob/core';

const selected = observable.set(['a']);
const stop = autorun(() => console.log([...selected].join(', '))); // a

selected.add('a'); // already present
selected.add('b'); // a, b
selected.replace(['b', 'c']); // b, c
stop();
```

## Qu’est-ce qui déclenche une mise à jour ? {#methods-and-tracking}

`ObservableSet` prend en charge les méthodes de `Set`, dont `add`, `delete` et `clear`. `replace(iterable)` remplace le contenu en une seule action et renvoie le même ensemble.

`has(value)`, `size` et l’itération suivent tout le Set. Une fonction qui teste `selected.has('a')` peut se relancer à l’ajout de `'b'`. Pour un abonnement par clé, utilisez [`observable.map`](observable-map.md).

## Retrouver un objet par référence {#object-identity}

Par défaut, xmob peut stocker une copie observable d’un objet simple. Dans ce cas, `rows.has(row)` ne retrouvera pas l’original. Stockez des identifiants ou passez `{ deep: false }` pour garder les objets d’origine.

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```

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

`ObservableSet` prend en charge les méthodes de `Set`, dont `add`, `delete` et `clear`. `replace(iterable)` vide et remplit l’ensemble en une seule action, puis renvoie ce même ensemble. Ici, `autorun` affiche `b, c` une seule fois. Un nouvel appel à `selected.replace(['b', 'c'])` lui fait afficher de nouveau `b, c`, même si le contenu final reste identique.

`has(value)`, `size` et l’itération suivent tout le Set. Une fonction qui teste `selected.has('a')` peut se relancer à l’ajout de `'b'`. Pour un abonnement par clé, utilisez [`observable.map`](observable-map.md).

## Retrouver un objet par référence {#object-identity}

Par défaut, xmob stocke une copie observable d’un objet simple. Avec la référence d’origine, `rows.has(row)` renvoie donc `false`. Stockez des identifiants ou passez `{ deep: false }` pour conserver les références d’origine.

```ts
import { observable } from '@xmob/core';

const row = { id: 1 };
const rows = observable.set([row], { deep: false });
console.log(rows.has(row)); // true
```

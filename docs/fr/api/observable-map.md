# observable.map

`observable.map<K, V>(initial?, options?)` crée une `ObservableMap<K, V>`. Commencez à vide ou passez un objet à clés textuelles ou un itérable de paires clé-valeur (`IObservableMapInitialValues<K, V>`).

Vous pouvez vous abonner à une clé avant même qu’elle existe. Ici, `autorun` affiche la quantité de thé. Ajouter du café ou modifier l’ordre des entrées ne relance pas la réaction.

```ts
import { autorun, observable } from '@xmob/core';

const stock = observable.map<string, number>();
const stop = autorun(() => console.log(stock.get('tea'))); // undefined

stock.set('coffee', 4); // no output
stock.merge({ tea: 3 }); // 3
stock.replace({ tea: 3, coffee: 4 }); // only the order changed
stock.delete('tea'); // undefined
stop();
```

## Quels changements déclenchent une mise à jour ? {#methods-and-dependencies}

`ObservableMap` étend `Map` et conserve les clés d’origine. Par défaut, xmob [convertit les valeurs récursivement](observable.md#options). Passez `{ deep: false }` pour conserver les valeurs d’origine elles aussi.

| Lecture                                      | Changement suivi                                              |
| -------------------------------------------- | ------------------------------------------------------------- |
| `get(key)`                                   | La valeur associée à cette clé apparaît, change ou disparaît. |
| `has(key)`                                   | La clé apparaît ou disparaît.                                 |
| `size`, `keys()`                             | Les clés ou leur ordre changent.                              |
| `values()`, `entries()`, `forEach`, parcours | Une entrée ou l’ordre de parcours change.                     |

## merge et replace {#merge-and-replace}

- Pour une mise à jour partielle, `merge(input)` ajoute les nouvelles clés et actualise celles que vous fournissez. Les autres restent en place.
- Pour une liste complète, utilisez `replace(input)`. Les clés absentes de `input` sont supprimées et l’ordre de parcours suit celui de l’entrée.

Les deux méthodes acceptent les mêmes entrées que `observable.map`, regroupent les écritures et renvoient la même Map. Pour un simple ensemble de valeurs, consultez [`observable.set`](observable-set.md).

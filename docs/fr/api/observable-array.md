# observable.array

`observable.array<T>(initial?, options?)` crée un `IObservableArray<T>`. Passez un tableau en lecture seule ou commencez avec un tableau vide. Les indices, l’itération et les méthodes standard des tableaux fonctionnent comme d’habitude.

```ts
import { observable } from '@xmob/core';

const queue = observable.array(['a', 'b', 'a']);
console.log(queue.remove('a')); // true
console.log(queue.replace(['c'])); // ['b', 'a']
console.log(queue.clear()); // ['c']
```

## Retirer un élément ou remplacer la liste {#additional-methods}

| Méthode                  | Résultat                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `remove(value): boolean` | Supprime la première occurrence trouvée avec `indexOf` et renvoie `true`. Renvoie `false` si la valeur est absente. |
| `replace(values): T[]`   | Conserve le tableau, remplace son contenu et renvoie les anciens éléments.                                          |
| `clear(): T[]`           | Retire et renvoie tous les éléments.                                                                                |

## Quand la fonction de lecture se relance {#tracking}

xmob suit tout le tableau. Une fonction qui lit `queue[0]` ou `queue.length` peut se relancer si vous modifiez `queue[1]`. Les méthodes comme `push` et `splice` regroupent leurs écritures. Pour un abonnement par clé, utilisez [`observable.map`](observable-map.md).

Par défaut, xmob rend les objets simples et les collections observables à leur entrée dans le tableau. Si l’objet stocké diffère de celui que vous avez fourni, passez la référence stockée à `remove`. Pour garder les références d’origine, utilisez `{ deep: false }`.

[`observable(array)`](observable.md) crée le même type de tableau. Pour supprimer un élément par indice, appelez [`remove(array, index)`](collection-helpers.md#remove).

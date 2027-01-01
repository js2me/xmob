# Manipuler les collections {#collection-helpers}

Les fonctions de `@xmob/core` permettent de lire et de modifier des objets, des tableaux, des Map et des Set de la même façon. Si la collection est observable, xmob [suit les lectures](/fr/collections.md).

```ts
import { entries, get, has, keys, observable, remove, set, values } from '@xmob/core';

const scores = observable.map<string, number>();
set(scores, { ada: 4, lin: 2 });
set(scores, 'ada', 5);
console.log(get(scores, 'ada'), has(scores, 'lin')); // 5 true

remove(scores, 'lin');
console.log(keys(scores), values(scores), entries(scores)); // ['ada'] [5] [['ada', 5]]
```

L’appel à `set(scores, { ada: 4, lin: 2 })` copie les deux propriétés du second objet dans `scores`. Utilisez `has` pour vérifier la présence d’une clé.

## keys, values et entries {#keys-values-and-entries}

`keys(target)`, `values(target)` et `entries(target)` renvoient chacun un nouveau tableau. Les objets qu’il contient conservent leurs références d’origine. Pour copier les données observables de façon récursive, utilisez [`toJS`](to-js.md).

Les paires que renvoie `entries` dépendent du type de collection.

| Collection | Paires                                                                            |
| ---------- | --------------------------------------------------------------------------------- |
| Objet      | `[key, value]` pour chaque propriété propre énumérable dont la clé est une chaîne |
| Tableau    | `[index, value]` avec un indice numérique                                         |
| Map        | `[key, value]` avec la clé d’origine                                              |
| Set        | `[value, value]`                                                                  |

## get et has {#get-and-has}

- `get(target, key)` lit un champ d’objet, un élément de tableau ou la valeur d’une clé dans une Map. Si la clé manque dans la Map, la fonction renvoie `undefined`.
- `has(target, key)` indique si la clé existe, même si sa valeur vaut `undefined`. La fonction utilise `in` pour les objets et les tableaux et `.has(key)` pour les Map et les Set.

## set

- `set(target, key, value)` écrit un champ, un élément de tableau ou une entrée de Map.
- `set(target, record)` copie en une seule [action](action.md) les propriétés énumérables du second argument dont la clé est une chaîne.
- `set(setObject, value)` ajoute `value` à un Set.

Dans les trois cas, le type de retour est `void`. Pour ajouter un champ observable à une instance de classe, utilisez [`extendObservable`](extend-observable.md).

## remove

`remove(target, key)` supprime une propriété, une entrée de Map ou un élément de Set. Son type de retour est `void`. Pour un tableau, le second argument est un indice. La fonction supprime l’élément à cet indice avec `splice(index, 1)`. Pour supprimer la première occurrence d’une valeur, utilisez [`array.remove(value)`](observable-array.md#additional-methods).

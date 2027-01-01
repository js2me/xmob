# toJS

`toJS(value)` copie les données observables dans des objets et des collections JavaScript ordinaires. Ici, même après les modifications du panier, l’instantané contient encore l’article `Tea` et un seul identifiant.

```ts
import { observable, toJS } from '@xmob/core';

const cart = observable({ items: [{ name: 'Tea' }], ids: new Set([1]) });
const snapshot = toJS(cart);

cart.items[0].name = 'Coffee';
cart.ids.add(2);
console.log(snapshot.items[0].name, snapshot.ids.size); // Tea 1
```

## Ce que contient la copie {#return-value}

| Entrée                                                       | Résultat                                                                           |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| [Boîte](observable-box.md) ou [valeur calculée](computed.md) | Le résultat de `get()`, copié selon les mêmes règles                               |
| Objet observable ou instance de classe observable            | Un objet simple avec les propriétés propres énumérables dont la clé est une chaîne |
| Tableau observable                                           | Un nouveau tableau de même longueur, avec les mêmes emplacements vides             |
| Map observable                                               | Une `Map` native avec les clés d’origine et une copie des valeurs                  |
| Set observable                                               | Un `Set` natif contenant une copie des valeurs                                     |
| Valeur non observable                                        | La valeur d’origine. `toJS` s’arrête là, même pour un objet imbriqué.              |

Pour `toJS(value: IComputedValue<T>)`, TypeScript déduit le type de retour `T`. Dans les autres cas, il conserve le type d’entrée. Pour une instance de classe, ce type peut inclure des méthodes du prototype et des getters non énumérables qui seront absents de la copie. Lisez explicitement les getters dont vous avez besoin au moment de l’export.

## Quelles références restent partagées ? {#shared-references}

Si deux champs désignent le même objet observable, les deux champs copiés désignent une seule et même copie de cet objet. Les références circulaires sont aussi conservées. Un objet simple stocké avec [`observable.ref`](observable.md#observable-ref) reste partagé avec l’original, comme `file` ici.

```ts
import { observable, toJS } from '@xmob/core';

const file = { name: 'notes.md' };
const state = observable({ file }, { file: observable.ref });
console.log(toJS(state).file === file); // true
```

Avant d’appeler `JSON.stringify`, choisissez comment représenter les Map, les Set et les références circulaires en JSON.
